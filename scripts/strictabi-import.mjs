#!/usr/bin/env node
// Import Kernel Analysis (KA) StrictABI results into the page's data folder.
//
//   node scripts/strictabi-import.mjs --src ../UxABI --date 2026-12-20 --prev 2026-12-19
//   node scripts/strictabi-import.mjs --src ../UxABI --date 2026-12-20 --prev 2026-12-19 --check
//
// Writes public/data/strictabi/releases/<date>/measured.json and copies the
// 64-item matrix CSV verbatim. Everything in measured.json is derived
// mechanically from the official results/*.json, the matrix CSV and the
// per-test logs — never edit it by hand. Narrative content (time windows in
// +08:00, v0.2 projection, fix lists, changelog) lives in editorial.json.
//
// --check regenerates in memory and fails if the committed files differ, so
// the published page can be proven identical to the raw evaluation output.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/strictabi/csv.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, arg, i, all) => {
    if (arg.startsWith('--')) acc.push([arg.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] === undefined ? true : all[i + 1]]);
    return acc;
  }, []),
);

const src = path.resolve(args.src || path.join(root, '..', 'UxABI'));
const date = args.date;
const prev = args.prev;
const check = Boolean(args.check);
if (!date) {
  console.error('Usage: strictabi-import.mjs --src <UxABI dir> --date <YYYY-MM-DD> [--prev <YYYY-MM-DD>] [--check]');
  process.exit(2);
}

const resultsDir = path.join(src, 'results');
const outDir = path.join(root, 'public', 'data', 'strictabi', 'releases', date);
const TARGETS = ['linux-baseline', 'spaceos-9', 'uinxed-kernel'];
const STRESSORS = ['cpu', 'vm', 'hdd', 'switch'];
// Only these QEMU flags are published; paths to local images/sockets are not.
const PUBLIC_QEMU_FLAGS = new Set(['-machine', '-enable-kvm', '-cpu', '-m', '-smp']);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function findResult(target, day) {
  const name = fs
    .readdirSync(resultsDir)
    .find((f) => f.startsWith(`strictabi-${target}-`) && f.endsWith(`-${day}.json`));
  if (!name) throw new Error(`No result JSON for ${target} on ${day} in ${resultsDir}`);
  return name;
}

function dims(d) {
  return Object.fromEntries(
    Object.entries(d.dimensions).map(([k, v]) => [
      k,
      {
        weight: v.weight,
        passed: v.passed,
        failed: v.failed,
        unsupported: v.unsupported,
        todo: v.todo_count,
        total: v.total,
        score: v.score,
        rawScore: v.raw_score,
      },
    ]),
  );
}

function summary(d, file) {
  return {
    sourceFile: file,
    name: d.target.name,
    kernelVersion: d.target.kernel_version,
    commit: d.target.commit,
    run: { fileDate: d.run.date, repeats: d.run.repeats, mode: d.run.mode },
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

function readLog(target, id) {
  const p = path.join(resultsDir, 'logs', target, `${id}.log`);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
}

function rebootCycles(target) {
  const log = readLog(target, 'e_reboot_cycles') || '';
  return [...log.matchAll(/cycle (\d+)\/(\d+): ok=(True|False) ms=([\d.]+)/g)].map((m) => ({
    cycle: Number(m[1]),
    ok: m[3] === 'True',
    ms: Number(m[4]),
  }));
}

function stress(target, tests) {
  const out = {};
  for (const s of STRESSORS) {
    const id = `e_stress_${s}`;
    const t = tests.find((x) => x.id === id);
    const log = readLog(target, id) || '';
    const runs = [...log.matchAll(new RegExp(`metrc: \\[\\d+\\] +${s} +(\\d+) +([\\d.]+)`, 'g'))].map((m) => ({
      bogoOps: Number(m[1]),
      realTimeS: Number(m[2]),
    }));
    out[s] = {
      id,
      result: t?.result ?? null,
      runs: t?.runs ?? [],
      exitCodes: t?.exit_codes ?? [],
      diag: t?.diag ?? null,
      metrics: runs,
    };
  }
  return out;
}

function build() {
  const sources = [];
  const targets = {};
  let first;
  for (const t of TARGETS) {
    const file = findResult(t, date);
    sources.push(`results/${file}`);
    const d = JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8'));
    first ||= d;
    targets[t] = {
      ...summary(d, file),
      testing: { score: d.testing_score.score, passed: d.testing_score.passed, total: d.testing_score.total, tests: d.testing_score.tests.map((x) => x.id ?? x) },
      stabilityEvents: {
        panic: d.stability_events.panic_count,
        oops: d.stability_events.oops_count,
        lockup: d.stability_events.lockup_count,
        oom: d.stability_events.oom_count,
      },
      imageSha256: d.environment.image_sha256,
      rootfsSha256: d.environment.rootfs_sha256,
      reboot: rebootCycles(t),
      stress: stress(t, d.tests),
      baselineExcluded: d.baseline_excluded,
    };
  }

  const history = {};
  if (prev) {
    for (const t of TARGETS) {
      const file = findResult(t, prev);
      sources.push(`results/${file}`);
      history[t] = summary(JSON.parse(fs.readFileSync(path.join(resultsDir, file), 'utf8')), file);
    }
  }

  const qa = first.environment.qemu_args;
  const qemuPublicArgs = [];
  for (let i = 0; i < qa.length; i += 1) {
    if (!PUBLIC_QEMU_FLAGS.has(qa[i])) continue;
    qemuPublicArgs.push(qa[i]);
    if (qa[i] !== '-enable-kvm') qemuPublicArgs.push(qa[i + 1]);
  }

  const csvName = `matrix_${date}.csv`;
  const csvBuf = fs.readFileSync(path.join(resultsDir, csvName));
  sources.push(`results/${csvName}`);
  const rows = parseCsv(csvBuf.toString('utf8'));

  const measured = {
    schema: 'ka-strictabi-measured/1',
    release: date,
    note: 'Generated by scripts/strictabi-import.mjs from Kernel Analysis (KA) official results. Do not edit by hand.',
    platform: first.platform,
    suite: { name: first.suite, id: first.suite_id, version: first.suite_version },
    spec: {
      kernel: first.environment.spec_kernel_version,
      status: first.environment.spec_status,
      manPages: first.environment.man_pages_version,
    },
    environment: {
      qemuVersion: first.environment.qemu_version,
      hostKernel: first.environment.host_kernel_version,
      qemuPublicArgs,
    },
    targets,
    history: prev ? { fileDate: prev, targets: history } : null,
    governance: {
      newerThanBaseline: first.newer_than_baseline.map((x) => ({ nr: x.nr, name: x.name, since: x.since, specRef: x.spec_ref })),
      baselineExcluded: first.baseline_excluded,
      notTested: first.not_tested_in_v1,
      unverified: first.unverified.length,
      specConflict: first.spec_conflict.length,
      specUnclear: first.spec_unclear.length,
    },
    matrix: { file: csvName, sha256: sha256(csvBuf), rows: rows.length },
    sources,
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
  if (!fs.existsSync(csvPath) || !fs.readFileSync(csvPath).equals(csvBuf)) problems.push(`${path.relative(root, csvPath)} is not byte-identical to ${csvName}`);
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`);
    process.exit(1);
  }
  console.log(`✓ measured.json and ${csvName} match ${path.relative(root, resultsDir) || resultsDir} (${measured.sources.length} source files)`);
} else {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(measuredPath, measuredText);
  fs.writeFileSync(csvPath, csvBuf);
  console.log(`Wrote ${path.relative(root, measuredPath)} and ${path.relative(root, csvPath)}`);
}
