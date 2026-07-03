import { describe, expect, it } from 'vitest';
import { buildOctagon } from '../src/core/octagon';
import { buildGrid, cellCenter, countTerritory, paintCircle } from '../src/core/paint';
import { CELL_EMPTY, CELL_INVALID, DEFAULT_CONFIG as cfg } from '../src/core/types';

const edges = buildOctagon(cfg);
const center = { x: cfg.arenaSize / 2, y: cfg.arenaSize / 2 };

describe('buildGrid', () => {
  const grid = buildGrid(edges, cfg);

  it('八角形内部のセルだけが有効', () => {
    expect(grid[15 * cfg.gridDim + 15]).toBe(CELL_EMPTY); // 中心
    expect(grid[0]).toBe(CELL_INVALID); // 左上隅 (カット外)
    expect(grid[grid.length - 1]).toBe(CELL_INVALID); // 右下隅
  });

  it('有効セル数が妥当な範囲 (八角形面積/セル面積 近辺)', () => {
    const { valid } = countTerritory(grid);
    // 八角形面積 = 640^2 - 2*190^2 = 337400 → / 576 ≈ 586 セル
    expect(valid).toBeGreaterThan(500);
    expect(valid).toBeLessThan(650);
  });
});

describe('paintCircle', () => {
  it('円内の有効セルを所有者色に塗り、新しい配列を返す', () => {
    const grid = buildGrid(edges, cfg);
    const painted = paintCircle(grid, center, cfg.brushRadius, 2, cfg);
    expect(painted).not.toBe(grid); // コピーオンライト
    expect(grid[15 * cfg.gridDim + 15]).toBe(CELL_EMPTY); // 元は不変
    const { counts } = countTerritory(painted);
    expect(counts[2]).toBeGreaterThanOrEqual(1);
  });

  it('変更がなければ同じ配列を返す', () => {
    const grid = buildGrid(edges, cfg);
    const once = paintCircle(grid, center, cfg.brushRadius, 1, cfg);
    const twice = paintCircle(once, center, cfg.brushRadius, 1, cfg);
    expect(twice).toBe(once);
  });

  it('無効セルは塗らない', () => {
    const grid = buildGrid(edges, cfg);
    // アリーナ外の隅を中心に塗っても無効セルは変化しない
    const painted = paintCircle(grid, { x: 10, y: 10 }, 60, 0, cfg);
    expect(painted[0]).toBe(CELL_INVALID);
  });

  it('ブラスト半径 (3セル) は 1 セルより広い範囲を塗る', () => {
    const grid = buildGrid(edges, cfg);
    const painted = paintCircle(grid, center, cfg.blastRadius, 3, cfg);
    const { counts } = countTerritory(painted);
    expect(counts[3]).toBeGreaterThan(10);
  });

  it('上書き塗りで所有者が移る', () => {
    const grid = buildGrid(edges, cfg);
    const first = paintCircle(grid, center, cfg.blastRadius, 0, cfg);
    const second = paintCircle(first, center, cfg.brushRadius, 1, cfg);
    const before = countTerritory(first);
    const after = countTerritory(second);
    expect(after.counts[1]).toBeGreaterThanOrEqual(1);
    expect(after.counts[0]).toBeLessThan(before.counts[0]);
    expect(after.painted).toBe(before.painted);
  });
});

describe('cellCenter', () => {
  it('セル (15,15) の中心は (372, 372)', () => {
    expect(cellCenter(15, 15, cfg)).toEqual({ x: 372, y: 372 });
  });
});
