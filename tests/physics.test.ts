import { describe, expect, it } from 'vitest';
import { buildOctagon, goalEdgeOf } from '../src/core/octagon';
import { aimedReflection, mirrorReflection, stepPuck } from '../src/core/physics';
import type { Paddle, Puck } from '../src/core/types';
import { DEFAULT_CONFIG as cfg } from '../src/core/types';

const edges = buildOctagon(cfg);
const DT = 1 / 60;

function makePaddles(pos = 0.5): Paddle[] {
  return ([0, 1, 2, 3] as const).map((playerId) => ({
    playerId,
    pos,
    halfWidth: cfg.paddleHalfWidth,
    shrinkTimer: 0,
  }));
}

function makePuck(overrides: Partial<Puck>): Puck {
  return {
    id: 1,
    pos: { x: 360, y: 360 },
    vel: { x: 0, y: 0 },
    ownerId: null,
    powerTimer: 0,
    ...overrides,
  };
}

const BASE = cfg.puckBaseSpeed;

describe('mirrorReflection', () => {
  it('下壁 (法線上向き) で y 成分だけ反転する', () => {
    const v = mirrorReflection({ x: 100, y: 100 }, { x: 0, y: -1 });
    expect(v.x).toBeCloseTo(100);
    expect(v.y).toBeCloseTo(-100);
  });
});

describe('aimedReflection', () => {
  const bottom = goalEdgeOf(edges, 0);

  it('t=0 は法線方向 (真上) へ飛ぶ', () => {
    const v = aimedReflection(bottom, 0, 100, cfg.aimMaxAngle);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(-100);
  });

  it('t=1 は法線から接線側へ 60 度傾く', () => {
    const v = aimedReflection(bottom, 1, 100, cfg.aimMaxAngle);
    expect(v.x).toBeCloseTo(100 * Math.sin(Math.PI / 3));
    expect(v.y).toBeCloseTo(-100 * Math.cos(Math.PI / 3));
  });

  it('t は [-1,1] にクランプされ、速さは保存される', () => {
    const v = aimedReflection(bottom, 5, 100, cfg.aimMaxAngle);
    const v1 = aimedReflection(bottom, 1, 100, cfg.aimMaxAngle);
    expect(v).toEqual(v1);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(100);
  });
});

describe('stepPuck', () => {
  it('衝突がなければ等速直線運動', () => {
    const puck = makePuck({ vel: { x: 60, y: -60 } });
    const r = stepPuck(puck, edges, makePaddles(), BASE, DT, cfg);
    expect(r.puck?.pos.x).toBeCloseTo(361);
    expect(r.puck?.pos.y).toBeCloseTo(359);
    expect(r.events).toHaveLength(0);
  });

  it('斜め壁で鏡面反射し wallHit イベントを出す', () => {
    // 右下の斜め壁に向かって進める
    const puck = makePuck({ pos: { x: 578, y: 578 }, vel: { x: 200, y: 200 } });
    const r = stepPuck(puck, edges, makePaddles(), BASE, DT, cfg);
    expect(r.puck).not.toBeNull();
    expect(r.events[0]?.type).toBe('wallHit');
    // 反射後は中心方向へ戻る
    expect(r.puck!.vel.x).toBeLessThan(0);
    expect(r.puck!.vel.y).toBeLessThan(0);
  });

  it('パドル中央に当たると法線方向へ基準速度で反射し所有者が変わる', () => {
    const puck = makePuck({ pos: { x: 360, y: 674 }, vel: { x: 0, y: 120 }, ownerId: 2 });
    const r = stepPuck(puck, edges, makePaddles(0.5), BASE, DT, cfg);
    expect(r.events[0]).toMatchObject({ type: 'paddleHit', playerId: 0, strength: 0 });
    expect(r.puck?.ownerId).toBe(0);
    expect(r.puck?.vel.y).toBeLessThan(0);
    // 速度はフェーズ基準速度へ正規化される (中央当ては強打ボーナスなし)
    expect(Math.hypot(r.puck!.vel.x, r.puck!.vel.y)).toBeCloseTo(BASE);
    expect(r.puck!.powerTimer).toBe(0);
  });

  it('パドル端寄りに当たると接線方向成分が付く', () => {
    // パドル中心 0.5、辺長 260 なので s=0.6 (x=386) は右端寄り
    const puck = makePuck({ pos: { x: 386, y: 674 }, vel: { x: 0, y: 120 } });
    const r = stepPuck(puck, edges, makePaddles(0.5), BASE, DT, cfg);
    expect(r.events[0]?.type).toBe('paddleHit');
    expect(r.puck!.vel.x).toBeGreaterThan(0);
  });

  it('強打 (端当て) は速度ボーナスと太塗り時間を得る', () => {
    // s=0.58 (x=380.8) → offset = 0.08/0.16 = 0.5
    const puck = makePuck({ pos: { x: 380.8, y: 674 }, vel: { x: 0, y: 120 } });
    const r = stepPuck(puck, edges, makePaddles(0.5), BASE, DT, cfg);
    const strength = 0.5;
    expect(r.events[0]?.type).toBe('paddleHit');
    const ev = r.events[0] as Extract<(typeof r.events)[number], { type: 'paddleHit' }>;
    expect(ev.strength).toBeCloseTo(strength);
    expect(Math.hypot(r.puck!.vel.x, r.puck!.vel.y)).toBeCloseTo(
      BASE * (1 + cfg.strongHitSpeedBonus * strength),
    );
    expect(r.puck!.powerTimer).toBeCloseTo(strength * cfg.powerPaintDuration);
  });

  it('powerTimer は飛行中に減衰する', () => {
    const puck = makePuck({ vel: { x: 60, y: 0 }, powerTimer: 1 });
    const r = stepPuck(puck, edges, makePaddles(), BASE, DT, cfg);
    expect(r.puck!.powerTimer).toBeCloseTo(1 - DT);
  });

  it('パドル範囲外はゴールとなりパックが消える', () => {
    const puck = makePuck({ pos: { x: 260, y: 674 }, vel: { x: 0, y: 120 }, ownerId: 1 });
    const r = stepPuck(puck, edges, makePaddles(0.5), BASE, DT, cfg);
    expect(r.puck).toBeNull();
    expect(r.events[0]).toMatchObject({ type: 'goal', attackerId: 1, victimId: 0 });
  });

  it('縮小中のパドルは実効幅が狭まりゴールを許す', () => {
    // s=0.64 (x=396.4) は通常幅 (±0.16) なら届くが、30% 縮小 (±0.112) では届かない
    const paddles = makePaddles(0.5).map((p) =>
      p.playerId === 0 ? { ...p, shrinkTimer: 1 } : p,
    );
    const puck = makePuck({ pos: { x: 396.4, y: 674 }, vel: { x: 0, y: 120 }, ownerId: 1 });
    const r = stepPuck(puck, edges, paddles, BASE, DT, cfg);
    expect(r.puck).toBeNull();
    expect(r.events[0]?.type).toBe('goal');
  });
});
