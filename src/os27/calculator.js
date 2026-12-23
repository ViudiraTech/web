/** Arithmetic for Spotlight and Calculator, without eval. */
export function calculate(source) {
  const text = source.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s/g, '');
  if (!/^[\d.+\-*/()%]+$/.test(text) || !/\d/.test(text)) return null;
  let i = 0;
  const factor = () => {
    if (text[i] === '-') { i += 1; return -factor(); }
    if (text[i] === '+') { i += 1; return factor(); }
    let value;
    if (text[i] === '(') { i += 1; value = sum(); if (text[i] !== ')') return NaN; i += 1; } else {
      const match = /^\d*\.?\d+|^\d+\.?/.exec(text.slice(i));
      if (!match) return NaN;
      i += match[0].length; value = Number(match[0]);
    }
    while (text[i] === '%') { i += 1; value /= 100; }
    return value;
  };
  const product = () => { let v = factor(); while (text[i] === '*' || text[i] === '/') { const op = text[i]; i += 1; const n = factor(); v = op === '*' ? v * n : v / n; } return v; };
  function sum() { let v = product(); while (text[i] === '+' || text[i] === '-') { const op = text[i]; i += 1; const n = product(); v = op === '+' ? v + n : v - n; } return v; }
  const value = sum();
  return i === text.length && Number.isFinite(value) ? Number(value.toPrecision(12)) : null;
}

/** Four-function calculator with the usual chaining and repeat-equals rules. */
export function createCalculator(show) {
  let entry = '0';
  let stored = null;
  let op = null;
  let fresh = true;
  let repeat = null;
  const run = (a, o, b) => calculate(`(${a})${o}(${b})`);
  const text = (n) => (n === null ? '错误' : String(n).replace('-', '−').replace(/^(−?\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, ',')));
  show('0');
  return (key) => {
    if (/^\d$/.test(key)) { entry = fresh || entry === '0' ? key : (entry + key).slice(0, 12); fresh = false; } else if (key === '.') { if (fresh) { entry = '0.'; fresh = false; } else if (!entry.includes('.')) entry += '.'; } else if (key === 'AC') { entry = '0'; stored = null; op = null; repeat = null; fresh = true; } else if (key === '±') entry = String(-Number(entry));
    else if (key === '%') entry = String(Number(entry) / 100);
    else if (key === '=') {
      const [o, b] = op ? [op, entry] : repeat || [];
      if (o) { entry = String(run(op ? stored : entry, o, b) ?? 'x'); repeat = [o, b]; op = null; fresh = true; }
    } else {
      if (op && !fresh) entry = String(run(stored, op, entry) ?? 'x');
      stored = entry; op = key; fresh = true; repeat = null;
    }
    if (entry === 'x') { show('错误'); entry = '0'; stored = null; op = null; fresh = true; return; }
    show(entry.endsWith('.') ? `${text(entry.slice(0, -1))}.` : text(entry));
  };
}
