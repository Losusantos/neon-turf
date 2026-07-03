// HUD: 上部の4色勢力バー + スコア + タイマー、リザルトオーバーレイ。
// 勢力バーは現在の領土 (戦況)、数字はチェックポイントで貯金した得点 (勝敗)。

import { countTerritory } from '../core/paint';
import type { Config, GameState } from '../core/types';
import { HUD_HEIGHT, PLAYER_COLORS, PLAYER_NAMES } from './palette';

const FONT = '"Courier New", monospace';

export function drawHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cfg: Config,
): void {
  const { counts, valid } = countTerritory(state.cells);
  const barX = cfg.margin;
  const barW = cfg.arenaSize - cfg.margin * 2;
  const barY = 8;
  const barH = 10;

  // 下地 (未塗装分)
  ctx.fillStyle = '#1a1a2c';
  ctx.fillRect(barX, barY, barW, barH);

  let x = barX;
  for (let id = 0; id < 4; id++) {
    const w = (counts[id] / valid) * barW;
    ctx.fillStyle = PLAYER_COLORS[id];
    ctx.fillRect(x, barY, w, barH);
    x += w;
  }
  ctx.strokeStyle = '#3a3a55';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX + 0.5, barY + 0.5, barW - 1, barH - 1);

  // スコアチップ: 貯金済み得点 (中央のタイマーを避けて左右2つずつ)
  ctx.font = `bold 15px ${FONT}`;
  ctx.textBaseline = 'middle';
  const chipXs = [110, 250, 470, 610];
  for (let id = 0; id < 4; id++) {
    ctx.textAlign = 'center';
    ctx.fillStyle = PLAYER_COLORS[id];
    ctx.fillText(`${PLAYER_NAMES[id]} ${state.scores[id]}`, chipXs[id], 40);
  }

  // タイマー (残り秒)
  const remaining = Math.max(0, Math.ceil(cfg.roundDuration - state.time));
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = remaining <= 10 ? '#ff5c5c' : '#e6ecff';
  ctx.fillText(String(remaining), cfg.arenaSize / 2, 40);
}

export function drawResult(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  cfg: Config,
): void {
  const w = cfg.arenaSize;
  const h = cfg.arenaSize + HUD_HEIGHT;
  ctx.fillStyle = 'rgba(6, 6, 14, 0.82)';
  ctx.fillRect(0, 0, w, h);

  const { counts, valid } = countTerritory(state.cells);
  const ranking = [0, 1, 2, 3]
    .map((id) => ({ id, score: state.scores[id], pct: (counts[id] / valid) * 100 }))
    .sort((a, b) => b.score - a.score);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 42px ${FONT}`;
  ctx.fillStyle = '#e6ecff';
  ctx.fillText('ROUND OVER', w / 2, 150);

  ctx.font = `bold 20px ${FONT}`;
  ctx.fillStyle = PLAYER_COLORS[ranking[0].id];
  ctx.fillText(`WINNER: ${PLAYER_NAMES[ranking[0].id]}`, w / 2, 200);

  ctx.font = `18px ${FONT}`;
  ranking.forEach((entry, i) => {
    ctx.fillStyle = PLAYER_COLORS[entry.id];
    ctx.fillText(
      `${i + 1}. ${PLAYER_NAMES[entry.id].padEnd(6)} ${String(entry.score).padStart(5)}pts  (${entry.pct.toFixed(1)}%)`,
      w / 2,
      260 + i * 34,
    );
  });

  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = '#8fa0c8';
  ctx.fillText('SCORE = TERRITORY BANKED AT 30s / 60s / 90s (x1 x1 x2)', w / 2, 410);
  ctx.font = `16px ${FONT}`;
  ctx.fillText('TAP OR PRESS R TO RESTART', w / 2, 450);
}
