// mulberry32 ベースのシード付き PRNG。
// 状態を引数と戻り値で受け渡す純粋実装 (決定論的リプレイのため)。

export interface RngResult {
  readonly value: number;
  readonly state: number;
}

/** [0, 1) の一様乱数を返す */
export function rngNext(state: number): RngResult {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, state: s };
}

/** [min, max) の一様乱数を返す */
export function rngRange(state: number, min: number, max: number): RngResult {
  const r = rngNext(state);
  return { value: min + r.value * (max - min), state: r.state };
}
