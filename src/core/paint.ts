// 塗りグリッド。セルは八角形内部にクリップされ、パック通過やブラストで所有者色に塗る。

import type { Edge } from './octagon';
import { pointInOctagon } from './octagon';
import type { Config, PlayerId, Vec2 } from './types';
import { CELL_EMPTY, CELL_INVALID } from './types';

/** セル中心座標 */
export function cellCenter(cx: number, cy: number, cfg: Config): Vec2 {
  return { x: (cx + 0.5) * cfg.cellSize, y: (cy + 0.5) * cfg.cellSize };
}

/** 八角形内部のセルだけを有効化した初期グリッドを作る */
export function buildGrid(edges: readonly Edge[], cfg: Config): Int8Array {
  const dim = cfg.gridDim;
  const cells = new Int8Array(dim * dim).fill(CELL_INVALID);
  for (let cy = 0; cy < dim; cy++) {
    for (let cx = 0; cx < dim; cx++) {
      if (pointInOctagon(edges, cellCenter(cx, cy, cfg))) {
        cells[cy * dim + cx] = CELL_EMPTY;
      }
    }
  }
  return cells;
}

/**
 * 中心 center・半径 radius の円内にあるセルを owner 色に塗る。
 * 変更がある場合のみコピーを返す (コピーオンライト)。
 */
export function paintCircle(
  cells: Int8Array,
  center: Vec2,
  radius: number,
  owner: PlayerId,
  cfg: Config,
): Int8Array {
  const dim = cfg.gridDim;
  const size = cfg.cellSize;
  const minCx = Math.max(0, Math.floor((center.x - radius) / size));
  const maxCx = Math.min(dim - 1, Math.floor((center.x + radius) / size));
  const minCy = Math.max(0, Math.floor((center.y - radius) / size));
  const maxCy = Math.min(dim - 1, Math.floor((center.y + radius) / size));
  const r2 = radius * radius;

  let result = cells;
  for (let cy = minCy; cy <= maxCy; cy++) {
    for (let cx = minCx; cx <= maxCx; cx++) {
      const idx = cy * dim + cx;
      if (result[idx] === CELL_INVALID || result[idx] === owner) continue;
      const c = cellCenter(cx, cy, cfg);
      const dx = c.x - center.x;
      const dy = c.y - center.y;
      if (dx * dx + dy * dy > r2) continue;
      if (result === cells) result = cells.slice();
      result[idx] = owner;
    }
  }
  return result;
}

export interface Territory {
  /** プレイヤー毎の所有セル数 */
  readonly counts: readonly [number, number, number, number];
  readonly painted: number;
  readonly valid: number;
}

export function countTerritory(cells: Int8Array): Territory {
  const counts: [number, number, number, number] = [0, 0, 0, 0];
  let valid = 0;
  for (let i = 0; i < cells.length; i++) {
    const v = cells[i];
    if (v === CELL_INVALID) continue;
    valid++;
    if (v >= 0) counts[v]++;
  }
  const painted = counts[0] + counts[1] + counts[2] + counts[3];
  return { counts, painted, valid };
}
