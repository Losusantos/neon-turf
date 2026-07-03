import { describe, expect, it } from 'vitest';
import { buildOctagon } from '../src/core/octagon';
import { nextSpawnAim, phaseFor, updateSpawner } from '../src/core/spawner';
import { DEFAULT_CONFIG as cfg } from '../src/core/types';

const edges = buildOctagon(cfg);
const DT = 1 / 60;

/** -π..π に正規化した角度差 */
function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

describe('phaseFor', () => {
  it('30秒/60秒でフェーズが上がる', () => {
    expect(phaseFor(0, cfg)).toBe(0);
    expect(phaseFor(29.9, cfg)).toBe(0);
    expect(phaseFor(30, cfg)).toBe(1);
    expect(phaseFor(59.9, cfg)).toBe(1);
    expect(phaseFor(60, cfg)).toBe(2);
    expect(phaseFor(90, cfg)).toBe(2);
  });
});

describe('nextSpawnAim', () => {
  // ゴール辺中点への方向: 下=+90度, 右=0度, 上=-90度, 左=180度
  const baseAngles = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];

  it('カーソル順に4辺をローテーションし、ゆらぎは spawnJitter 以内', () => {
    let rngState = 12345;
    for (let cursor = 0; cursor < 8; cursor++) {
      const aim = nextSpawnAim(edges, cursor, rngState, cfg);
      const base = baseAngles[cursor % 4];
      expect(Math.abs(angleDiff(aim.angle, base))).toBeLessThanOrEqual(cfg.spawnJitter + 1e-9);
      expect(aim.cursor).toBe(cursor + 1);
      rngState = aim.rngState;
    }
  });

  it('同じシードなら同じ方向 (決定論)', () => {
    const a = nextSpawnAim(edges, 0, 999, cfg);
    const b = nextSpawnAim(edges, 0, 999, cfg);
    expect(a).toEqual(b);
  });
});

describe('updateSpawner', () => {
  it('タイマーが残っていれば射出しない', () => {
    const r = updateSpawner(1, 0, 0, 0, 1, 0, 12345, DT, edges, cfg);
    expect(r.puck).toBeNull();
    expect(r.spawnTimer).toBeCloseTo(1 - DT);
  });

  it('タイマー 0 で予告した方向へ射出し、次の狙いを決める', () => {
    // nextSpawnAngle = 0 (右方向) を予告済みとする
    const r = updateSpawner(DT / 2, 0, 1, 0, 7, 0, 12345, DT, edges, cfg);
    expect(r.puck).not.toBeNull();
    expect(r.puck!.id).toBe(7);
    expect(r.puck!.pos).toEqual({ x: 360, y: 360 });
    expect(r.puck!.ownerId).toBeNull();
    expect(r.puck!.powerTimer).toBe(0);
    expect(r.puck!.vel.x).toBeCloseTo(cfg.puckBaseSpeed);
    expect(r.puck!.vel.y).toBeCloseTo(0);
    expect(r.spawnTimer).toBe(cfg.spawnInterval);
    expect(r.spawnEdgeCursor).toBe(2); // 渡したカーソル 1 の次
    expect(r.rngState).not.toBe(12345);
  });

  it('上限到達中はタイマーが spawnTelegraph に留まる (空きが出ても予告を挟む)', () => {
    const r = updateSpawner(5, 0, 0, cfg.maxPucksByPhase[0], 1, 0, 12345, 4.5, edges, cfg);
    expect(r.puck).toBeNull();
    expect(r.spawnTimer).toBe(cfg.spawnTelegraph);
    expect(r.rngState).toBe(12345);
  });

  it('フェーズ 2 は速度 1.5625 倍・上限 5 で射出できる', () => {
    const r = updateSpawner(0, Math.PI / 2, 0, 4, 1, 2, 12345, DT, edges, cfg);
    expect(r.puck).not.toBeNull();
    expect(Math.hypot(r.puck!.vel.x, r.puck!.vel.y)).toBeCloseTo(cfg.puckBaseSpeed * 1.5625);
  });
});
