// 配線とメインループ。固定 60Hz タイムステップ (accumulator) + rAF 描画。

import { botInput } from './ai/bot';
import { createInitialState, tick } from './core/game';
import { buildOctagon } from './core/octagon';
import type { GameState, PlayerInput, Vec2 } from './core/types';
import { DEFAULT_CONFIG as cfg } from './core/types';
import { createKeyboardInput } from './input/keyboard';
import { createPointerInput } from './input/mouse';
import type { Trails } from './render/draw';
import { drawArena } from './render/draw';
import {
  applyEvents,
  createEffects,
  drawBanner,
  drawParticles,
  shakeOffset,
  updateEffects,
} from './render/effects';
import { drawHud, drawResult } from './render/hud';
import { BG_COLOR, HUD_HEIGHT } from './render/palette';
import './style.css';

const DT = 1 / 60;
const KEY_SPEED = 1.6; // キー操作での目標移動速度 (辺割合/秒)
const TRAIL_LENGTH = 12;

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('canvas #game not found');
const maybeCtx = canvas.getContext('2d');
if (!maybeCtx) throw new Error('2d context unavailable');
// クロージャ内でも null 除去済みの型を保つため別名で束縛する
const ctx: CanvasRenderingContext2D = maybeCtx;

const cssW = cfg.arenaSize;
const cssH = cfg.arenaSize + HUD_HEIGHT;
const dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = cssW * dpr;
canvas.height = cssH * dpr;
// 表示サイズは画面幅に合わせて縮む (縦横比は維持)。座標変換は rect 比率で吸収される
canvas.style.width = `min(${cssW}px, 100vw - 24px)`;
canvas.style.height = 'auto';
canvas.style.aspectRatio = `${cssW} / ${cssH}`;

const edges = buildOctagon(cfg);
let state: GameState = createInitialState(cfg, Date.now() | 0);
let fx = createEffects();
let trails: Trails = new Map();
let humanTarget = 0.5;
let accumulator = 0;
let lastTime = performance.now();

function restart(): void {
  if (state.status !== 'ended') return;
  state = createInitialState(cfg, Date.now() | 0);
  fx = createEffects();
  trails = new Map();
  accumulator = 0;
}

const pointer = createPointerInput(canvas);
const keyboard = createKeyboardInput(restart);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function updateTrails(current: Trails, s: GameState): void {
  const aliveIds = new Set<number>();
  for (const puck of s.pucks) {
    aliveIds.add(puck.id);
    const trail = current.get(puck.id) ?? [];
    trail.push(puck.pos);
    if (trail.length > TRAIL_LENGTH) trail.shift();
    current.set(puck.id, trail);
  }
  for (const id of current.keys()) {
    if (!aliveIds.has(id)) current.delete(id);
  }
}

function updateHumanTarget(dtReal: number): void {
  // タップはリザルト画面では再戦、プレイ中はパドル移動として扱う
  if (pointer.takeTap()) restart();
  const pointerFrac = pointer.takeMoved();
  if (pointerFrac !== null) humanTarget = pointerFrac;
  const dir = keyboard.dir();
  if (dir !== 0) humanTarget = clamp(humanTarget + dir * KEY_SPEED * dtReal, 0, 1);
}

function simulate(): void {
  while (accumulator >= DT) {
    const inputs: readonly PlayerInput[] = [
      { target: humanTarget },
      botInput(state, edges, 1, cfg),
      botInput(state, edges, 2, cfg),
      botInput(state, edges, 3, cfg),
    ];
    state = tick(state, inputs, DT, edges, cfg);
    applyEvents(fx, state.events);
    updateTrails(trails, state);
    accumulator -= DT;
  }
}

function render(shake: Vec2): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = BG_COLOR;
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.save();
  ctx.translate(shake.x, shake.y + HUD_HEIGHT);
  drawArena(ctx, state, edges, cfg, trails);
  drawParticles(ctx, fx);
  ctx.restore();

  drawHud(ctx, state, cfg);
  drawBanner(ctx, fx, cssW);

  if (fx.flash > 0) {
    ctx.globalAlpha = fx.flash * 0.5;
    ctx.fillStyle = fx.flashColor;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.globalAlpha = 1;
  }

  if (state.status === 'ended') drawResult(ctx, state, cfg);
}

function frame(now: number): void {
  const dtReal = Math.min((now - lastTime) / 1000, 0.25);
  lastTime = now;

  updateEffects(fx, dtReal);
  updateHumanTarget(dtReal);

  // hit-stop 中はシミュレーションだけ止める
  if (fx.hitStop > 0) {
    fx.hitStop = Math.max(0, fx.hitStop - dtReal);
  } else if (state.status === 'playing') {
    accumulator += dtReal;
    simulate();
  }

  render(shakeOffset(fx));
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
