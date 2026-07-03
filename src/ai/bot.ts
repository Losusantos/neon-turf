// AI ボット: (state, playerId) -> PlayerInput の純粋関数。
// 自辺への到達時刻最短の脅威パックの交点を予測して守り、
// 反射の狙い先は現在の勢力1位の辺 (政治の疑似再現)。

import type { Edge } from '../core/octagon';
import { edgePoint, edgeSignedDistance, goalEdgeOf, projectOntoEdge } from '../core/octagon';
import { countTerritory } from '../core/paint';
import { effectiveHalfWidth } from '../core/physics';
import type { Config, GameState, PlayerId, PlayerInput } from '../core/types';

export interface BotOptions {
  /** 何秒先に到達する脅威まで反応するか (小さいほど鈍い) */
  readonly reactionHorizon: number;
  /** 位置取り誤差の振幅 (辺割合) */
  readonly errorAmp: number;
  /** 狙い反射オフセット t の上限 (端ギリギリ当ては狙わない) */
  readonly aimClamp: number;
}

export const DEFAULT_BOT: BotOptions = {
  reactionHorizon: 3.2,
  errorAmp: 0.045,
  aimClamp: 0.85,
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

interface Threat {
  readonly s: number;
  readonly eta: number;
}

/** 自辺に最も早く到達するパックの交点予測 (壁反射は無視した線形外挿) */
function nearestThreat(
  state: GameState,
  myEdge: Edge,
  opts: BotOptions,
): Threat | null {
  let best: Threat | null = null;
  for (const puck of state.pucks) {
    const approach = -(puck.vel.x * myEdge.normal.x + puck.vel.y * myEdge.normal.y);
    if (approach <= 1e-3) continue;
    const eta = edgeSignedDistance(myEdge, puck.pos) / approach;
    if (eta > opts.reactionHorizon) continue;
    const cross = {
      x: puck.pos.x + puck.vel.x * eta,
      y: puck.pos.y + puck.vel.y * eta,
    };
    const s = projectOntoEdge(myEdge, cross) / myEdge.length;
    if (s < -0.2 || s > 1.2) continue;
    if (!best || eta < best.eta) best = { s: clamp(s, 0, 1), eta };
  }
  return best;
}

/** 自分以外で塗り面積1位のプレイヤー。全員 0 なら対面 */
function territoryLeader(state: GameState, self: PlayerId): PlayerId {
  const { counts } = countTerritory(state.cells);
  let leader: PlayerId = ((self + 2) % 4) as PlayerId;
  let max = 0;
  for (const id of [0, 1, 2, 3] as const) {
    if (id === self) continue;
    if (counts[id] > max) {
      max = counts[id];
      leader = id;
    }
  }
  return leader;
}

/** 予測着弾点から狙い先辺の中点へ飛ばすための当て位置オフセット t */
function aimOffset(
  edges: readonly Edge[],
  myEdge: Edge,
  hitS: number,
  target: PlayerId,
  cfg: Config,
  opts: BotOptions,
): number {
  const from = edgePoint(myEdge, hitS);
  const to = edgePoint(goalEdgeOf(edges, target), 0.5);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return 0;
  const cos = (dx * myEdge.normal.x + dy * myEdge.normal.y) / len;
  const sin = (dx * myEdge.tangent.x + dy * myEdge.tangent.y) / len;
  const angle = Math.atan2(sin, cos);
  return clamp(angle / cfg.aimMaxAngle, -opts.aimClamp, opts.aimClamp);
}

export function botInput(
  state: GameState,
  edges: readonly Edge[],
  playerId: PlayerId,
  cfg: Config,
  opts: BotOptions = DEFAULT_BOT,
): PlayerInput {
  const myEdge = goalEdgeOf(edges, playerId);
  const threat = nearestThreat(state, myEdge, opts);
  if (!threat) return { target: 0.5 };

  const leader = territoryLeader(state, playerId);
  const t = aimOffset(edges, myEdge, threat.s, leader, cfg, opts);
  const halfW = effectiveHalfWidth(state.paddles[playerId], cfg);
  // 当て位置が t になるようパドル中心をずらし、決定論的な揺らぎで精度を落とす
  const error = Math.sin(state.time * 1.7 + playerId * 2.399) * opts.errorAmp;
  return { target: clamp(threat.s - t * halfW + error, 0, 1) };
}
