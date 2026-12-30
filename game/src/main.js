// Last Stone: pebble-memory curling. Boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between title, aiming, delivery, end-score and game-over screens.
// ?seed=N fixes the opponent's shot pattern. ?shot=play|sweep|end|plan (with &seed=N) stages
// that scene, paints it twice and sets window.__shotReady for a screenshot.
// window.__game.simEnd() simulates the rest of the current end deterministically (testing).
import { wear, addWear, CENTRE_Y, AIM_HALF, NEAR_HOG_X, HOUSE_X, HOUSE_Y, HOUSE_RADIUS,
  STONE_RADIUS, SHEET } from './ice.js';
import { createStone, stepStone, resolveCollision, MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';
import { createInput } from './input.js';
import { createRenderer, drawStones, drawAim, drawBrush, drawHud, drawWearMap, drawBrushTrail, drawEndBanner } from './render.js';
import { createHud } from './hud.js';
import { createOpponent } from './ai.js';

const STONES_PER_TEAM = 8;
const STONES_PER_END = STONES_PER_TEAM * 2;   // 16 stones per end (8 each)
const ENDS = 16;
const TOTAL_STONES = ENDS * STONES_PER_END;   // 256 stones in a match
const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const SCREEN_TITLE = 0;
const SCREEN_AIM = 1;
const SCREEN_DELIVER = 2;
const SCREEN_ENDSCORE = 3;
const SCREEN_GAMEOVER = 4;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

const renderer = createRenderer(canvas);
const input = createInput(canvas);
const hud = createHud();
const opponent = createOpponent();
opponent.seed(seed);

let screen = SCREEN_TITLE;
let accumulator = 0;
let last = performance.now();

let stones = [];
let stonesDelivered = 0;     // this end, 0 .. STONES_PER_END
let delivering = null;
let aimX = 0;
let handle = 1;
let speed = 480;             // px/s delivery weight
let sweeping = false;
let aiTimer = 0;
let lastResult = null;

function announce(message) { status.textContent = message; }

function resetGame() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  aimX = 0; handle = 1; speed = 480;
  sweeping = false;
  aiTimer = 0;
  lastResult = null;
  hud.end = 1;
  hud.hammer = 'red';
  hud.scores.red = 0;
  hud.scores.yellow = 0;
  screen = SCREEN_TITLE;
  announce('Last Stone. Red has hammer in end 1. Aim with arrows, set turn with Z/X, weight with up/down, deliver with Enter, sweep with Space.');
}

function startEnd() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  sweeping = false;
  aiTimer = 0;
  lastResult = null;
  screen = SCREEN_AIM;
  announce(`End ${hud.end}. ${hud.hammer.toUpperCase()} has hammer; ${otherTeam(hud.hammer).toUpperCase()} throws first. Aim and deliver.`);
}

function otherTeam(team) { return team === 'red' ? 'yellow' : 'red'; }

function isAiTurn() {
  return hud.teamFor(stonesDelivered) === 'yellow';
}

function deliverCurrent() {
  if (stonesDelivered >= STONES_PER_END) { finishEnd(); return; }
  const team = hud.teamFor(stonesDelivered);
  const startY = CENTRE_Y + aimX * AIM_HALF;
  const stone = createStone(team, handle, speed, startY);
  stones.push(stone);
  hud.registerStone(stone);       // every delivered stone is registered for scoring
  delivering = stone;
  stonesDelivered += 1;
  screen = SCREEN_DELIVER;
  sweeping = false;
  announce(`${team.toUpperCase()} delivers stone ${stonesDelivered} of ${STONES_PER_END} (turn ${handle > 0 ? 'down' : 'up'}).`);
}

function finishEnd() {
  lastResult = hud.scoreEnd();
  screen = SCREEN_ENDSCORE;
  announce(lastResult.message);
}

function allSettled() {
  return stones.every((s) => !s.alive || s.settled);
}

function handleActions() {
  const flags = input.takeActions();
  const deliver = !!(flags & 1);
  sweeping = !!(flags & 2);

  if (screen === SCREEN_TITLE) {
    if (deliver) startEnd();
    return;
  }
  if (screen === SCREEN_ENDSCORE) {
    if (deliver) {
      if (hud.end > ENDS) {
        screen = SCREEN_GAMEOVER;
        announce(`Final: Red ${hud.scores.red} - Yellow ${hud.scores.yellow}.`);
      } else startEnd();
    }
    return;
  }
  if (screen === SCREEN_GAMEOVER) {
    if (deliver) { resetGame(); announce('Last Stone. Press Enter to start.'); }
    return;
  }
  if (screen === SCREEN_AIM) {
    // Player input drives aim, handle and weight.
    aimX = input.aimX;
    handle = input.handle;
    speed = input.speed;
    if (deliver && !isAiTurn()) deliverCurrent();
    return;
  }
}

function step() {
  if (screen !== SCREEN_DELIVER) return;

  // Advance every moving stone and resolve collisions every step.
  for (const s of stones) {
    if (!s.alive || s.settled) continue;
    stepStone(s, STEP, sweeping && s === delivering);
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      resolveCollision(stones[i], stones[j]);
    }
  }
  if (delivering && (!delivering.alive || delivering.settled)) delivering = null;

  if (allSettled()) {
    if (stonesDelivered >= STONES_PER_END) finishEnd();
    else { screen = SCREEN_AIM; announce(`End ${hud.end}. ${hud.teamFor(stonesDelivered).toUpperCase()} to deliver.`); }
  }
}

function totalsLine() {
  let tracks = 0;
  for (let i = 0; i < wear.length; i++) if (wear[i] > 0.02) tracks += 1;
  return `END ${hud.end}/16  ·  HAMMER ${hud.hammer.toUpperCase()}  ·  16 STONES/END (8/TEAM)  ·  256 STONES  ·  PEBBLE TRACKS ${tracks}  ·  16 ENDS`;
}

function phaseLabel() {
  if (screen === SCREEN_AIM) return isAiTurn() ? 'YELLOW TO DELIVER' : 'AIM:  <- -> aim   ^ v weight   Z/X turn   ENTER deliver   SPACE sweep';
  if (screen === SCREEN_DELIVER) return 'SWEEP: hold SPACE or mouse to bend the line';
  if (screen === SCREEN_ENDSCORE) return 'ENTER to start the next end';
  if (screen === SCREEN_TITLE) return 'ENTER to start';
  return '';
}

function paintWorld() {
  renderer.draw();
  drawWearMap(wear);
  for (const s of stones) {
    if (s.alive && s.wearTrack && s.wearTrack.length > 1) drawBrushTrail(s.wearTrack, s.team);
  }
  if (screen === SCREEN_AIM) {
    const startY = CENTRE_Y + aimX * AIM_HALF;
    drawAim(NEAR_HOG_X, startY, speed, handle, !isAiTurn());
  } else if (delivering && delivering.alive) {
    drawAim(delivering.px, delivering.py, speed, handle, false);
  }
  // Sweeping brush is drawn ahead of the moving stone.
  if (sweeping && delivering && delivering.alive) {
    drawBrush(delivering.px + 30, delivering.py, true);
  }
  drawStones(stones);
  if (screen === SCREEN_ENDSCORE) drawEndBanner(lastResult);
  drawHud(hud.end, hud.hammer, hud.scores, hud.message || (screen === SCREEN_ENDSCORE && lastResult ? lastResult.message : ''), totalsLine(), phaseLabel());
}

function frame(now) {
  requestAnimationFrame(frame);
  accumulator += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  handleActions();

  // Opponent (yellow) auto-delivers after a short pause.
  if (screen === SCREEN_AIM && isAiTurn()) {
    aiTimer += 1;
    if (aiTimer > 40) {
      const pick = opponent.pick({ stones }, 'yellow');
      aimX = pick.aimX; handle = pick.handle; speed = pick.speed;
      input.aimX = aimX; input.handle = handle; input.speed = speed;
      aiTimer = 0;
      deliverCurrent();
    }
  } else {
    aiTimer = 0;
  }

  while (accumulator >= STEP) { step(); accumulator -= STEP; }
  paintWorld();
}

function runShot(name) {
  stageShot(name);
  let painted = 0;
  function paint() {
    paintWorld();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Build a curved trail (pixel points) bowing by `curlPx` across the sheet. */
function makeTrail(x0, y0, x1, y1, curlPx) {
  const pts = [];
  const n = 30;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t + curlPx * Math.sin(Math.PI * t);
    pts.push({ x, y });
  }
  return pts;
}

function depositWear(track, radius) {
  for (const p of track) addWear(p.x, p.y, radius, 1.2);
}

function stageShot(name) {
  resetGame();
  for (let i = 0; i < wear.length; i++) wear[i] = 0;

  const place = (team, px, py, handleDir, trail) => {
    const s = createStone(team, handleDir, 0, py);
    s.px = px; s.py = py; s.settled = true; s.alive = true;
    s.wearTrack = trail || [];
    if (trail) depositWear(trail, s.radius * 1.5);
    stones.push(s);
    hud.registerStone(s);
    return s;
  };

  if (name === 'plan') {
    screen = SCREEN_AIM;
    place('red', 760, 316, 1, makeTrail(NEAR_HOG_X, 328, 760, 316, 8));
    place('yellow', 730, 356, -1, makeTrail(NEAR_HOG_X, 328, 730, 356, -8));
    place('red', 790, 350, 1, makeTrail(NEAR_HOG_X, 328, 790, 350, 6));
    aimX = -0.05; handle = 1; speed = 480;
    hud.scores.red = 4; hud.scores.yellow = 3; hud.end = 5; hud.hammer = 'yellow';
    announce('Plan the end: aim, set turn (Z/X), set weight (up/down), deliver (Enter).');
    return;
  }
  if (name === 'play') {
    screen = SCREEN_DELIVER;
    place('red', 760, 318, 1, makeTrail(NEAR_HOG_X, 328, 760, 318, 8));
    place('yellow', 742, 348, -1, makeTrail(NEAR_HOG_X, 328, 742, 348, -10));
    place('red', 786, 344, 1, makeTrail(NEAR_HOG_X, 328, 786, 344, 9));
    place('yellow', 722, 310, 1, makeTrail(NEAR_HOG_X, 328, 722, 310, -6));
    place('red', 806, 300, -1, makeTrail(NEAR_HOG_X, 328, 806, 300, 10));
    const d = createStone('red', 1, 0, 330);
    d.px = 520; d.py = 330;
    d.wearTrack = makeTrail(NEAR_HOG_X, 328, 520, 330, 12);
    depositWear(d.wearTrack, d.radius * 1.5);
    stones.push(d);
    delivering = d;
    sweeping = true;
    hud.scores.red = 4; hud.scores.yellow = 3; hud.end = 5; hud.hammer = 'yellow';
    announce('Red sweeps the last stone home - pebble memory bends the line.');
    return;
  }
  if (name === 'sweep') {
    screen = SCREEN_DELIVER;
    place('red', 756, 322, -1, makeTrail(NEAR_HOG_X, 328, 756, 322, 8));
    place('yellow', 772, 350, 1, makeTrail(NEAR_HOG_X, 328, 772, 350, -9));
    place('red', 730, 300, 1, makeTrail(NEAR_HOG_X, 328, 730, 300, 7));
    const d = createStone('yellow', -1, 0, 350);
    d.px = 600; d.py = 350;
    d.wearTrack = makeTrail(NEAR_HOG_X, 328, 600, 350, -14);
    depositWear(d.wearTrack, d.radius * 1.5);
    stones.push(d);
    delivering = d;
    sweeping = true;
    hud.scores.red = 3; hud.scores.yellow = 4; hud.end = 7; hud.hammer = 'red';
    announce('Yellow sweeps hard: the run straightens and carries farther.');
    return;
  }
  if (name === 'end') {
    screen = SCREEN_ENDSCORE;
    place('red', 758, 320, 1, makeTrail(NEAR_HOG_X, 328, 758, 320, 8));
    place('red', 736, 340, -1, makeTrail(NEAR_HOG_X, 328, 736, 340, -7));
    place('yellow', 780, 346, 1, makeTrail(NEAR_HOG_X, 328, 780, 346, 8));
    place('yellow', 812, 312, -1, makeTrail(NEAR_HOG_X, 328, 812, 312, -8));
    place('red', 796, 300, 1, makeTrail(NEAR_HOG_X, 328, 796, 300, 9));
    place('yellow', 706, 356, -1, makeTrail(NEAR_HOG_X, 328, 706, 356, -6));
    hud.scores.red = 4; hud.scores.yellow = 2; hud.end = 5; hud.hammer = 'yellow';
    lastResult = { winner: 'red', points: 2, scores: { red: 4, yellow: 2 }, hammer: 'yellow', end: 5 };
    announce('End 5 complete - Red scores 2. Hammer to Yellow.');
    return;
  }
}

// Deterministic end simulation for automated testing: plays the rest of the current end
// with the opponent's own AI for both teams and returns the scoring result.
window.__game = {
  get screen() { return screen; },
  get state() {
    return {
      screen, end: hud.end, hammer: hud.hammer,
      scores: { red: hud.scores.red, yellow: hud.scores.yellow },
      stonesDelivered,
      alive: stones.filter((s) => s.alive).length,
    };
  },
  start() { if (screen === SCREEN_TITLE) startEnd(); },
  simEnd() {
    if (screen === SCREEN_TITLE) startEnd();
    const startEndNo = hud.end;
    let guard = 0;
    while (hud.end === startEndNo && guard < 400000) {
      if (screen === SCREEN_AIM) {
        const team = hud.teamFor(stonesDelivered);
        const pick = opponent.pick({ stones }, team);
        aimX = pick.aimX; handle = pick.handle; speed = pick.speed;
        deliverCurrent();
      } else if (screen === SCREEN_DELIVER) {
        step();
      } else if (screen === SCREEN_ENDSCORE) {
        break;
      } else break;
      guard += 1;
    }
    return hud.lastResult;
  },
};

if (shot) runShot(shot);
else { resetGame(); requestAnimationFrame(frame); }

export { };
