// track.js — the Saltwind Speedway circuit.
//
// The road is a ring of short segments. Each segment knows its curve
// (how hard the road bends), its height (hills), the roadside sprites
// standing on it, and whether an item box or an oil slick sits on it.
// Everything is built deterministically from the tables below: no
// randomness, so screenshots and replays always show the same harbour.

export const SEGMENT_LENGTH = 200;   // world units per segment
export const RUMBLE_LENGTH = 3;      // segments per colour band
export const ROAD_WIDTH = 2100;      // half-width of the tarmac
export const LANES = 3;
export const TOTAL_LAPS = 3;

export const RIVALS = [
  { name: 'Mara',  color: '#e63946', dark: '#8f1d2c', helmet: '#ffd166', skill: 0.965 },
  { name: 'Juno',  color: '#4361ee', dark: '#24357f', helmet: '#f1fa8c', skill: 0.945 },
  { name: 'Pip',   color: '#2a9d8f', dark: '#175e54', helmet: '#ffffff', skill: 0.925 },
  { name: 'Sable', color: '#7b2cbf', dark: '#47156f', helmet: '#ffb703', skill: 0.905 },
  { name: 'Otto',  color: '#f4845f', dark: '#9c4a2d', helmet: '#caf0f8', skill: 0.885 },
];

export const ITEMS = {
  turbo:  { label: 'TURBO',  icon: '»', color: '#ffcf3f' },
  shield: { label: 'SHIELD', icon: '◍', color: '#4cc9f0' },
  oil:    { label: 'OIL',    icon: '●', color: '#3a3a4a' },
  star:   { label: 'STAR',   icon: '★', color: '#ffe66d' },
};

// One entry per stretch of road: [enter, hold, leave, curve, hill].
// Curves are signed (negative bends left); hills rise and fall back so
// the ring closes at the start height.
const ROAD_PLAN = [
  [25, 25, 25,   0,  0],   // harbour straight, start grid
  [30, 30, 30,   2, 10],   // gentle right past the fish market
  [30, 30, 30,  -3,  0],   // left sweep along the sea wall
  [25, 25, 25,   0, 20],   // climb to the lighthouse
  [30, 30, 30,   4, -8],   // downhill right, watch the drift
  [25, 25, 25,  -2,  0],   // ferry-terminal esses begin
  [25, 25, 25,   3,  6],
  [30, 30, 30,  -5,  0],   // the tight one: Gullwing Bend
  [25, 25, 25,   0, 14],   // rise over the breakwater
  [30, 30, 30,   3, -12],  // falling right toward the marina
  [30, 30, 30,  -4,  0],   // long left, item boxes on the apex
  [25, 25, 25,   0,  0],   // home straight under the gantry
];

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    sprites: [],
    cars: [],
    item: null,        // { offset, taken, respawn } item box
    slick: null,       // { offset } oil hazard
    p1: { world: { x: 0, y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    color: Math.floor(n / RUMBLE_LENGTH) % 2,
    fog: 0,
    clip: 0,
    looped: false,
  });
}

function easeInOut(a, b, t) {
  return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5);
}

function addRoad(segments, enter, hold, leave, curve, hill) {
  const startY = lastY(segments);
  const endY = startY + hill * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segments, curve * (n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segments, curve * (1 - n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

// Roadside dressing. Sprites sit at |offset| > 1 (outside the tarmac);
// the renderer scales them by perspective. Kinds are drawn procedurally
// in render.js — there are no image files in this game.
function dressRoadside(segments) {
  const kinds = ['palm', 'lamp', 'buoy', 'sign', 'rock', 'palm', 'crate', 'lamp'];
  for (let n = 8; n < segments.length; n += 4) {
    const seg = segments[n];
    const side = (n / 4) % 2 === 0 ? 1 : -1;
    seg.sprites.push({
      kind: kinds[(n / 4) % kinds.length],
      offset: side * (1.6 + ((n * 37) % 10) / 9),
    });
    if (n % 12 === 0) {
      seg.sprites.push({ kind: 'palm', offset: -side * 2.4 });
    }
  }
  // Landmarks the player learns the lap by.
  const at = (i, kind, offset) => {
    if (segments[i]) segments[i].sprites.push({ kind, offset });
  };
  at(2, 'gantry', 0);            // start/finish gantry
  at(302, 'lighthouse', -3.4);   // top of the climb
  at(468, 'ferry', 3.8);         // ferry terminal
  at(704, 'lighthouse', 3.6);    // breakwater light
  at(902, 'ferry', -3.9);        // marina
}

// Item boxes in rows of three across the road, so a driver must choose
// a line; oil slicks wait on two apexes for the careless.
function placeItems(segments) {
  const rows = [46, 148, 286, 438, 612, 764, 902];
  for (const base of rows) {
    [-0.55, 0, 0.55].forEach((offset, i) => {
      const seg = segments[base + i * 2];
      if (seg) seg.item = { offset, taken: false, respawn: 0 };
    });
  }
  for (const [index, offset] of [[624, -0.35], [828, 0.4]]) {
    if (segments[index]) segments[index].slick = { offset };
  }
}

export function buildTrack() {
  const segments = [];
  for (const [enter, hold, leave, curve, hill] of ROAD_PLAN) {
    addRoad(segments, enter, hold, leave, curve, hill);
  }
  // Close the ring: ease the last stretch back to the start height so
  // crossing the line does not pop the horizon.
  const closing = 24;
  const startY = lastY(segments);
  for (let n = 0; n < closing; n++) {
    addSegment(segments, 0, easeInOut(startY, 0, (n + 1) / closing));
  }
  dressRoadside(segments);
  placeItems(segments);
  return {
    segments,
    length: segments.length * SEGMENT_LENGTH,
  };
}

export function findSegment(track, z) {
  const n = track.segments.length;
  const index = Math.floor(z / SEGMENT_LENGTH) % n;
  return track.segments[(index + n) % n];
}

// Deterministic item draw: the sequence depends on how many boxes the
// player has taken, never on Math.random, so a screenshot state and a
// replay agree. Turbo is common, star is the rare treat.
const ITEM_SEQUENCE = ['turbo', 'shield', 'turbo', 'oil', 'turbo', 'shield', 'star', 'turbo'];
export function itemForPickup(count) {
  return ITEM_SEQUENCE[count % ITEM_SEQUENCE.length];
}
