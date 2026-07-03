// 純粋ロジックコアの型定義と調整定数。
// core/ 以下は DOM 非依存・副作用なし・決定論的に保つ。

export type PlayerId = 0 | 1 | 2 | 3;

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface Puck {
  readonly id: number;
  readonly pos: Vec2;
  readonly vel: Vec2;
  /** 最後に触れたパドルの持ち主。null は未所有 (塗らない) */
  readonly ownerId: PlayerId | null;
  /** 強打ボーナスの残り秒数。正の間は太いブラシで塗る */
  readonly powerTimer: number;
}

export interface Paddle {
  readonly playerId: PlayerId;
  /** ゴール辺上の中心位置 (辺の始点からの割合 0..1) */
  readonly pos: number;
  /** 辺長に対する半幅の割合 */
  readonly halfWidth: number;
  /** 被弾縮小の残り秒数。0 なら通常サイズ */
  readonly shrinkTimer: number;
}

/** 人間も AI も同じ形で tick() に渡す — 将来のオンライン同期の差し込み口 */
export interface PlayerInput {
  /** パドル中心の目標位置 (0..1) */
  readonly target: number;
}

export type GameStatus = 'playing' | 'ended';

export type GameEvent =
  | { readonly type: 'wallHit'; readonly pos: Vec2 }
  | {
      readonly type: 'paddleHit';
      readonly pos: Vec2;
      readonly playerId: PlayerId;
      /** 当て位置の強さ |t| (0=中央, 1=端)。強打演出に使う */
      readonly strength: number;
    }
  | {
      readonly type: 'goal';
      readonly pos: Vec2;
      readonly attackerId: PlayerId | null;
      readonly victimId: PlayerId;
    }
  | { readonly type: 'spawn'; readonly pos: Vec2 }
  | { readonly type: 'phaseUp'; readonly phase: number }
  | { readonly type: 'checkpoint'; readonly index: number }
  | { readonly type: 'roundEnd' };

export interface GameState {
  readonly time: number;
  readonly phase: number;
  readonly status: GameStatus;
  readonly pucks: readonly Puck[];
  readonly paddles: readonly Paddle[];
  /** 塗りグリッド。CELL_INVALID / CELL_EMPTY / PlayerId。書き換え時はコピーする */
  readonly cells: Int8Array;
  /** チェックポイントで貯金した得点 (勝敗はこの合計で決まる) */
  readonly scores: readonly [number, number, number, number];
  readonly spawnTimer: number;
  /** 次に射出する方向 (事前決定してテレグラフ表示に使う) */
  readonly nextSpawnAngle: number;
  /** ゴール辺ローテーションのカーソル (公平配分) */
  readonly spawnEdgeCursor: number;
  readonly nextPuckId: number;
  readonly rngState: number;
  /** この tick で発生したイベント (演出層が消費する。毎 tick 作り直す) */
  readonly events: readonly GameEvent[];
}

export const CELL_INVALID = -2;
export const CELL_EMPTY = -1;

export interface Config {
  readonly arenaSize: number;
  readonly margin: number;
  readonly cornerCut: number;
  readonly cellSize: number;
  readonly gridDim: number;
  readonly puckRadius: number;
  readonly puckBaseSpeed: number;
  /** フェーズ毎の速度倍率 */
  readonly speedRamp: readonly number[];
  /** フェーズ毎の同時パック数上限 */
  readonly maxPucksByPhase: readonly number[];
  /** フェーズ切替時刻 (秒) */
  readonly phaseTimes: readonly number[];
  readonly spawnInterval: number;
  readonly firstSpawnDelay: number;
  /** ゴール発生時に次の射出までの待ちをここまで短縮する (秒) */
  readonly goalRespawnDelay: number;
  /** 射出方向を予告する時間 (秒)。上限待機中もこの値で待つ */
  readonly spawnTelegraph: number;
  /** 射出方向のゆらぎ (基準方向 ± この値、ラジアン) */
  readonly spawnJitter: number;
  /** 強打の速度ボーナス係数 (端当て |t|=1 で 1+この値 倍) */
  readonly strongHitSpeedBonus: number;
  /** 強打中の塗りブラシ半径 (px) */
  readonly powerBrushRadius: number;
  /** 強打ボーナスの最大持続時間 (秒、|t| に比例) */
  readonly powerPaintDuration: number;
  /** チェックポイント (30/60/90秒) の得点倍率 */
  readonly checkpointWeights: readonly number[];
  readonly paddleHalfWidth: number;
  /** パドル移動速度 (辺割合/秒) */
  readonly paddleSpeed: number;
  /** 狙い反射の最大角 (法線からのラジアン) */
  readonly aimMaxAngle: number;
  readonly shrinkDuration: number;
  readonly shrinkFactor: number;
  /** ゴール被弾ブラストの半径 (px) */
  readonly blastRadius: number;
  /** パック通過時の塗りブラシ半径 (px) */
  readonly brushRadius: number;
  readonly roundDuration: number;
}

export const DEFAULT_CONFIG: Config = {
  arenaSize: 720,
  margin: 40,
  cornerCut: 190,
  cellSize: 24,
  gridDim: 30,
  puckRadius: 8,
  puckBaseSpeed: 240,
  speedRamp: [1, 1.25, 1.5625],
  maxPucksByPhase: [3, 4, 5],
  phaseTimes: [30, 60],
  spawnInterval: 5,
  firstSpawnDelay: 0.8,
  goalRespawnDelay: 1.2,
  spawnTelegraph: 1,
  spawnJitter: Math.PI / 6,
  strongHitSpeedBonus: 0.35,
  powerBrushRadius: 30,
  powerPaintDuration: 2.5,
  checkpointWeights: [1, 1, 2],
  paddleHalfWidth: 0.16,
  paddleSpeed: 2.2,
  aimMaxAngle: Math.PI / 3,
  shrinkDuration: 2,
  shrinkFactor: 0.7,
  blastRadius: 72,
  brushRadius: 18,
  roundDuration: 90,
};
