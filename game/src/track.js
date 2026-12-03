// Coral Coast GP — the circuit: spline sampling, progress, off-track tests.
// The track is a closed Catmull-Rom spline through TRACK_POINTS, sampled
// into a dense polyline. Every query a car or the renderer needs (nearest
// point, lap distance, curvature, sector, gates, boost pads) lives here.

import { CIRCUITS, TRACK_WIDTH, RUNOFF, GATE_FRACTIONS, clamp } from './data.js';

const SAMPLES_PER_SEGMENT = 40;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  // Built from one circuit def (see CIRCUITS in data.js): its control
  // points, sectors and boost pads. Defaults to Coral Coast.
  constructor(def = CIRCUITS[0]) {
    this.def = def;
    this.sectors = def.sectors;
    const pts = def.points;
    const n = pts.length;
    const raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
      }
    }
    // Cumulative distance along the loop.
    this.points = raw;
    this.count = raw.length;
    this.cum = new Float64Array(this.count + 1);
    for (let i = 0; i < this.count; i++) {
      const a = raw[i], b = raw[(i + 1) % this.count];
      this.cum[i + 1] = this.cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    this.length = this.cum[this.count];
    // Scale: the speedo reads speed * 0.45 km/h, so 1 px/s = 0.45 km/h =
    // 0.125 m/s, i.e. 8000 px = 1 km. Lap times (~28 s at ~170 km/h avg)
    // and the track length then agree with each other.
    this.km = this.length / 8000;
    // Heading + curvature per sample, smoothed over a small window.
    this.heading = new Float64Array(this.count);
    this.curv = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = raw[(i - 3 + this.count) % this.count];
      const b = raw[(i + 3) % this.count];
      this.heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    for (let i = 0; i < this.count; i++) {
      const h0 = this.heading[(i - 6 + this.count) % this.count];
      const h1 = this.heading[(i + 6) % this.count];
      let d = h1 - h0;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const arc = this.cum[Math.min(i + 6, this.count)] - this.cum[Math.max(i - 6, 0)] || 1;
      this.curv[i] = d / arc;
    }
    // Bounds for the camera / minimap.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of raw) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    this.bounds = { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
    // Gates and boost pads as sample indices.
    this.gates = GATE_FRACTIONS.map((f) => Math.floor(f * this.count) % this.count);
    // Gate positions as absolute lap distances (px) — the progress ledger
    // is dead-reckoned from these, so a nearest-sample snap can never skip
    // a gate or fake a lap.
    this.gateDists = GATE_FRACTIONS.map((f) => f * this.length);
    this.pads = def.pads.map((p) => ({
      index: Math.floor(p.at * this.count) % this.count,
      lateral: p.lateral,
      at: p.at,
    }));
  }

  pointAt(i) {
    const j = ((i % this.count) + this.count) % this.count;
    return this.points[j];
  }

  // Nearest sample to (x, y), searched in a window around a hint index.
  // Cars keep their last index, so the window is small and the lookup is O(1).
  nearest(x, y, hint = 0) {
    const W = 48;
    let best = hint, bestD = Infinity;
    for (let k = -W; k <= W; k++) {
      const j = ((hint + k) % this.count + this.count) % this.count;
      const p = this.points[j];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = j; }
    }
    // If the hint was stale (teleport / first frame), fall back to a full scan.
    if (bestD > 120 * 120) {
      for (let j = 0; j < this.count; j += 2) {
        const p = this.points[j];
        const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d < bestD) { bestD = d; best = j; }
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Signed lateral offset from the centreline at sample i (positive = left).
  lateral(x, y, i) {
    const p = this.points[i];
    const h = this.heading[i];
    const dx = x - p[0], dy = y - p[1];
    return dx * -Math.sin(h) + dy * Math.cos(h);
  }

  // Distance along the lap (px) for sample i.
  distAt(i) { return this.cum[((i % this.count) + this.count) % this.count]; }

  // Recommended corner speed at sample i (px/s). A car can yaw at most
  // ~2.9 rad/s, so the fastest a corner of radius R allows is 2.9 * R;
  // the 1.9 factor leaves braking + steering margin, because the smoothed
  // curvature understates the apex and a car arriving too fast runs wide
  // onto the runoff instead of making the corner.
  cornerSpeed(i, base) {
    const c = Math.abs(this.curv[i]);
    if (c < 0.0004) return base;
    return Math.max(170, Math.min(base, 1.9 / c));
  }

  // Slowest corner speed in the next `ahead` px — what the AI brakes for.
  // Sampled densely: a hairpin apex is narrow, and a sparse check sails
  // straight past it at full speed.
  minCornerSpeedAhead(i, aheadPx, base) {
    const span = Math.max(8, Math.floor(this.count * aheadPx / this.length));
    const step = Math.max(2, Math.floor(span / 8));
    let v = base;
    for (let k = 0; k < 8; k++) {
      v = Math.min(v, this.cornerSpeed((i + k * step) % this.count, base));
    }
    return v;
  }

  sectorAt(frac) {
    for (const s of this.sectors) if (frac >= s.from && frac < s.to) return s;
    return this.sectors[0];
  }

  get halfWidth() { return TRACK_WIDTH / 2; }
  get runoff() { return RUNOFF; }
  get maxOffTrack() { return TRACK_WIDTH / 2 + RUNOFF; }

  // Clamp a point to the drivable area (asphalt + runoff); returns the
  // clamped point and whether the barrier was hit.
  clampToTrack(x, y, hint) {
    const near = this.nearest(x, y, hint);
    const p = this.points[near.index];
    let dx = x - p[0], dy = y - p[1];
    const d = Math.hypot(dx, dy);
    const max = this.maxOffTrack;
    if (d > max) {
      dx = (dx / d) * max; dy = (dy / d) * max;
      return { x: p[0] + dx, y: p[1] + dy, hit: true, index: near.index };
    }
    return { x, y, hit: false, index: near.index };
  }

  // Starting grid: 8 slots, two columns, behind the line (sample 0).
  gridSlot(slot) {
    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const back = 30 + row * 64;
    const idx = (this.count - Math.round((back / this.length) * this.count) + this.count) % this.count;
    const p = this.points[idx];
    const h = this.heading[idx];
    const lat = col === 0 ? -24 : 24;
    return {
      x: p[0] + -Math.sin(h) * lat,
      y: p[1] + Math.cos(h) * lat,
      angle: h,
      index: idx,
    };
  }
}
