// 演出 (ジュース): パーティクル、画面揺れ、フラッシュ、hit-stop。
// 描画層は可変状態を許容する (純粋なのは core/ のみ)。

import type { GameEvent, Vec2 } from '../core/types';
import { PLAYER_COLORS } from './palette';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface Banner {
  text: string;
  timer: number;
  maxTimer: number;
}

export interface Effects {
  particles: Particle[];
  shakeTime: number;
  shakeAmp: number;
  flash: number;
  flashColor: string;
  hitStop: number;
  banner: Banner | null;
}

export function createEffects(): Effects {
  return {
    particles: [],
    shakeTime: 0,
    shakeAmp: 0,
    flash: 0,
    flashColor: '#ffffff',
    hitStop: 0,
    banner: null,
  };
}

function burst(
  fx: Effects,
  pos: Vec2,
  color: string,
  count: number,
  speed: number,
  life: number,
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.6);
    fx.particles.push({
      x: pos.x,
      y: pos.y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      life,
      maxLife: life,
      size: 1.5 + Math.random() * 2.5,
      color,
    });
  }
}

/** tick のイベント列を演出に変換する */
export function applyEvents(fx: Effects, events: readonly GameEvent[]): void {
  for (const ev of events) {
    switch (ev.type) {
      case 'paddleHit': {
        // 強打ほど派手に (粒子・hit-stop を強度でスケール)
        const n = 6 + Math.round(ev.strength * 12);
        burst(fx, ev.pos, PLAYER_COLORS[ev.playerId], n, 160 + ev.strength * 120, 0.35);
        fx.hitStop = Math.max(fx.hitStop, 0.04 + ev.strength * 0.05);
        break;
      }
      case 'wallHit':
        burst(fx, ev.pos, '#aab4d4', 3, 90, 0.25);
        break;
      case 'goal': {
        const color = ev.attackerId !== null ? PLAYER_COLORS[ev.attackerId] : '#ffffff';
        burst(fx, ev.pos, color, 28, 260, 0.6);
        fx.shakeTime = 0.3;
        fx.shakeAmp = 7;
        fx.flash = Math.max(fx.flash, 0.35);
        fx.flashColor = color;
        break;
      }
      case 'spawn':
        burst(fx, ev.pos, '#ffffff', 10, 120, 0.4);
        break;
      case 'phaseUp':
        fx.flash = Math.max(fx.flash, 0.5);
        fx.flashColor = '#ffffff';
        fx.shakeTime = 0.2;
        fx.shakeAmp = 4;
        break;
      case 'checkpoint':
        // 最終チェックポイントはリザルト画面が出るのでバナー不要
        if (ev.index < 2) {
          fx.banner = { text: `CHECKPOINT ${ev.index + 1} BANKED`, timer: 1.6, maxTimer: 1.6 };
        }
        break;
      case 'roundEnd':
        break;
    }
  }
}

/** 実時間 dt で演出を減衰させる (hit-stop 中も進む) */
export function updateEffects(fx: Effects, dt: number): void {
  fx.shakeTime = Math.max(0, fx.shakeTime - dt);
  fx.flash = Math.max(0, fx.flash - dt * 2.2);
  if (fx.banner) {
    fx.banner.timer -= dt;
    if (fx.banner.timer <= 0) fx.banner = null;
  }
  const alive: Particle[] = [];
  for (const p of fx.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    alive.push(p);
  }
  fx.particles = alive;
}

export function shakeOffset(fx: Effects): Vec2 {
  if (fx.shakeTime <= 0) return { x: 0, y: 0 };
  const decay = fx.shakeTime / 0.3;
  return {
    x: (Math.random() * 2 - 1) * fx.shakeAmp * decay,
    y: (Math.random() * 2 - 1) * fx.shakeAmp * decay,
  };
}

export function drawBanner(ctx: CanvasRenderingContext2D, fx: Effects, width: number): void {
  if (!fx.banner) return;
  const progress = fx.banner.timer / fx.banner.maxTimer;
  // 出始めと消え際をフェード
  const alpha = Math.min(1, Math.min(progress, 1 - progress) * 4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(fx.banner.text, width / 2, 200);
  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, fx: Effects): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of fx.particles) {
    const a = p.life / p.maxLife;
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
