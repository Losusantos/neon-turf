import { describe, expect, it } from 'vitest';
import { createInitialState, tick } from '../src/core/game';
import { buildOctagon } from '../src/core/octagon';
import { countTerritory } from '../src/core/paint';
import type { GameState, PlayerInput } from '../src/core/types';
import { DEFAULT_CONFIG as cfg } from '../src/core/types';

const edges = buildOctagon(cfg);
const DT = 1 / 60;
const idleInputs: PlayerInput[] = [{ target: 0.5 }, { target: 0.5 }, { target: 0.5 }, { target: 0.5 }];

function runTicks(state: GameState, n: number): GameState {
  let s = state;
  for (let i = 0; i < n; i++) {
    s = tick(s, idleInputs, DT, edges, cfg);
  }
  return s;
}

describe('createInitialState', () => {
  it('パドル4枚が中央、パック0、フェーズ0で始まる', () => {
    const s = createInitialState(cfg, 42);
    expect(s.paddles).toHaveLength(4);
    expect(s.paddles.every((p) => p.pos === 0.5)).toBe(true);
    expect(s.pucks).toHaveLength(0);
    expect(s.phase).toBe(0);
    expect(s.status).toBe('playing');
    expect(s.scores).toEqual([0, 0, 0, 0]);
  });
});

describe('tick', () => {
  it('初回射出遅延の後にパックが出て spawn イベントが立つ', () => {
    let s = createInitialState(cfg, 42);
    const ticksToSpawn = Math.ceil(cfg.firstSpawnDelay / DT);
    s = runTicks(s, ticksToSpawn - 1);
    expect(s.pucks).toHaveLength(0);
    s = tick(s, idleInputs, DT, edges, cfg);
    expect(s.pucks).toHaveLength(1);
    expect(s.events.some((e) => e.type === 'spawn')).toBe(true);
  });

  it('パドルは目標に向かって速度制限つきで動く', () => {
    let s = createInitialState(cfg, 42);
    const inputs: PlayerInput[] = [{ target: 1 }, { target: 0.5 }, { target: 0.5 }, { target: 0.5 }];
    s = tick(s, inputs, DT, edges, cfg);
    expect(s.paddles[0].pos).toBeCloseTo(0.5 + cfg.paddleSpeed * DT);
    // 目標はパドル半幅でクランプされる
    s = tick(s, inputs, 10, edges, cfg);
    expect(s.paddles[0].pos).toBeCloseTo(1 - cfg.paddleHalfWidth);
  });

  it('30秒経過でフェーズ1になり既存パックが加速する', () => {
    // フェーズ境界直前の状態を直接組み立てる (自然に走らせるとパック数が不定のため)
    const base = createInitialState(cfg, 42);
    const puck = { id: 1, pos: { x: 360, y: 360 }, vel: { x: 240, y: 0 }, ownerId: null, powerTimer: 0 };
    const s = tick(
      { ...base, time: 30 - DT / 2, spawnTimer: 1, pucks: [puck] },
      idleInputs,
      DT,
      edges,
      cfg,
    );
    expect(s.phase).toBe(1);
    expect(s.events.some((e) => e.type === 'phaseUp')).toBe(true);
    expect(Math.hypot(s.pucks[0].vel.x, s.pucks[0].vel.y)).toBeCloseTo(240 * 1.25);
  });

  it('90秒でラウンド終了し、以降の tick で状態が変わらない', () => {
    let s = createInitialState(cfg, 42);
    // 浮動小数の累積誤差があるため 2 tick 余分に回す
    s = runTicks(s, Math.ceil(90 / DT) + 2);
    expect(s.status).toBe('ended');
    const after = runTicks(s, 10);
    expect(after.time).toBe(s.time);
    expect(after.pucks).toEqual(s.pucks);
  });

  it('1ラウンド走らせると塗りが蓄積し、パック数が上限を超えない', () => {
    let s = createInitialState(cfg, 42);
    let maxPucks = 0;
    for (let i = 0; i < Math.ceil(90 / DT); i++) {
      s = tick(s, idleInputs, DT, edges, cfg);
      maxPucks = Math.max(maxPucks, s.pucks.length);
    }
    expect(maxPucks).toBeGreaterThan(0);
    expect(maxPucks).toBeLessThanOrEqual(5);
    const { painted } = countTerritory(s.cells);
    expect(painted).toBeGreaterThan(0);
  });

  it('ゴール発生時は次の射出が前倒しされ、被弾者が縮小する', () => {
    const base = createInitialState(cfg, 42);
    // パドル (中央) の届かない位置へ向かうパックを直接置く
    const puck = {
      id: 1,
      pos: { x: 260, y: 674 },
      vel: { x: 0, y: 240 },
      ownerId: 1 as const,
      powerTimer: 0,
    };
    const s = tick({ ...base, spawnTimer: 5, pucks: [puck] }, idleInputs, DT, edges, cfg);
    expect(s.events.some((e) => e.type === 'goal')).toBe(true);
    expect(s.pucks).toHaveLength(0);
    expect(s.spawnTimer).toBeLessThanOrEqual(cfg.goalRespawnDelay);
    expect(s.paddles[0].shrinkTimer).toBe(cfg.shrinkDuration);
  });

  it('30秒のチェックポイントで領土が x1 で貯金される', () => {
    const base = createInitialState(cfg, 42);
    const cells = base.cells.slice();
    cells[15 * cfg.gridDim + 15] = 0;
    cells[15 * cfg.gridDim + 16] = 0;
    const s = tick(
      { ...base, time: 30 - DT / 2, spawnTimer: 1, cells },
      idleInputs,
      DT,
      edges,
      cfg,
    );
    expect(s.events.some((e) => e.type === 'checkpoint' && e.index === 0)).toBe(true);
    expect(s.scores).toEqual([2 * cfg.checkpointWeights[0], 0, 0, 0]);
  });

  it('90秒の最終チェックポイントは x2 で貯金される', () => {
    const base = createInitialState(cfg, 42);
    const cells = base.cells.slice();
    cells[15 * cfg.gridDim + 15] = 1;
    cells[15 * cfg.gridDim + 16] = 1;
    cells[15 * cfg.gridDim + 17] = 1;
    const prev: [number, number, number, number] = [10, 20, 30, 40];
    const s = tick(
      { ...base, time: cfg.roundDuration - DT / 2, phase: 2, spawnTimer: 1, cells, scores: prev },
      idleInputs,
      DT,
      edges,
      cfg,
    );
    expect(s.status).toBe('ended');
    expect(s.events.some((e) => e.type === 'checkpoint' && e.index === 2)).toBe(true);
    expect(s.scores).toEqual([10, 20 + 3 * cfg.checkpointWeights[2], 30, 40]);
  });

  it('同じシードなら結果が完全に一致する (決定論)', () => {
    const a = runTicks(createInitialState(cfg, 7), 3000);
    const b = runTicks(createInitialState(cfg, 7), 3000);
    expect(a.pucks).toEqual(b.pucks);
    expect(a.rngState).toBe(b.rngState);
    expect(Array.from(a.cells)).toEqual(Array.from(b.cells));
  });
});
