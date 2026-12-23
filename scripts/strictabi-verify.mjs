#!/usr/bin/env node
// Self-check for the KA StrictABI kernel pages.
//
//   node scripts/strictabi-verify.mjs                 # data-file consistency only
//   node scripts/strictabi-verify.mjs --src ../UxABI  # also re-import and diff against raw results
//
// Checks that every number the editorial file repeats matches measured.json
// and the 64-item matrix, that all timestamps carry +08:00, that the v0.2
// projection is flagged as such, and that the retired "UxABI" name is absent.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/strictabi/csv.js';
import { gainTable, weightedIndex } from '../src/strictabi/scoring.js';
import { BENCHMARK } from '../src/data/benchmarks.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'public', 'data', 'strictabi');
const args = process.argv.slice(2);
const srcIdx = args.indexOf('--src');
const src = srcIdx >= 0 ? args[srcIdx + 1] : null;

const problems = [];
const ok = [];
const check = (cond, msg) => (cond ? ok.push(msg) : problems.push(msg));
const eq = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;

const versions = JSON.parse(fs.readFileSync(path.join(dataDir, 'versions.json'), 'utf8'));
check(versions.timezone === 'Asia/Shanghai', 'versions.json timezone is Asia/Shanghai');
check(versions.releases.some((r) => r.id === versions.default), `default release ${versions.default} is listed`);

for (const rel of versions.releases) {
  const M = JSON.parse(fs.readFileSync(path.join(dataDir, rel.measured), 'utf8'));
  const E = JSON.parse(fs.readFileSync(path.join(dataDir, rel.editorial), 'utf8'));
  const csvPath = path.join(dataDir, path.dirname(rel.measured), M.matrix.file);
  const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
  const tag = `[${rel.id}]`;

  check(M.release === rel.id && E.release === rel.id, `${tag} release ids agree`);
  check(rel.updatedAt === E.updatedAt, `${tag} versions.json updatedAt equals editorial updatedAt`);
  check(rows.length === M.matrix.rows && rows.length === 64, `${tag} matrix has ${rows.length} rows`);
  check(M.suite.id === rel.suite, `${tag} suite id ${M.suite.id}`);

  // Timestamps: every ISO time in the editorial file must be +08:00.
  const times = JSON.stringify(E).match(/\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?[^"]*/g) || [];
  check(times.length > 0 && times.every((t) => t.endsWith('+08:00')), `${tag} all ${times.length} editorial timestamps are +08:00`);
  check(!/UxABI/.test(JSON.stringify(E) + JSON.stringify(M)), `${tag} no retired "UxABI" name in data`);

  // Matrix ↔ measured: pass/fail/unsupported counts per target and dimension.
  const key = { 'linux-baseline': 'baseline', 'spaceos-9': 'spaceos9', 'uinxed-kernel': 'uinxed' };
  const excluded = new Set(M.governance.baselineExcluded.map((x) => x.id));
  for (const [id, t] of Object.entries(M.targets)) {
    for (const [dim, d] of Object.entries(t.dimensions)) {
      const main = rows.filter((r) => r.dimension === dim && r.abi_level === 'stable' && !excluded.has(r.id));
      const res = main.map((r) => r[`${key[id]}_result`]);
      const pass = res.filter((x) => x === 'pass').length;
      const fail = res.filter((x) => x === 'fail').length;
      const uns = res.filter((x) => x === 'unsupported').length;
      check(main.length === d.total && pass === d.passed && fail === d.failed && uns === d.unsupported, `${tag} ${id} ${dim}: CSV ${pass}/${fail}/${uns} of ${main.length} == measured ${d.passed}/${d.failed}/${d.unsupported} of ${d.total}`);
      check(eq((d.passed / d.total) * 100, d.rawScore) || Math.abs((d.passed / d.total) * 100 - d.rawScore) < 0.006, `${tag} ${id} ${dim} raw score ${d.rawScore}`);
    }
    const idx = Object.values(t.dimensions).reduce((s, d) => s + d.score * d.weight, 0);
    check(Math.abs(idx - t.index) < 0.006, `${tag} ${id} index ${t.index} == Σ score×weight (${idx.toFixed(3)})`);
  }

  // Editorial evolution points that claim to be current/history must match measured.
  const releaseData = (id) => (id ? JSON.parse(fs.readFileSync(path.join(dataDir, versions.releases.find((r) => r.id === id).measured), 'utf8')) : M);
  for (const p of E.evolution) {
    const PM = releaseData(p.release);
    if (p.source === 'current') {
      const t = PM.targets[p.target];
      check(eq(t.index, p.index) && eq(t.rawIndex, p.rawIndex) && t.commit === p.commit && t.highestGate === p.gate, `${tag} evolution ${p.target} ${p.commit} current == measured${p.release ? ` (${p.release})` : ''}`);
    } else if (p.source === 'history') {
      const t = PM.history.targets[p.target];
      check(eq(t.index, p.index) && eq(t.rawIndex, p.rawIndex) && t.commit === p.commit && t.highestGate === p.gate, `${tag} evolution ${p.target} ${p.commit} history == measured${p.release ? ` (${p.release})` : ''}`);
    } else {
      check(p.source === 'report' && /FULL_REPORT_zh/.test(p.note), `${tag} evolution ${p.commit} is flagged as report-sourced`);
    }
  }

  // A projected next-suite score (v0.1 release only): flagged, uname-only delta.
  if (E.v02) {
    check(E.v02.status === 'projected' && /\*/.test(E.v02.badge) && /尚未重跑/.test(E.v02.footnote), `${tag} v0.2 is labelled as a projection`);
    for (const [id, v] of Object.entries(E.v02.targets)) {
      const a = M.targets[id].dimensions.A;
      const flips = E.v02.matrixFlip.filter((t) => rows.find((r) => r.id === t)[`${key[id]}_result`] !== 'pass').length;
      check(v.A.passed === a.passed + flips && v.A.total === a.total, `${tag} v0.2 ${id} A ${v.A.passed}/${v.A.total} = v0.1 ${a.passed} + ${flips} uname flips`);
      const projected = weightedIndex(M.targets[id]) + (v.A.score - a.score) * a.weight;
      check(Math.abs(projected - v.index) < 0.006, `${tag} v0.2 ${id} index ${v.index} == v0.1 index + ΔA×0.45 (${projected.toFixed(3)})`);
    }
  } else {
    check(!JSON.stringify(E).includes('换算值'), `${tag} official release carries no projected values`);
  }

  // Fix lists: quoted gains must close the gap on the projected basis;
  // computed gains must cover every counted failure and close the gap to 100.
  const gainOf = gainTable(rows, M.targets['linux-baseline'], excluded);
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  for (const [id, f] of Object.entries(E.fixes)) {
    const t = M.targets[id];
    if (f.computeGains) {
      const tests = new Set(f.items.flatMap((x) => x.tests));
      const failing = rows.filter((r) => gainOf(r, id) > 0).map((r) => r.id);
      const missing = failing.filter((x) => !tests.has(x));
      check(!missing.length, `${tag} ${id} fix list covers all ${failing.length} counted failures${missing.length ? ` (missing ${missing.join(', ')})` : ''}`);
      const extra = [...tests].filter((x) => byId[x]?.[`${key[id]}_result`] === 'pass');
      check(!extra.length, `${tag} ${id} fix list names no passing test${extra.length ? ` (${extra.join(', ')})` : ''}`);
      const total = [...tests].reduce((s, x) => s + gainOf(byId[x], id), 0);
      check(Math.abs(weightedIndex(t) + total - 100) < 0.006, `${tag} ${id} computed gains ${total.toFixed(2)} lift ${t.index} to 100.00`);
    } else if (f.items.length && f.items.every((x) => x.gain != null) && E.v02) {
      const total = f.items.reduce((s, x) => s + x.gain, 0);
      check(Math.abs(E.v02.targets[id].index + total - 100) < 0.006, `${tag} ${id} fixes ${total.toFixed(2)} lift ${E.v02.targets[id].index}* to 100.00`);
    } else if (!f.items.length) {
      check(rows.every((r) => gainOf(r, id) === 0) && eq(t.index, 100), `${tag} ${id} has no counted failures, matching its empty fix list`);
    }
  }

  for (const [id, t] of Object.entries(M.targets)) {
    // lmbench is either measured (> 0) or explicitly not measured (null), never 0.
    const lm = t.performance.lmbenchSyscallUs;
    check(lm === null || lm > 0, `${tag} ${id} lmbench ${lm === null ? 'not measured (null)' : `${lm} µs`}`);
    // Five reboot cycles, or a failed reboot test that stops early.
    const rebootRow = byId.e_reboot_cycles[`${key[id]}_result`];
    check(t.reboot.length === 5 || (rebootRow === 'fail' && t.reboot.some((r) => !r.ok)), `${tag} ${id} reboot log has ${t.reboot.length} cycle(s), test ${rebootRow}`);
    check(['cpu', 'vm', 'hdd', 'switch'].every((s) => t.stress[s].metrics.length > 0), `${tag} ${id} stress-ng metrics present`);
    // Editorial commit labels match the measured commit.
    check(!E.targets[id].commitLabel || E.targets[id].commitLabel === t.commit, `${tag} ${id} commit label ${E.targets[id].commitLabel} == ${t.commit}`);
  }

  if (src) {
    const r = spawnSync(process.execPath, [path.join(root, 'scripts', 'strictabi-import.mjs'), '--src', src, ...M.importArgs, '--check'], { encoding: 'utf8' });
    check(r.status === 0, `${tag} measured.json and CSV byte-identical to ${src} (${(r.stdout || r.stderr).trim()})`);
  }
}

// The homepage article quotes the default release; keep the two in step.
{
  const rel = versions.releases.find((r) => r.id === versions.default);
  const M = JSON.parse(fs.readFileSync(path.join(dataDir, rel.measured), 'utf8'));
  check(BENCHMARK.release === versions.default && BENCHMARK.suite === M.suite.id && BENCHMARK.tests === M.matrix.rows, `homepage benchmark names ${BENCHMARK.release} (${BENCHMARK.suite}, ${BENCHMARK.tests} tests)`);
  const [y, m, d] = rel.updatedAt.slice(0, 10).split('-').map(Number);
  check(BENCHMARK.date === `${y} 年 ${m} 月 ${d} 日`, `homepage benchmark date ${BENCHMARK.date}`);
  for (const t of BENCHMARK.targets) {
    const measured = M.targets[t.id];
    check(eq(measured.index, t.index), `homepage ${t.id} index ${t.index} == ${measured.index}`);
    for (const dim of BENCHMARK.dims) {
      const want = measured.dimensions[dim.id];
      check(eq(want.score, t.dims[dim.id]) && Math.round(want.weight * 100) === dim.weight, `homepage ${t.id} ${dim.id} ${t.dims[dim.id]} (weight ${dim.weight}) == ${want.score}`);
    }
  }
}

for (const m of ok) console.log(`✓ ${m}`);
for (const m of problems) console.error(`✗ ${m}`);
console.log(`\n${ok.length} passed, ${problems.length} failed`);
process.exit(problems.length ? 1 : 0);
