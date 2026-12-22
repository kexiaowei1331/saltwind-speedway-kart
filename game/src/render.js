// render.js — draws Saltwind Speedway: a pseudo-3D sunset harbour
// circuit. Road, karts, palms, item boxes and the lighthouse are all
// procedural canvas shapes; the game ships no image files.

import { SEGMENT_LENGTH, ROAD_WIDTH, findSegment } from './track.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
const DRAW_DISTANCE = 170;
const FOG_DENSITY = 4.2;

const PALETTE = [
  { road: '#4a4e69', rumble: '#e63946', ground: '#e9c46a', lane: '#f4f1de' },
  { road: '#43465f', rumble: '#f4f1de', ground: '#dfb95c', lane: null },
];

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(VIEW_W / 2 + (p.screen.scale * p.camera.x * VIEW_W) / 2);
  p.screen.y = Math.round(VIEW_H / 2 - (p.screen.scale * p.camera.y * VIEW_H) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_WIDTH * VIEW_W) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ---------------------------------------------------------------- sky
function drawSky(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  sky.addColorStop(0, '#2b4c7e');
  sky.addColorStop(0.42, '#7e6aa8');
  sky.addColorStop(0.72, '#e8836b');
  sky.addColorStop(1, '#f7b267');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun, low over the harbour, drifting slowly against the curves.
  const sunX = VIEW_W * 0.72 - (state.skyOffset % 900);
  const sunY = VIEW_H * 0.4;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  glow.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  glow.addColorStop(0.25, 'rgba(255, 183, 110, 0.55)');
  glow.addColorStop(1, 'rgba(255, 183, 110, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
  ctx.fill();

  // Clouds: flat-bottomed ellipses at two parallax depths.
  ctx.fillStyle = 'rgba(255, 214, 190, 0.75)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 263 - state.skyOffset * 0.35) % 1500 + 1500) % 1500 - 110;
    const cy = 46 + (i % 4) * 44;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 86 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 52 * s, cy + 6, 58 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 56 * s, cy + 8, 50 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant headlands and the harbour town silhouette.
  drawHills(ctx, state.hillOffset, VIEW_H * 0.52, 92, '#5b4a7a');
  drawHills(ctx, state.hillOffset * 1.7 + 400, VIEW_H * 0.56, 58, '#3d3461');
  drawTown(ctx, state.hillOffset * 2.6);

  // Sea band with a glitter path under the sun.
  const sea = ctx.createLinearGradient(0, VIEW_H * 0.54, 0, VIEW_H * 0.66);
  sea.addColorStop(0, '#e8906f');
  sea.addColorStop(0.35, '#7e7fa8');
  sea.addColorStop(1, '#2e6f8e');
  ctx.fillStyle = sea;
  ctx.fillRect(0, VIEW_H * 0.545, VIEW_W, VIEW_H * 0.12);
  ctx.fillStyle = 'rgba(255, 233, 176, 0.5)';
  for (let i = 0; i < 26; i++) {
    const y = VIEW_H * 0.55 + i * 3.4;
    const w = 26 + i * 7 + ((i * 53) % 40);
    const x = sunX - w / 2 + Math.sin(state.time * 1.6 + i * 1.7) * 12;
    ctx.fillRect(x, y, w, 2);
  }

  // Sand base under everything the road does not cover.
  ctx.fillStyle = '#e9c46a';
  ctx.fillRect(0, VIEW_H * 0.66, VIEW_W, VIEW_H * 0.34);
}

function drawHills(ctx, offset, baseY, amp, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= VIEW_W; x += 32) {
    const t = (x + offset) / 340;
    const y = baseY - Math.abs(Math.sin(t)) * amp - Math.sin(t * 2.7) * amp * 0.22;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawTown(ctx, offset) {
  const baseY = VIEW_H * 0.555;
  ctx.fillStyle = '#2c2a4a';
  for (let i = 0; i < 22; i++) {
    const x = ((i * 137 - offset) % 1500 + 1500) % 1500 - 110;
    const w = 34 + (i % 4) * 12;
    const h = 20 + ((i * 29) % 46);
    ctx.fillRect(x, baseY - h, w, h);
    ctx.beginPath(); // roof
    ctx.moveTo(x - 3, baseY - h);
    ctx.lineTo(x + w / 2, baseY - h - 12 - (i % 3) * 4);
    ctx.lineTo(x + w + 3, baseY - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
    for (let wy = 0; wy < 3; wy++) {
      for (let wx = 0; wx < 2; wx++) {
        if ((i + wy + wx) % 3 !== 0) ctx.fillRect(x + 7 + wx * 15, baseY - h + 8 + wy * 13, 5, 7);
      }
    }
    ctx.fillStyle = '#2c2a4a';
  }
}

// ------------------------------------------------------------- sprites
function drawPalm(ctx, x, y, w) {
  const h = w * 1.9;
  ctx.strokeStyle = '#7a4a2b';
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.12, y - h * 0.55, x + w * 0.3, y - h);
  ctx.stroke();
  const tx = x + w * 0.3;
  const ty = y - h;
  ctx.strokeStyle = '#2a9d5f';
  ctx.lineWidth = Math.max(2, w * 0.05);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + i * 0.14);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(
      tx + Math.cos(a) * w * 0.55, ty - Math.sin(a) * w * 0.5,
      tx + Math.cos(a) * w * 0.95, ty - Math.sin(a) * w * 0.42 + w * 0.34,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#5b3a1e';
  ctx.beginPath();
  ctx.arc(tx - w * 0.07, ty + w * 0.06, w * 0.07, 0, Math.PI * 2);
  ctx.arc(tx + w * 0.08, ty + w * 0.07, w * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

function drawLamp(ctx, x, y, w) {
  const h = w * 2.6;
  ctx.strokeStyle = '#22333f';
  ctx.lineWidth = Math.max(2, w * 0.06);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.quadraticCurveTo(x, y - h - w * 0.22, x + w * 0.34, y - h - w * 0.2);
  ctx.stroke();
  const glow = ctx.createRadialGradient(x + w * 0.38, y - h - w * 0.16, 2, x + w * 0.38, y - h - w * 0.16, w * 0.55);
  glow.addColorStop(0, 'rgba(255, 230, 160, 0.95)');
  glow.addColorStop(1, 'rgba(255, 230, 160, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - w * 0.2, y - h - w * 0.75, w * 1.2, w * 1.2);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(x + w * 0.38, y - h - w * 0.16, Math.max(2, w * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

function drawSign(ctx, x, y, w, curve) {
  const h = w * 1.15;
  ctx.fillStyle = '#5b4636';
  ctx.fillRect(x - w * 0.04, y - h, w * 0.08, h);
  ctx.fillStyle = '#0e7c86';
  roundRect(ctx, x - w * 0.52, y - h - w * 0.52, w * 1.04, w * 0.56, w * 0.08);
  ctx.fill();
  ctx.strokeStyle = '#f4f1de';
  ctx.lineWidth = Math.max(1.5, w * 0.045);
  roundRect(ctx, x - w * 0.46, y - h - w * 0.46, w * 0.92, w * 0.44, w * 0.06);
  ctx.stroke();
  // Arrow pointing the way the road bends.
  const dir = curve < -0.4 ? -1 : 1;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(2, w * 0.09);
  ctx.beginPath();
  ctx.moveTo(x - dir * w * 0.3, y - h - w * 0.24);
  ctx.lineTo(x + dir * w * 0.28, y - h - w * 0.24);
  ctx.moveTo(x + dir * w * 0.1, y - h - w * 0.38);
  ctx.lineTo(x + dir * w * 0.3, y - h - w * 0.24);
  ctx.lineTo(x + dir * w * 0.1, y - h - w * 0.1);
  ctx.stroke();
}

function drawBuoy(ctx, x, y, w) {
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.3, y);
  ctx.lineTo(x, y - w * 0.95);
  ctx.lineTo(x + w * 0.3, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4f1de';
  ctx.fillRect(x - w * 0.17, y - w * 0.52, w * 0.34, w * 0.18);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(x, y - w * 1.02, Math.max(2, w * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

function drawCrate(ctx, x, y, w) {
  ctx.fillStyle = '#a9744f';
  ctx.fillRect(x - w * 0.42, y - w * 0.62, w * 0.84, w * 0.62);
  ctx.fillStyle = '#8a5a3b';
  ctx.fillRect(x - w * 0.42, y - w * 0.62, w * 0.84, w * 0.1);
  ctx.strokeStyle = '#6e452a';
  ctx.lineWidth = Math.max(1.5, w * 0.04);
  ctx.strokeRect(x - w * 0.42, y - w * 0.62, w * 0.84, w * 0.62);
  ctx.beginPath();
  ctx.moveTo(x - w * 0.42, y - w * 0.62);
  ctx.lineTo(x + w * 0.42, y);
  ctx.moveTo(x + w * 0.42, y - w * 0.62);
  ctx.lineTo(x - w * 0.42, y);
  ctx.stroke();
  ctx.fillStyle = '#b98a5e';
  ctx.fillRect(x - w * 0.3, y - w * 1.08, w * 0.6, w * 0.46);
  ctx.strokeRect(x - w * 0.3, y - w * 1.08, w * 0.6, w * 0.46);
}

function drawRock(ctx, x, y, w) {
  ctx.fillStyle = '#6d6875';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.55, y);
  ctx.lineTo(x - w * 0.34, y - w * 0.5);
  ctx.lineTo(x + w * 0.05, y - w * 0.72);
  ctx.lineTo(x + w * 0.48, y - w * 0.34);
  ctx.lineTo(x + w * 0.58, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8d8798';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.34, y - w * 0.5);
  ctx.lineTo(x + w * 0.05, y - w * 0.72);
  ctx.lineTo(x + w * 0.2, y - w * 0.3);
  ctx.lineTo(x - w * 0.1, y - w * 0.18);
  ctx.closePath();
  ctx.fill();
}

function drawLighthouse(ctx, x, y, w, time) {
  const h = w * 3.1;
  const bw = w * 0.62;
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5;
    const t1 = (i + 1) / 5;
    const w0 = bw * (1 - t0 * 0.42);
    const w1 = bw * (1 - t1 * 0.42);
    ctx.fillStyle = i % 2 === 0 ? '#f4f1de' : '#e63946';
    polygon(ctx,
      x - w0 / 2, y - h * t0, x + w0 / 2, y - h * t0,
      x + w1 / 2, y - h * t1, x - w1 / 2, y - h * t1,
      ctx.fillStyle);
  }
  ctx.fillStyle = '#22333f';
  ctx.fillRect(x - bw * 0.34, y - h - w * 0.34, bw * 0.68, w * 0.36);
  ctx.beginPath();
  ctx.moveTo(x - bw * 0.44, y - h - w * 0.34);
  ctx.lineTo(x, y - h - w * 0.72);
  ctx.lineTo(x + bw * 0.44, y - h - w * 0.34);
  ctx.closePath();
  ctx.fill();
  // Rotating beam.
  const beamA = Math.sin(time * 0.7) * 0.5;
  const bx = x + Math.cos(beamA) * w * 3.4;
  const by = y - h - w * 0.16 + Math.sin(beamA) * w * 0.8;
  const beam = ctx.createLinearGradient(x, y - h, bx, by);
  beam.addColorStop(0, 'rgba(255, 240, 180, 0.5)');
  beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x, y - h - w * 0.3);
  ctx.lineTo(bx, by - w * 0.5);
  ctx.lineTo(bx, by + w * 0.5);
  ctx.lineTo(x, y - h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(x, y - h - w * 0.16, Math.max(2, w * 0.11), 0, Math.PI * 2);
  ctx.fill();
}

function drawFerry(ctx, x, y, w) {
  const hullW = w * 3.4;
  ctx.fillStyle = '#1d3557';
  polygon(ctx, x - hullW / 2, y - w * 0.5, x + hullW / 2, y - w * 0.5,
    x + hullW * 0.38, y, x - hullW * 0.38, y, '#1d3557');
  ctx.fillStyle = '#f4f1de';
  ctx.fillRect(x - hullW * 0.36, y - w * 1.15, hullW * 0.72, w * 0.65);
  ctx.fillStyle = '#e63946';
  ctx.fillRect(x - hullW * 0.36, y - w * 1.28, hullW * 0.72, w * 0.14);
  ctx.fillStyle = '#22333f';
  ctx.fillRect(x + hullW * 0.2, y - w * 1.75, w * 0.34, w * 0.62);
  ctx.fillStyle = 'rgba(244, 241, 222, 0.85)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x + hullW * 0.24 + i * w * 0.3, y - w * 1.95 - i * w * 0.22, w * (0.16 + i * 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 7; i++) ctx.fillRect(x - hullW * 0.3 + i * hullW * 0.1, y - w * 0.95, w * 0.16, w * 0.2);
}

const SPRITE_SIZE = {
  palm: 1150, lamp: 620, sign: 780, buoy: 560, crate: 820,
  rock: 900, lighthouse: 1250, ferry: 1500,
};

function drawSprite(ctx, seg, sprite, state) {
  const scale = seg.p1.screen.scale;
  const destX = seg.p1.screen.x + (scale * sprite.offset * ROAD_WIDTH * VIEW_W) / 2;
  const destY = seg.p1.screen.y;
  const w = (SPRITE_SIZE[sprite.kind] || 800) * scale * VIEW_W / 2;
  if (w < 2 || destY < 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, seg.clip);
  ctx.clip();
  switch (sprite.kind) {
    case 'palm': drawPalm(ctx, destX, destY, w); break;
    case 'lamp': drawLamp(ctx, destX, destY, w); break;
    case 'sign': drawSign(ctx, destX, destY, w, seg.curve); break;
    case 'buoy': drawBuoy(ctx, destX, destY, w); break;
    case 'crate': drawCrate(ctx, destX, destY, w); break;
    case 'rock': drawRock(ctx, destX, destY, w); break;
    case 'lighthouse': drawLighthouse(ctx, destX, destY, w, state.time); break;
    case 'ferry': drawFerry(ctx, destX, destY, w); break;
    default: break;
  }
  ctx.restore();
}

function drawGantry(ctx, seg, state) {
  const scale = seg.p1.screen.scale;
  const cx = seg.p1.screen.x;
  const y = seg.p1.screen.y;
  const roadW = seg.p1.screen.w;
  if (roadW < 30) return;
  const postH = roadW * 0.92;
  const postW = Math.max(3, roadW * 0.045);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, Math.max(seg.clip, y));
  ctx.clip();
  ctx.fillStyle = '#22333f';
  ctx.fillRect(cx - roadW - postW, y - postH, postW, postH);
  ctx.fillRect(cx + roadW, y - postH, postW, postH);
  // Chequered banner.
  const bannerH = roadW * 0.2;
  const bannerY = y - postH - bannerH;
  const cells = 16;
  const cellW = (roadW * 2 + postW * 2) / cells;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#14202b' : '#f4f1de';
      ctx.fillRect(cx - roadW - postW + i * cellW, bannerY + j * bannerH / 2, cellW + 1, bannerH / 2 + 1);
    }
  }
  ctx.fillStyle = '#0e7c86';
  const signH = roadW * 0.17;
  roundRect(ctx, cx - roadW * 0.62, bannerY - signH - 4, roadW * 1.24, signH, 6);
  ctx.fill();
  ctx.fillStyle = '#fff7e8';
  ctx.font = `800 ${Math.max(9, signH * 0.62)}px "Avenir Next", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SALTWIND SPEEDWAY', cx, bannerY - signH / 2 - 2);
  // Start lights while the grid is held.
  if (state.phase === 'countdown' || state.phase === 'ready') {
    const lit = state.phase === 'ready' ? 0 : Math.min(3, 4 - Math.ceil(state.countdown));
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(20,32,43,0.85)';
      ctx.beginPath();
      ctx.arc(cx + (i - 1) * roadW * 0.16, y - postH + bannerH * 0.9, Math.max(3, roadW * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawItemBox(ctx, seg, state) {
  if (!seg.item || seg.item.taken) return;
  const scale = seg.p1.screen.scale;
  const x = seg.p1.screen.x + (scale * seg.item.offset * ROAD_WIDTH * VIEW_W) / 2;
  const size = 560 * scale * VIEW_W / 2;
  if (size < 4) return;
  const bob = Math.sin(state.time * 3.2 + seg.index) * size * 0.12;
  const y = seg.p1.screen.y - size * 0.85 + bob;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, seg.clip);
  ctx.clip();
  const glow = ctx.createRadialGradient(x, y, 2, x, y, size * 1.15);
  glow.addColorStop(0, 'rgba(255, 214, 120, 0.75)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - size * 1.2, y - size * 1.2, size * 2.4, size * 2.4);
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 2.4 + seg.index) * 0.16);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffe66d');
  grad.addColorStop(0.55, '#ffb703');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.18);
  ctx.fill();
  ctx.strokeStyle = '#fff7e8';
  ctx.lineWidth = Math.max(1.5, size * 0.06);
  roundRect(ctx, -size * 0.38, -size * 0.38, size * 0.76, size * 0.76, size * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#7c3f00';
  ctx.font = `900 ${size * 0.62}px "Avenir Next", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.04);
  ctx.restore();
}

function drawSlick(ctx, seg, offset) {
  const scale = seg.p1.screen.scale;
  const x = seg.p1.screen.x + (scale * offset * ROAD_WIDTH * VIEW_W) / 2;
  const w = 780 * scale * VIEW_W / 2;
  if (w < 4) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW_W, seg.clip);
  ctx.clip();
  ctx.fillStyle = 'rgba(18, 18, 30, 0.88)';
  ctx.beginPath();
  ctx.ellipse(x, seg.p1.screen.y - w * 0.05, w * 0.5, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 160, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.14, seg.p1.screen.y - w * 0.1, w * 0.2, w * 0.05, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- kart
export function drawKart(ctx, x, y, w, look, opts = {}) {
  const h = w * 0.62;
  ctx.save();
  ctx.translate(x, y);
  if (opts.spin) ctx.rotate(opts.spin);
  ctx.rotate((opts.lean || 0) * 0.06);
  const squash = 1 + (opts.bounce || 0) * 0.02;
  ctx.scale(1, squash);

  // Shadow.
  ctx.fillStyle = 'rgba(20, 24, 40, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boost flames behind the exhausts.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const fx = side * w * 0.2;
      const flame = ctx.createLinearGradient(fx, -h * 0.2, fx, h * 0.28);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.4, '#ffb703');
      flame.addColorStop(1, 'rgba(251, 133, 0, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.07, -h * 0.18);
      ctx.lineTo(fx + w * 0.07, -h * 0.18);
      ctx.lineTo(fx, h * (0.3 + Math.random() * 0.12));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Rear wheels.
  for (const side of [-1, 1]) {
    const wx = side * w * 0.42;
    ctx.fillStyle = '#17171f';
    roundRect(ctx, wx - w * 0.11, -h * 0.42, w * 0.22, h * 0.44, w * 0.06);
    ctx.fill();
    ctx.fillStyle = '#3a3a48';
    roundRect(ctx, wx - w * 0.075, -h * 0.36, w * 0.15, h * 0.3, w * 0.04);
    ctx.fill();
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath();
    ctx.arc(wx, -h * 0.2, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }

  // Body shell.
  const bodyGrad = ctx.createLinearGradient(0, -h, 0, 0);
  bodyGrad.addColorStop(0, look.color);
  bodyGrad.addColorStop(1, look.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -h * 0.12);
  ctx.quadraticCurveTo(-w * 0.48, -h * 0.52, -w * 0.3, -h * 0.6);
  ctx.lineTo(w * 0.3, -h * 0.6);
  ctx.quadraticCurveTo(w * 0.48, -h * 0.52, w * 0.46, -h * 0.12);
  ctx.quadraticCurveTo(0, h * 0.02, -w * 0.46, -h * 0.12);
  ctx.closePath();
  ctx.fill();

  // Racing stripe and number roundel.
  ctx.fillStyle = 'rgba(255, 247, 232, 0.92)';
  ctx.fillRect(-w * 0.07, -h * 0.6, w * 0.14, h * 0.46);
  ctx.beginPath();
  ctx.arc(0, -h * 0.34, w * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.dark;
  ctx.font = `900 ${w * 0.15}px "Avenir Next", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(opts.number || 7), 0, -h * 0.33);

  // Seat back and driver.
  ctx.fillStyle = '#22333f';
  roundRect(ctx, -w * 0.2, -h * 0.86, w * 0.4, h * 0.34, w * 0.08);
  ctx.fill();
  ctx.fillStyle = look.dark;
  roundRect(ctx, -w * 0.16, -h * 0.78, w * 0.32, h * 0.26, w * 0.07);
  ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = look.color;
  ctx.lineWidth = Math.max(2, w * 0.055);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.14, -h * 0.72);
    ctx.lineTo(side * w * 0.24, -h * 0.58);
    ctx.stroke();
  }
  // Helmet.
  const helmetGrad = ctx.createRadialGradient(-w * 0.05, -h * 1.02, w * 0.03, 0, -h * 0.94, w * 0.2);
  helmetGrad.addColorStop(0, '#ffffff');
  helmetGrad.addColorStop(0.35, look.helmet);
  helmetGrad.addColorStop(1, look.dark);
  ctx.fillStyle = helmetGrad;
  ctx.beginPath();
  ctx.arc(0, -h * 0.94, w * 0.165, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.arc(0, -h * 0.94, w * 0.165, Math.PI * 1.15, Math.PI * 1.85);
  ctx.lineTo(0, -h * 0.94);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 32, 43, 0.85)';
  roundRect(ctx, -w * 0.13, -h * 0.99, w * 0.26, h * 0.09, w * 0.04);
  ctx.fill();

  // Rear spoiler on two struts, below the helmet line.
  ctx.fillStyle = '#22333f';
  ctx.fillRect(-w * 0.3, -h * 0.62, w * 0.05, h * 0.2);
  ctx.fillRect(w * 0.25, -h * 0.62, w * 0.05, h * 0.2);
  const spoilerGrad = ctx.createLinearGradient(-w * 0.5, 0, w * 0.5, 0);
  spoilerGrad.addColorStop(0, look.dark);
  spoilerGrad.addColorStop(0.5, look.color);
  spoilerGrad.addColorStop(1, look.dark);
  ctx.fillStyle = spoilerGrad;
  roundRect(ctx, -w * 0.5, -h * 0.72, w, h * 0.11, w * 0.04);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,247,232,0.9)';
  ctx.font = `800 ${Math.max(6, w * 0.055)}px "Avenir Next", system-ui, sans-serif`;
  if (w > 90) ctx.fillText('SALTWIND', 0, -h * 0.66);

  // Exhausts.
  ctx.fillStyle = '#90a4ae';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * w * 0.2, -h * 0.16, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#37474f';
    ctx.beginPath();
    ctx.arc(side * w * 0.2, -h * 0.16, w * 0.028, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#90a4ae';
  }

  // Shield bubble / star sparkle.
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(76, 201, 240, 0.85)';
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.fillStyle = 'rgba(76, 201, 240, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.52, w * 0.62, h * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (opts.star) {
    ctx.fillStyle = '#ffe66d';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + performance.now() / 240;
      const sx = Math.cos(a) * w * 0.58;
      const sy = -h * 0.55 + Math.sin(a) * h * 0.62;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2, w * 0.028), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (opts.name && w > 46) {
    ctx.save();
    ctx.font = `700 ${Math.min(19, Math.max(11, w * 0.09))}px "Avenir Next", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(opts.name).width + 16;
    ctx.fillStyle = 'rgba(10, 30, 44, 0.62)';
    roundRect(ctx, x - tw / 2, y - h * 1.32 - 22, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.name, x, y - h * 1.32 - 10);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- road
function renderSegment(ctx, seg) {
  const c = PALETTE[seg.color];
  const p1 = seg.p1.screen;
  const p2 = seg.p2.screen;
  const r1 = p1.w * 1.14;
  const r2 = p2.w * 1.14;
  const l1 = p1.w / 42;
  const l2 = p2.w / 42;

  ctx.fillStyle = c.ground;
  ctx.fillRect(0, p2.y, VIEW_W, p1.y - p2.y);

  polygon(ctx, p1.x - r1, p1.y, p1.x + r1, p1.y, p2.x + r2, p2.y, p2.x - r2, p2.y, c.rumble);
  polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c.road);

  // Start/finish chequers across the first two segments.
  if (seg.index < 2) {
    const cells = 12;
    for (let i = 0; i < cells; i++) {
      const t0 = i / cells;
      const t1 = (i + 1) / cells;
      const x1a = p1.x - p1.w + t0 * p1.w * 2;
      const x1b = p1.x - p1.w + t1 * p1.w * 2;
      const x2a = p2.x - p2.w + t0 * p2.w * 2;
      const x2b = p2.x - p2.w + t1 * p2.w * 2;
      polygon(ctx, x1a, p1.y, x1b, p1.y, x2b, p2.y, x2a, p2.y,
        (i + seg.index) % 2 === 0 ? '#14202b' : '#f4f1de');
    }
    return;
  }

  if (c.lane) {
    const lanew1 = (p1.w * 2) / 3;
    const lanew2 = (p2.w * 2) / 3;
    let lx1 = p1.x - p1.w + lanew1;
    let lx2 = p2.x - p2.w + lanew2;
    for (let lane = 1; lane < 3; lane++) {
      polygon(ctx, lx1 - l1 / 2, p1.y, lx1 + l1 / 2, p1.y,
        lx2 + l2 / 2, p2.y, lx2 - l2 / 2, p2.y, c.lane);
      lx1 += lanew1;
      lx2 += lanew2;
    }
  }
}

export function drawScene(ctx, state) {
  const { track } = state;
  const segments = track.segments;
  const position = state.position;
  const baseSegment = findSegment(track, position);
  const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = findSegment(track, position + PLAYER_Z);
  const playerPercent = ((position + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = playerSegment.p1.world.y +
    (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

  drawSky(ctx, state);

  // Place rivals and dropped slicks into their segments for this frame.
  for (const seg of segments) seg.cars.length = 0;
  for (const rival of state.rivals) {
    const seg = findSegment(track, rival.total);
    seg.cars.push(rival);
  }
  for (const slick of state.droppedSlicks) {
    const seg = findSegment(track, slick.total);
    seg.cars.push({ isSlick: true, offset: slick.offset, total: slick.total });
  }

  let maxy = VIEW_H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DISTANCE, 2));
    seg.clip = maxy;
    const camZ = position - (seg.looped ? track.length : 0);
    project(seg.p1, state.playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, camZ);
    project(seg.p2, state.playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, camZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) {
      continue;
    }
    renderSegment(ctx, seg);
    maxy = seg.p1.screen.y;
  }

  // Sprites, items and karts, far to near.
  for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    for (const sprite of seg.sprites) {
      if (sprite.kind === 'gantry') drawGantry(ctx, seg, state);
      else drawSprite(ctx, seg, sprite, state);
    }
    if (seg.slick) drawSlick(ctx, seg, seg.slick.offset);
    drawItemBox(ctx, seg, state);
    const cars = [...seg.cars].sort((a, b) => b.total - a.total);
    for (const car of cars) {
      if (car.isSlick) {
        drawSlick(ctx, seg, car.offset);
        continue;
      }
      const scale = seg.p1.screen.scale;
      const carX = seg.p1.screen.x + (scale * car.offset * ROAD_WIDTH * VIEW_W) / 2;
      const carY = seg.p1.screen.y;
      const carW = 640 * scale * VIEW_W / 2;
      if (carW < 3) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, VIEW_W, seg.clip);
      ctx.clip();
      drawKart(ctx, carX, carY, carW, car, {
        number: car.number,
        name: car.name,
        lean: car.lean || 0,
        bounce: Math.sin(state.time * 18 + car.number * 2) * 0.4,
        boost: car.boostTimer > 0,
        spin: car.spinTimer > 0 ? Math.sin(state.time * 22) * 0.5 : 0,
      });
      ctx.restore();
    }
    if (seg.fog < 0.98) {
      ctx.fillStyle = `rgba(247, 178, 103, ${(1 - seg.fog) * 0.55})`;
      ctx.fillRect(0, seg.p2.screen.y, VIEW_W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }

  // Skid marks and particles under / behind the player kart.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The player kart, big in the foreground.
  const speedPercent = state.speed / state.maxSpeed;
  const bounce = Math.sin(state.time * (10 + speedPercent * 26)) * speedPercent * 2.2;
  const kartW = 330;
  const kartX = VIEW_W / 2 + state.steerVisual * 26;
  const kartY = VIEW_H - 26 + bounce;
  drawKart(ctx, kartX, kartY, kartW, state.playerLook, {
    number: 7,
    lean: state.steerVisual + (state.drifting ? state.driftDir * 0.9 : 0),
    bounce: Math.sin(state.time * 20) * speedPercent,
    boost: state.boostTimer > 0 || state.starTimer > 0,
    shield: state.shieldTimer > 0,
    star: state.starTimer > 0,
    spin: state.spinTimer > 0 ? Math.sin(state.time * 20) * 0.6 : 0,
  });

  // Boost speed lines.
  if (state.boostTimer > 0 || state.starTimer > 0) {
    ctx.strokeStyle = 'rgba(255, 247, 232, 0.4)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? 0 : VIEW_W;
      const y = ((i * 173 + state.time * 900) % VIEW_H);
      const len = 90 + (i % 4) * 46;
      ctx.beginPath();
      ctx.moveTo(side, y);
      ctx.lineTo(side + (side === 0 ? len : -len), y + 14);
      ctx.stroke();
    }
  }

  // Vignette.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(6, 18, 28, 0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
