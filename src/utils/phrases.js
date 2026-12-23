/* Chinese has no spaces, so a browser may break a line in the middle of a
   word. Each clause becomes an inline block: lines break between clauses
   first, and inside one only when it is wider than the column. */
export function phrases(text) {
  const parts = String(text).split(/(?<=[，。；：！？])/);
  if (parts.length < 2) return text;
  return parts.map((part) => `<span class="phrase">${part}</span>`).join('');
}
