// Coral Coast GP — cars: arcade handling, drift, nitro, slipstream, AI.
// One Car object per racer. Physics is deliberately simple and readable:
// forward speed + a decaying lateral slide, speed-sensitive steering,
// grip that falls off-track and with tyre wear.

import { clamp, lerp, mulberry32 } from './data.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

export class Car {
  constructor(opts) {
    this.name = opts.name;
    this.kind = opts.kind; // 'open-wheel' | 'gt' | 'hatch'
    this.colour = opts.colour;
    this.accent = opts.accent || '#ffffff';
    this.isPlayer = !!opts.isPlayer;
    this.skill = opts.skill ?? 1.0; // AI only
    this.topSpeed = opts.topSpeed ?? 515;
    this.accel = opts.accel ?? 268;
    this.grip = opts.grip ?? 1.0;
    this.x = opts.x; this.y = opts.y; this.angle = opts.angle;
    this.speed = 0;            // forward speed, px/s
    this.slideX = 0; this.slideY = 0; // lateral drift velocity
    this.steer = 0;            // -1..1 smoothed steering
    this.throttle = 0; this.brake = false;
    this.nitro = 100;          // 0..100
    this.boosting = false;
    this.drifting = false;
    this.tyre = 100;           // wear 100 -> 55 over a race
    this.offTrack = false;
    this.slipstream = false;
    this.lap = 0;              // laps completed
    this.gate = 0;             // checkpoint gates passed this lap
    this.distAlong = 0;        // unwrapped distance along the lap (px)
    this.nextGateDist = 0;     // absolute distance of the next gate
    this.trackIndex = opts.index || 0;
    this.progress = 0;         // lap*length + dist, for positions
    this.lastLapMs = null; this.bestLapMs = null;
    this.lapStartMs = 0;
    this.sectorStartMs = 0; this.sector = 0;
    this.sectorTimes = [];
    this.finished = false; this.finishMs = null;
    this.wrongWay = 0;         // seconds of falling progress
    this.padCooldown = 0;
    this.lineOffset = opts.lineOffset ?? 0; // AI racing-line offset
    this.rng = mulberry32(opts.seed || 7);
    this.skid = 0;             // 0..1 skid intensity for sound/particles
    this.boostTimer = 0;
  }

  get kmh() { return Math.round(Math.abs(this.speed) * 0.45); }

  // One physics step. Input: { steer, throttle, brake, nitro } in -1..1.
  step(dt, input, track, raceMs) {
    const targetSteer = clamp(input.steer, -1, 1);
    this.steer = lerp(this.steer, targetSteer, Math.min(1, dt * 10));
    const near = track.nearest(this.x, this.y, this.trackIndex);
    this.trackIndex = near.index;
    const lat = track.lateral(this.x, this.y, this.trackIndex);
    this.offTrack = Math.abs(lat) > track.halfWidth;
    const gripNow = this.grip * (this.offTrack ? 0.55 : 1) * (0.72 + 0.28 * (this.tyre / 100));
    const speedFrac = clamp(Math.abs(this.speed) / 240, 0, 1);
    const turnRate = this.steer * 2.9 * speedFrac * gripNow;
    this.angle += turnRate * dt * (this.speed >= 0 ? 1 : -1);

    // Drift: hard steering at speed breaks the rear loose.
    const wantDrift = Math.abs(this.steer) > 0.72 && Math.abs(this.speed) > 290 && !this.offTrack;
    this.drifting = wantDrift;
    if (wantDrift) {
      this.tyre = Math.max(55, this.tyre - dt * 1.6);
      this.nitro = Math.min(100, this.nitro + dt * 9);
      this.skid = Math.min(1, this.skid + dt * 6);
    } else {
      this.skid = Math.max(0, this.skid - dt * 4);
    }

    // Nitro boost.
    this.boosting = false;
    if (input.nitro && this.nitro > 1 && this.speed > 60) {
      this.boosting = true;
      this.nitro = Math.max(0, this.nitro - dt * 34);
      this.boostTimer = 0.25;
    }
    if (this.boostTimer > 0) this.boostTimer -= dt;

    // Longitudinal forces.
    const top = this.topSpeed * (this.offTrack ? 0.52 : 1)
      * (this.slipstream ? 1.07 : 1)
      * (this.boosting || this.boostTimer > 0 ? 1.22 : 1);
    if (input.throttle > 0) {
      this.speed += this.accel * (this.offTrack ? 0.45 : 1) * input.throttle * dt
        * (this.boosting ? 1.6 : 1);
    }
    if (input.brake) {
      this.speed -= (this.speed > 0 ? 520 : 300) * dt;
      if (this.speed < -140) this.speed = -140;
    }
    // Drag + rolling resistance; drift scrubs a little speed.
    this.speed -= this.speed * (0.22 + (this.drifting ? 0.35 : 0)) * dt;
    if (this.speed > top) this.speed = Math.max(top, this.speed - 380 * dt);
    if (Math.abs(this.speed) < 4 && input.throttle === 0 && !input.brake) this.speed = 0;

    // Integrate: forward motion plus decaying lateral slide.
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const slideMag = this.drifting ? 0.34 : 0.10;
    const sx = -fy * this.steer * Math.abs(this.speed) * slideMag;
    const sy = fx * this.steer * Math.abs(this.speed) * slideMag;
    this.slideX = lerp(this.slideX, sx, Math.min(1, dt * 6));
    this.slideY = lerp(this.slideY, sy, Math.min(1, dt * 6));
    const vx = fx * this.speed + this.slideX;
    const vy = fy * this.speed + this.slideY;
    this.x += vx * dt;
    this.y += vy * dt;

    // Dead-reckoned progress: the along-track component of the true
    // velocity, so the lap ledger survives nearest-sample snaps.
    const h = track.heading[this.trackIndex];
    this.distAlong += (vx * Math.cos(h) + vy * Math.sin(h)) * dt;

    // Soft barrier at the edge of the runoff.
    const clamped = track.clampToTrack(this.x, this.y, this.trackIndex);
    if (clamped.hit) {
      this.x = clamped.x; this.y = clamped.y;
      this.speed *= 0.86; this.slideX *= 0.3; this.slideY *= 0.3;
    }
    this.trackIndex = clamped.index;

    // Boost pads.
    if (this.padCooldown > 0) this.padCooldown -= dt;
    for (const pad of track.pads) {
      if (this.padCooldown <= 0 && Math.abs(this.trackIndex - pad.index) < 10) {
        const plat = track.lateral(this.x, this.y, pad.index);
        if (Math.abs(plat - pad.lateral) < 42) {
          this.speed = Math.min(this.speed + 150, this.topSpeed * 1.25);
          this.boostTimer = 0.6;
          this.padCooldown = 2;
          this.nitro = Math.min(100, this.nitro + 25);
        }
      }
    }

    // Gates + laps + progress (called with the race clock).
    this.updateProgress(track, raceMs);
  }

  // Gates + laps + progress, from the dead-reckoned distance. Gates sit at
  // fixed lap distances in order, so a car moving forward crosses each one
  // exactly once; a lap counts only after all 8 gates and the line.
  updateProgress(track, raceMs) {
    // Gates in order.
    while (this.distAlong >= this.nextGateDist) {
      this.gate++;
      const k = this.gate;
      this.nextGateDist = Math.floor(k / track.gates.length) * track.length
        + track.gateDists[k % track.gates.length];
    }
    // Lap line.
    if (this.distAlong >= (this.lap + 1) * track.length && this.gate >= track.gates.length && !this.finished) {
      this.lap++;
      this.gate = 0;
      this.nextGateDist = this.lap * track.length + track.gateDists[0];
      const lapMs = raceMs - this.lapStartMs;
      this.lastLapMs = lapMs;
      if (this.bestLapMs == null || lapMs < this.bestLapMs) this.bestLapMs = lapMs;
      this.lapStartMs = raceMs;
      this.sector = 0; this.sectorStartMs = raceMs; this.sectorTimes = [];
    }
    // Sector timing from lap distance.
    const lapDist = this.distAlong - this.lap * track.length;
    const frac = lapDist / track.length;
    const sIdx = frac < 0.25 ? 0 : frac < 0.5 ? 1 : frac < 0.75 ? 2 : 3;
    if (sIdx !== this.sector) {
      this.sectorTimes.push(raceMs - this.sectorStartMs);
      this.sectorStartMs = raceMs;
      this.sector = sIdx;
    }
    // Wrong-way detection: along-track velocity negative while moving.
    const h = track.heading[this.trackIndex];
    const alongV = (Math.cos(this.angle) * this.speed) * Math.cos(h)
      + (Math.sin(this.angle) * this.speed) * Math.sin(h);
    if (alongV < -40) this.wrongWay += 1 / 60;
    else this.wrongWay = Math.max(0, this.wrongWay - 1 / 30);
    this.progress = this.distAlong;
  }

  resetToGrid(slot, track) {
    const g = track.gridSlot(slot);
    this.x = g.x; this.y = g.y; this.angle = g.angle; this.trackIndex = g.index;
    this.speed = 0; this.slideX = 0; this.slideY = 0;
    this.lap = 0; this.gate = 0;
    // The grid sits just behind the line, so lap distance starts negative:
    // the line at distAlong 0 begins lap 1, and the gates ahead are lap 1's.
    this.distAlong = track.distAt(g.index) - track.length;
    // Positions come from progress: it must start at distAlong (grid slots
    // are staggered), never 0 — all cars tied at 0 gives arbitrary positions
    // and 0 ms gaps, which the HUD then read as LEADER.
    this.progress = this.distAlong;
    this.nextGateDist = track.gateDists[0];
    this.lastLapMs = null; this.bestLapMs = null;
    this.lapStartMs = 0; this.sectorStartMs = 0; this.sector = 0; this.sectorTimes = [];
    this.finished = false; this.finishMs = null;
    this.nitro = 100; this.tyre = 100; this.wrongWay = 0;
  }
}

// Simple circle collision between two cars: push apart, trade a little
// speed. The exchange is small on purpose — a bump should cost momentum,
// not weld two cars into a train.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.82;
  if (d === 0 || d >= min) return false;
  const nx = dx / d, ny = dy / d;
  const push = (min - d) / 2 + 1;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed = lerp(a.speed, avg, 0.2);
  b.speed = lerp(b.speed, avg, 0.2);
  a.speed *= 0.995; b.speed *= 0.995;
  return true;
}

// AI driver: chase a point up the racing line, brake for the corner ahead,
// rubber-band to keep the field close for the whole race. `others` is the
// full field, used to steer around a car directly ahead instead of ramming it.
export function aiInput(car, track, raceMs, playerProgress, aiScale, others = []) {
  const idx = car.trackIndex;
  // Short lookahead: the car follows the line tightly through the esses
  // instead of cutting across them. Braking is handled separately by the
  // corner-speed check, which looks much further ahead.
  const look = 70 + Math.abs(car.speed) * 0.35;
  const lookSteps = Math.round((look / track.length) * track.count);
  const targetIdx = (idx + lookSteps) % track.count;
  // Racing line: drift to the inside of the coming corner.
  const curvAhead = track.curv[(idx + Math.round(lookSteps * 0.6)) % track.count];
  let line = clamp(-curvAhead * 26000, -30, 30) + car.lineOffset;
  // Overtake: a car right ahead on the same line gets passed on the side
  // with room — the opposite side from where it sits — so a train of cars
  // splits apart instead of all swerving the same way and staying stacked.
  for (const o of others) {
    if (o === car || o.finished) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d > 110 || d < 1) continue;
    const ahead = (dx * Math.cos(car.angle) + dy * Math.sin(car.angle)) / d;
    if (ahead < 0.75) continue;
    const lat = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
    line += lat >= 0 ? -42 : 42;
    break;
  }
  // The target point must stay on the asphalt: the racing line, the
  // driver's offset and an overtake together can otherwise aim the car
  // into the runoff, where it spends the race at half speed.
  line = clamp(line, -30, 30);
  const tp = track.pointAt(targetIdx);
  const th = track.heading[targetIdx];
  const tx = tp[0] + -Math.sin(th) * line;
  const ty = tp[1] + Math.cos(th) * line;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let steer = want - car.angle;
  while (steer > Math.PI) steer -= 2 * Math.PI;
  while (steer < -Math.PI) steer += 2 * Math.PI;
  steer = clamp(steer * 3.0, -1, 1);

  // Target speed: slowest corner in the next stretch, scaled by skill.
  let target = track.minCornerSpeedAhead(idx, 650, car.topSpeed) * car.skill * aiScale;
  // Rubber band: up to +/-4% by gap to the player, so the field stays close
  // without the trailing cars ramming the car ahead all race.
  const gap = playerProgress - car.progress;
  if (gap > 800) target *= 1.04;
  else if (gap < -1500) target *= 0.96;
  // Small per-driver wobble so AI cars don't drive in lockstep.
  target *= 1 + (car.rng() - 0.5) * 0.02;

  // Follow: never accelerate into the car directly ahead — match its pace
  // and let the overtake line do the passing, instead of grinding both
  // cars down in a collision train.
  for (const o of others) {
    if (o === car || o.finished) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d > 75 || d < 1) continue;
    const ahead = (dx * Math.cos(car.angle) + dy * Math.sin(car.angle)) / d;
    if (ahead < 0.8) continue;
    target = Math.min(target, Math.max(120, o.speed * 1.02));
    break;
  }
  const throttle = car.speed < target ? 1 : 0;
  const brake = car.speed > target * 1.04;
  // AI uses nitro on straights when it has a full tank.
  const nitro = car.nitro > 85 && Math.abs(track.curv[idx]) < 0.0002 && car.speed > 300;
  return { steer, throttle, brake, nitro };
}
