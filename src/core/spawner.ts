// 中央コアからのパック射出とエスカレーションフェーズ。
// 射出方向は事前決定 (テレグラフ表示のため) + ゴール辺ローテーション (公平配分)。

import type { Edge } from './octagon';
import { edgePoint, goalEdgeOf } from './octagon';
import { rngRange } from './rng';
import type { Config, PlayerId, Puck } from './types';

/** 経過時間からフェーズ (0..2) を求める */
export function phaseFor(time: number, cfg: Config): number {
  let phase = 0;
  for (const t of cfg.phaseTimes) {
    if (time >= t) phase++;
  }
  return phase;
}

export interface SpawnAim {
  readonly angle: number;
  readonly cursor: number;
  readonly rngState: number;
}

/**
 * 次の射出方向を決める。cursor % 4 のゴール辺の中点方向 ± spawnJitter。
 * ローテーションにより 4 辺へ公平に配分される。
 */
export function nextSpawnAim(
  edges: readonly Edge[],
  cursor: number,
  rngState: number,
  cfg: Config,
): SpawnAim {
  const target = (((cursor % 4) + 4) % 4) as PlayerId;
  const mid = edgePoint(goalEdgeOf(edges, target), 0.5);
  const center = cfg.arenaSize / 2;
  const base = Math.atan2(mid.y - center, mid.x - center);
  const jitter = rngRange(rngState, -cfg.spawnJitter, cfg.spawnJitter);
  return { angle: base + jitter.value, cursor: cursor + 1, rngState: jitter.state };
}

export interface SpawnResult {
  readonly puck: Puck | null;
  readonly spawnTimer: number;
  readonly nextSpawnAngle: number;
  readonly spawnEdgeCursor: number;
  readonly rngState: number;
}

/**
 * スポーンタイマーを進め、タイマー 0 で nextSpawnAngle の方向へ射出する。
 * 上限到達中はタイマーを spawnTelegraph に留め、空きが出来ても必ず予告時間を挟む。
 */
export function updateSpawner(
  spawnTimer: number,
  nextSpawnAngle: number,
  spawnEdgeCursor: number,
  puckCount: number,
  puckId: number,
  phase: number,
  rngState: number,
  dt: number,
  edges: readonly Edge[],
  cfg: Config,
): SpawnResult {
  if (puckCount >= cfg.maxPucksByPhase[phase]) {
    return {
      puck: null,
      spawnTimer: Math.max(spawnTimer - dt, cfg.spawnTelegraph),
      nextSpawnAngle,
      spawnEdgeCursor,
      rngState,
    };
  }

  const timer = Math.max(0, spawnTimer - dt);
  if (timer > 0) {
    return { puck: null, spawnTimer: timer, nextSpawnAngle, spawnEdgeCursor, rngState };
  }

  const speed = cfg.puckBaseSpeed * cfg.speedRamp[phase];
  const center = cfg.arenaSize / 2;
  const puck: Puck = {
    id: puckId,
    pos: { x: center, y: center },
    vel: { x: Math.cos(nextSpawnAngle) * speed, y: Math.sin(nextSpawnAngle) * speed },
    ownerId: null,
    powerTimer: 0,
  };
  const aim = nextSpawnAim(edges, spawnEdgeCursor, rngState, cfg);
  return {
    puck,
    spawnTimer: cfg.spawnInterval,
    nextSpawnAngle: aim.angle,
    spawnEdgeCursor: aim.cursor,
    rngState: aim.rngState,
  };
}
