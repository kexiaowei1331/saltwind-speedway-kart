// hud.js — race information and overlays: lap counter, position,
// item slot, speedometer, progress rail, countdown, title and the
// finish standings. Everything is canvas-drawn so screenshots carry
// the full story of the race.

import { VIEW_W, VIEW_H } from './render.js';
import { TOTAL_LAPS, ITEMS } from './track.js';

const INK = '#10222e';
const PAPER = '#fff7e8';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 28, 42, 0.68)';
  ctx.strokeStyle = 'rgba(255, 247, 232, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] || `${n}th`;
}

function drawLapAndPosition(ctx, state) {
  panel(ctx, 22, 20, 252, 104);
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 15px "Avenir Next", system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('LAP', 42, 50);
  ctx.fillStyle = PAPER;
  ctx.font = '900 44px "Avenir Next", system-ui, sans-serif';
  const lapShown = Math.min(state.lap, TOTAL_LAPS);
  ctx.fillText(`${lapShown}/${TOTAL_LAPS}`, 40, 96);
  ctx.font = '800 15px "Avenir Next", system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('POSITION', 158, 50);
  ctx.fillStyle = state.positionRank === 1 ? '#ffe66d' : PAPER;
  ctx.font = '900 44px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(ordinal(state.positionRank), 156, 96);
}

function drawClock(ctx, state) {
  panel(ctx, VIEW_W - 274, 20, 252, 104);
  ctx.textAlign = 'right';
  ctx.font = '800 15px "Avenir Next", system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('RACE TIME', VIEW_W - 42, 50);
  ctx.fillStyle = PAPER;
  ctx.font = '900 38px ui-monospace, "SF Mono", Menlo, monospace';
  ctx.fillText(formatTime(state.raceTime), VIEW_W - 40, 92);
  ctx.font = '700 15px ui-monospace, Menlo, monospace';
  ctx.fillStyle = 'rgba(255,247,232,0.85)';
  const best = state.bestLap ? `BEST ${formatTime(state.bestLap)}` : 'BEST --:--.-';
  ctx.fillText(best, VIEW_W - 42, 114);
  ctx.textAlign = 'left';
}

function drawItemSlot(ctx, state) {
  const x = 22;
  const y = VIEW_H - 142;
  panel(ctx, x, y, 118, 118, 18);
  ctx.textAlign = 'center';
  if (state.item) {
    const item = ITEMS[state.item];
    ctx.fillStyle = item.color;
    ctx.font = '900 52px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(item.icon, x + 59, y + 66);
    ctx.fillStyle = PAPER;
    ctx.font = '800 16px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(item.label, x + 59, y + 94);
    ctx.fillStyle = 'rgba(255,247,232,0.75)';
    ctx.font = '700 12px "Avenir Next", system-ui, sans-serif';
    ctx.fillText('SPACE', x + 59, y + 112);
  } else {
    ctx.strokeStyle = 'rgba(255,247,232,0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.roundRect(x + 16, y + 16, 86, 66, 12);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,247,232,0.65)';
    ctx.font = '800 14px "Avenir Next", system-ui, sans-serif';
    ctx.fillText('ITEM', x + 59, y + 104);
  }
  // Active-effect timers under the slot.
  const effects = [];
  if (state.shieldTimer > 0) effects.push(['SHIELD', state.shieldTimer / 8, '#4cc9f0']);
  if (state.starTimer > 0) effects.push(['STAR', state.starTimer / 6, '#ffe66d']);
  if (state.boostTimer > 0) effects.push(['BOOST', Math.min(1, state.boostTimer / 2.2), '#ffb703']);
  effects.forEach(([label, frac, color], i) => {
    const ey = y - 26 - i * 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = PAPER;
    ctx.font = '800 12px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(label, x + 2, ey + 4);
    ctx.fillStyle = 'rgba(255,247,232,0.25)';
    ctx.beginPath();
    ctx.roundRect(x + 58, ey - 6, 60, 9, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 58, ey - 6, 60 * Math.max(0, Math.min(1, frac)), 9, 4);
    ctx.fill();
  });
  ctx.textAlign = 'left';
}

function drawSpeedometer(ctx, state) {
  const cx = VIEW_W - 128;
  const cy = VIEW_H - 122;
  const r = 84;
  panel(ctx, cx - r - 14, cy - r - 6, (r + 14) * 2, r + 104, 22);
  const frac = Math.max(0, Math.min(1.12, state.speed / state.maxSpeed));
  const start = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,247,232,0.22)';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, start, start + sweep);
  ctx.stroke();
  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, '#2a9d8f');
  grad.addColorStop(0.65, '#ffb703');
  grad.addColorStop(1, '#e63946');
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, start, start + sweep * Math.min(1, frac));
  ctx.stroke();
  const kmh = Math.round((state.speed / state.maxSpeed) * 168);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAPER;
  ctx.font = '900 46px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(String(kmh), cx, cy + 24);
  ctx.font = '800 13px "Avenir Next", system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('KM/H', cx, cy + 46);
  // Drift meter.
  const meterW = 132;
  ctx.fillStyle = 'rgba(255,247,232,0.22)';
  ctx.beginPath();
  ctx.roundRect(cx - meterW / 2, cy + 58, meterW, 10, 5);
  ctx.fill();
  ctx.fillStyle = state.driftCharge >= 1 ? '#ffe66d' : '#4cc9f0';
  ctx.beginPath();
  ctx.roundRect(cx - meterW / 2, cy + 58, meterW * Math.min(1, state.driftCharge), 10, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,247,232,0.8)';
  ctx.font = '700 11px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(state.driftCharge >= 1 ? 'DRIFT BOOST READY' : 'DRIFT', cx, cy + 84);
  ctx.textAlign = 'left';
}

// Vertical progress rail: every kart as a dot on the way to the finish.
function drawProgressRail(ctx, state) {
  const x = VIEW_W - 44;
  const top = 168;
  const bottom = VIEW_H - 238;
  const total = state.track.length * TOTAL_LAPS;
  ctx.strokeStyle = 'rgba(255,247,232,0.45)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.stroke();
  // Chequered flag at the top.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#14202b' : PAPER;
      ctx.fillRect(x - 12 + i * 8, top - 22 + j * 8, 8, 8);
    }
  }
  const dot = (dist, color, radius, ring) => {
    const frac = Math.max(0, Math.min(1, dist / total));
    const y = bottom - frac * (bottom - top);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    if (ring) {
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  };
  for (const rival of state.rivals) dot(rival.total, rival.color, 7, false);
  dot(state.playerTotal, '#ffcf3f', 9, true);
}

function drawBanner(ctx, state) {
  if (!state.banner || state.bannerTimer <= 0) return;
  const alpha = Math.min(1, state.bannerTimer / 0.35);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = '900 64px "Avenir Next", system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(8, 28, 42, 0.75)';
  ctx.strokeText(state.banner, VIEW_W / 2, 196);
  ctx.fillStyle = state.bannerColor || '#ffe66d';
  ctx.fillText(state.banner, VIEW_W / 2, 196);
  if (state.bannerSub) {
    ctx.font = '800 24px "Avenir Next", system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(state.bannerSub, VIEW_W / 2, 234);
    ctx.fillStyle = PAPER;
    ctx.fillText(state.bannerSub, VIEW_W / 2, 234);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawTitle(ctx, state) {
  ctx.save();
  ctx.textAlign = 'center';
  // Ribbon behind the title.
  const w = 748;
  const x = (VIEW_W - w) / 2;
  ctx.fillStyle = 'rgba(8, 28, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, 64, w, 196, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 21px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('★  THE HARBOUR GRAND PRIX  ★', VIEW_W / 2, 106);
  ctx.font = '900 57px "Avenir Next", system-ui, sans-serif';
  const grad = ctx.createLinearGradient(0, 116, 0, 196);
  grad.addColorStop(0, '#fff7e8');
  grad.addColorStop(0.55, '#ffd166');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  ctx.fillText('SALTWIND SPEEDWAY', VIEW_W / 2, 188);
  ctx.fillStyle = PAPER;
  ctx.font = '700 20px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('Three laps · five rivals · drift, grab boxes, finish first', VIEW_W / 2, 232);
  if (Math.floor(state.time * 1.6) % 2 === 0 || state.shotMode) {
    ctx.font = '900 30px "Avenir Next", system-ui, sans-serif';
    ctx.fillStyle = '#ffe66d';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(8,28,42,0.8)';
    ctx.strokeText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 636);
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_W / 2, 636);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countdown);
  const frac = state.countdown - Math.floor(state.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  if (state.phase === 'countdown' && n >= 1 && n <= 3) {
    const scale = 1 + (1 - frac) * 0.35;
    ctx.translate(VIEW_W / 2, 300);
    ctx.scale(scale, scale);
    ctx.font = '900 150px "Avenir Next", system-ui, sans-serif';
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(8,28,42,0.8)';
    ctx.strokeText(String(n), 0, 52);
    ctx.fillStyle = '#ff6b4a';
    ctx.fillText(String(n), 0, 52);
  } else if (state.phase === 'racing' && state.goTimer > 0) {
    ctx.font = '900 120px "Avenir Next", system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(8,28,42,0.8)';
    ctx.strokeText('GO!', VIEW_W / 2, 330);
    ctx.fillStyle = '#7bf1a8';
    ctx.fillText('GO!', VIEW_W / 2, 330);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawFinish(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 18, 28, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560;
  const h = 470;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2 - 10;
  panel(ctx, x, y, w, h, 26);
  ctx.textAlign = 'center';
  const won = state.finishRank === 1;
  ctx.fillStyle = won ? '#ffe66d' : PAPER;
  ctx.font = '900 58px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(won ? '🏆 YOU WIN!' : `FINISHED ${ordinal(state.finishRank).toUpperCase()}`, VIEW_W / 2, y + 76);
  ctx.fillStyle = 'rgba(255,247,232,0.9)';
  ctx.font = '700 21px "Avenir Next", system-ui, sans-serif';
  ctx.fillText(`Race time ${formatTime(state.raceTime)} · Best lap ${formatTime(state.bestLap)}`, VIEW_W / 2, y + 112);
  // Standings.
  const rows = state.standings;
  rows.forEach((row, i) => {
    const ry = y + 146 + i * 44;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.22)';
      ctx.beginPath();
      ctx.roundRect(x + 34, ry - 28, w - 68, 40, 10);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(x + 72, ry - 8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.font = '800 24px "Avenir Next", system-ui, sans-serif';
    ctx.fillText(`${i + 1}.  ${row.name}${row.isPlayer ? '  (you)' : ''}`, x + 96, ry);
    ctx.textAlign = 'right';
    ctx.font = '700 20px ui-monospace, Menlo, monospace';
    ctx.fillStyle = 'rgba(255,247,232,0.85)';
    ctx.fillText(row.gap, x + w - 52, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe66d';
  ctx.font = '900 24px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('PRESS R TO RACE AGAIN', VIEW_W / 2, y + h - 28);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 18, 28, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAPER;
  ctx.font = '900 72px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '700 24px "Avenir Next", system-ui, sans-serif';
  ctx.fillText('Press P to keep racing', VIEW_W / 2, VIEW_H / 2 + 48);
  ctx.restore();
  ctx.textAlign = 'left';
}

export function drawHud(ctx, state) {
  drawLapAndPosition(ctx, state);
  drawClock(ctx, state);
  drawItemSlot(ctx, state);
  drawSpeedometer(ctx, state);
  drawProgressRail(ctx, state);
  if (state.phase !== 'finished') drawBanner(ctx, state);
  if (state.phase === 'ready') drawTitle(ctx, state);
  if (state.phase === 'countdown' || state.goTimer > 0) drawCountdown(ctx, state);
  if (state.phase === 'finished') drawFinish(ctx, state);
  if (state.paused) drawPaused(ctx);
  if (state.muted) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,247,232,0.85)';
    ctx.font = '800 15px "Avenir Next", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', VIEW_W - 24, VIEW_H - 18);
    ctx.restore();
  }
}

export { INK };
