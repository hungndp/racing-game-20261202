// Coral Coast GP — static data: the circuit, the cars, the names.
// All names, colours and shapes are original to this game.

export const TRACK_NAME = 'Coral Coast Circuit';
export const TRACK_LOCATION = 'Jade Bay — a cliff-top coast road';
export const RACE_LAPS = 3;
export const FIELD_SIZE = 8;

// Control points of the closed circuit (world pixels, 5200 x 3600).
// A crescent around Jade Bay: long harbour straight, coral esses,
// cliff hairpins, then the sunset sweep back to the line.
export const TRACK_POINTS = [
  [620, 2460], [1350, 2620], [2150, 2580], [2900, 2380],
  [3550, 2140], [4050, 1780], [4300, 1300], [4150, 820],
  [3650, 520], [3050, 640], [2680, 380], [2050, 430],
  [1500, 700], [1020, 640], [620, 940], [480, 1420],
  [760, 1780], [420, 2080],
];

// Named sectors, as fractions of one lap.
export const SECTORS = [
  { name: 'Harbour Straight', from: 0.00, to: 0.24, note: 'flat out, slipstream zone' },
  { name: 'Coral Esses', from: 0.24, to: 0.52, note: 'rhythm S-curves, brake early' },
  { name: 'Cliff Hairpins', from: 0.52, to: 0.78, note: 'two hairpins, drift pays' },
  { name: 'Sunset Sweep', from: 0.78, to: 1.00, note: 'long downhill sweeper to the line' },
];

// Boost pads: fraction along the lap, lateral offset in px from centreline.
export const BOOST_PADS = [
  { at: 0.135, lateral: 0 },
  { at: 0.655, lateral: -18 },
  { at: 0.905, lateral: 18 },
];

// 8 checkpoint gates (fractions of a lap) — a lap only counts when every
// gate is passed in order, so cutting a corner cannot fake a lap.
export const GATE_FRACTIONS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.985];

export const TRACK_WIDTH = 96; // px, asphalt half-width is 48
export const RUNOFF = 170; // px of sand/grass outside the asphalt before the barrier

// Three player cars, three silhouettes, three ways to drive the same lap.
export const PLAYER_CARS = [
  {
    id: 'kestrel', name: 'Kestrel R', kind: 'open-wheel',
    colour: '#ff5a3c', accent: '#ffd23c',
    topSpeed: 545, accel: 300, grip: 0.92, desc: 'Open-wheel rocket. Fastest top speed, twitchy in the hairpins.',
  },
  {
    id: 'marlin', name: 'Marlin GT', kind: 'gt',
    colour: '#2f9dff', accent: '#e8f4ff',
    topSpeed: 520, accel: 272, grip: 1.0, desc: 'Balanced GT coupe. The safe pick for a first win.',
  },
  {
    id: 'tide', name: 'Tide Runner', kind: 'hatch',
    colour: '#37c978', accent: '#123524',
    topSpeed: 498, accel: 258, grip: 1.12, desc: 'Rally hatch. Slowest on the straight, glued to the esses.',
  },
];

// The AI field: 7 rivals, each a name, a colour, a silhouette, a skill and
// a car setup (top speed / accel / grip — the physics needs all three).
export const AI_DRIVERS = [
  { name: 'Coral Fox', kind: 'gt', colour: '#ff9f1c', skill: 0.985, topSpeed: 532, accel: 282, grip: 0.99 },
  { name: 'Dune Cat', kind: 'hatch', colour: '#c77dff', skill: 0.965, topSpeed: 512, accel: 268, grip: 1.08 },
  { name: 'Harbour Hawk', kind: 'open-wheel', colour: '#f4f1de', skill: 0.95, topSpeed: 540, accel: 292, grip: 0.93 },
  { name: 'Salt Wolf', kind: 'gt', colour: '#ef476f', skill: 0.935, topSpeed: 522, accel: 272, grip: 1.0 },
  { name: 'Bay Falcon', kind: 'hatch', colour: '#06d6a0', skill: 0.92, topSpeed: 505, accel: 262, grip: 1.1 },
  { name: 'Reef Runner', kind: 'open-wheel', colour: '#8ecae6', skill: 0.905, topSpeed: 536, accel: 288, grip: 0.94 },
  { name: 'Storm Petrel', kind: 'gt', colour: '#adb5bd', skill: 0.885, topSpeed: 515, accel: 266, grip: 1.01 },
];

export const DIFFICULTIES = [
  { id: 'rookie', name: 'Rookie', aiScale: 0.9, label: 'Field at 90% — learn the line' },
  { id: 'pro', name: 'Pro', aiScale: 1.0, label: 'Full-strength field' },
  { id: 'ace', name: 'Ace', aiScale: 1.06, label: 'Field at 106% — no mistakes allowed' },
];

// Deterministic RNG so screenshots and replays are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const mm = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}
export function fmtGap(ms) {
  if (ms == null || !isFinite(ms)) return '';
  return `+${(ms / 1000).toFixed(1)}`;
}
