// Coral Coast GP — renderer: the coast, the circuit, the cars.
// Everything is drawn on one canvas: sunset sea and cliffs, asphalt with
// kerbs and centre dashes, the chequered line, boost pads, skid marks,
// smoke, and three car silhouettes told apart at a glance.

import { clamp, lerp, mulberry32 } from './data.js';

const rng = mulberry32(20261202);
// Scenery: deterministic trees, rocks and beach umbrellas.
const TREES = [];
const ROCKS = [];
for (let i = 0; i < 260; i++) {
  TREES.push({ x: 80 + rng() * 5040, y: 60 + rng() * 3400, r: 9 + rng() * 14, hue: rng() });
}
for (let i = 0; i < 90; i++) {
  ROCKS.push({ x: 60 + rng() * 5080, y: 60 + rng() * 3440, r: 5 + rng() * 16 });
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0; this.camY = 0; this.zoom = 0.92;
    this.shake = 0;
    this.skids = [];   // {x,y,angle,life}
    this.particles = []; // {x,y,vx,vy,life,max,size,colour}
    this.speedLines = [];
  }

  addSkid(x, y, angle) {
    if (this.skids.length > 420) this.skids.shift();
    this.skids.push({ x, y, angle, life: 1 });
  }

  addSmoke(x, y, colour) {
    if (this.particles.length > 260) this.particles.shift();
    this.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
      life: 1, max: 0.9 + Math.random() * 0.5,
      size: 7 + Math.random() * 9, colour: colour || 'rgba(235,235,235,0.55)',
    });
  }

  addSparks(x, y) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
        life: 1, max: 0.3, size: 2 + Math.random() * 2, colour: '#ffd23c',
      });
    }
  }

  update(dt) {
    for (const s of this.skids) s.life -= dt * 0.12;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const p of this.particles) {
      p.life -= dt / p.max;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
  }

  // Camera: follow the player, look ahead with speed, zoom out as speed rises.
  follow(car, dt) {
    const speedFrac = clamp(Math.abs(car.speed) / car.topSpeed, 0, 1);
    const tx = car.x + Math.cos(car.angle) * 130 * speedFrac;
    const ty = car.y + Math.sin(car.angle) * 130 * speedFrac;
    const k = Math.min(1, dt * 5);
    this.camX = lerp(this.camX, tx, k);
    this.camY = lerp(this.camY, ty, k);
    this.zoom = lerp(this.zoom, 0.98 - speedFrac * 0.16, Math.min(1, dt * 2));
  }

  snapTo(car) {
    this.camX = car.x; this.camY = car.y;
  }

  draw(game, dt) {
    const { ctx, cv } = this;
    const W = cv.width, H = cv.height;
    const track = game.track;
    this.update(dt);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    const shX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const shY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX + shX, -this.camY + shY);

    this.drawGround(game);
    this.drawTrack(game);
    this.drawSkids();
    this.drawPads(game);
    this.drawStartLine(game);
    this.drawGhost(game);
    const order = [...game.cars].sort((a, b) => a.y - b.y);
    for (const car of order) this.drawCar(car, game);
    this.drawParticles();
    ctx.restore();
    this.drawSpeedLines(game);
    this.drawVignette(game);
  }

  drawGround(game) {
    const { ctx } = this;
    const b = game.track.bounds;
    // Draw well past the track bounds so the camera never shows void.
    const ex = { minX: b.minX - 1400, minY: b.minY - 1400, maxX: b.maxX + 1400, maxY: b.maxY + 1400 };
    // One palette per circuit theme: sunset coast, neon night harbour,
    // dry red-rock canyon. The geometry of the ground is shared; only the
    // colours (and the neon lamps below) change.
    const theme = game.circuit ? game.circuit.theme : 'coast';
    const PAL = {
      coast: {
        g0: '#2b4a5e', g1: '#3d6b5a', g2: '#7a5a3a', water: '#1e6f8e',
        shim: 'rgba(255,255,255,0.16)', strip: '#d9c08a', land: '#4a7a3f',
        rock: '#8a6a4a', treeA: '#2f6b2f', treeB: '#3a7d33',
      },
      neon: {
        g0: '#070b24', g1: '#101736', g2: '#1c1440', water: '#0d4a73',
        shim: 'rgba(0,229,255,0.28)', strip: '#2b3050', land: '#131b36',
        rock: '#252c52', treeA: '#0e2036', treeB: '#123048',
      },
      canyon: {
        g0: '#6e3a20', g1: '#8a4f27', g2: '#a9713d', water: '#b98a58',
        shim: 'rgba(255,235,200,0.12)', strip: '#caa06a', land: '#96683c',
        rock: '#6e4526', treeA: '#55702f', treeB: '#47632a',
      },
    };
    const pal = PAL[theme] || PAL.coast;
    // Gradient sky over the whole world, water on the west side (a dry
    // salt pan on the canyon — same shape, sand colours).
    const g = ctx.createLinearGradient(ex.minX, ex.minY, ex.maxX, ex.maxY);
    g.addColorStop(0, pal.g0);
    g.addColorStop(0.45, pal.g1);
    g.addColorStop(1, pal.g2);
    ctx.fillStyle = g;
    ctx.fillRect(ex.minX, ex.minY, ex.maxX - ex.minX, ex.maxY - ex.minY);
    // The west water, with animated shimmer.
    ctx.fillStyle = pal.water;
    ctx.fillRect(ex.minX, ex.minY, (b.minX + 560) - ex.minX, ex.maxY - ex.minY);
    ctx.strokeStyle = pal.shim;
    ctx.lineWidth = 3;
    const t = game.timeMs / 1000;
    for (let i = 0; i < 7; i++) {
      const y = b.minY + 200 + i * 480 + Math.sin(t * 0.7 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(b.minX + 20, y);
      ctx.quadraticCurveTo(b.minX + 220, y + 26, b.minX + 480, y);
      ctx.stroke();
    }
    // Shore strip along the water.
    ctx.fillStyle = pal.strip;
    ctx.fillRect(b.minX + 560, b.minY, 90, b.maxY - b.minY);
    // Land.
    ctx.fillStyle = pal.land;
    ctx.fillRect(b.minX + 650, b.minY, ex.maxX - (b.minX + 650), ex.maxY - b.minY);
    // Rock patches.
    ctx.fillStyle = pal.rock;
    for (const r of ROCKS) {
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
    }
    // Trees (dark harbour shapes at night, scrub bushes in the canyon).
    for (const tr of TREES) {
      ctx.fillStyle = tr.hue > 0.5 ? pal.treeA : pal.treeB;
      ctx.beginPath(); ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.arc(tr.x + 3, tr.y + 4, tr.r * 0.8, 0, Math.PI * 2); ctx.fill();
    }
    // Neon Harbour: glowing lamps alternate along the track edge.
    if (theme === 'neon') {
      const track = game.track;
      const pts = track.points;
      for (let i = 0; i < pts.length; i += 48) {
        const p = pts[i];
        const h = track.heading[i];
        const side = (i / 48) % 2 === 0 ? 1 : -1;
        const lx = p[0] + -Math.sin(h) * (track.halfWidth + 30) * side;
        const ly = p[1] + Math.cos(h) * (track.halfWidth + 30) * side;
        ctx.fillStyle = 'rgba(0,229,255,0.20)';
        ctx.beginPath(); ctx.arc(lx, ly, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#aef7ff';
        ctx.beginPath(); ctx.arc(lx, ly, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawTrack(game) {
    const { ctx } = this;
    const track = game.track;
    const pts = track.points;
    const n = track.count;
    // Runoff (sand) — wider ribbon under the asphalt.
    this.ribbon(pts, track.halfWidth + track.runoff, '#c9b078');
    // Asphalt.
    this.ribbon(pts, track.halfWidth, '#3c3f46');
    // Edge lines.
    this.ribbonEdge(pts, track.halfWidth - 4, 'rgba(255,255,255,0.85)', 3);
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= n; i++) ctx.lineTo(pts[i % n][0], pts[i % n][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white kerbs at the tight corners: short arcs where curvature is high.
    for (let i = 0; i < n; i += 6) {
      const c = Math.abs(track.curv[i]);
      if (c > 0.0011) {
        const p = pts[i];
        const h = track.heading[i];
        const side = track.curv[i] > 0 ? 1 : -1;
        const kx = p[0] + Math.cos(h + (Math.PI / 2) * side) * (track.halfWidth - 2);
        const ky = p[1] + Math.sin(h + (Math.PI / 2) * side) * (track.halfWidth - 2);
        ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? '#e63946' : '#f1faee';
        ctx.beginPath(); ctx.arc(kx, ky, 7, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Sector tint: faint colour wash per sector so each part of the lap reads.
    const tints = ['rgba(47,157,255,0.05)', 'rgba(255,159,28,0.05)', 'rgba(239,71,111,0.06)', 'rgba(255,210,60,0.05)'];
    for (let s = 0; s < 4; s++) {
      const a = Math.floor((s / 4) * n), b = Math.floor(((s + 1) / 4) * n);
      ctx.strokeStyle = tints[s];
      ctx.lineWidth = track.halfWidth * 2 - 8;
      ctx.beginPath();
      ctx.moveTo(pts[a][0], pts[a][1]);
      for (let i = a + 1; i <= b; i++) ctx.lineTo(pts[i % n][0], pts[i % n][1]);
      ctx.stroke();
    }
  }

  ribbon(pts, halfW, colour) {
    const { ctx } = this;
    ctx.strokeStyle = colour;
    ctx.lineWidth = halfW * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i++) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
  }

  ribbonEdge(pts, offset, colour, width) {
    const { ctx } = this;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i++) ctx.lineTo(pts[i % pts.length][0], pts[i % pts.length][1]);
    ctx.closePath();
    ctx.stroke();
  }

  drawSkids() {
    const { ctx } = this;
    for (const s of this.skids) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = `rgba(15,15,15,${0.5 * s.life})`;
      ctx.fillRect(-14, -11, 28, 4);
      ctx.fillRect(-14, 7, 28, 4);
      ctx.restore();
    }
  }

  drawPads(game) {
    const { ctx } = this;
    const track = game.track;
    for (const pad of track.pads) {
      const p = track.pointAt(pad.index);
      const h = track.heading[pad.index];
      const px = p[0] + -Math.sin(h) * pad.lateral;
      const py = p[1] + Math.cos(h) * pad.lateral;
      const pulse = 0.6 + 0.4 * Math.sin(game.timeMs / 180);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(h);
      ctx.fillStyle = `rgba(0,229,255,${0.35 + 0.3 * pulse})`;
      ctx.fillRect(-26, -34, 52, 68);
      ctx.fillStyle = '#e8feff';
      ctx.beginPath();
      ctx.moveTo(14, -22); ctx.lineTo(-8, 0); ctx.lineTo(14, 0);
      ctx.moveTo(14, 2); ctx.lineTo(-8, 24); ctx.lineTo(14, 24);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  drawStartLine(game) {
    const { ctx } = this;
    const track = game.track;
    const p = track.points[0];
    const h = track.heading[0];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    const hw = track.halfWidth;
    const cell = 12;
    for (let r = -hw; r < hw; r += cell) {
      for (let c = 0; c < 2; c++) {
        const on = ((r / cell + c) % 2 + 2) % 2 === 0;
        ctx.fillStyle = on ? '#f8f9fa' : '#111111';
        ctx.fillRect(c * cell - cell, r, cell, cell);
      }
    }
    // Gantry posts + banner so the line reads from any zoom.
    ctx.fillStyle = '#222';
    ctx.fillRect(-6, -hw - 16, 12, 16);
    ctx.fillRect(-6, hw, 12, 16);
    ctx.fillStyle = '#ffd23c';
    ctx.fillRect(-8, -hw - 34, 16, 18);
    ctx.fillStyle = '#111';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('START', 0, -hw - 20);
    ctx.restore();
  }

  drawGhost(game) {
    const { ctx } = this;
    const g = game.ghost;
    if (!g || !g.length) return;
    const pos = g[Math.floor(game.ghostT * 10) % g.length];
    if (!pos) return;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.translate(pos.x, pos.y);
    ctx.rotate(pos.angle);
    ctx.fillStyle = '#9ff5ff';
    ctx.fillRect(-22, -11, 44, 22);
    ctx.restore();
  }

  drawCar(car, game) {
    const { ctx } = this;
    const isPlayer = car.isPlayer;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(2, 4, 26, 14, 0, 0, Math.PI * 2); ctx.fill();
    // Drift angle offset: the body yaws a little past the velocity.
    if (car.drifting) ctx.rotate(car.steer * 0.16);
    this.drawBody(car);
    ctx.restore();
    // Nitro flame.
    if (car.boosting || car.boostTimer > 0) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      const fl = 16 + Math.random() * 14;
      ctx.fillStyle = 'rgba(0,200,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-22, -7); ctx.lineTo(-22 - fl, 0); ctx.lineTo(-22, 7);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Player marker + name tag.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(-8, -46); ctx.lineTo(8, -46);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Position tag above AI cars when close to the player.
    if (!isPlayer) {
      const d = Math.hypot(car.x - game.player.x, car.y - game.player.y);
      if (d < 700) {
        ctx.save();
        ctx.translate(car.x, car.y - 34);
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        const w = ctx.measureText(car.name).width + 10;
        ctx.fillRect(-w / 2, -11, w, 15);
        ctx.fillStyle = '#fff';
        ctx.fillText(car.name, 0, 1);
        ctx.restore();
      }
    }
  }

  // Five silhouettes: open-wheel (narrow + exposed wheels), GT (wide
  // coupe with spoiler), hatch (short, tall, boxy), buggy (tall off-roader
  // with a roll cage and knobbly wheels), roadster (long bonnet, open top).
  drawBody(car) {
    const { ctx } = this;
    const c = car.colour, a = car.accent;
    ctx.fillStyle = '#16181d';
    if (car.kind === 'open-wheel') {
      // Exposed wheels.
      for (const [wx, wy] of [[-14, -13], [14, -13], [-14, 13], [14, 13]]) {
        ctx.fillRect(wx - 6, wy - 5, 12, 10);
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(24, 0); ctx.lineTo(12, -7); ctx.lineTo(-16, -7); ctx.lineTo(-22, 0); ctx.lineTo(-16, 7); ctx.lineTo(12, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = a;
      ctx.fillRect(-4, -3, 10, 6);
      ctx.fillStyle = '#0d0f12';
      ctx.beginPath(); ctx.arc(2, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else if (car.kind === 'gt') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(24, -3); ctx.lineTo(18, -10); ctx.lineTo(-6, -11); ctx.lineTo(-18, -9);
      ctx.lineTo(-22, -4); ctx.lineTo(-22, 4); ctx.lineTo(-18, 9); ctx.lineTo(-6, 11); ctx.lineTo(18, 10); ctx.lineTo(24, 3);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#101318';
      ctx.beginPath();
      ctx.moveTo(10, -7); ctx.lineTo(-4, -8); ctx.lineTo(-8, -4); ctx.lineTo(-8, 4); ctx.lineTo(-4, 8); ctx.lineTo(10, 7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = a;
      ctx.fillRect(14, -9, 5, 18);
      ctx.fillStyle = '#16181d';
      ctx.fillRect(-24, -11, 4, 22); // spoiler
      for (const [wx, wy] of [[15, -11], [15, 11], [-15, -11], [-15, 11]]) {
        ctx.fillRect(wx - 5, wy - 4, 10, 8);
      }
    } else if (car.kind === 'buggy') {
      // Big knobbly wheels outside the body line.
      ctx.fillStyle = '#16181d';
      for (const [wx, wy] of [[14, -14], [14, 14], [-14, -14], [-14, 14]]) {
        ctx.fillRect(wx - 6, wy - 5, 12, 10);
      }
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(23, -3); ctx.lineTo(18, -9); ctx.lineTo(-16, -10); ctx.lineTo(-21, -5);
      ctx.lineTo(-21, 5); ctx.lineTo(-16, 10); ctx.lineTo(18, 9); ctx.lineTo(23, 3);
      ctx.closePath(); ctx.fill();
      // Roll cage: two dark bars over an open cockpit.
      ctx.fillStyle = '#101318';
      ctx.fillRect(-8, -8, 13, 16);
      ctx.fillStyle = a;
      ctx.fillRect(-10, -9, 3, 18);
      ctx.fillRect(4, -9, 3, 18);
      // Spare wheel on the tail.
      ctx.fillStyle = '#16181d';
      ctx.beginPath(); ctx.arc(-19, 0, 5, 0, Math.PI * 2); ctx.fill();
    } else if (car.kind === 'roadster') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(25, -2); ctx.lineTo(20, -7); ctx.lineTo(2, -9); ctx.lineTo(-14, -9);
      ctx.lineTo(-21, -5); ctx.lineTo(-21, 5); ctx.lineTo(-14, 9); ctx.lineTo(2, 9); ctx.lineTo(20, 7); ctx.lineTo(25, 2);
      ctx.closePath(); ctx.fill();
      // Open cockpit + windscreen, driver helmet in the accent colour.
      ctx.fillStyle = '#101318';
      ctx.fillRect(-10, -7, 12, 14);
      ctx.fillStyle = a;
      ctx.beginPath(); ctx.arc(-4, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(200,240,255,0.85)';
      ctx.fillRect(2, -7, 2.5, 14);
      ctx.fillStyle = '#16181d';
      for (const [wx, wy] of [[15, -10], [15, 10], [-15, -10], [-15, 10]]) {
        ctx.fillRect(wx - 5, wy - 4, 10, 8);
      }
    } else {
      // hatch
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(22, -4); ctx.lineTo(16, -10); ctx.lineTo(-14, -11); ctx.lineTo(-20, -6);
      ctx.lineTo(-20, 6); ctx.lineTo(-14, 11); ctx.lineTo(16, 10); ctx.lineTo(22, 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#101318';
      ctx.fillRect(-6, -8, 14, 16);
      ctx.fillStyle = a;
      ctx.fillRect(8, -9, 4, 18);
      ctx.fillStyle = '#16181d';
      for (const [wx, wy] of [[14, -11], [14, 11], [-14, -11], [-14, 11]]) {
        ctx.fillRect(wx - 5, wy - 4, 10, 8);
      }
    }
    // Headlight dots.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(21, -6, 3, 3);
    ctx.fillRect(21, 3, 3, 3);
  }

  drawParticles() {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life) * 0.8;
      ctx.fillStyle = p.colour;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawSpeedLines(game) {
    const { ctx, cv } = this;
    const p = game.player;
    if (!p || game.state !== 'racing') return;
    const frac = clamp(Math.abs(p.speed) / p.topSpeed, 0, 1);
    if (frac < 0.72) return;
    const n = Math.round((frac - 0.72) * 40);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * cv.width;
      const y = Math.random() * cv.height;
      const len = 30 + Math.random() * 60;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawVignette(game) {
    const { ctx, cv } = this;
    if (game.state !== 'racing') return;
    const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.42, cv.width / 2, cv.height / 2, cv.height * 0.95);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(10,8,20,0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cv.width, cv.height);
  }

  // Minimap: full circuit outline + a dot per car, drawn in screen space.
  drawMinimap(game, x, y, w, h) {
    const { ctx } = this;
    const track = game.track;
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (b.maxX - b.minX) * s) / 2;
    const oy = y + (h - (b.maxY - b.minY) * s) / 2;
    const X = (wx) => ox + (wx - b.minX) * s;
    const Y = (wy) => oy + (wy - b.minY) * s;
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.72)';
    ctx.beginPath(); ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((p, i) => (i === 0 ? ctx.moveTo(X(p[0]), Y(p[1])) : ctx.lineTo(X(p[0]), Y(p[1]))));
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#e8ecf4';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Start line tick.
    const p0 = track.points[0];
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.arc(X(p0[0]), Y(p0[1]), 3.5, 0, Math.PI * 2); ctx.fill();
    // Sector boundary ticks, so the next sector reads at a glance.
    const sectorColours = ['#2f9dff', '#ff9f1c', '#ef476f', '#ffd23c'];
    for (let s = 1; s < 4; s++) {
      const sp = track.points[Math.floor((s / 4) * track.count)];
      ctx.fillStyle = sectorColours[s];
      ctx.beginPath(); ctx.arc(X(sp[0]), Y(sp[1]), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (const car of game.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd23c' : car.colour;
      ctx.beginPath();
      ctx.arc(X(car.x), Y(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
