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

// ---- Circuit 2: Neon Harbour — a night lap around the lit docks. ----
export const NEON_POINTS = [
  [800, 2750], [1600, 2950], [2450, 2820], [3200, 2980],
  [4050, 2800], [4600, 2250], [4380, 1650], [4680, 1080],
  [4150, 600], [3250, 500], [2550, 760], [1850, 540],
  [1100, 680], [620, 1150], [880, 1750], [580, 2300],
];
export const NEON_SECTORS = [
  { name: 'Lantern Quay', from: 0.00, to: 0.25, note: 'neon waterfront, flat out' },
  { name: 'Ferry Bend', from: 0.25, to: 0.50, note: 'tight swing past the ferry dock' },
  { name: 'Crane Yard', from: 0.50, to: 0.75, note: 'between the container stacks' },
  { name: 'Neon Mile', from: 0.75, to: 1.00, note: 'under the signs to the line' },
];
export const NEON_PADS = [
  { at: 0.12, lateral: 0 },
  { at: 0.58, lateral: -18 },
  { at: 0.88, lateral: 14 },
];

// ---- Circuit 3: Ember Canyon — a fast lap through red rock country. ----
export const CANYON_POINTS = [
  [650, 1550], [1450, 1220], [2150, 1380], [2720, 1020],
  [2980, 520], [3560, 760], [3780, 1330], [4350, 1080],
  [4780, 1520], [4520, 2150], [3820, 2280], [3320, 2680],
  [2520, 2520], [1920, 2880], [1220, 2680], [720, 2120],
];
export const CANYON_SECTORS = [
  { name: 'Dust Straight', from: 0.00, to: 0.25, note: 'long and dusty, top speed wins' },
  { name: 'The Narrows', from: 0.25, to: 0.50, note: 'rock walls both sides, no runoff' },
  { name: 'Mesa Switchbacks', from: 0.50, to: 0.75, note: 'climbing S-curves, patience pays' },
  { name: 'Red Rock Run', from: 0.75, to: 1.00, note: 'downhill sweep to the line' },
];
export const CANYON_PADS = [
  { at: 0.18, lateral: 0 },
  { at: 0.47, lateral: 16 },
  { at: 0.81, lateral: -16 },
];

// The three circuits. Every circuit carries its own geometry, sectors,
// pads and renderer theme; the Track class is built from one of these.
export const CIRCUITS = [
  {
    id: 'coral', name: TRACK_NAME, location: TRACK_LOCATION, theme: 'coast',
    points: TRACK_POINTS, sectors: SECTORS, pads: BOOST_PADS,
  },
  {
    id: 'neon', name: 'Neon Harbour Circuit', location: 'Pier 9 — the night harbour', theme: 'neon',
    points: NEON_POINTS, sectors: NEON_SECTORS, pads: NEON_PADS,
  },
  {
    id: 'canyon', name: 'Ember Canyon Circuit', location: 'Ember Canyon — red rock country', theme: 'canyon',
    points: CANYON_POINTS, sectors: CANYON_SECTORS, pads: CANYON_PADS,
  },
];

// 8 checkpoint gates (fractions of a lap) — a lap only counts when every
// gate is passed in order, so cutting a corner cannot fake a lap.
export const GATE_FRACTIONS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.985];

export const TRACK_WIDTH = 96; // px, asphalt half-width is 48
export const RUNOFF = 170; // px of sand/grass outside the asphalt before the barrier

// Five player cars, five silhouettes, five ways to drive the same lap.
export const PLAYER_CARS = [
  {
    id: 'kestrel', name: 'Kestrel R', kind: 'open-wheel',
    colour: '#ff5a3c', accent: '#ffd23c',
    topSpeed: 545, accel: 300, grip: 0.92, desc: 'Open-wheel rocket. Twitchy in hairpins.',
  },
  {
    id: 'marlin', name: 'Marlin GT', kind: 'gt',
    colour: '#2f9dff', accent: '#e8f4ff',
    topSpeed: 520, accel: 272, grip: 1.0, desc: 'Balanced GT coupe. The safe first pick.',
  },
  {
    id: 'tide', name: 'Tide Runner', kind: 'hatch',
    colour: '#37c978', accent: '#123524',
    topSpeed: 498, accel: 258, grip: 1.12, desc: 'Rally hatch. Slow, glued to the esses.',
  },
  {
    id: 'vandal', name: 'Dune Vandal', kind: 'buggy',
    colour: '#e07b39', accent: '#2b1a10',
    topSpeed: 488, accel: 288, grip: 1.18, desc: 'Off-road buggy. Slowest, never lets go.',
  },
  {
    id: 'spectre', name: 'Night Spectre', kind: 'roadster',
    colour: '#7b2ff7', accent: '#00e5ff',
    topSpeed: 556, accel: 290, grip: 0.88, desc: 'Roadster. Fastest of all, slides wide.',
  },
];

// The AI field: 7 rivals, each a name, a colour, a silhouette, a skill and
// a car setup (top speed / accel / grip — the physics needs all three).
export const AI_DRIVERS = [
  { name: 'Coral Fox', kind: 'gt', colour: '#ff9f1c', skill: 0.985, topSpeed: 532, accel: 282, grip: 0.99 },
  { name: 'Dune Cat', kind: 'buggy', colour: '#c77dff', skill: 0.965, topSpeed: 512, accel: 268, grip: 1.08 },
  { name: 'Harbour Hawk', kind: 'open-wheel', colour: '#f4f1de', skill: 0.95, topSpeed: 540, accel: 292, grip: 0.93 },
  { name: 'Salt Wolf', kind: 'gt', colour: '#ef476f', skill: 0.935, topSpeed: 522, accel: 272, grip: 1.0 },
  { name: 'Bay Falcon', kind: 'hatch', colour: '#06d6a0', skill: 0.92, topSpeed: 505, accel: 262, grip: 1.1 },
  { name: 'Reef Runner', kind: 'open-wheel', colour: '#8ecae6', skill: 0.905, topSpeed: 536, accel: 288, grip: 0.94 },
  { name: 'Storm Petrel', kind: 'roadster', colour: '#adb5bd', skill: 0.885, topSpeed: 515, accel: 266, grip: 1.01 },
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
