// Coral Coast GP — HUD, menus and results: everything drawn on the canvas
// so the interface is identical in play and in screenshots. The HUD stays
// off the road: corners hold the panels, the centre stays clear.

import { CIRCUITS, RACE_LAPS, PLAYER_CARS, DIFFICULTIES, SECTORS, fmtTime, fmtGap, clamp } from './data.js';
import { Track } from './track.js';

const CLASS_NAMES = {
  'open-wheel': 'Open-Wheel', gt: 'GT', hatch: 'Hatch', buggy: 'Buggy', roadster: 'Roadster',
};

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8,10,16,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, s, x, y, size, colour, align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px sans-serif`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export class Hud {
  draw(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    if (game.state === 'menu') this.drawMenu(game);
    else if (game.state === 'countdown' || game.state === 'racing') this.drawRaceHud(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.state === 'paused') { this.drawRaceHud(game); this.drawPaused(game); }
    if (game.state === 'finished') this.drawResults(game);
    if (game.state === 'racing' && game.player.wrongWay > 1.2) {
      text(ctx, '⚠ WRONG WAY — TURN AROUND', W / 2, 150, 26, '#ff4d4d', 'center');
    }
    // No footer hint during a race: the controls are on the menu, and the
    // bottom centre belongs to the progress bar.
  }

  drawRaceHud(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    const p = game.player;
    const pos = game.positionOf(p);
    const lapShow = Math.min(p.lap + 1, RACE_LAPS);
    // Top-left: lap + time + sector.
    panel(ctx, 14, 14, 250, 96);
    text(ctx, `LAP ${lapShow}/${RACE_LAPS}`, 28, 48, 30, '#ffffff');
    text(ctx, `TIME ${fmtTime(game.raceMs)}`, 28, 76, 16, '#c9d2e0');
    const lapFrac = clamp((p.distAlong - p.lap * game.track.length) / game.track.length, 0, 0.999);
    const sector = game.track.sectorAt(lapFrac);
    text(ctx, `${sector.name.toUpperCase()}`, 28, 98, 13, '#ffd23c');
    // Top-centre: position, big.
    panel(ctx, W / 2 - 90, 14, 180, 64);
    text(ctx, `P${pos}`, W / 2, 58, 40, '#ffffff', 'center');
    text(ctx, `OF ${game.cars.length}`, W / 2, 72, 12, '#c9d2e0', 'center');
    // Gap to the car ahead / behind, on a dark chip so it stays legible.
    const ahead = game.gapAhead(p), behind = game.gapBehind(p);
    // A 0 ms gap is a real gap, not "no car ahead": test null, never truthiness.
    const gapText = ahead != null ? `▲ ${fmtGap(ahead)} ahead` : '▲ LEADER';
    const gapText2 = behind != null ? `▼ ${fmtGap(behind)} behind` : '';
    ctx.font = 'bold 13px sans-serif';
    const gw = Math.max(ctx.measureText(gapText).width, ctx.measureText(gapText2).width) + 16;
    ctx.fillStyle = 'rgba(8,10,16,0.78)';
    ctx.beginPath(); ctx.roundRect(W / 2 - gw / 2, 84, gw, gapText2 ? 40 : 22, 8); ctx.fill();
    text(ctx, gapText, W / 2, 100, 13, '#9ff5ff', 'center');
    if (gapText2) text(ctx, gapText2, W / 2, 118, 13, '#ffb3b3', 'center');
    // Top-right: minimap.
    game.renderer.drawMinimap(game, W - 216, 14, 190, 128);
    text(ctx, game.circuit.name.toUpperCase(), W - 121, 158, 11, 'rgba(255,255,255,0.75)', 'center');
    // Bottom-left: speed + nitro.
    panel(ctx, 14, H - 118, 240, 104);
    text(ctx, `${p.kmh}`, 30, H - 52, 58, '#ffffff');
    text(ctx, 'km/h', 148, H - 52, 18, '#c9d2e0');
    const nitroW = 208;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.roundRect(30, H - 40, nitroW, 14, 7); ctx.fill();
    ctx.fillStyle = p.boosting ? '#00e5ff' : '#2f9dff';
    ctx.beginPath(); ctx.roundRect(30, H - 40, nitroW * (p.nitro / 100), 14, 7); ctx.fill();
    text(ctx, p.boosting ? 'NITRO!' : 'NITRO — SPACE', 30, H - 22, 12, p.boosting ? '#00e5ff' : '#c9d2e0');
    // Bottom-right: laps times + tyres.
    panel(ctx, W - 254, H - 118, 240, 104);
    text(ctx, `LAST  ${fmtTime(p.lastLapMs)}`, W - 238, H - 84, 15, '#e8ecf4');
    text(ctx, `BEST  ${fmtTime(p.bestLapMs)}`, W - 238, H - 60, 15, '#ffd23c');
    text(ctx, `TYRES ${Math.round(p.tyre)}%`, W - 238, H - 36, 15, p.tyre < 70 ? '#ff9f1c' : '#e8ecf4');
    if (p.slipstream) text(ctx, 'SLIPSTREAM +7%', W - 238, H - 20, 12, '#00e5ff');
    // Progress bar: the whole field on one line, bottom-centre, clear of
    // the footer hint below it.
    const bw = 420, bx = W / 2 - bw / 2, by = H - 46;
    ctx.fillStyle = 'rgba(8,10,16,0.7)';
    ctx.beginPath(); ctx.roundRect(bx - 8, by - 6, bw + 16, 16, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx, by + 2); ctx.lineTo(bx + bw, by + 2); ctx.stroke();
    const total = RACE_LAPS * game.track.length;
    for (const car of game.cars) {
      const f = clamp(car.progress / total, 0, 1);
      ctx.fillStyle = car.isPlayer ? '#ffd23c' : car.colour;
      ctx.beginPath();
      ctx.arc(bx + f * bw, by + 2, car.isPlayer ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Centre flash messages.
    if (game.flashMs > 0) {
      const a = clamp(game.flashMs / 600, 0, 1);
      ctx.globalAlpha = a;
      text(ctx, game.flash, W / 2, H * 0.32, 40, '#ffd23c', 'center');
      ctx.globalAlpha = 1;
    }
    if (p.lap === RACE_LAPS - 1 && p.gate > 0 && game.state === 'racing' && !p.finished) {
      text(ctx, 'FINAL LAP', W / 2, H * 0.32, 34, '#ff9f1c', 'center');
    }
  }

  drawCountdown(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    const n = game.countdownStep; // 3,2,1,0(GO)
    // Light gantry.
    panel(ctx, W / 2 - 150, H * 0.2, 300, 84);
    for (let i = 0; i < 3; i++) {
      const lit = n <= 2 - i || n === 0;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.18)';
      if (n === 0) ctx.fillStyle = '#37c978';
      ctx.beginPath(); ctx.arc(W / 2 - 90 + i * 90, H * 0.2 + 42, 26, 0, Math.PI * 2); ctx.fill();
    }
    const label = n === 0 ? 'GO!' : String(n);
    text(ctx, label, W / 2, H * 0.46, 110, n === 0 ? '#37c978' : '#ffffff', 'center');
    const roundNote = game.mode === 1 && game.champ ? ` · CHAMPIONSHIP ROUND ${game.champ.round + 1} OF ${CIRCUITS.length}` : '';
    const banner = `${game.circuit.name.toUpperCase()} — ${RACE_LAPS} LAPS · ${game.cars.length} RACERS${roundNote}`;
    // Dark chip behind the banner, same style as the gap chip: on the
    // start-grid frames the pack sits right under this line, and bare
    // yellow text over bodywork and asphalt is unreadable.
    ctx.font = 'bold 18px sans-serif';
    const bw = ctx.measureText(banner).width + 36;
    const by = H * 0.46 + 44;
    ctx.fillStyle = 'rgba(8,10,16,0.82)';
    ctx.beginPath(); ctx.roundRect(W / 2 - bw / 2, by - 23, bw, 32, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1; ctx.stroke();
    text(ctx, banner, W / 2, by, 18, '#ffd23c', 'center');
  }

  // Real lap length per circuit, measured once from the spline itself.
  circuitKm(def) {
    if (!this._kmCache) this._kmCache = {};
    if (!(def.id in this._kmCache)) this._kmCache[def.id] = new Track(def).km;
    return this._kmCache[def.id];
  }

  drawMenu(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    // Dim the track behind the menu.
    ctx.fillStyle = 'rgba(6,8,14,0.62)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'CORAL COAST GP', W / 2, 60, 46, '#ffffff', 'center');
    const circuit = game.circuit;
    const record = game.records[circuit.id];
    text(ctx, `${circuit.name} · ${circuit.location} · ${this.circuitKm(circuit).toFixed(1)} KM · ${RACE_LAPS} LAPS${record ? ` · YOUR BEST ${fmtTime(record)}` : ''}`, W / 2, 90, 15, '#ffd23c', 'center');
    text(ctx, 'Three circuits, five cars, a full championship. Brake early, drift the corners, steal the slipstream.', W / 2, 112, 13, '#e8ecf4', 'center', 'normal');
    // Circuit select: three cards in ONE row on the shared 3-across grid.
    // The whole menu is budgeted to fit the 720 px frame with margin:
    // title block ends ~120, circuit cards 156–298, car cards 340–450,
    // mode cards 490–568, difficulty/start band 582–630, footer at 664.
    const cardX = (i) => 24 + i * 416;
    text(ctx, 'CHOOSE YOUR CIRCUIT  (click or V)', W / 2, 140, 13, '#c9d2e0', 'center');
    const themeLabels = { coast: 'SUNSET COAST', neon: 'NIGHT HARBOUR', canyon: 'RED ROCK' };
    CIRCUITS.forEach((c, i) => {
      const sel = i === game.circuitIndex;
      const x = cardX(i);
      const y = 156;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.16)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, y, 400, 142, 10); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23c' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      text(ctx, c.name, x + 200, y + 32, 17, sel ? '#ffffff' : '#e8ecf4', 'center');
      text(ctx, `${themeLabels[c.theme] || ''} · ${this.circuitKm(c).toFixed(1)} KM · ${c.sectors.length} SECTORS`, x + 200, y + 54, 11, '#c9d2e0', 'center', 'normal');
      const names = c.sectors.map((s) => s.name);
      text(ctx, `${names[0]} · ${names[1]}`, x + 200, y + 78, 10, '#9aa5b5', 'center', 'normal');
      text(ctx, `${names[2]} · ${names[3]}`, x + 200, y + 94, 10, '#9aa5b5', 'center', 'normal');
      const rec = game.records[c.id];
      text(ctx, rec ? `YOUR BEST ${fmtTime(rec)}` : 'NO LAP RECORD YET', x + 200, y + 122, 12, rec ? '#ffd23c' : '#9aa5b5', 'center');
    });
    // Car select: five cards in one row.
    text(ctx, 'CHOOSE YOUR CAR  (← → or click)', W / 2, 322, 13, '#c9d2e0', 'center');
    const cw = 236, gap = 12, total = cw * PLAYER_CARS.length + gap * (PLAYER_CARS.length - 1);
    PLAYER_CARS.forEach((car, i) => {
      const x = W / 2 - total / 2 + i * (cw + gap);
      const y = 340;
      const sel = i === game.selectedCar;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.16)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, y, cw, 110, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23c' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car swatch drawn as a top-down silhouette.
      ctx.save();
      ctx.translate(x + cw / 2, y + 30);
      ctx.fillStyle = car.colour;
      if (car.kind === 'open-wheel') {
        ctx.fillRect(-34, -16, 68, 10); ctx.fillRect(-34, 6, 68, 10);
        ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(20, -9); ctx.lineTo(-28, -9); ctx.lineTo(-34, 0); ctx.lineTo(-28, 9); ctx.lineTo(20, 9); ctx.closePath(); ctx.fill();
      } else if (car.kind === 'gt') {
        ctx.beginPath(); ctx.moveTo(44, -4); ctx.lineTo(32, -13); ctx.lineTo(-12, -14); ctx.lineTo(-36, -8); ctx.lineTo(-36, 8); ctx.lineTo(-12, 14); ctx.lineTo(32, 13); ctx.lineTo(44, 4); ctx.closePath(); ctx.fill();
      } else if (car.kind === 'buggy') {
        ctx.beginPath(); ctx.moveTo(42, -3); ctx.lineTo(34, -11); ctx.lineTo(-30, -12); ctx.lineTo(-40, -5); ctx.lineTo(-40, 5); ctx.lineTo(-30, 12); ctx.lineTo(34, 11); ctx.lineTo(42, 3); ctx.closePath(); ctx.fill();
        ctx.fillStyle = car.accent; ctx.fillRect(-16, -10, 4, 20); ctx.fillRect(6, -10, 4, 20);
      } else if (car.kind === 'roadster') {
        ctx.beginPath(); ctx.moveTo(46, -2); ctx.lineTo(38, -8); ctx.lineTo(6, -11); ctx.lineTo(-28, -11); ctx.lineTo(-40, -5); ctx.lineTo(-40, 5); ctx.lineTo(-28, 11); ctx.lineTo(6, 11); ctx.lineTo(38, 8); ctx.lineTo(46, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = car.accent; ctx.beginPath(); ctx.arc(-8, 0, 6, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(40, -5); ctx.lineTo(28, -13); ctx.lineTo(-26, -14); ctx.lineTo(-38, -7); ctx.lineTo(-38, 7); ctx.lineTo(-26, 14); ctx.lineTo(28, 13); ctx.lineTo(40, 5); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      text(ctx, car.name, x + cw / 2, y + 64, 16, '#ffffff', 'center');
      text(ctx, `${CLASS_NAMES[car.kind] || 'Car'} · TOP ${Math.round(car.topSpeed * 0.45)} km/h · GRIP ${car.grip.toFixed(2)}`, x + cw / 2, y + 84, 11, '#c9d2e0', 'center', 'normal');
      text(ctx, car.desc, x + cw / 2, y + 102, 10, '#9aa5b5', 'center', 'normal');
    });
    // Mode select: three cards on the same 3-across grid as the circuits,
    // name and description on separate lines.
    text(ctx, 'CHOOSE YOUR MODE  (1 · 2 · 3 or click)', W / 2, 472, 13, '#c9d2e0', 'center');
    const modes = [
      { name: 'GRAND PRIX', desc: 'One race, 8 cars' },
      { name: 'CHAMPIONSHIP', desc: '3 circuits, points' },
      { name: 'TIME TRIAL', desc: 'Solo, chase your ghost' },
    ];
    modes.forEach((m, i) => {
      const sel = i === game.mode;
      const x = cardX(i);
      ctx.fillStyle = sel ? 'rgba(47,157,255,0.25)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, 490, 400, 78, 10); ctx.fill();
      ctx.strokeStyle = sel ? '#2f9dff' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      text(ctx, m.name, x + 200, 522, 15, sel ? '#ffffff' : '#e8ecf4', 'center');
      text(ctx, m.desc, x + 200, 546, 11, '#c9d2e0', 'center', 'normal');
    });
    // Bottom band: difficulty chips on the left, the start button on the
    // right — one shared row, so the footer keeps a clear margin.
    text(ctx, 'DIFFICULTY', 44, 611, 12, '#c9d2e0');
    DIFFICULTIES.forEach((d, i) => {
      const sel = i === game.difficulty;
      const x = 150 + i * 140;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.2)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, 588, 132, 36, 9); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23c' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      text(ctx, d.name.toUpperCase(), x + 66, 611, 12, sel ? '#ffffff' : '#c9d2e0', 'center');
    });
    // Start button.
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.roundRect(648, 582, 560, 48, 12); ctx.fill();
    text(ctx, game.mode === 1 ? 'START CHAMPIONSHIP  ⏎' : 'START RACE  ⏎', 928, 613, 20, '#111111', 'center');
    text(ctx, 'Arrows / WASD drive · SPACE nitro · P pause · R restart · M mute · V circuit', W / 2, 664, 13, 'rgba(255,255,255,0.6)', 'center', 'normal');
    game.menuButtons = [
      { id: 'start', x: 648, y: 582, w: 560, h: 48 },
      ...CIRCUITS.map((c, i) => ({ id: `circuit${i}`, x: cardX(i), y: 156, w: 400, h: 142 })),
      ...PLAYER_CARS.map((c, i) => {
        const x = W / 2 - total / 2 + i * (cw + gap);
        return { id: `car${i}`, x, y: 340, w: cw, h: 110 };
      }),
      ...modes.map((m, i) => ({ id: `mode${i}`, x: cardX(i), y: 490, w: 400, h: 78 })),
      ...DIFFICULTIES.map((d, i) => ({ id: `diff${i}`, x: 150 + i * 140, y: 588, w: 132, h: 36 })),
    ];
  }

  drawPaused(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    ctx.fillStyle = 'rgba(6,8,14,0.6)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 20, 56, '#ffffff', 'center');
    text(ctx, 'P resume · R restart race · Q back to menu', W / 2, H / 2 + 24, 17, '#c9d2e0', 'center', 'normal');
  }

  drawResults(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    ctx.fillStyle = 'rgba(6,8,14,0.72)';
    ctx.fillRect(0, 0, W, H);
    const p = game.player;
    const champ = game.mode === 1 && game.champ ? game.champ : null;
    // Position from the table itself, so the headline never disagrees with it.
    const pos = game.results.findIndex((r) => r.car.isPlayer) + 1;
    let title = pos === 1 ? '🏆 YOU WIN THE COAST!' : pos <= 3 ? `P${pos} — ON THE PODIUM` : `P${pos} — RACE COMPLETE`;
    if (champ && champ.done) {
      const standings = game.champStandings();
      title = standings.length && standings[0].isPlayer ? '🏆 CHAMPION OF THE COAST!' : title;
    }
    text(ctx, title, W / 2, 96, 44, pos === 1 ? '#ffd23c' : '#ffffff', 'center');
    const sub = champ
      ? `${game.circuit.name} · CHAMPIONSHIP ROUND ${Math.min(champ.awardRound + 1, CIRCUITS.length)} OF ${CIRCUITS.length} · BEST LAP ${fmtTime(p.bestLapMs)}`
      : `${game.circuit.name} · ${RACE_LAPS} LAPS · BEST LAP ${fmtTime(p.bestLapMs)}`;
    text(ctx, sub, W / 2, 128, 16, '#c9d2e0', 'center', 'normal');
    // Table.
    const rows = game.results;
    const x0 = W / 2 - 330, y0 = 168, rh = 40;
    panel(ctx, x0 - 16, y0 - 14, 692, rows.length * rh + 52);
    text(ctx, 'POS', x0, y0 + 14, 13, '#9aa5b5');
    text(ctx, 'DRIVER', x0 + 70, y0 + 14, 13, '#9aa5b5');
    text(ctx, 'CLASS', x0 + 300, y0 + 14, 13, '#9aa5b5');
    text(ctx, 'BEST LAP', x0 + 440, y0 + 14, 13, '#9aa5b5');
    text(ctx, 'GAP', x0 + 580, y0 + 14, 13, '#9aa5b5');
    rows.forEach((r, i) => {
      const y = y0 + 34 + i * rh;
      if (r.car.isPlayer) {
        ctx.fillStyle = 'rgba(255,210,60,0.14)';
        ctx.fillRect(x0 - 16, y - 22, 692, rh - 4);
      }
      const cls = CLASS_NAMES[r.car.kind] || 'Car';
      text(ctx, `P${i + 1}`, x0, y, 17, r.car.isPlayer ? '#ffd23c' : '#ffffff');
      text(ctx, r.car.name + (r.car.isPlayer ? '  (YOU)' : ''), x0 + 70, y, 17, '#ffffff');
      text(ctx, cls, x0 + 300, y, 14, '#c9d2e0', 'left', 'normal');
      text(ctx, fmtTime(r.best), x0 + 440, y, 15, '#ffffff', 'left', 'normal');
      text(ctx, i === 0 ? '—' : fmtGap(r.gapMs), x0 + 580, y, 15, '#c9d2e0', 'left', 'normal');
    });
    const yb = y0 + rows.length * rh + 46;
    text(ctx, `Your laps: LAST ${fmtTime(p.lastLapMs)} · RACE TIME ${fmtTime(game.raceMs)}`, W / 2, yb, 15, '#e8ecf4', 'center', 'normal');
    if (champ) {
      // Aggregate standings under the race table: two columns of four.
      const standings = game.champStandings();
      const sy = yb + 26;
      panel(ctx, x0 - 16, sy - 8, 692, 128);
      text(ctx, champ.done ? 'FINAL CHAMPIONSHIP STANDINGS' : `CHAMPIONSHIP STANDINGS — AFTER ROUND ${champ.awardRound + 1}`, W / 2, sy + 16, 14, '#ffd23c', 'center');
      standings.forEach((s, i) => {
        const colX = i < 4 ? x0 : x0 + 356;
        const ry = sy + 42 + (i % 4) * 21;
        text(ctx, `${i + 1}. ${s.name}${s.isPlayer ? ' (YOU)' : ''}`, colX, ry, 13, s.isPlayer ? '#ffd23c' : '#e8ecf4', 'left', s.isPlayer ? 'bold' : 'normal');
        text(ctx, `${s.points} PTS`, colX + 300, ry, 13, '#c9d2e0', 'right', 'normal');
      });
      const next = champ.done
        ? 'ENTER new championship · Q menu'
        : `ENTER next round — ${CIRCUITS[champ.round].name} · Q menu`;
      text(ctx, next, W / 2, sy + 148, 15, '#ffd23c', 'center', 'normal');
    } else {
      text(ctx, 'ENTER race again · C change car · Q menu', W / 2, yb + 30, 15, '#ffd23c', 'center', 'normal');
    }
  }
}
