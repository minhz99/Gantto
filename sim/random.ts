/** Dãy số ngẫu nhiên lặp lại được theo `seed`. */
export function seeded(seed: number) {
  let x = seed & 0x7fffffff;
  const rnd = (n: number) => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 8) % n; };
  const one = <T>(list: readonly T[]): T => list[rnd(list.length)];
  return { rnd, one, some: <T>(list: readonly T[], most: number): T[] => { const n = 1 + rnd(most), from = rnd(list.length); return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[(from + i) % list.length]); } };
}
