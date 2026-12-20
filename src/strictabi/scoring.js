// What one more PASS is worth under the KA StrictABI scoring rule.
//
// A dimension's relative score is raw / baselineRaw × 100, so turning one
// counted test from fail to pass lifts the index by weight × 100 / (number of
// tests the Linux baseline passes in that dimension). Tests that are not
// stable, or are baseline-excluded, do not count.

export const CSV_KEY = { 'linux-baseline': 'baseline', 'spaceos-9': 'spaceos9', 'uinxed-kernel': 'uinxed' };

export function gainTable(matrix, baseline, excludedIds) {
  const per = {};
  for (const [d, x] of Object.entries(baseline.dimensions)) per[d] = x.passed ? (x.weight * 100) / x.passed : 0;
  const counted = (r) => r.abi_level === 'stable' && !excludedIds.has(r.id) && r.todo !== 'true';
  return (row, targetId) => {
    if (!row || !counted(row) || row[`${CSV_KEY[targetId]}_result`] === 'pass') return 0;
    return per[row.dimension] || 0;
  };
}

// Unrounded weighted index, as the scorer computes it before rounding.
export const weightedIndex = (t) => Object.values(t.dimensions).reduce((s, d) => s + d.score * d.weight, 0);
