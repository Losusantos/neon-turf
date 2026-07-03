// ゲーム全体の tick 合成。tick(state, inputs, dt) -> state の純粋関数。

import type { Edge } from './octagon';
import { buildOctagon } from './octagon';
import { buildGrid, countTerritory, paintCircle } from './paint';
import { stepPuck } from './physics';
import { nextSpawnAim, phaseFor, updateSpawner } from './spawner';
import { rngNext } from './rng';
import type {
  Config,
  GameEvent,
  GameState,
  GameStatus,
  Paddle,
  PlayerId,
  PlayerInput,
  Puck,
} from './types';

const PLAYER_IDS: readonly PlayerId[] = [0, 1, 2, 3];

export function createInitialState(cfg: Config, seed: number): GameState {
  const edges = buildOctagon(cfg);
  // 最初の狙い先辺もシードから決める
  const cursorRoll = rngNext(seed | 0);
  const aim = nextSpawnAim(edges, Math.floor(cursorRoll.value * 4), cursorRoll.state, cfg);
  return {
    time: 0,
    phase: 0,
    status: 'playing',
    pucks: [],
    paddles: PLAYER_IDS.map((playerId) => ({
      playerId,
      pos: 0.5,
      halfWidth: cfg.paddleHalfWidth,
      shrinkTimer: 0,
    })),
    cells: buildGrid(edges, cfg),
    scores: [0, 0, 0, 0],
    spawnTimer: cfg.firstSpawnDelay,
    nextSpawnAngle: aim.angle,
    spawnEdgeCursor: aim.cursor,
    nextPuckId: 1,
    rngState: aim.rngState,
    events: [],
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function movePaddle(paddle: Paddle, input: PlayerInput, dt: number, cfg: Config): Paddle {
  const target = clamp(input.target, paddle.halfWidth, 1 - paddle.halfWidth);
  const maxStep = cfg.paddleSpeed * dt;
  const delta = clamp(target - paddle.pos, -maxStep, maxStep);
  return {
    ...paddle,
    pos: paddle.pos + delta,
    shrinkTimer: Math.max(0, paddle.shrinkTimer - dt),
  };
}

export function tick(
  state: GameState,
  inputs: readonly PlayerInput[],
  dt: number,
  edges: readonly Edge[],
  cfg: Config,
): GameState {
  if (state.status === 'ended') {
    return state.events.length > 0 ? { ...state, events: [] } : state;
  }

  const events: GameEvent[] = [];
  const time = state.time + dt;

  // フェーズ遷移: 既存パックも加速する
  const phase = phaseFor(time, cfg);
  let pucks: Puck[] = [...state.pucks];
  if (phase !== state.phase) {
    events.push({ type: 'phaseUp', phase });
    const ratio = cfg.speedRamp[phase] / cfg.speedRamp[state.phase];
    pucks = pucks.map((p) => ({
      ...p,
      vel: { x: p.vel.x * ratio, y: p.vel.y * ratio },
    }));
  }

  let paddles = state.paddles.map((p, i) => movePaddle(p, inputs[i], dt, cfg));

  // 射出
  const spawn = updateSpawner(
    state.spawnTimer,
    state.nextSpawnAngle,
    state.spawnEdgeCursor,
    pucks.length,
    state.nextPuckId,
    phase,
    state.rngState,
    dt,
    edges,
    cfg,
  );
  let nextPuckId = state.nextPuckId;
  if (spawn.puck) {
    pucks = [...pucks, spawn.puck];
    nextPuckId++;
    events.push({ type: 'spawn', pos: spawn.puck.pos });
  }

  // パック移動・衝突・塗り (強打中は太いブラシ)
  const phaseSpeed = cfg.puckBaseSpeed * cfg.speedRamp[phase];
  let cells = state.cells;
  const survivors: Puck[] = [];
  for (const puck of pucks) {
    const result = stepPuck(puck, edges, paddles, phaseSpeed, dt, cfg);
    events.push(...result.events);
    if (result.puck) {
      if (result.puck.ownerId !== null) {
        const brush = result.puck.powerTimer > 0 ? cfg.powerBrushRadius : cfg.brushRadius;
        cells = paintCircle(cells, result.puck.pos, brush, result.puck.ownerId, cfg);
      }
      survivors.push(result.puck);
    }
  }

  // ゴール被弾: ブラスト塗り + 被弾者パドル縮小 + 再射出の前倒し
  let spawnTimer = spawn.spawnTimer;
  for (const ev of events) {
    if (ev.type !== 'goal') continue;
    if (ev.attackerId !== null) {
      cells = paintCircle(cells, ev.pos, cfg.blastRadius, ev.attackerId, cfg);
    }
    paddles = paddles.map((p) =>
      p.playerId === ev.victimId ? { ...p, shrinkTimer: cfg.shrinkDuration } : p,
    );
    spawnTimer = Math.min(spawnTimer, cfg.goalRespawnDelay);
  }

  let status: GameStatus = state.status;
  if (time >= cfg.roundDuration) {
    status = 'ended';
    events.push({ type: 'roundEnd' });
  }

  // チェックポイント加点: フェーズ遷移時 (30/60秒) とラウンド終了時 (90秒) に
  // その時点の領土を重み付きで貯金する。勝敗はこの合計で決まる
  let scores = state.scores;
  const checkpointIndex =
    status === 'ended' ? cfg.checkpointWeights.length - 1 : phase !== state.phase ? phase - 1 : null;
  if (checkpointIndex !== null) {
    const { counts } = countTerritory(cells);
    const weight = cfg.checkpointWeights[checkpointIndex];
    scores = [
      scores[0] + counts[0] * weight,
      scores[1] + counts[1] * weight,
      scores[2] + counts[2] * weight,
      scores[3] + counts[3] * weight,
    ];
    events.push({ type: 'checkpoint', index: checkpointIndex });
  }

  return {
    time,
    phase,
    status,
    pucks: survivors,
    paddles,
    cells,
    scores,
    spawnTimer,
    nextSpawnAngle: spawn.nextSpawnAngle,
    spawnEdgeCursor: spawn.spawnEdgeCursor,
    nextPuckId,
    rngState: spawn.rngState,
    events,
  };
}
