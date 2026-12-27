/** Đưa mục `key` tới chỗ của mục `to`. */
export function moveTo<T>(list: T[], keyOf: (x: T) => string, key: string, to: string): T[] {
  const from = list.findIndex(x => keyOf(x) === key), at = list.findIndex(x => keyOf(x) === to);
  if (from < 0 || at < 0 || from === at) return list;
  const out = [...list];
  out.splice(at, 0, ...out.splice(from, 1));
  return out;
}
