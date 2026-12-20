#!/usr/bin/env node
// Import Kernel Analysis (KA) StrictABI results into the page's data folder.
//
// Layout used by the first v0.1 release (all JSONs side by side in results/):
//   node scripts/strictabi-import.mjs --src ../UxABI --date 2026-12-20 --prev 2026-12-19 [--check]
//
// Explicit paths (any layout, e.g. the v0.2 runs in results/v0.2-*/):
//   node scripts/strictabi-import.mjs --src ../UxABI --release 2026-12-20-v0.2 \
//     --target linux-baseline=results/v0.2-systemd/strictabi-linux-baseline-…json \
//     --target spaceos-9=results/v0.2-cpu-online/strictabi-spaceos-9-…json \
//     --target uinxed-kernel=results/v0.2-systemd/strictabi-uinxed-kernel-…json \
//     --history spaceos-9=results/v0.2-systemd/strictabi-spaceos-9-…json [--matrix results/…csv] [--check]
//
// Writes public/data/strictabi/releases/<release>/measured.json plus the
// 64-item matrix CSV. With --matrix (or the v0.1 layout) the CSV is copied
// byte for byte; otherwise it is generated from the three official JSONs,
// registry/tests.yaml and the per-test logs, and flagged "generated".
// Never edit measured.json by hand; narrative lives in editorial.json.
// --check regenerates in memory and fails if the committed files differ.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/strictabi/csv.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
};
const multi = (name) =>
  Object.fromEntries(
    argv
      .map((a, i) => (a === `--${name}` ? argv[i + 1] : null))
      .filter(Boolean)
      .map((pair) => pair.split('=')),
  );

const src = path.resolve(flag('src') || path.join(root, '..', 'UxABI'));
const check = argv.includes('--check');
const TARGETS = ['linux-baseline', 'spaceos-9', 'uinxed-kernel'];
const CSV_KEY = { 'linux-baseline': 'baseline', 'spaceos-9': 'spaceos9', 'uinxed-kernel': 'uinxed' };
const STRESSORS = ['cpu', 'vm', 'hdd', 'switch'];
// Only these QEMU flags are published; paths to local images/sockets are not.
const PUBLIC_QEMU_FLAGS = new Set(['-machine', '-enable-kvm', '-cpu', '-m', '-smp']);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function findResult(dir, target, day) {
  const name = fs.readdirSync(path.join(src, dir)).find((f) => f.startsWith(`strictabi-${target}-`) && f.endsWith(`-${day}.json`));
  if (!name) throw new Error(`No result JSON for ${target} on ${day} in ${dir}`);
  return path.posix.join(dir, name);
}

// Resolve the run configuration from either CLI form.
let release;
let targetFiles;
let historyFiles = {};
let historyLabel = null;
let matrixFile = flag('matrix');
if (flag('release')) {
  release = flag('release');
  targetFiles = multi('target');
  historyFiles = multi('history');
  historyLabel = Object.keys(historyFiles).length ? 'previous-run' : null;
} else if (flag('date')) {
  release = flag('date');
  targetFiles = Object.fromEntries(TARGETS.map((t) => [t, findResult('results', t, release)]));
  const prev = flag('prev');
  if (prev) {
    historyFiles = Object.fromEntries(TARGETS.map((t) => [t, findResult('results', t, prev)]));
    historyLabel = prev;
  }
  matrixFile = matrixFile || `results/matrix_${release}.csv`;
} else {
  console.error('Usage: strictabi-import.mjs --src <UxABI> (--date D [--prev D] | --release ID --target id=path… [--history id=path…] [--matrix path]) [--check]');
  process.exit(2);
}
for (const t of TARGETS) if (!targetFiles[t]) throw new Error(`missing --target ${t}=…`);
const outDir = path.join(root, 'public', 'data', 'strictabi', 'releases', release);

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(src, rel), 'utf8'));
const logDir = (rel, target) => path.join(src, path.dirname(rel), 'logs', target);
const readLog = (rel, target, id) => {
  const p = path.join(logDir(rel, target), `${id}.log`);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
};

function dims(d) {
  return Object.fromEntries(
    Object.entries(d.dimensions).map(([k, v]) => [
      k,
      { weight: v.weight, passed: v.passed, failed: v.failed, unsupported: v.unsupported, todo: v.todo_count, total: v.total, score: v.score, rawScore: v.raw_score },
    ]),
  );
}

function summary(d, file) {
  return {
    sourceFile: path.basename(file),
    name: d.target.name,
    kernelVersion: d.target.kernel_version,
    commit: d.target.commit,
    run: { fileDate: d.run.date, timestamp: d.run.timestamp, repeats: d.run.repeats, mode: d.run.mode },
    suiteId: d.suite_id,
    index: d.index,
    rawIndex: d.raw_index,
    dimensions: dims(d),
    gates: d.gates,
    gatesRaw: d.gates_raw,
    highestGate: d.highest_gate,
    performance: {
      bootToAgentMs: d.performance.boot_to_login_ms,
      bootRatio: d.performance.boot_to_login_ratio,
      lmbenchSyscallUs: d.performance.lmbench_syscall_us,
      lmbenchRatio: d.performance.lmbench_syscall_ratio,
    },
  };
}

function rebootCycles(rel, target) {
  return [...readLog(rel, target, 'e_reboot_cycles').matchAll(/cycle (\d+)\/(\d+): ok=(True|False) ms=([\d.]+)/g)].map((m) => ({
    cycle: Number(m[1]),
    ok: m[3] === 'True',
    ms: Number(m[4]),
  }));
}

function stress(rel, target, tests) {
  const out = {};
  for (const s of STRESSORS) {
    const id = `e_stress_${s}`;
    const t = tests.find((x) => x.id === id);
    const runs = [...readLog(rel, target, id).matchAll(new RegExp(`metrc: \\[\\d+\\] +${s} +(\\d+) +([\\d.]+)`, 'g'))].map((m) => ({
      bogoOps: Number(m[1]),
      realTimeS: Number(m[2]),
    }));
    out[s] = { id, result: t?.result ?? null, runs: t?.runs ?? [], exitCodes: t?.exit_codes ?? [], diag: t?.diag ?? null, metrics: runs };
  }
  return out;
}

// Minimal reader for registry/tests.yaml: id, subset and gates per test.
function readRegistry() {
  const text = fs.readFileSync(path.join(src, 'registry', 'tests.yaml'), 'utf8');
  const out = [];
  let cur = null;
  for (const line of text.split('\n')) {
    const id = line.match(/^ {2}- id:\s*(\S+)/);
    if (id) {
      cur = { id: id[1], subset: '', gates: [] };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const sub = line.match(/^ {4}subset:\s*"?([^"\s]*)"?/);
    if (sub) cur.subset = sub[1];
    const g = line.match(/^ {4}gates:\s*\[(.*)\]/);
    if (g) cur.gates = g[1].split(',').map((x) => x.trim().replace(/"/g, '')).filter(Boolean);
  }
  return out;
}

// First failure lines of run 1, the same summary the v0.1 matrix carried.
function failDetail(rel, target, id) {
  const log = readLog(rel, target, id);
  const run1 = log.split(/^=== run 2 /m)[0];
  const lines = run1.split('\n').map((l) => l.trim()).filter((l) => /^(FAIL|MISSING)/.test(l));
  return lines.slice(0, 3).join(' ; ').slice(0, 240);
}

const csvField = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function generateMatrix(docs) {
  const order = readRegistry().map((r) => r.id);
  const reg = Object.fromEntries(readRegistry().map((r) => [r.id, r]));
  const byId = Object.fromEntries(TARGETS.map((t) => [t, Object.fromEntries(docs[t].doc.tests.map((x) => [x.id, x]))]));
  const ids = order.filter((id) => byId['linux-baseline'][id]);
  const header = ['id', 'dimension', 'abi_level', 'subset', 'gates', 'todo', 'spec_version', 'spec_ref'];
  for (const t of TARGETS) {
    const k = CSV_KEY[t];
    header.push(`${k}_result`, `${k}_runs`, `${k}_exit_codes`, `${k}_ms`);
    if (t !== 'linux-baseline') header.push(`${k}_diag`, `${k}_detail`);
  }
  const lines = [header.join(',')];
  for (const id of ids) {
    const b = byId['linux-baseline'][id];
    const row = [id, b.dimension, b.abi_level, reg[id]?.subset ?? '', (reg[id]?.gates ?? []).join(','), String(Boolean(b.todo)), b.spec_version, b.spec_ref];
    for (const t of TARGETS) {
      const x = byId[t][id];
      row.push(x.result, x.runs.join(','), x.exit_codes.join(','), x.duration_ms);
      if (t !== 'linux-baseline') row.push(x.diag ?? '', x.result === 'fail' ? failDetail(docs[t].file, t, id) : '');
    }
    lines.push(row.map(csvField).join(','));
  }
  return Buffer.from(`\ufeff${lines.join('\n')}\n`, 'utf8');
}

function build() {
  const sources = [];
  const docs = {};
  const targets = {};
  for (const t of TARGETS) {
    const file = targetFiles[t];
    sources.push(file);
    const d = readJson(file);
    docs[t] = { file, doc: d };
    targets[t] = {
      ...summary(d, file),
      testing: { score: d.testing_score.score, passed: d.testing_score.passed, total: d.testing_score.total, tests: d.testing_score.tests.map((x) => x.id ?? x) },
      stabilityEvents: { panic: d.stability_events.panic_count, oops: d.stability_events.oops_count, lockup: d.stability_events.lockup_count, oom: d.stability_events.oom_count },
      imageSha256: d.environment.image_sha256,
      rootfsSha256: d.environment.rootfs_sha256,
      reboot: rebootCycles(file, t),
      stress: stress(file, t, d.tests),
      baselineExcluded: d.baseline_excluded,
    };
  }
  const first = docs['linux-baseline'].doc;
  const suites = new Set(TARGETS.map((t) => docs[t].doc.suite_id));
  if (suites.size !== 1) throw new Error(`mixed suites in one release: ${[...suites].join(', ')}`);

  const history = {};
  for (const [t, file] of Object.entries(historyFiles)) {
    sources.push(file);
    history[t] = summary(readJson(file), file);
  }

  const qa = first.environment.qemu_args;
  const qemuPublicArgs = [];
  for (let i = 0; i < qa.length; i += 1) {
    if (!PUBLIC_QEMU_FLAGS.has(qa[i])) continue;
    qemuPublicArgs.push(qa[i]);
    if (qa[i] !== '-enable-kvm') qemuPublicArgs.push(qa[i + 1]);
  }

  let csvBuf;
  let generated = false;
  if (matrixFile) {
    csvBuf = fs.readFileSync(path.join(src, matrixFile));
    sources.push(matrixFile);
  } else {
    csvBuf = generateMatrix(docs);
    generated = true;
    sources.push('registry/tests.yaml');
  }
  const csvName = matrixFile ? path.basename(matrixFile) : `matrix_${release}.csv`;
  const rows = parseCsv(csvBuf.toString('utf8'));

  const measured = {
    schema: 'ka-strictabi-measured/1',
    release,
    note: 'Generated by scripts/strictabi-import.mjs from Kernel Analysis (KA) official results. Do not edit by hand.',
    platform: first.platform,
    suite: { name: first.suite, id: first.suite_id, version: first.suite_version },
    spec: { kernel: first.environment.spec_kernel_version, status: first.environment.spec_status, manPages: first.environment.man_pages_version },
    environment: { qemuVersion: first.environment.qemu_version, hostKernel: first.environment.host_kernel_version, qemuPublicArgs },
    targets,
    history: Object.keys(history).length ? { fileDate: historyLabel, targets: history } : null,
    governance: {
      newerThanBaseline: first.newer_than_baseline.map((x) => ({ nr: x.nr, name: x.name, since: x.since, specRef: x.spec_ref })),
      baselineExcluded: first.baseline_excluded,
      notTested: first.not_tested_in_v1,
      unverified: first.unverified.length,
      specConflict: first.spec_conflict.length,
      specUnclear: first.spec_unclear.length,
    },
    matrix: { file: csvName, sha256: sha256(csvBuf), rows: rows.length, ...(generated ? { generated: 'from official JSONs + registry/tests.yaml + per-test logs' } : {}) },
    sources,
    // Replays this import: node scripts/strictabi-import.mjs --src <KA checkout> ...args
    importArgs: argv.filter((x, i) => x !== '--check' && x !== '--src' && argv[i - 1] !== '--src'),
  };
  return { measured, csvName, csvBuf };
}

const { measured, csvName, csvBuf } = build();
const measuredText = `${JSON.stringify(measured, null, 2)}\n`;
const measuredPath = path.join(outDir, 'measured.json');
const csvPath = path.join(outDir, csvName);

if (check) {
  const problems = [];
  if (!fs.existsSync(measuredPath) || fs.readFileSync(measuredPath, 'utf8') !== measuredText) problems.push(`${path.relative(root, measuredPath)} differs from a fresh import`);
  if (!fs.existsSync(csvPath) || !fs.readFileSync(csvPath).equals(csvBuf)) problems.push(`${path.relative(root, csvPath)} differs from ${matrixFile || 'the generated matrix'}`);
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`);
    process.exit(1);
  }
  console.log(`✓ measured.json and ${csvName} match ${src} (${measured.sources.length} source files)`);
} else {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(measuredPath, measuredText);
  fs.writeFileSync(csvPath, csvBuf);
  console.log(`Wrote ${path.relative(root, measuredPath)} and ${path.relative(root, csvPath)}`);
}
