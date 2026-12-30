// Last Stone: pebble-memory curling. Boot and the one loop. Input is read every frame, the
// world advances in fixed steps, and the renderer paints what is there. The game moves
// between title, aiming, delivery, settled, end-score and game-over screens.
// ?seed=N fixes the stone pattern. ?shot=start|play|end|sweep (with &seed=N) stages that
// scene, paints it twice and sets window.__shotReady so a screenshot can be taken.
import { wear, addWear } from './ice.js';
import { createStone, stepStone, resolveCollision, STONE_RADIUS } from './physics.js';
import { createInput } from './input.js';
import { createRenderer, drawStones, drawAim, drawBrush, drawHud, drawWearMap, drawBrushTrail } from './render.js';
import { createHud } from './hud.js';
import { createOpponent } from './ai.js';

const STONES_PER_END = 8;
const ENDS = 16;
const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const SCREEN_TITLE = 0;
const SCREEN_AIM = 1;
const SCREEN_DELIVER = 2;
const SCREEN_SETTLED = 3;
const SCREEN_ENDSCORE = 4;
const SCREEN_GAMEOVER = 5;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

// Expose the pebble-memory wear array to the renderer so the tracks the player's stones
// wear into the ice are visible on screen.
window.__wearArray = wear;

const renderer = createRenderer(canvas);
const input = createInput(canvas);
const hud = createHud();
const opponent = createOpponent();
opponent.seed(seed);

let screen = SCREEN_TITLE;
let accumulator = 0;
let last = performance.now();

let stones = [];
let stonesDelivered = 0;   // stones delivered this end, 0 .. 2*STONES_PER_END
let delivering = null;     // the stone currently in motion
let aimX = 0;
let handle = 1;
let speed = 0.20;
let brushX = 0;            // brush position (sheet coords), follows the leading stone
let brushY = 0.07;
let sweeping = false;
let aiTimer = 0;           // frames before the opponent auto-delivers

function announce(message) {
  status.textContent = message;
}

function resetGame() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  aimX = 0;
  handle = 1;
  speed = 0.20;
  brushX = 0;
  brushY = 0.07;
  sweeping = false;
  screen = SCREEN_TITLE;
  announce('Last Stone. Red has hammer in end 1. Aim with arrows, set turn with Z/X, deliver with Enter.');
}

function startEnd() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  screen = SCREEN_AIM;
  announce(`End ${hud.end}. ${hud.hammer.toUpperCase()} has hammer. Aim and deliver.`);
}

function deliverCurrent() {
  if (stonesDelivered >= STONES_PER_END * 2) {
    finishEnd();
    return;
  }
  const team = stonesDelivered % 2 === 0 ? 'red' : 'yellow';
  const stone = createStone(team, handle, speed);
  stone.x = aimX;  // aim offset across the sheet
  stone.y = 0.07;
  stones.push(stone);
  delivering = stone;
  stonesDelivered += 1;
  screen = SCREEN_DELIVER;
  sweeping = false;
  brushX = stone.x;
  brushY = stone.y;
  announce(`${team.toUpperCase()} delivers stone ${stonesDelivered} of ${STONES_PER_END * 2} (turn ${handle > 0 ? 'right' : 'left'}).`);
}

function finishEnd() {
  screen = SCREEN_ENDSCORE;
  const result = hud.scoreEnd();
  announce(result.message);
}

function allSettled() {
  return stones.every((s) => !s.alive || s.settled);
}

function handleActions() {
  const flags = input.takeActions();
  const deliver = !!(flags & 1);
  sweeping = !!(flags & 2);
  aimX = input.aimX;
  handle = input.handle;
  speed = input.speed;

  if (screen === SCREEN_TITLE) {
    if (deliver) { startEnd(); }
    return;
  }
  if (screen === SCREEN_ENDSCORE) {
    if (deliver) {
      if (hud.end > ENDS) { screen = SCREEN_GAMEOVER; announce(finalMessage()); return; }
      startEnd();
    }
    return;
  }
  if (screen === SCREEN_GAMEOVER) {
    if (deliver) { resetGame(); announce('Last Stone. Press Enter to start.'); }
    return;
  }
  if (screen === SCREEN_AIM) {
    if (deliver) deliverCurrent();
    return;
  }
  if (screen === SCREEN_DELIVER) {
    // Stone is already moving; sweeping only changes its run.
    return;
  }
}

function finalMessage() {
  const s = hud.scores;
  const winner = s.red > s.yellow ? 'Red' : s.yellow > s.red ? 'Yellow' : 'nobody';
  return `Final: Red ${s.red} - Yellow ${s.yellow}. ${winner} wins.`;
}

function step() {
  if (screen === SCREEN_TITLE || screen === SCREEN_AIM) return;
  if (screen === SCREEN_ENDSCORE || screen === SCREEN_GAMEOVER) return;

  if (screen === SCREEN_DELIVER) {
    stepStone(delivering, STEP, sweeping);
    brushX = delivering.x;
    brushY = delivering.y;
    if (delivering.settled || !delivering.alive) {
      delivering = null;
      screen = SCREEN_SETTLED;
    }
    return;
  }

  // SCREEN_SETTLED: advance any remaining stones, then score when all settled.
  let anyMoving = false;
  for (const s of stones) {
    if (!s.alive || s.settled) continue;
    stepStone(s, STEP, sweeping);
    anyMoving = true;
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      resolveCollision(stones[i], stones[j]);
    }
  }
  if (!anyMoving && allSettled()) {
    screen = SCREEN_ENDSCORE;
    const result = hud.scoreEnd();
    announce(result.message);
  }
}

function totalsLine() {
  const tracks = countTracks();
  return `END ${hud.end}/16  ·  HAMMER ${hud.hammer.toUpperCase()}  ·  8 STONES/END  ·  128 STONES  ·  PEBBLE TRACKS ${tracks}  ·  16 ENDS`;
}

function countTracks() {
  let n = 0;
  for (let i = 0; i < wear.length; i++) if (wear[i] > 0.02) n += 1;
  return n;
}

function frame(now) {
  requestAnimationFrame(() => frame(now));
  accumulator += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  handleActions();

  // Opponent (yellow) auto-delivers after a short pause.
  if (screen === SCREEN_AIM && stonesDelivered % 2 === 1) {
    aiTimer += 1;
    if (aiTimer > 90) {
      const pick = opponent.pick({ stones }, 'yellow');
      aimX = pick.aimX;
      handle = pick.handle;
      speed = pick.speed;
      aiTimer = 0;
      deliverCurrent();
    }
  } else {
    aiTimer = 0;
  }

  while (accumulator >= STEP) { step(); accumulator -= STEP; }

  paintWorld();
}

function paintWorld() {
  renderer.draw();
  drawWearMap(wear);
  // Brush trails of the stones in motion.
  for (const s of stones) {
    if (s.alive && s.wearTrack && s.wearTrack.length > 1) drawBrushTrail(s.wearTrack, s.team);
  }
  if (screen === SCREEN_AIM) {
    drawAim(aimX, 0.07, aimX, 0.9, speed, true);
  } else if (delivering) {
    drawAim(delivering.x, delivering.y, delivering.x, 0.9, speed, false);
  }
  drawBrush(brushX, brushY, sweeping);
  drawStones(stones);
  drawHud(hud.end, hud.hammer, hud.scores, hud.message, totalsLine());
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

/** Build a curved trail of points from (x0,y0) to (x1,y1), bowing by `curl` across the sheet. */
function makeTrail(x0, y0, x1, y1, curl) {
  const pts = [];
  const n = 28;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t + curl * Math.sin(Math.PI * t);
    const y = y0 + (y1 - y0) * t;
    pts.push({ x, y });
  }
  return pts;
}

function depositWear(track, radius) {
  for (const p of track) addWear(p.x, p.y, radius, 1.2);
}

function stageShot(name) {
  resetGame();
  // Clear any wear left from a previous frame.
  for (let i = 0; i < wear.length; i++) wear[i] = 0;

  const place = (team, x, y, handleDir, spd, trail) => {
    const s = createStone(team, handleDir, spd);
    s.x = x; s.y = y; s.settled = true; s.alive = true;
    s.wearTrack = trail || [];
    if (trail) depositWear(trail, s.radius * 1.5);
    stones.push(s);
    hud.registerStone(s);
  };

  if (name === 'start' || name === 'plan') {
    // The planning view: aim guide, weight meter, ringed house and the rink's counts.
    screen = SCREEN_AIM;
    place('red', 0.02, 0.80, 1, 0.20, makeTrail(0.0, 0.07, 0.02, 0.80, 0.05));
    place('yellow', -0.05, 0.86, -1, 0.20, makeTrail(-0.02, 0.07, -0.05, 0.86, -0.05));
    place('red', 0.09, 0.84, 1, 0.20, makeTrail(0.06, 0.07, 0.09, 0.84, 0.04));
    aimX = -0.02; handle = 1; speed = 0.28;
    if (window.__wearArray) {
      // extra pre-worn tracks so the pebble memory reads clearly
      depositWear(makeTrail(-0.2, 0.1, -0.12, 0.78, -0.08), 0.05);
      depositWear(makeTrail(0.2, 0.1, 0.14, 0.78, 0.08), 0.05);
    }
    announce('Plan the end: aim, set turn (Z/X), set weight (up/down), deliver (Enter).');
    return;
  }

  if (name === 'play') {
    // Cover: busy end - stones in the house from both teams, a red stone curling in, brush active.
    screen = SCREEN_DELIVER;
    place('red', 0.01, 0.80, 1, 0.20, makeTrail(0.0, 0.07, 0.01, 0.80, 0.05));
    place('yellow', 0.06, 0.88, -1, 0.20, makeTrail(0.02, 0.07, 0.06, 0.88, -0.04));
    place('red', -0.05, 0.86, -1, 0.20, makeTrail(-0.03, 0.07, -0.05, 0.86, -0.04));
    place('yellow', -0.09, 0.91, 1, 0.20, makeTrail(-0.10, 0.07, -0.09, 0.91, 0.03));
    place('red', 0.10, 0.79, 1, 0.20, makeTrail(0.08, 0.07, 0.10, 0.79, 0.05));
    delivering = createStone('red', 1, 0.30);
    delivering.x = 0.04; delivering.y = 0.46;
    delivering.wearTrack = makeTrail(0.0, 0.07, 0.04, 0.46, 0.05);
    depositWear(delivering.wearTrack, delivering.radius * 1.5);
    stones.push(delivering);
    aimX = 0.04; handle = 1; speed = 0.30;
    brushX = 0.04; brushY = 0.46;
    sweeping = true;
    hud.scores.red = 4; hud.scores.yellow = 3;
    hud.end = 5; hud.hammer = 'yellow';
    announce('Red sweeps to curl the last stone in - pebble memory bends the line.');
    return;
  }

  if (name === 'sweep') {
    // Sweeping depth: a yellow stone sweeping hard down a worn track, brush mid-stroke.
    screen = SCREEN_DELIVER;
    place('red', -0.02, 0.84, -1, 0.20, makeTrail(-0.01, 0.07, -0.02, 0.84, -0.04));
    place('yellow', 0.02, 0.88, 1, 0.20, makeTrail(0.0, 0.07, 0.02, 0.88, 0.03));
    place('red', 0.07, 0.90, 1, 0.20, makeTrail(0.06, 0.07, 0.07, 0.90, 0.04));
    delivering = createStone('yellow', -1, 0.32);
    delivering.x = -0.03; delivering.y = 0.58;
    delivering.wearTrack = makeTrail(0.0, 0.07, -0.03, 0.58, -0.06);
    depositWear(delivering.wearTrack, delivering.radius * 1.5);
    stones.push(delivering);
    sweeping = true;
    brushX = -0.03; brushY = 0.58;
    hud.scores.red = 3; hud.scores.yellow = 4;
    hud.end = 7; hud.hammer = 'red';
    announce('Yellow sweeps hard: the run straightens and the stone carries farther.');
    return;
  }

  if (name === 'end') {
    // End complete: full four-foot cluster, scoreboard and hammer.
    screen = SCREEN_ENDSCORE;
    place('red', 0.01, 0.82, 1, 0.20, makeTrail(0.0, 0.07, 0.01, 0.82, 0.05));
    place('red', -0.04, 0.85, -1, 0.20, makeTrail(-0.02, 0.07, -0.04, 0.85, -0.04));
    place('yellow', 0.06, 0.87, 1, 0.20, makeTrail(0.04, 0.07, 0.06, 0.87, 0.05));
    place('yellow', 0.09, 0.84, -1, 0.20, makeTrail(0.08, 0.07, 0.09, 0.84, -0.03));
    place('red', 0.11, 0.90, 1, 0.20, makeTrail(0.10, 0.07, 0.11, 0.90, 0.04));
    place('yellow', -0.10, 0.90, -1, 0.20, makeTrail(-0.09, 0.07, -0.10, 0.90, -0.04));
    hud.scores.red = 4; hud.scores.yellow = 2;
    hud.end = 5; hud.hammer = 'yellow';
    announce('End complete - Red scores 2. Hammer to Yellow.');
    return;
  }
}

if (shot) runShot(shot);
else { resetGame(); requestAnimationFrame((t) => frame(t)); }

export { };
