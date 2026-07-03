// アリーナ描画: グリッド塗り、八角形の壁、コア、トレイル、パック、パドル。

import type { Edge } from '../core/octagon';
import { edgePoint } from '../core/octagon';
import { effectiveHalfWidth } from '../core/physics';
import type { Config, GameState, Vec2 } from '../core/types';
import { ARENA_FILL, PLAYER_COLORS, WALL_COLOR } from './palette';

export type Trails = Map<number, Vec2[]>;

function octagonPath(ctx: CanvasRenderingContext2D, edges: readonly Edge[]): void {
  ctx.beginPath();
  ctx.moveTo(edges[0].a.x, edges[0].a.y);
  for (const edge of edges) ctx.lineTo(edge.b.x, edge.b.y);
  ctx.closePath();
}

function drawCells(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  edges: readonly Edge[],
  cfg: Config,
): void {
  ctx.save();
  octagonPath(ctx, edges);
  ctx.clip();
  const size = cfg.cellSize;
  for (let cy = 0; cy < cfg.gridDim; cy++) {
    for (let cx = 0; cx < cfg.gridDim; cx++) {
      const v = state.cells[cy * cfg.gridDim + cx];
      if (v === -2) continue;
      if (v >= 0) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = PLAYER_COLORS[v];
        ctx.fillRect(cx * size + 1, cy * size + 1, size - 2, size - 2);
      } else {
        // 未塗装セルは原作の床ドットの面影として微かな点を置く
        ctx.globalAlpha = 0.12;
        ctx.fillStyle = WALL_COLOR;
        ctx.fillRect(cx * size + size / 2 - 1, cy * size + size / 2 - 1, 2, 2);
      }
    }
  }
  ctx.restore();
}

function drawWalls(ctx: CanvasRenderingContext2D, edges: readonly Edge[]): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const edge of edges) {
    const neutral = edge.goalPlayer === null;
    const color = neutral ? WALL_COLOR : PLAYER_COLORS[edge.goalPlayer];
    // 太い低アルファ + 細い高輝度の二重ストロークで簡易グロー
    ctx.globalAlpha = neutral ? 0.25 : 0.15;
    ctx.strokeStyle = color;
    ctx.lineWidth = neutral ? 10 : 6;
    ctx.beginPath();
    ctx.moveTo(edge.a.x, edge.a.y);
    ctx.lineTo(edge.b.x, edge.b.y);
    ctx.stroke();
    ctx.globalAlpha = neutral ? 0.9 : 0.35;
    ctx.lineWidth = neutral ? 3 : 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCore(ctx: CanvasRenderingContext2D, state: GameState, cfg: Config): void {
  const c = cfg.arenaSize / 2;
  const nextPhaseAt = cfg.phaseTimes.find((t) => t > state.time);
  const telegraph = nextPhaseAt !== undefined && nextPhaseAt - state.time < 3;
  const pulseHz = telegraph ? 8 : 1.5;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * pulseHz * Math.PI * 2);
  const radius = 16 + pulse * (telegraph ? 8 : 3);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 射出予告ビーム: タイマーが telegraph 圏内に入ったら方向を示す
  const canSpawn = state.pucks.length < cfg.maxPucksByPhase[state.phase];
  if (canSpawn && state.spawnTimer <= cfg.spawnTelegraph && state.status === 'playing') {
    const intensity = 1 - state.spawnTimer / cfg.spawnTelegraph;
    const len = 60 + intensity * 30;
    const tipX = c + Math.cos(state.nextSpawnAngle) * len;
    const tipY = c + Math.sin(state.nextSpawnAngle) * len;
    ctx.globalAlpha = intensity * 0.85;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3 + intensity * 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(state.nextSpawnAngle) * 20, c + Math.sin(state.nextSpawnAngle) * 20);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3 + intensity * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = telegraph ? 0.5 + pulse * 0.5 : 0.5;
  ctx.fillStyle = telegraph ? '#ffd166' : '#5f6fa8';
  ctx.beginPath();
  ctx.arc(c, c, radius * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#e6ecff';
  ctx.beginPath();
  ctx.arc(c, c, radius * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrails(ctx: CanvasRenderingContext2D, state: GameState, trails: Trails): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const puck of state.pucks) {
    const trail = trails.get(puck.id);
    if (!trail) continue;
    const color = puck.ownerId !== null ? PLAYER_COLORS[puck.ownerId] : '#c8d2f0';
    for (let i = 0; i < trail.length; i++) {
      const a = (i + 1) / trail.length;
      ctx.globalAlpha = a * 0.22;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(trail[i].x, trail[i].y, 3 + a * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPucks(ctx: CanvasRenderingContext2D, state: GameState, cfg: Config): void {
  ctx.save();
  for (const puck of state.pucks) {
    const color = puck.ownerId !== null ? PLAYER_COLORS[puck.ownerId] : '#e6ecff';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(puck.pos.x, puck.pos.y, cfg.puckRadius * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // 強打中は外周リングで太塗り状態を示す
    if (puck.powerTimer > 0) {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(puck.pos.x, puck.pos.y, cfg.puckRadius * 3.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(puck.pos.x, puck.pos.y, cfg.puckRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(puck.pos.x, puck.pos.y, cfg.puckRadius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPaddles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  edges: readonly Edge[],
  cfg: Config,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const paddle of state.paddles) {
    const edge = edges.find((e) => e.goalPlayer === paddle.playerId);
    if (!edge) continue;
    const halfW = effectiveHalfWidth(paddle, cfg);
    const from = edgePoint(edge, paddle.pos - halfW);
    const to = edgePoint(edge, paddle.pos + halfW);
    const color = PLAYER_COLORS[paddle.playerId];
    const shrunk = paddle.shrinkTimer > 0;

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = shrunk ? 0.2 : 0.35;
    ctx.strokeStyle = color;
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = shrunk ? 0.4 : 0.8;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** アリーナ座標系 (0..arenaSize) 内の全描画。呼び出し側で translate 済みであること */
export function drawArena(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  edges: readonly Edge[],
  cfg: Config,
  trails: Trails,
): void {
  ctx.save();
  octagonPath(ctx, edges);
  ctx.fillStyle = ARENA_FILL;
  ctx.fill();
  ctx.restore();

  drawCells(ctx, state, edges, cfg);
  drawWalls(ctx, edges);
  drawCore(ctx, state, cfg);
  drawTrails(ctx, state, trails);
  drawPucks(ctx, state, cfg);
  drawPaddles(ctx, state, edges, cfg);
}
