// main.js — Saltwind Speedway game logic: driving, drifting, items,
// five rival karts, laps and the finish. Rendering lives in render.js,
// the circuit in track.js, sound in audio.js, overlays in hud.js.

import { buildTrack, findSegment, itemForPickup, RIVALS, TOTAL_LAPS, SEGMENT_LENGTH } from './track.js';
import { drawScene, PLAYER_Z } from './render.js';
import { drawHud, formatTime } from './hud.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();

const MAX_SPEED = 7200;              // world units per second
const ACCEL = MAX_SPEED / 3.6;
const BRAKING = -MAX_SPEED * 0.95;
const DECEL = -MAX_SPEED / 6;
const OFFROAD_LIMIT = MAX_SPEED / 3.4;
const OFFROAD_DECEL = -MAX_SPEED / 1.1;
const CENTRIFUGAL = 0.31;

const PLAYER_LOOK = { color: '#0e7c86', dark: '#084c55', helmet: '#ffd166' };

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function overlap(x1, w1, x2, w2) {
  return Math.abs(x1 - x2) < (w1 + w2) / 2;
}

function freshRivals() {
  const grid = [
    { total: 3050, offset: 0.0 },
    { total: 2450, offset: -0.48 },
    { total: 1850, offset: 0.48 },
    { total: 1250, offset: -0.48 },
    { total: 650, offset: 0.48 },
  ];
  return RIVALS.map((r, i) => ({
    ...r,
    number: i + 2,
    total: grid[i].total,
    offset: grid[i].offset,
    lane: grid[i].offset,
    speed: 0,
    lean: 0,
    spinTimer: 0,
    boostTimer: 0,
    boostCooldown: 14 + i * 7,
    finishTime: null,
    slickCooldown: 0,
  }));
}

function freshState() {
  const track = buildTrack();
  return {
    track,
    phase: 'ready',            // ready | countdown | racing | finished
    paused: false,
    shotMode: false,
    time: 0,
    position: 0,               // player z within the lap
    playerTotal: 0,            // player distance over the whole race
    playerX: 0,
    playerLook: PLAYER_LOOK,
    speed: 0,
    maxSpeed: MAX_SPEED,
    steerVisual: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    lap: 1,
    lapStartTime: 0,
    raceTime: 0,
    bestLap: null,
    lastLap: null,
    positionRank: 6,
    finishRank: null,
    standings: [],
    item: null,
    pickups: 0,
    boostTimer: 0,
    shieldTimer: 0,
    starTimer: 0,
    spinTimer: 0,
    slickCooldown: 0,
    bumpCooldown: 0,
    countdown: 3.999,
    lastCount: 4,
    goTimer: 0,
    banner: '',
    bannerSub: '',
    bannerTimer: 0,
    bannerColor: '#ffe66d',
    skyOffset: 0,
    hillOffset: 0,
    rivals: freshRivals(),
    droppedSlicks: [],
    particles: [],
    muted: false,
  };
}

let state = freshState();
const keys = new Set();
let pointerSteer = 0;
let pointerGas = false;

function showBanner(text, sub = '', color = '#ffe66d', seconds = 2.2) {
  state.banner = text;
  state.bannerSub = sub;
  state.bannerColor = color;
  state.bannerTimer = seconds;
}

function startCountdown() {
  const keepShot = state.shotMode;
  state = freshState();
  state.shotMode = keepShot;
  state.phase = 'countdown';
  state.countdown = 3.999;
  state.lastCount = 4;
  audio.ensure();
  audio.startEngine();
}

function useItem() {
  if (state.phase !== 'racing' || state.spinTimer > 0) return;
  if (!state.item) {
    audio.tone(520, 0.12, { type: 'square', gain: 0.08 });
    return;
  }
  const item = state.item;
  state.item = null;
  if (item === 'turbo') {
    state.boostTimer = Math.max(state.boostTimer, 2.2);
    showBanner('TURBO!', '', '#ffb703', 1.1);
    audio.boost();
  } else if (item === 'shield') {
    state.shieldTimer = 8;
    showBanner('SHIELD UP', 'Oil and bumps cannot spin you', '#4cc9f0', 1.4);
    audio.shield();
  } else if (item === 'star') {
    state.starTimer = 6;
    state.boostTimer = Math.max(state.boostTimer, 1.2);
    showBanner('★ STAR POWER ★', 'Bump rivals aside!', '#ffe66d', 1.6);
    audio.boost();
    audio.lap(true);
  } else if (item === 'oil') {
    state.droppedSlicks.push({
      total: Math.max(0, state.playerTotal - 850),
      offset: clamp(state.playerX, -0.8, 0.8),
    });
    showBanner('OIL DROPPED', 'Mind the kart behind you…', '#cfd8dc', 1.2);
    audio.tone(300, 0.2, { type: 'triangle', gain: 0.14, slideTo: 160 });
  }
}

function spinPlayer() {
  if (state.shieldTimer > 0 || state.starTimer > 0 || state.spinTimer > 0) return;
  state.spinTimer = 1.15;
  state.drifting = false;
  state.driftCharge = 0;
  showBanner('SPUN OUT!', '', '#ff8fa3', 1.3);
  audio.spin();
}

function spawnParticles(kind, count) {
  const baseX = 640 + state.steerVisual * 26;
  const baseY = 694;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const conf = {
      drift: { color: state.driftCharge >= 1 ? '#ffe66d' : '#bfe9ff', size: 3 + Math.random() * 4, vx: side * (60 + Math.random() * 130), vy: -(20 + Math.random() * 70), life: 0.45 },
      sand: { color: '#e9c46a', size: 4 + Math.random() * 6, vx: side * (40 + Math.random() * 90), vy: -(30 + Math.random() * 80), life: 0.6 },
      boost: { color: '#ffb703', size: 4 + Math.random() * 5, vx: side * 30, vy: 160 + Math.random() * 120, life: 0.35 },
      splash: { color: '#ffffff', size: 3 + Math.random() * 4, vx: side * (80 + Math.random() * 120), vy: -(60 + Math.random() * 90), life: 0.5 },
    }[kind];
    state.particles.push({
      x: baseX + side * 138,
      y: baseY - 18,
      vx: conf.vx - state.steerVisual * 60,
      vy: conf.vy,
      life: conf.life * (0.7 + Math.random() * 0.6),
      color: conf.color,
      size: conf.size,
    });
  }
  if (state.particles.length > 340) state.particles.splice(0, state.particles.length - 340);
}

function updateRank() {
  let rank = 1;
  for (const rival of state.rivals) {
    if (rival.total > state.playerTotal) rank++;
  }
  state.positionRank = rank;
}

function finishRace() {
  state.phase = 'finished';
  const rows = [
    { name: 'You', color: PLAYER_LOOK.color, total: state.playerTotal, isPlayer: true, finishTime: state.raceTime },
    ...state.rivals.map((r) => ({
      name: r.name, color: r.color, total: r.total, isPlayer: false, finishTime: r.finishTime,
    })),
  ].sort((a, b) => b.total - a.total);
  const winner = rows[0];
  state.finishRank = rows.findIndex((r) => r.isPlayer) + 1;
  state.standings = rows.map((row) => {
    let gap;
    if (row === winner) gap = formatTime(row.finishTime ?? state.raceTime);
    else if (row.finishTime != null && winner.finishTime != null) gap = `+${(row.finishTime - winner.finishTime).toFixed(1)}s`;
    else gap = `+${Math.max(0.1, (winner.total - row.total) / (MAX_SPEED * 0.82)).toFixed(1)}s`;
    return { ...row, gap };
  });
  showBanner(state.finishRank === 1 ? 'FINISH — 1ST!' : `FINISH — ${state.finishRank}TH`, '', '#ffe66d', 3);
  audio.fanfare(state.finishRank === 1);
  audio.stopEngine();
}

function updateRivals(dt) {
  const raceDistance = state.track.length * TOTAL_LAPS;
  for (const rival of state.rivals) {
    const seg = findSegment(state.track, rival.total);
    let target = MAX_SPEED * rival.skill * (1 - Math.min(0.3, Math.abs(seg.curve) * 0.05));
    const diff = rival.total - state.playerTotal;
    if (diff > 11000) target *= 0.93;        // gentle rubber-banding
    else if (diff < -11000) target *= 1.06;
    rival.boostCooldown -= dt;
    if (rival.boostCooldown <= 0 && diff < 0 && rival.spinTimer <= 0) {
      rival.boostTimer = 1.6;
      rival.boostCooldown = 17 + rival.number * 3;
    }
    if (rival.boostTimer > 0) {
      rival.boostTimer -= dt;
      target = MAX_SPEED * 1.14;
    }
    if (rival.spinTimer > 0) {
      rival.spinTimer -= dt;
      target = MAX_SPEED * 0.12;
    }
    const rate = rival.speed < target ? ACCEL * 0.72 : MAX_SPEED * 0.8;
    rival.speed += clamp(target - rival.speed, -rate * dt, rate * dt);
    rival.total += rival.speed * dt;
    // Racing line: lean into the bend, keep a personal lane.
    const line = clamp(-seg.curve * 0.11, -0.62, 0.62) + rival.lane * 0.35;
    rival.offset += clamp(line - rival.offset, -dt * 0.55, dt * 0.55);
    rival.lean = clamp(-seg.curve * 0.22, -1, 1);
    rival.slickCooldown = Math.max(0, rival.slickCooldown - dt);
    if (rival.finishTime == null && rival.total >= raceDistance) {
      rival.finishTime = state.raceTime;
    }
    // Dropped oil catches rivals too.
    if (rival.slickCooldown <= 0) {
      for (const slick of state.droppedSlicks) {
        if (Math.abs(rival.total - slick.total) < 260 && overlap(rival.offset, 0.5, slick.offset, 0.55)) {
          rival.spinTimer = 1.3;
          rival.slickCooldown = 3;
          showBanner(`${rival.name.toUpperCase()} HIT YOUR OIL!`, '', '#7bf1a8', 1.4);
          audio.spin();
          break;
        }
      }
    }
  }
}

function updatePlayer(dt) {
  const playerSegment = findSegment(state.track, state.position + PLAYER_Z);
  const speedPercent = state.speed / MAX_SPEED;
  const steerInput = (keys.has('ArrowLeft') || keys.has('KeyA') ? -1 : 0) +
    (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) + pointerSteer;
  const steer = clamp(steerInput, -1, 1);
  state.steerVisual += (steer - state.steerVisual) * Math.min(1, dt * 10);

  const gas = keys.has('ArrowUp') || keys.has('KeyW') || pointerGas;
  const brake = keys.has('ArrowDown') || keys.has('KeyS');
  const wantDrift = keys.has('ShiftLeft') || keys.has('ShiftRight');

  // Drift: hold Shift through a bend to charge, release for boost.
  const canDrift = state.spinTimer <= 0 && steer !== 0 && speedPercent > 0.42;
  if (wantDrift && canDrift) {
    if (!state.drifting) {
      state.drifting = true;
      state.driftDir = steer;
      state.driftCharge = 0;
    }
    state.driftCharge = Math.min(1.25, state.driftCharge + dt / 1.05);
    spawnParticles('drift', 3);
    if (Math.random() < dt * 7) audio.drift();
  } else if (state.drifting) {
    state.drifting = false;
    if (state.driftCharge >= 1) {
      state.boostTimer = Math.max(state.boostTimer, 1.5);
      showBanner('DRIFT BOOST!', '', '#4cc9f0', 1.0);
      audio.boost();
    } else if (state.driftCharge >= 0.5) {
      state.boostTimer = Math.max(state.boostTimer, 0.65);
      audio.boost();
    }
    state.driftCharge = 0;
  }

  const dx = dt * (state.drifting ? 2.9 : 2.15) * Math.max(0.25, speedPercent);
  if (state.spinTimer > 0) {
    state.spinTimer -= dt;
    state.speed = Math.max(0, state.speed - MAX_SPEED * 0.85 * dt);
  } else {
    state.playerX += dx * steer;
    state.playerX -= dx * speedPercent * playerSegment.curve * CENTRIFUGAL;

    const boostCap = state.starTimer > 0 ? MAX_SPEED * 1.24
      : state.boostTimer > 0 ? MAX_SPEED * 1.32 : MAX_SPEED;
    if (gas || state.boostTimer > 0 || state.starTimer > 0) {
      state.speed += ACCEL * (state.boostTimer > 0 ? 1.7 : 1) * dt;
    } else {
      state.speed += DECEL * dt;
    }
    if (brake) state.speed += BRAKING * dt;
    if (state.drifting) state.speed -= MAX_SPEED * 0.06 * dt;
    state.speed = clamp(state.speed, 0, boostCap);
    if (state.boostTimer <= 0 && state.starTimer <= 0 && state.speed > MAX_SPEED) {
      state.speed = Math.max(MAX_SPEED, state.speed - MAX_SPEED * 0.5 * dt);
    }
  }

  // Sand slows you down; the sea wall stops you going further.
  if (Math.abs(state.playerX) > 1.04) {
    if (state.speed > OFFROAD_LIMIT) state.speed += OFFROAD_DECEL * dt;
    if (state.speed > MAX_SPEED * 0.2) spawnParticles('sand', 2);
  }
  state.playerX = clamp(state.playerX, -2.35, 2.35);

  state.boostTimer = Math.max(0, state.boostTimer - dt);
  state.shieldTimer = Math.max(0, state.shieldTimer - dt);
  state.starTimer = Math.max(0, state.starTimer - dt);
  state.slickCooldown = Math.max(0, state.slickCooldown - dt);
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
  if (state.boostTimer > 0) spawnParticles('boost', 2);

  const previousLap = state.lap;
  state.playerTotal += state.speed * dt;
  state.position = state.playerTotal % state.track.length;
  state.lap = Math.floor(state.playerTotal / state.track.length) + 1;

  if (state.lap !== previousLap && state.phase === 'racing') {
    const lapTime = state.raceTime - state.lapStartTime;
    state.lastLap = lapTime;
    if (state.bestLap == null || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lapStartTime = state.raceTime;
    if (state.lap > TOTAL_LAPS) {
      finishRace();
      return;
    }
    if (state.lap === TOTAL_LAPS) {
      showBanner('FINAL LAP!', `Last lap ${formatTime(lapTime)}`, '#ff6b4a', 2.4);
      audio.lap(true);
    } else {
      showBanner(`LAP ${state.lap}`, `Last lap ${formatTime(lapTime)}`, '#ffe66d', 2.0);
      audio.lap(false);
    }
  }

  // Item boxes.
  const seg = findSegment(state.track, state.playerTotal + PLAYER_Z);
  if (seg.item && !seg.item.taken && !state.item &&
      overlap(state.playerX, 0.55, seg.item.offset, 0.5)) {
    seg.item.taken = true;
    seg.item.respawn = 9;
    state.item = itemForPickup(state.pickups);
    state.pickups++;
    showBanner(`${state.item.toUpperCase()}!`, 'Press SPACE to use it', '#ffd166', 1.3);
    audio.pickup();
    spawnParticles('splash', 10);
  }

  // Oil slicks, placed and dropped.
  if (state.slickCooldown <= 0 && state.speed > MAX_SPEED * 0.25) {
    let hit = seg.slick && overlap(state.playerX, 0.5, seg.slick.offset, 0.55);
    if (!hit) {
      for (const slick of state.droppedSlicks) {
        if (Math.abs(state.playerTotal - slick.total) < 240 &&
            overlap(state.playerX, 0.5, slick.offset, 0.55)) { hit = true; break; }
      }
    }
    if (hit) {
      state.slickCooldown = 2.5;
      if (state.shieldTimer > 0 || state.starTimer > 0) {
        showBanner('OIL? NO PROBLEM', '', '#4cc9f0', 1.0);
        audio.shield();
      } else {
        spinPlayer();
      }
    }
  }

  // Rival contact.
  for (const rival of state.rivals) {
    const dz = rival.total - state.playerTotal;
    if (Math.abs(dz) < 430 && overlap(state.playerX, 0.52, rival.offset, 0.52)) {
      if (state.starTimer > 0 || (state.boostTimer > 0 && state.speed > rival.speed * 1.12)) {
        if (rival.spinTimer <= 0) {
          rival.spinTimer = 1.4;
          showBanner(`${rival.name.toUpperCase()} BUMPED ASIDE!`, '', '#ffe66d', 1.2);
          audio.bump();
        }
        state.speed *= 0.985;
      } else if (dz > 0) {
        state.speed = Math.min(state.speed, rival.speed * 0.94);
        state.playerX += (state.playerX < rival.offset ? -1 : 1) * dt * 1.6;
        if (state.bumpCooldown <= 0 && state.speed > MAX_SPEED * 0.3) {
          state.bumpCooldown = 0.6;
          audio.bump();
          spawnParticles('splash', 6);
        }
      }
    }
  }
}

function update(dt) {
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.goTimer = Math.max(0, state.goTimer - dt);

  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.shotMode) return; // screenshot states hold their pose

  const playerSegment = findSegment(state.track, state.position + PLAYER_Z);
  const speedPercent = state.speed / MAX_SPEED;
  state.skyOffset += playerSegment.curve * speedPercent * dt * 26;
  state.hillOffset += playerSegment.curve * speedPercent * dt * 60;

  // Item boxes respawn for the next lap.
  for (const seg of state.track.segments) {
    if (seg.item && seg.item.taken) {
      seg.item.respawn -= dt;
      if (seg.item.respawn <= 0) seg.item.taken = false;
    }
  }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCount && n >= 1 && n <= 3) {
      state.lastCount = n;
      audio.countdown(false);
    }
    // Revving on the grid is allowed and encouraged.
    const gas = keys.has('ArrowUp') || keys.has('KeyW');
    state.speed = gas ? Math.min(MAX_SPEED * 0.24, state.speed + ACCEL * dt)
      : Math.max(0, state.speed - MAX_SPEED * dt);
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.goTimer = 1.0;
      state.raceTime = 0;
      state.lapStartTime = 0;
      audio.countdown(true);
      showBanner('', '', '#ffe66d', 0);
    }
  } else if (state.phase === 'racing') {
    state.raceTime += dt;
    updateRivals(dt);
    updatePlayer(dt);
    updateRank();
  } else if (state.phase === 'finished') {
    state.speed = Math.max(0, state.speed - MAX_SPEED * 0.35 * dt);
    state.playerTotal += state.speed * dt;
    state.position = state.playerTotal % state.track.length;
    updateRivals(dt);
  } else {
    // Title screen: a slow pan across the harbour.
    state.skyOffset += dt * 6;
    state.hillOffset += dt * 3;
  }

  if (audio.ctx) {
    audio.setEngine(clamp(state.speed / MAX_SPEED, 0, 1.25), state.boostTimer > 0);
  }
}

// ---------------------------------------------------------- shot states
// ?shot=cover|race|drift|finish poses the game deterministically for
// the entry screenshots. The poses are real game states — same track,
// same karts, same HUD — with physics held still.
function applyShot(name) {
  state.shotMode = true;
  state.time = 14.25;
  const lapLen = state.track.length;
  if (name === 'cover') {
    state.phase = 'ready';
    state.position = lapLen - 2400; // grid just behind the gantry
    state.playerTotal = 0;
    state.speed = 0;
    state.item = null;
  } else if (name === 'race') {
    state.phase = 'racing';
    state.lap = 2;
    state.raceTime = 34.6;
    state.bestLap = 31.8;
    state.playerTotal = lapLen + 268 * SEGMENT_LENGTH;
    state.position = state.playerTotal % lapLen;
    state.playerX = -0.3;
    state.speed = MAX_SPEED * 0.84;
    state.steerVisual = 0.35;
    state.item = 'turbo';
    const rel = [1500, 3100, 4700, -900, -2400];
    const offs = [-0.4, 0.45, -0.1, 0.4, -0.45];
    state.rivals.forEach((r, i) => {
      r.total = state.playerTotal + rel[i];
      r.offset = offs[i];
      r.speed = MAX_SPEED * r.skill;
    });
    showBanner('LAP 2', 'Item box ahead — grab it!', '#ffe66d', 99);
  } else if (name === 'drift') {
    state.phase = 'racing';
    state.lap = 2;
    state.raceTime = 52.4;
    state.bestLap = 31.5;
    state.playerTotal = lapLen + 594 * SEGMENT_LENGTH;
    state.position = state.playerTotal % lapLen;
    state.playerX = 0.42;
    state.speed = MAX_SPEED * 0.88;
    state.steerVisual = -0.85;
    state.drifting = true;
    state.driftDir = -1;
    state.driftCharge = 1.05;
    state.item = 'shield';
    const rel = [1600, 3300, 5100, -800, -2200];
    const offs = [0.35, -0.45, 0.1, -0.4, 0.45];
    state.rivals.forEach((r, i) => {
      r.total = state.playerTotal + rel[i];
      r.offset = offs[i];
      r.speed = MAX_SPEED * r.skill;
    });
    showBanner('DRIFT BOOST READY!', 'Release Shift to fire it', '#4cc9f0', 99);
    for (let i = 0; i < 46; i++) spawnParticles('drift', 2);
    for (const p of state.particles) {
      p.x += (Math.random() - 0.5) * 190;
      p.y -= Math.random() * 46;
      p.life = 0.4;
    }
  } else if (name === 'finish') {
    state.phase = 'racing';
    state.lap = TOTAL_LAPS;
    state.raceTime = 96.8;
    state.bestLap = 30.9;
    state.playerTotal = lapLen * TOTAL_LAPS - 420;
    state.position = state.playerTotal % lapLen;
    state.playerX = 0.08;
    state.speed = MAX_SPEED * 0.96;
    state.boostTimer = 1.4;
    state.item = null;
    const rel = [-980, -2100, -3400, -5200, -7100];
    state.rivals.forEach((r, i) => {
      r.total = state.playerTotal + rel[i];
      r.speed = MAX_SPEED * r.skill;
    });
    state.raceTime = 96.8;
    state.playerTotal = lapLen * TOTAL_LAPS + 120;
    state.position = 120;
    finishRace();
    state.bannerTimer = 99;
  }
  updateRank();
  if (name === 'finish') state.positionRank = 1;
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  document.body.classList.add('shot');
  applyShot(shot);
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (state.shotMode) return;
  if (e.code === 'Enter' && state.phase === 'ready') startCountdown();
  else if (e.code === 'Space') useItem();
  else if (e.code === 'KeyR') startCountdown();
  else if (e.code === 'KeyP' && (state.phase === 'racing' || state.phase === 'countdown')) {
    state.paused = !state.paused;
  } else if (e.code === 'KeyM') {
    state.muted = audio.toggleMute();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  if (state.shotMode) return;
  if (state.phase === 'ready') { startCountdown(); return; }
  if (state.phase === 'finished') { startCountdown(); return; }
  pointerGas = true;
  const rect = canvas.getBoundingClientRect();
  const frac = (e.clientX - rect.left) / rect.width;
  pointerSteer = frac < 0.42 ? -1 : frac > 0.58 ? 1 : 0;
});
window.addEventListener('pointerup', () => { pointerGas = false; pointerSteer = 0; });

// ----------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused) update(dt);
  drawScene(ctx, state);
  drawHud(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ?autotest drives itself: countdown, full throttle, use any item
// picked up, then report the race state in the document title. Used
// with headless Chrome's virtual time to prove the loop end to end.
if (new URLSearchParams(location.search).has('autotest')) {
  startCountdown();
  state.countdown = 0.05;
  keys.add('ArrowUp');
  // Step the simulation directly (headless rAF is throttled): a simple
  // centre-seeking driver with full throttle for up to three minutes.
  for (let step = 0; step < 5400 && state.phase !== 'finished'; step++) {
    const seg = findSegment(state.track, state.position + PLAYER_Z);
    keys.delete('ArrowLeft');
    keys.delete('ArrowRight');
    const want = clamp(-seg.curve * 0.14, -0.55, 0.55);
    if (state.playerX < want - 0.08) keys.add('ArrowRight');
    else if (state.playerX > want + 0.08) keys.add('ArrowLeft');
    if (state.item) useItem();
    update(1 / 30);
  }
  document.title =
    `AUTOTEST phase=${state.phase} lap=${state.lap} ` +
    `total=${Math.round(state.playerTotal)} speed=${Math.round(state.speed)} ` +
    `rank=${state.finishRank ?? state.positionRank} pickups=${state.pickups} ` +
    `bestLap=${state.bestLap ? state.bestLap.toFixed(1) : 'none'} ` +
    `raceTime=${state.raceTime.toFixed(1)}`;
}

// A small handle for automated play-testing.
window.__saltwind = {
  get state() { return state; },
  start: startCountdown,
  useItem,
};
