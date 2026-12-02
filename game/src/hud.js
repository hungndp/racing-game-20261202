// Coral Coast GP — HUD, menus and results: everything drawn on the canvas
// so the interface is identical in play and in screenshots. The HUD stays
// off the road: corners hold the panels, the centre stays clear.

import { TRACK_NAME, TRACK_LOCATION, RACE_LAPS, PLAYER_CARS, DIFFICULTIES, SECTORS, fmtTime, fmtGap, clamp } from './data.js';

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
    text(ctx, TRACK_NAME.toUpperCase(), W - 121, 158, 11, 'rgba(255,255,255,0.75)', 'center');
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
    text(ctx, `${TRACK_NAME} — ${RACE_LAPS} LAPS · ${game.cars.length} RACERS`, W / 2, H * 0.46 + 44, 18, '#ffd23c', 'center');
  }

  drawMenu(game) {
    const { ctx, cv } = game.renderer;
    const W = cv.width, H = cv.height;
    // Dim the track behind the menu.
    ctx.fillStyle = 'rgba(6,8,14,0.62)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'CORAL COAST GP', W / 2, 118, 64, '#ffffff', 'center');
    text(ctx, `${TRACK_NAME} · ${TRACK_LOCATION} · ${(game.track.km).toFixed(1)} KM · ${RACE_LAPS} LAPS`, W / 2, 152, 17, '#ffd23c', 'center');
    text(ctx, 'Eight cars. Three laps. One coast road. Brake early, drift the hairpins,', W / 2, 182, 16, '#e8ecf4', 'center', 'normal');
    text(ctx, 'steal the slipstream on the harbour straight — and mind the boost pads.', W / 2, 204, 16, '#e8ecf4', 'center', 'normal');
    // Car select.
    text(ctx, 'CHOOSE YOUR CAR  (← → or click)', W / 2, 258, 15, '#c9d2e0', 'center');
    const cw = 250, gap = 26, total = cw * 3 + gap * 2;
    PLAYER_CARS.forEach((car, i) => {
      const x = W / 2 - total / 2 + i * (cw + gap);
      const y = 278;
      const sel = i === game.selectedCar;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.16)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, y, cw, 132, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23c' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car swatch drawn as a top-down silhouette.
      ctx.save();
      ctx.translate(x + cw / 2, y + 46);
      ctx.fillStyle = car.colour;
      if (car.kind === 'open-wheel') {
        ctx.fillRect(-34, -16, 68, 10); ctx.fillRect(-34, 6, 68, 10);
        ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(20, -9); ctx.lineTo(-28, -9); ctx.lineTo(-34, 0); ctx.lineTo(-28, 9); ctx.lineTo(20, 9); ctx.closePath(); ctx.fill();
      } else if (car.kind === 'gt') {
        ctx.beginPath(); ctx.moveTo(44, -4); ctx.lineTo(32, -13); ctx.lineTo(-12, -14); ctx.lineTo(-36, -8); ctx.lineTo(-36, 8); ctx.lineTo(-12, 14); ctx.lineTo(32, 13); ctx.lineTo(44, 4); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(40, -5); ctx.lineTo(28, -13); ctx.lineTo(-26, -14); ctx.lineTo(-38, -7); ctx.lineTo(-38, 7); ctx.lineTo(-26, 14); ctx.lineTo(28, 13); ctx.lineTo(40, 5); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      text(ctx, car.name, x + cw / 2, y + 88, 18, '#ffffff', 'center');
      text(ctx, `TOP ${Math.round(car.topSpeed * 0.45)} km/h · GRIP ${car.grip.toFixed(2)}`, x + cw / 2, y + 110, 12, '#c9d2e0', 'center', 'normal');
      text(ctx, car.desc, x + cw / 2, y + 128, 11, '#9aa5b5', 'center', 'normal');
    });
    // Mode + difficulty.
    const modes = ['GRAND PRIX — 3 laps, 8 racers', 'TIME TRIAL — solo, chase your ghost'];
    modes.forEach((m, i) => {
      const sel = i === game.mode;
      const x = W / 2 - 330 + i * 340;
      ctx.fillStyle = sel ? 'rgba(47,157,255,0.25)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, 436, 320, 44, 10); ctx.fill();
      ctx.strokeStyle = sel ? '#2f9dff' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      text(ctx, m, x + 160, 464, 14, sel ? '#ffffff' : '#c9d2e0', 'center');
    });
    text(ctx, 'DIFFICULTY', W / 2, 516, 13, '#c9d2e0', 'center');
    DIFFICULTIES.forEach((d, i) => {
      const sel = i === game.difficulty;
      const x = W / 2 - 240 + i * 170;
      ctx.fillStyle = sel ? 'rgba(255,210,60,0.2)' : 'rgba(8,10,16,0.72)';
      ctx.beginPath(); ctx.roundRect(x, 528, 150, 38, 9); ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23c' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
      text(ctx, d.name.toUpperCase(), x + 75, 553, 14, sel ? '#ffffff' : '#c9d2e0', 'center');
    });
    // Start button.
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath(); ctx.roundRect(W / 2 - 170, 596, 340, 56, 12); ctx.fill();
    text(ctx, 'START RACE  ⏎', W / 2, 633, 24, '#111111', 'center');
    text(ctx, 'Arrows / WASD drive · SPACE nitro · P pause · R restart · M mute', W / 2, 678, 13, 'rgba(255,255,255,0.6)', 'center', 'normal');
    game.menuButtons = [
      { id: 'start', x: W / 2 - 170, y: 596, w: 340, h: 56 },
      ...PLAYER_CARS.map((c, i) => {
        const x = W / 2 - total / 2 + i * (cw + gap);
        return { id: `car${i}`, x, y: 278, w: cw, h: 132 };
      }),
      ...modes.map((m, i) => ({ id: `mode${i}`, x: W / 2 - 330 + i * 340, y: 436, w: 320, h: 44 })),
      ...DIFFICULTIES.map((d, i) => ({ id: `diff${i}`, x: W / 2 - 240 + i * 170, y: 528, w: 150, h: 38 })),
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
    // Position from the table itself, so the headline never disagrees with it.
    const pos = game.results.findIndex((r) => r.car.isPlayer) + 1;
    const title = pos === 1 ? '🏆 YOU WIN THE COAST!' : pos <= 3 ? `P${pos} — ON THE PODIUM` : `P${pos} — RACE COMPLETE`;
    text(ctx, title, W / 2, 96, 44, pos === 1 ? '#ffd23c' : '#ffffff', 'center');
    text(ctx, `${TRACK_NAME} · ${RACE_LAPS} LAPS · BEST LAP ${fmtTime(p.bestLapMs)}`, W / 2, 128, 16, '#c9d2e0', 'center', 'normal');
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
      const cls = r.car.kind === 'open-wheel' ? 'Open-Wheel' : r.car.kind === 'gt' ? 'GT' : 'Hatch';
      text(ctx, `P${i + 1}`, x0, y, 17, r.car.isPlayer ? '#ffd23c' : '#ffffff');
      text(ctx, r.car.name + (r.car.isPlayer ? '  (YOU)' : ''), x0 + 70, y, 17, '#ffffff');
      text(ctx, cls, x0 + 300, y, 14, '#c9d2e0', 'left', 'normal');
      text(ctx, fmtTime(r.best), x0 + 440, y, 15, '#ffffff', 'left', 'normal');
      text(ctx, i === 0 ? '—' : fmtGap(r.gapMs), x0 + 580, y, 15, '#c9d2e0', 'left', 'normal');
    });
    const yb = y0 + rows.length * rh + 46;
    text(ctx, `Your laps: LAST ${fmtTime(p.lastLapMs)} · RACE TIME ${fmtTime(game.raceMs)}`, W / 2, yb, 15, '#e8ecf4', 'center', 'normal');
    text(ctx, 'ENTER race again · C change car · Q menu', W / 2, yb + 30, 15, '#ffd23c', 'center', 'normal');
  }
}
