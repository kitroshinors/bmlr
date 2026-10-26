export function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function countBy(entries, key) {
  const counts = {};
  for (const entry of entries) {
    const value = entry[key];
    if (value === null || value === undefined) continue;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return Object.fromEntries(Object.keys(counts).sort(compareStrings).map((k) => [k, counts[k]]));
}

/** Count distinct non-null values for a key. */
export function distinctCount(entries, key) {
  return Object.keys(countBy(entries, key)).length;
}
