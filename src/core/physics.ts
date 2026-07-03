// パックの移動と衝突。壁反射・パドルでの狙い反射・ゴール判定。

import type { Edge } from './octagon';
import { edgeSignedDistance, projectOntoEdge } from './octagon';
import type { Config, GameEvent, Paddle, Puck, Vec2 } from './types';

export interface StepResult {
  /** null はゴール着弾で消滅 */
  readonly puck: Puck | null;
  readonly events: readonly GameEvent[];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** 被弾縮小を加味した実効半幅 (辺割合) */
export function effectiveHalfWidth(paddle: Paddle, cfg: Config): number {
  return paddle.halfWidth * (paddle.shrinkTimer > 0 ? cfg.shrinkFactor : 1);
}

/**
 * 狙い反射: 当て位置オフセット t∈[-1,1] を法線±maxAngle の射出方向へ写像する。
 * dir = normal*cos(t*θ) + tangent*sin(t*θ) — 接線正方向に当てると接線正方向へ飛ぶ
 */
export function aimedReflection(edge: Edge, t: number, speed: number, maxAngle: number): Vec2 {
  const angle = clamp(t, -1, 1) * maxAngle;
  return {
    x: (edge.normal.x * Math.cos(angle) + edge.tangent.x * Math.sin(angle)) * speed,
    y: (edge.normal.y * Math.cos(angle) + edge.tangent.y * Math.sin(angle)) * speed,
  };
}

/** 鏡面反射 v' = v - 2(v·n)n */
export function mirrorReflection(vel: Vec2, normal: Vec2): Vec2 {
  const dot = vel.x * normal.x + vel.y * normal.y;
  return { x: vel.x - 2 * dot * normal.x, y: vel.y - 2 * dot * normal.y };
}

/**
 * パックを 1 tick 進める。
 * 最も深く侵入した辺 1 つにのみ応答する (1 tick の侵入量はパック半径より小さい前提)。
 * phaseSpeed は現フェーズの基準速度で、パドルヒット時に速度をここへ正規化した上で
 * 強打ボーナスを乗せる (速度の無限成長を防ぐ)。
 */
export function stepPuck(
  puck: Puck,
  edges: readonly Edge[],
  paddles: readonly Paddle[],
  phaseSpeed: number,
  dt: number,
  cfg: Config,
): StepResult {
  const pos = { x: puck.pos.x + puck.vel.x * dt, y: puck.pos.y + puck.vel.y * dt };
  const powerTimer = Math.max(0, puck.powerTimer - dt);

  let hit: Edge | null = null;
  let deepest = cfg.puckRadius;
  for (const edge of edges) {
    const dist = edgeSignedDistance(edge, pos);
    const approach = puck.vel.x * edge.normal.x + puck.vel.y * edge.normal.y;
    if (dist < deepest && approach < 0) {
      deepest = dist;
      hit = edge;
    }
  }
  if (!hit) {
    return { puck: { ...puck, pos, powerTimer }, events: [] };
  }

  // 境界の内側へ押し戻す
  const push = cfg.puckRadius - deepest;
  const contact = { x: pos.x + hit.normal.x * push, y: pos.y + hit.normal.y * push };
  const s = projectOntoEdge(hit, contact) / hit.length;

  // 頂点付近で射影が辺の範囲外になった場合は壁として扱う
  if (hit.goalPlayer !== null && s >= 0 && s <= 1) {
    const paddle = paddles[hit.goalPlayer];
    const halfW = effectiveHalfWidth(paddle, cfg);
    const offset = (s - paddle.pos) / halfW;

    if (Math.abs(offset) <= 1) {
      // 強打: 端当てほど速く、太塗り時間が長い (リスクは鋭角反射の制御難)
      const strength = Math.min(Math.abs(offset), 1);
      const speed = phaseSpeed * (1 + cfg.strongHitSpeedBonus * strength);
      const vel = aimedReflection(hit, offset, speed, cfg.aimMaxAngle);
      return {
        puck: {
          ...puck,
          pos: contact,
          vel,
          ownerId: hit.goalPlayer,
          powerTimer: strength * cfg.powerPaintDuration,
        },
        events: [{ type: 'paddleHit', pos: contact, playerId: hit.goalPlayer, strength }],
      };
    }
    return {
      puck: null,
      events: [
        { type: 'goal', pos: contact, attackerId: puck.ownerId, victimId: hit.goalPlayer },
      ],
    };
  }

  const vel = mirrorReflection(puck.vel, hit.normal);
  return {
    puck: { ...puck, pos: contact, vel, powerTimer },
    events: [{ type: 'wallHit', pos: contact }],
  };
}
