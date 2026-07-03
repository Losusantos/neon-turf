import { describe, expect, it } from 'vitest';
import {
  buildOctagon,
  edgePoint,
  edgeSignedDistance,
  goalEdgeOf,
  pointInOctagon,
  projectOntoEdge,
} from '../src/core/octagon';
import { DEFAULT_CONFIG as cfg } from '../src/core/types';

const edges = buildOctagon(cfg);
const center = { x: cfg.arenaSize / 2, y: cfg.arenaSize / 2 };

describe('buildOctagon', () => {
  it('8辺で構成され、ゴール辺が下右上左の順に4つある', () => {
    expect(edges).toHaveLength(8);
    expect(edges.map((e) => e.goalPlayer)).toEqual([0, null, 1, null, 2, null, 3, null]);
  });

  it('全ての法線が中心を向く (内向き)', () => {
    for (const edge of edges) {
      expect(edgeSignedDistance(edge, center)).toBeGreaterThan(0);
    }
  });

  it('下ゴール辺は y=680 上で左から右へ伸びる', () => {
    const bottom = goalEdgeOf(edges, 0);
    expect(bottom.a).toEqual({ x: 230, y: 680 });
    expect(bottom.b).toEqual({ x: 490, y: 680 });
    expect(bottom.normal).toEqual({ x: 0, y: -1 });
  });
});

describe('pointInOctagon', () => {
  it('中心は内側', () => {
    expect(pointInOctagon(edges, center)).toBe(true);
  });

  it('カットされた四隅は外側', () => {
    expect(pointInOctagon(edges, { x: 50, y: 50 })).toBe(false);
    expect(pointInOctagon(edges, { x: 670, y: 670 })).toBe(false);
  });

  it('正方形の辺中央付近は内側', () => {
    expect(pointInOctagon(edges, { x: 360, y: 675 })).toBe(true);
  });

  it('inset を指定すると境界近くが外側扱いになる', () => {
    expect(pointInOctagon(edges, { x: 360, y: 675 }, 10)).toBe(false);
  });
});

describe('projectOntoEdge / edgePoint', () => {
  it('辺中央への射影は辺長の半分', () => {
    const bottom = goalEdgeOf(edges, 0);
    expect(projectOntoEdge(bottom, { x: 360, y: 680 })).toBeCloseTo(bottom.length / 2);
  });

  it('edgePoint(0.5) は辺の中点', () => {
    const bottom = goalEdgeOf(edges, 0);
    expect(edgePoint(bottom, 0.5)).toEqual({ x: 360, y: 680 });
  });
});
