// 八角形アリーナの幾何。
// 正方形の四隅をカットした八角形で、軸平行な4辺がゴール辺、斜め4辺が中立壁。

import type { Config, PlayerId, Vec2 } from './types';

export interface Edge {
  readonly a: Vec2;
  readonly b: Vec2;
  /** アリーナ内側を向く単位法線 */
  readonly normal: Vec2;
  /** a→b 方向の単位接線 */
  readonly tangent: Vec2;
  readonly length: number;
  /** ゴール辺なら守備側プレイヤー。中立壁なら null */
  readonly goalPlayer: PlayerId | null;
}

function makeEdge(a: Vec2, b: Vec2, goalPlayer: PlayerId | null): Edge {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const tangent = { x: dx / length, y: dy / length };
  // 頂点列は内側が左手に来る向きで並べるため、内向き法線は接線を -90 度回転
  const normal = { x: tangent.y, y: -tangent.x };
  return { a, b, normal, tangent, length, goalPlayer };
}

/**
 * 頂点は下辺左端から時計回り (画面座標)。
 * ゴール辺の割り当て: 下=0 (人間), 右=1, 上=2, 左=3
 */
export function buildOctagon(cfg: Config): readonly Edge[] {
  const lo = cfg.margin;
  const hi = cfg.arenaSize - cfg.margin;
  const c = cfg.cornerCut;
  return [
    makeEdge({ x: lo + c, y: hi }, { x: hi - c, y: hi }, 0), // 下ゴール
    makeEdge({ x: hi - c, y: hi }, { x: hi, y: hi - c }, null), // 右下壁
    makeEdge({ x: hi, y: hi - c }, { x: hi, y: lo + c }, 1), // 右ゴール
    makeEdge({ x: hi, y: lo + c }, { x: hi - c, y: lo }, null), // 右上壁
    makeEdge({ x: hi - c, y: lo }, { x: lo + c, y: lo }, 2), // 上ゴール
    makeEdge({ x: lo + c, y: lo }, { x: lo, y: lo + c }, null), // 左上壁
    makeEdge({ x: lo, y: lo + c }, { x: lo, y: hi - c }, 3), // 左ゴール
    makeEdge({ x: lo, y: hi - c }, { x: lo + c, y: hi }, null), // 左下壁
  ];
}

/** 辺の直線に対する符号付き距離 (正 = アリーナ内側) */
export function edgeSignedDistance(edge: Edge, p: Vec2): number {
  return (p.x - edge.a.x) * edge.normal.x + (p.y - edge.a.y) * edge.normal.y;
}

/** 辺上への射影位置 (始点からの距離 px) */
export function projectOntoEdge(edge: Edge, p: Vec2): number {
  return (p.x - edge.a.x) * edge.tangent.x + (p.y - edge.a.y) * edge.tangent.y;
}

/** 凸多角形の内外判定。inset を指定すると境界から inset px 内側で判定 */
export function pointInOctagon(edges: readonly Edge[], p: Vec2, inset = 0): boolean {
  for (const edge of edges) {
    if (edgeSignedDistance(edge, p) < inset) return false;
  }
  return true;
}

/** ゴール辺上の位置 (割合 0..1) を座標に変換 */
export function edgePoint(edge: Edge, frac: number): Vec2 {
  return {
    x: edge.a.x + (edge.b.x - edge.a.x) * frac,
    y: edge.a.y + (edge.b.y - edge.a.y) * frac,
  };
}

/** プレイヤー ID からゴール辺を引く */
export function goalEdgeOf(edges: readonly Edge[], playerId: PlayerId): Edge {
  const edge = edges.find((e) => e.goalPlayer === playerId);
  if (!edge) throw new Error(`no goal edge for player ${playerId}`);
  return edge;
}
