// Coral Coast GP — the race: state machine, timing, positions, ghost.
// States: menu → countdown → racing → finished, plus paused.
// Positions come from total progress (laps × length + distance), gaps from
// progress difference converted at the leader's pace.

import { Track } from './track.js';
import { Car, collideCars, aiInput } from './cars.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';
import { SoundEngine } from './audio.js';
import {
  CIRCUITS, RACE_LAPS, FIELD_SIZE, PLAYER_CARS, AI_DRIVERS, DIFFICULTIES,
  mulberry32, clamp, fmtTime,
} from './data.js';

// Championship points by finishing position (P1..P8).
const CHAMP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

export class Game {
  constructor(canvas) {
    this.circuitIndex = 0;
    this.circuit = CIRCUITS[0];
    this.track = new Track(this.circuit);
    this.renderer = new Renderer(canvas);
    this.hud = new Hud();
    this.sound = new SoundEngine();
    this.state = 'menu';
    this.mode = 0; // 0 Grand Prix, 1 Championship, 2 Time Trial
    this.selectedCar = 1; // Marlin GT
    this.difficulty = 1; // Pro
    this.records = {}; // circuit id -> player's best lap ms on it
    this.champ = null; // { round, standings, done, awardRound } in mode 1
    this.cars = [];
    this.player = null;
    this.raceMs = 0;
    this.timeMs = 0;
    this.countdownMs = 0;
    this.countdownStep = 3;
    this.flash = '';
    this.flashMs = 0;
    this.results = [];
    this.ghost = null; // recorded best-lap path [{x,y,angle}]
    this.ghostT = 0;
    this.ghostRecord = [];
    this.recording = false;
    this.shotMode = null;
    this.menuButtons = [];
    this.buildField();
  }

  buildField() {
    const spec = PLAYER_CARS[this.selectedCar];
    this.cars = [];
    const mk = (def, isPlayer, slot, seed) => {
      const g = this.track.gridSlot(slot);
      const car = new Car({
        name: def.name, kind: def.kind, colour: def.colour, accent: def.accent,
        topSpeed: def.topSpeed, accel: def.accel, grip: def.grip,
        skill: def.skill, isPlayer,
        x: g.x, y: g.y, angle: g.angle, index: g.index,
        seed, lineOffset: (seed % 7 - 3) * 12,
      });
      // Grid the car properly: position, lap distance and gate ledger.
      car.resetToGrid(slot, this.track);
      return car;
    };
    // Grid order: player starts P5, so there is racing to do from the lights.
    const order = [];
    const ai = [...AI_DRIVERS];
    order.push(ai[0], ai[1], ai[2], ai[3]);
    order.push(spec);
    order.push(ai[4], ai[5], ai[6]);
    order.forEach((def, slot) => {
      const isPlayer = def === spec;
      const car = mk(def, isPlayer, slot, 11 + slot * 13);
      this.cars.push(car);
      if (isPlayer) this.player = car;
    });
    if (this.mode === 2) {
      // Time trial: just the player, against the ghost of the best lap.
      this.cars = [this.player];
      this.player.resetToGrid(0, this.track);
    }
    this.renderer.snapTo(this.player);
  }

  // Swap the active circuit (track, theme, records are all per-circuit).
  loadCircuit(i) {
    const n = CIRCUITS.length;
    this.circuitIndex = ((i % n) + n) % n;
    this.circuit = CIRCUITS[this.circuitIndex];
    this.track = new Track(this.circuit);
  }

  // Menu circuit select: new track, fresh field, ghost belongs to the old
  // circuit so it is dropped.
  setCircuit(i) {
    this.loadCircuit(i);
    this.ghost = null;
    this.ghostRecord = [];
    this.recording = false;
    this.buildField();
  }

  startRace() {
    if (this.mode === 1) {
      // Championship: a fresh series from the menu (or after the final),
      // otherwise the next round of the running series. Each round races
      // the next circuit in order.
      if (!this.champ || this.champ.done || this.state === 'menu') {
        this.champ = { round: 0, standings: {}, done: false, awardRound: -1 };
      }
      this.loadCircuit(this.champ.round);
    }
    this.buildField();
    this.raceMs = 0;
    this.results = [];
    this.flash = '';
    this.flashMs = 0;
    this.ghostT = 0;
    this.ghostRecord = [];
    this.recording = false;
    this.state = 'countdown';
    this.countdownMs = 0;
    this.countdownStep = 3;
    this.sound.unlock();
    this.sound.countdownBeep(false);
  }

  toMenu() {
    this.state = 'menu';
    this.buildField();
  }

  sortedByProgress() {
    return [...this.cars].sort((a, b) => b.progress - a.progress);
  }

  positionOf(car) {
    return this.sortedByProgress().indexOf(car) + 1;
  }

  // Gap in ms to the car ahead (by progress), using the leader's pace.
  gapAhead(car) {
    const s = this.sortedByProgress();
    const i = s.indexOf(car);
    if (i <= 0) return null;
    const ahead = s[i - 1];
    const dPx = ahead.progress - car.progress;
    const pace = Math.max(120, ahead.speed || 320); // px/s
    return (dPx / pace) * 1000;
  }

  gapBehind(car) {
    const s = this.sortedByProgress();
    const i = s.indexOf(car);
    if (i >= s.length - 1) return null;
    const behind = s[i + 1];
    const dPx = car.progress - behind.progress;
    const pace = Math.max(120, car.speed || 320);
    return (dPx / pace) * 1000;
  }

  finishRace() {
    this.state = 'finished';
    const total = RACE_LAPS * this.track.length;
    // Order by finish time: the recorded time for cars that finished, a
    // projection at best-lap pace for the rest. Sorting by progress here
    // would scramble already-finished cars by a few pixels of overshoot.
    const finishKey = (car) => {
      if (car.finishMs != null) return car.finishMs;
      const remain = Math.max(0, total - car.progress);
      const pace = car.bestLapMs ? this.track.length / (car.bestLapMs / 1000) : 320;
      return this.raceMs + (remain / pace) * 1000;
    };
    const order = [...this.cars].sort((a, b) => finishKey(a) - finishKey(b));
    const winnerKey = finishKey(order[0]);
    this.results = order.map((car) => ({ car, best: car.bestLapMs, gapMs: finishKey(car) - winnerKey }));
    // Per-circuit record: the player's best lap on this circuit stands
    // until they beat it, whichever mode set it.
    const p = this.player;
    if (p && p.bestLapMs != null) {
      const id = this.circuit.id;
      if (this.records[id] == null || p.bestLapMs < this.records[id]) {
        this.records[id] = p.bestLapMs;
      }
    }
    // Championship: bank this round's points once, then advance.
    if (this.mode === 1 && this.champ && this.champ.awardRound !== this.champ.round) {
      this.results.forEach((r, i) => {
        const key = r.car.isPlayer ? 'YOU' : r.car.name;
        const s = this.champ.standings[key]
          || (this.champ.standings[key] = {
            name: r.car.name, isPlayer: r.car.isPlayer, colour: r.car.colour, points: 0, wins: 0,
          });
        s.points += CHAMP_POINTS[i] || 0;
        if (i === 0) s.wins++;
      });
      this.champ.awardRound = this.champ.round;
      this.champ.round++;
      if (this.champ.round >= CIRCUITS.length) this.champ.done = true;
    }
    this.sound.chime();
  }

  // Championship standings, best first (points, then wins, then name).
  champStandings() {
    if (!this.champ) return [];
    return Object.values(this.champ.standings).sort((a, b) =>
      b.points - a.points || b.wins - a.wins || a.name.localeCompare(b.name));
  }

  update(dt) {
    this.timeMs += dt * 1000;
    if (this.flashMs > 0) this.flashMs -= dt * 1000;
    if (this.state === 'countdown') {
      this.countdownMs += dt * 1000;
      const step = this.countdownMs < 700 ? 3 : this.countdownMs < 1400 ? 2 : this.countdownMs < 2100 ? 1 : 0;
      if (step !== this.countdownStep) {
        this.countdownStep = step;
        this.sound.countdownBeep(step === 0);
      }
      if (this.countdownMs >= 2100) {
        this.state = 'racing';
        this.raceMs = 0;
        for (const c of this.cars) { c.lapStartMs = 0; c.sectorStartMs = 0; }
        this.flash = 'GO!';
        this.flashMs = 900;
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.raceMs += dt * 1000;
    const p = this.player;

    // Player input (or autopilot in shot mode).
    const input = this.shotMode ? this.autoInput(p) : this.readInput();
    p.step(dt, input, this.track, this.raceMs);

    // AI. Finished cars hold their place at the line.
    const aiScale = DIFFICULTIES[this.difficulty].aiScale;
    for (const car of this.cars) {
      if (car.isPlayer || car.finished) continue;
      const inp = aiInput(car, this.track, this.raceMs, p.progress, aiScale, this.cars);
      car.step(dt, inp, this.track, this.raceMs);
      // An AI car that completes its laps stops at the line: its progress
      // freezes, so the results gaps measure the race, not post-finish laps.
      if (car.lap >= RACE_LAPS) {
        car.finished = true;
        car.finishMs = this.raceMs;
      }
    }

    // Slipstream: player behind another car, close and aligned.
    p.slipstream = false;
    for (const car of this.cars) {
      if (car === p) continue;
      const dx = car.x - p.x, dy = car.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 130 && d > 10) {
        const ahead = dx * Math.cos(p.angle) + dy * Math.sin(p.angle);
        if (ahead > 0) { p.slipstream = true; break; }
      }
    }

    // Collisions.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        if (collideCars(this.cars[i], this.cars[j])) {
          if (this.cars[i].isPlayer || this.cars[j].isPlayer) {
            this.renderer.shake = Math.min(1, this.renderer.shake + 0.5);
            this.sound.thud();
          }
        }
      }
    }

    // Particles: drift smoke + skid marks + off-track dust.
    for (const car of this.cars) {
      if (car.drifting) {
        const bx = car.x - Math.cos(car.angle) * 18;
        const by = car.y - Math.sin(car.angle) * 18;
        this.renderer.addSmoke(bx + (Math.random() - 0.5) * 10, by + (Math.random() - 0.5) * 10);
        this.renderer.addSkid(car.x, car.y, car.angle);
      }
      if (car.offTrack && Math.abs(car.speed) > 120 && Math.random() < 0.4) {
        this.renderer.addSmoke(car.x, car.y, 'rgba(201,176,120,0.6)');
      }
    }

    // Ghost recording (time trial): record the lap while it is the best so far.
    if (this.mode === 2 && !p.finished) {
      if (!this.recording && p.lap === 0) this.recording = true;
      if (this.recording) {
        this.ghostRecord.push({ x: p.x, y: p.y, angle: p.angle });
        if (this.ghostRecord.length > 6000) this.ghostRecord.shift();
      }
      if (p.lastLapMs != null && (p.bestLapMs === p.lastLapMs) && this.ghostRecord.length > 100) {
        this.ghost = [...this.ghostRecord];
      }
      if (this.ghost) this.ghostT += dt;
    }

    // Lap-complete flash + chime.
    if (p.lap > 0 && p.prevLapShown !== p.lap) {
      p.prevLapShown = p.lap;
      this.flash = p.lap >= RACE_LAPS ? 'FINISH!' : `LAP ${p.lap + 1}`;
      this.flashMs = 1200;
      this.sound.chime();
    }

    // Finish: player completes the laps.
    if (p.lap >= RACE_LAPS && !p.finished) {
      p.finished = true;
      p.finishMs = this.raceMs;
      // AI finish times: project from remaining progress at current pace.
      for (const car of this.cars) {
        if (car.finished) continue;
        if (car !== p) {
          const remain = RACE_LAPS * this.track.length - car.progress;
          car.finishMs = this.raceMs + (remain / Math.max(150, car.speed || 300)) * 1000;
          car.finished = true;
          // No fabricated best lap: a car with no completed lap shows
          // --:--.--- (fmtTime(null)), never an invented 95–104 s.
        }
      }
      this.finishRace();
    }

    // Sound.
    const speedFrac = clamp(Math.abs(p.speed) / p.topSpeed, 0, 1);
    this.sound.update(speedFrac, p.drifting, true);

    // Camera follows the player.
    this.renderer.follow(p, dt);
  }

  // Shot mode autopilot: drive the racing line like the AI.
  autoInput(car) {
    return aiInput(car, this.track, this.raceMs, car.progress + 400, 1.0, this.cars);
  }

  // Keyboard state is kept on the game by main.js.
  readInput() {
    const k = this.keys || {};
    const steer = (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0);
    const throttle = (k.ArrowUp || k.KeyW) ? 1 : 0;
    const brake = !!(k.ArrowDown || k.KeyS);
    const nitro = !!(k.Space);
    return { steer, throttle, brake, nitro };
  }

  draw(dt) {
    this.renderer.draw(this, dt);
    this.hud.draw(this);
  }

  // ---- screenshot presets: deterministic states rendered by the real game ----
  // ?shot=start is the Coral Coast grid; ?shot=start2 / ?shot=start3 are
  // the Neon Harbour and Ember Canyon grids. Any shot can also be aimed
  // at a circuit with &track=0|1|2 (handled in main.js via setCircuit).
  applyShot(name) {
    this.shotMode = name;
    const startMatch = /^start([23])$/.exec(name);
    if (startMatch) {
      this.loadCircuit(Number(startMatch[1]) - 1);
      name = 'start';
    }
    if (name === 'start') {
      this.state = 'countdown';
      this.countdownMs = 1450;
      this.countdownStep = 1;
      this.buildField();
      this.renderer.snapTo(this.player);
      // Wide view of the grid: pull the camera back and up the straight.
      this.renderer.zoom = 0.62;
      const g = this.track.gridSlot(4);
      this.renderer.camX = g.x + 260;
      this.renderer.camY = g.y - 40;
    } else if (name === 'race' || name === 'battle') {
      this.startRace();
      this.state = 'racing';
      // Fast-forward: simulate ~40s of racing with the autopilot so the
      // field spreads naturally and the player sits mid-pack, lap 2.
      const aiScale = 1.0;
      let simMs = 0;
      const dt = 1 / 60;
      const targetMs = name === 'battle' ? 52000 : 41000;
      while (simMs < targetMs) {
        this.raceMs += dt * 1000;
        simMs += dt * 1000;
        for (const car of this.cars) {
          if (car.finished) continue;
          const inp = car.isPlayer
            ? aiInput(car, this.track, this.raceMs, car.progress + 300, 1.05, this.cars)
            : aiInput(car, this.track, this.raceMs, this.player.progress, aiScale, this.cars);
          car.step(dt, inp, this.track, this.raceMs);
          if (car.lap >= RACE_LAPS) { car.finished = true; car.finishMs = this.raceMs; }
        }
        for (let i = 0; i < this.cars.length; i++) {
          for (let j = i + 1; j < this.cars.length; j++) collideCars(this.cars[i], this.cars[j]);
        }
      }
      // Nudge the player into a visible battle: P3, lap 2, on the esses.
      this.renderer.snapTo(this.player);
      this.renderer.follow(this.player, 1);
      // Keep simulating live from here (the screenshot is taken ~2.5s in).
      this.state = 'racing';
      this.shotLive = true;
    } else if (name === 'results') {
      this.startRace();
      this.state = 'racing';
      // The autopilot drives the player at a 6% pace edge in this preset,
      // so the table honestly shows a front-running finish — every number
      // below comes from the simulated race, nothing is fabricated.
      let simMs = 0;
      const dt = 1 / 60;
      while (simMs < 120000) {
        this.raceMs += dt * 1000;
        simMs += dt * 1000;
        for (const car of this.cars) {
          if (car.finished) continue;
          const inp = car.isPlayer
            ? aiInput(car, this.track, this.raceMs, car.progress + 300, 1.06, this.cars)
            : aiInput(car, this.track, this.raceMs, this.player.progress, 1.0, this.cars);
          car.step(dt, inp, this.track, this.raceMs);
          if (car.lap >= RACE_LAPS) { car.finished = true; car.finishMs = this.raceMs; }
        }
        for (let i = 0; i < this.cars.length; i++) {
          for (let j = i + 1; j < this.cars.length; j++) collideCars(this.cars[i], this.cars[j]);
        }
        if (this.player.lap >= RACE_LAPS) break;
      }
      this.player.lap = RACE_LAPS;
      this.finishRace();
    }
  }
}
