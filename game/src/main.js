// Coral Coast GP — boot: canvas, input, the frame loop, shot presets.
// ?shot=start|start2|start3|race|battle|results&seed=N renders a
// deterministic scene for screenshots (start2/start3 are the Neon
// Harbour and Ember Canyon grids; &track=0|1|2 aims any shot at a
// circuit); without it the game opens on the menu.

import { Game } from './game.js';
import { PLAYER_CARS, CIRCUITS } from './data.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

// ---- keyboard ----
game.keys = {};
const HANDLED = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
window.addEventListener('keydown', (e) => {
  if (HANDLED.includes(e.code)) e.preventDefault();
  game.keys[e.code] = true;
  game.sound.unlock();
  if (e.code === 'Enter') {
    if (game.state === 'menu') game.startRace();
    else if (game.state === 'finished') game.startRace();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.state === 'racing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'racing';
  }
  if (e.code === 'KeyR' && (game.state === 'racing' || game.state === 'paused' || game.state === 'finished')) {
    game.startRace();
  }
  if (e.code === 'KeyQ' && (game.state === 'paused' || game.state === 'finished')) game.toMenu();
  if (e.code === 'KeyC' && game.state === 'finished') {
    game.selectedCar = (game.selectedCar + 1) % PLAYER_CARS.length;
    game.toMenu();
  }
  if (e.code === 'KeyM') game.sound.toggleMute();
  if (game.state === 'menu') {
    if (e.code === 'ArrowLeft') game.selectedCar = (game.selectedCar + PLAYER_CARS.length - 1) % PLAYER_CARS.length;
    if (e.code === 'ArrowRight') game.selectedCar = (game.selectedCar + 1) % PLAYER_CARS.length;
    if (e.code === 'Digit1') game.mode = 0;
    if (e.code === 'Digit2') game.mode = 1;
    if (e.code === 'Digit3') game.mode = 2;
    if (e.code === 'KeyV') game.setCircuit((game.circuitIndex + 1) % CIRCUITS.length);
  }
});
window.addEventListener('keyup', (e) => { game.keys[e.code] = false; });

// ---- mouse: menu buttons are clickable ----
canvas.addEventListener('click', (e) => {
  game.sound.unlock();
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  if (game.state !== 'menu') return;
  for (const b of game.menuButtons || []) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'start') game.startRace();
      else if (b.id.startsWith('circuit')) game.setCircuit(Number(b.id.slice(7)));
      else if (b.id.startsWith('car')) game.selectedCar = Number(b.id.slice(3));
      else if (b.id.startsWith('mode')) game.mode = Number(b.id.slice(4));
      else if (b.id.startsWith('diff')) game.difficulty = Number(b.id.slice(4));
      break;
    }
  }
});

// ---- shot presets (screenshots) ----
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const trackParam = params.get('track');
if (trackParam != null && trackParam !== '' && !Number.isNaN(Number(trackParam))) {
  game.setCircuit(Number(trackParam));
}
if (shot) {
  document.body.classList.add('shot');
  game.applyShot(shot);
  window.__shotReady = true;
}

// ---- frame loop ----
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // In shot mode the countdown scene stays frozen on the lights (start,
  // start2 and start3 alike); race and battle keep simulating so smoke
  // and the pack read live.
  if (game.shotMode && game.shotMode.startsWith('start')) {
    game.draw(0);
  } else {
    game.update(dt);
    game.draw(dt);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
