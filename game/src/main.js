// Last Stone: pebble-memory curling. Boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between title, aiming, delivery, end-score and game-over screens.
// ?seed=N fixes the opponent's shot pattern. ?shot=play|sweep|end|plan (with &seed=N) stages
// that scene, paints it twice and sets window.__shotReady for a screenshot.
// window.__game.simEnd() simulates the rest of the current end deterministically (testing).
import { wear, clearWear, addWear, CENTRE_Y, AIM_HALF, NEAR_HOG_X, HOUSE_X, HOUSE_Y,
  HOUSE_RADIUS, STONE_RADIUS, FAR_HOG_X } from './ice.js';
import { createStone, stepStone, resolveCollision, isFreeGuard, MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';
import { createInput } from './input.js';
import { createRenderer, drawStones, drawAim, drawBrush, drawHud, drawWearMap, drawGroove,
  drawEndBanner, drawTitleOverlay, drawGameOverOverlay, drawHouseCam, drawEndScoreboard, drawRack } from './render.js';
import { createHud } from './hud.js';
import { createOpponent } from './ai.js';

const STONES_PER_TEAM = 8;
const STONES_PER_END = STONES_PER_TEAM * 2;   // 16 stones per end (8 each)
const ENDS = 16;
const TOTAL_STONES = ENDS * STONES_PER_END;   // 256 stones in a match
const FREE_GUARD_STONES = 5;                  // first five stones: no taking out a guard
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
let deliveredStone = null;   // the stone of the current delivery (for the FGZ rule)
let aimX = 0;
let handle = 1;
let speed = 370;             // px/s delivery weight
let sweeping = false;
let aiTimer = 0;
let lastResult = null;
let snap = null;             // FGZ snapshot for the current delivery

function announce(message) { status.textContent = message; }

function resetGame() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  deliveredStone = null;
  aimX = 0; handle = 1; speed = 370;
  sweeping = false;
  aiTimer = 0;
  lastResult = null;
  snap = null;
  clearWear();
  hud.reset();
  input.aimX = 0; input.handle = 1; input.speed = 370;
  screen = SCREEN_TITLE;
  announce('Last Stone. Red has hammer in end 1. Aim with Up/Down, weight with Left/Right, turn with Z/X, deliver with Enter, sweep with Space.');
}

function startEnd() {
  stones = [];
  stonesDelivered = 0;
  delivering = null;
  deliveredStone = null;
  sweeping = false;
  aiTimer = 0;
  lastResult = null;
  snap = null;
  hud.startEnd();
  screen = SCREEN_AIM;
  announce(`End ${Math.min(hud.end, ENDS)}. ${hud.hammer.toUpperCase()} has hammer; ${otherTeam(hud.hammer).toUpperCase()} throws first. Aim and deliver.`);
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
  stone.delivered = true;
  stones.push(stone);
  hud.registerStone(stone);       // every delivered stone is registered for scoring
  delivering = stone;
  deliveredStone = stone;
  stonesDelivered += 1;
  screen = SCREEN_DELIVER;
  sweeping = false;
  // Free Guard Zone: snapshot opponent guards for protection during the first five stones.
  snap = null;
  if (stonesDelivered <= FREE_GUARD_STONES) {
    snap = stones
      .filter((s) => s.alive && s !== stone && s.team !== team && isFreeGuard(s))
      .map((s) => ({ s, px: s.px, py: s.py, settled: s.settled }));
  }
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
    aimX = input.aimX;
    handle = input.handle;
    speed = input.speed;
    if (deliver && !isAiTurn()) deliverCurrent();
    return;
  }
}

/**
 * Free Guard Zone: before the first five stones settle, if an opponent's guard was removed
 * from play (!alive), restore the guard and remove the offending delivered stone. Runs only
 * once all stones have come to rest, so legal taps are never reverted mid-shot.
 */
function enforceFgz() {
  if (!snap) return;
  for (const g of snap) {
    if (!g.s.alive) {
      g.s.alive = true;
      g.s.px = g.px; g.s.py = g.py;
      g.s.vx = 0; g.s.vy = 0;
      g.s.settled = true;
      if (deliveredStone && deliveredStone.alive) deliveredStone.alive = false;
    }
  }
  snap = null;
}

function step() {
  if (screen !== SCREEN_DELIVER) return;

  // Advance every moving stone and resolve collisions every step.
  for (const s of stones) {
    if (!s.alive || s.settled) continue;
    stepStone(s, STEP, sweeping && s === delivering, s === deliveredStone);
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      resolveCollision(stones[i], stones[j]);
    }
  }
  if (delivering && (!delivering.alive || delivering.settled)) delivering = null;

  if (allSettled()) {
    enforceFgz();
    deliveredStone = null;
    if (stonesDelivered >= STONES_PER_END) finishEnd();
    else { screen = SCREEN_AIM; announce(`End ${Math.min(hud.end, ENDS)}. ${hud.teamFor(stonesDelivered).toUpperCase()} to deliver.`); }
  }
}

function totalsLine(shownEnd) {
  let tracks = 0;
  for (let i = 0; i < wear.length; i++) if (wear[i] > 0.02) tracks += 1;
  return `END ${Math.min(shownEnd, ENDS)}/16  ·  HAMMER ${hud.hammer.toUpperCase()}  ·  ${STONES_PER_END} STONES/END (${STONES_PER_TEAM}/TEAM)  ·  ${TOTAL_STONES} STONES  ·  PEBBLE TRACKS ${tracks}  ·  ${ENDS} ENDS  ·  FREE GUARD ZONE: FIRST 5`;
}

function phaseLabel() {
  if (screen === SCREEN_AIM) return isAiTurn() ? 'YELLOW TO DELIVER' : 'AIM: UP/DOWN aim · LEFT/RIGHT weight · Z/X turn · ENTER deliver · SPACE sweep';
  if (screen === SCREEN_DELIVER) return 'SWEEP: hold SPACE or mouse to straighten the run';
  if (screen === SCREEN_ENDSCORE) return 'ENTER to start the next end';
  if (screen === SCREEN_TITLE) return 'ENTER to start';
  return '';
}

function rackCounts() {
  let red = 0, yellow = 0;
  for (const s of stones) { if (s.team === 'red') red += 1; else yellow += 1; }
  return { red: Math.max(0, STONES_PER_TEAM - red), yellow: Math.max(0, STONES_PER_TEAM - yellow) };
}

function paintWorld() {
  renderer.draw();
  drawWearMap(wear);
  // Clean grooves for the stones' paths.
  for (const s of stones) {
    if (s.alive && s.wearTrack && s.wearTrack.length > 1) drawGroove(s.wearTrack, s.team);
  }
  // Physics-based aim preview only while aiming.
  if (screen === SCREEN_AIM && !isAiTurn()) {
    const startY = CENTRE_Y + aimX * AIM_HALF;
    drawAim(startY, handle, speed, true);
    // Preview stone at the delivery point.
    ctx_previewStone(startY, hud.teamFor(stonesDelivered));
  }
  // Sweeping broom is drawn ahead of the moving stone.
  if (sweeping && delivering && delivering.alive) {
    drawBrush(delivering.px + 36, delivering.py, true);
  }
  // Scoring stones are numbered and highlighted in the end-score screen.
  const scoredSet = (screen === SCREEN_ENDSCORE && lastResult && lastResult.scored) ? new Set(lastResult.scored) : null;
  drawStones(stones, scoredSet);
  if (screen === SCREEN_ENDSCORE) drawEndBanner(lastResult);

  // Broadcast panels. On the end-score screen show the end just completed (hud.end has
  // already advanced to the next end).
  const shownEnd = (screen === SCREEN_ENDSCORE && lastResult) ? lastResult.end : hud.end;
  drawHouseCam(stones);
  drawEndScoreboard(hud.history, Math.min(shownEnd, ENDS));
  const rc = rackCounts();
  drawRack(rc.red, rc.yellow);

  drawHud(Math.min(shownEnd, ENDS), hud.hammer, hud.scores, hud.message || (screen === SCREEN_ENDSCORE && lastResult ? lastResult.message : ''), totalsLine(shownEnd), phaseLabel());
  if (screen === SCREEN_TITLE) drawTitleOverlay();
  if (screen === SCREEN_GAMEOVER) drawGameOverOverlay(hud.scores);
}

/** Small ghost stone at the delivery point while aiming. */
function ctx_previewStone(startY, team) {
  const s = { px: NEAR_HOG_X, py: startY, radius: STONE_RADIUS, team, handle, spin: 0, alive: true };
  drawStones([s], null);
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

/** Curved trail (pixel points) from (x0,y0) to (x1,y1) bowing by curlPx. */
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

/** Seed an end-by-end history whose sums equal the running totals, and set hud.end past it. */
function seedHistory(completed) {
  hud.history.length = 0;
  let red = 0, yellow = 0;
  for (const r of completed) {
    hud.history.push({ end: r.end, red: r.red || 0, yellow: r.yellow || 0 });
    red += r.red || 0;
    yellow += r.yellow || 0;
  }
  hud.scores.red = red;
  hud.scores.yellow = yellow;
  hud.end = completed.length > 0 ? completed[completed.length - 1].end + 1 : 1;
  return { red, yellow };
}

function stageShot(name) {
  resetGame();
  clearWear();

  const place = (team, px, py, handleDir, startY, curlPx) => {
    const s = createStone(team, handleDir, 0, py);
    s.px = px; s.py = py; s.settled = true; s.alive = true;
    s.wearTrack = startY != null ? makeTrail(NEAR_HOG_X, startY, px, py, curlPx || 0) : [];
    if (s.wearTrack.length) depositWear(s.wearTrack, s.radius * 1.5);
    stones.push(s);
    hud.registerStone(s);
    return s;
  };

  // A true Free Guard Zone guard: past the far hog (398), before the tee line (597), outside the house.
  const GUARD_X = 440, GUARD_Y = 290;

  if (name === 'plan') {
    screen = SCREEN_AIM;
    seedHistory([{ end: 1, red: 1, yellow: 0 }, { end: 2, red: 0, yellow: 2 }, { end: 3, red: 1, yellow: 0 }, { end: 4, red: 0, yellow: 1 }]);
    hud.hammer = 'yellow';
    aimX = -0.10; handle = 1; speed = 380;
    input.aimX = aimX; input.handle = handle; input.speed = speed;
    place('red', 600, 310, 1, 280, 8);
    place('yellow', 582, 352, -1, 380, -10);
    place('red', 624, 350, 1, 250, 10);
    place('yellow', GUARD_X, GUARD_Y, 1, 400, 6);   // guard in the Free Guard Zone
    hud.setMessage('Plan the end: the curl preview and weight come from the physics.');
    announce('Plan the end.');
    return;
  }
  if (name === 'play') {
    screen = SCREEN_DELIVER;
    seedHistory([{ end: 1, red: 1, yellow: 0 }, { end: 2, red: 0, yellow: 2 }, { end: 3, red: 1, yellow: 0 }, { end: 4, red: 0, yellow: 1 }]);
    hud.hammer = 'yellow';
    place('red', 600, 305, 1, 290, 8);
    place('yellow', 585, 350, -1, 390, -10);
    place('red', 630, 345, 1, 250, 10);
    place('yellow', 560, 310, -1, 420, -6);
    place('red', 645, 295, 1, 300, 10);
    place('yellow', GUARD_X, GUARD_Y, 1, 400, 6);   // guard in the Free Guard Zone
    const d = createStone('red', 1, 0, 300);
    d.px = 430; d.py = 340;
    d.wearTrack = makeTrail(NEAR_HOG_X, 300, 430, 340, 12);
    depositWear(d.wearTrack, d.radius * 1.5);
    stones.push(d);
    delivering = d;
    sweeping = true;
    hud.setMessage('Red sweeps the stone home around the guard: the pebble track bends the line.');
    announce('Red sweeps the stone home around the guard.');
    return;
  }
  if (name === 'sweep') {
    screen = SCREEN_DELIVER;
    seedHistory([
      { end: 1, red: 1, yellow: 0 }, { end: 2, red: 0, yellow: 2 }, { end: 3, red: 1, yellow: 0 },
      { end: 4, red: 0, yellow: 1 }, { end: 5, red: 1, yellow: 0 }, { end: 6, red: 0, yellow: 1 },
    ]);
    hud.hammer = 'red';
    place('red', 600, 300, -1, 280, 8);
    place('yellow', 640, 335, 1, 380, -9);
    place('red', 560, 335, 1, 250, 7);
    place('yellow', GUARD_X, GUARD_Y, -1, 400, -6);   // guard
    const d = createStone('yellow', -1, 0, 350);
    d.px = 470; d.py = 350;
    d.wearTrack = makeTrail(NEAR_HOG_X, 350, 470, 350, -14);
    depositWear(d.wearTrack, d.radius * 1.5);
    stones.push(d);
    delivering = d;
    sweeping = true;
    hud.setMessage('Yellow sweeps hard: the run straightens and carries farther.');
    announce('Yellow sweeps hard.');
    return;
  }
  if (name === 'end') {
    screen = SCREEN_ENDSCORE;
    seedHistory([
      { end: 1, red: 1, yellow: 0 }, { end: 2, red: 0, yellow: 2 }, { end: 3, red: 0, yellow: 0 },
      { end: 4, red: 1, yellow: 0 },
    ]);
    hud.hammer = 'yellow';
    // Every centre is at least 38px from every other. Red's two closest stones score (+2);
    // the nearest yellow stone (51px) is farther than both, so the house cam agrees with +2.
    place('red', 597, 300, 1, 290, 8);
    place('red', 555, 315, -1, 390, -7);
    place('yellow', 640, 300, 1, 250, 8);
    place('yellow', 565, 375, -1, 420, -8);
    place('red', 655, 375, 1, 300, 9);
    place('yellow', 520, 280, -1, 400, -6);
    place('red', 690, 320, 1, 260, 9);
    place('yellow', GUARD_X, GUARD_Y, 1, 400, 6);
    // Fill the remaining deliveries with stones that were taken out (out of play, not drawn).
    const dead = (team) => {
      const s = createStone(team, 1, 0, 330);
      s.px = 700; s.py = 330; s.settled = true; s.alive = false;
      stones.push(s);
      hud.registerStone(s);
    };
    for (let i = 0; i < 4; i++) dead('red');     // 8 red delivered in all
    for (let i = 0; i < 4; i++) dead('yellow');  // 8 yellow delivered in all
    lastResult = hud.scoreEnd();                 // score the staged stones for real
    hud.setMessage(`${hud.message} Scoring stones numbered.`);
    announce(hud.message);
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
      inHouse: stones.filter((s) => s.alive && s.settled && Math.hypot(s.px - HOUSE_X, s.py - HOUSE_Y) <= HOUSE_RADIUS + s.radius).length,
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
