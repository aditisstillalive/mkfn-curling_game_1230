// Stone physics: sliding, curl, sweeping and collisions. A stone keeps its handle (turn)
// through the whole delivery; curl grows as the stone slows (a real stone curls most at the
// end of its run), sweeping eases the friction and the curl so the stone runs farther and
// straighter, and the pebble memory (ice.js) pulls a stone into the tracks earlier stones
// wore - so a played shot reshapes the sheet for every shot after it.

import { NEAR_HOG_Y, FAR_HOG_Y, BACK_LINE_Y, addWear, wearAt } from './ice.js';

const STONE_RADIUS = 0.036;       // in sheet-width units
const STONE_MASS = 1;
const FRICTION = 0.988;           // per step, on fresh ice
const SWEEP_FRICTION = 0.996;     // swept ice keeps more speed
const CURL_RATE = 0.0014;         // curl acceleration per step at full speed
const SLOW_CURL_BOOST = 4;        // curl grows as speed drops (end-of-run curl)
const SWEEP_CURL_REDUCE = 0.55;   // sweeping cuts curl this far
const COLLISION_BOUNCE = 0.5;     // stones keep this fraction of impact speed
const WEAR_DEPOSIT = 0.15;        // wear a stone lays down per step while moving

const DIRECTION_DOWN = 1;         // y increases down the sheet, away from the player

/** Create a stone delivered from the hack. */
function createStone(team, handle, speed) {
  // Start on the centre line at the near hog line, moving down the sheet.
  return {
    team,            // 'red' | 'yellow'
    handle,          // -1 (curl left / counter-clockwise) | +1 (curl right / clockwise)
    x: 0,
    y: NEAR_HOG_Y,
    vx: 0,
    vy: DIRECTION_DOWN * speed,
    radius: STONE_RADIUS,
    alive: true,
    settled: false,
    wearTrack: [],   // points this stone wore, drawn as its brush trail
  };
}

function stepStone(stone, dt, sweeping) {
  if (!stone.alive || stone.settled) return;
  const friction = sweeping ? SWEEP_FRICTION : FRICTION;
  stone.vx *= friction;
  stone.vy *= friction;

  // Curl: force perpendicular to velocity, strongest as the stone slows.
  const speed = Math.sqrt(stone.vx * stone.vx + stone.vy * stone.vy);
  const curlBase = CURL_RATE * SLOW_CURL_BOOST / Math.max(0.15, speed);
  const curl = sweeping ? curlBase * SWEEP_CURL_REDUCE : curlBase;
  // Perpendicular to velocity: (-vy, vx) normalised, times handle (turn direction).
  const px = -stone.vy / Math.max(0.01, speed);
  const py = stone.vx / Math.max(0.01, speed);
  stone.vx += stone.handle * curl * px;
  stone.vy += stone.handle * curl * py;

  // Pebble memory: the stone curls into the worn track under it.
  const w = wearAt(stone.x, stone.y);
  if (w > 0.05) {
    // Wear pulls the stone sideways along the track gradient (across-sheet component).
    const gx = wearAt(stone.x + 0.008, stone.y) - wearAt(stone.x - 0.008, stone.y);
    stone.vx += stone.handle * gx * 0.0012 * w;
  }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;

  // Deposit wear along the path (the stone's brush trail).
  stone.wearTrack.push({ x: stone.x, y: stone.y });
  addWear(stone.x, stone.y, stone.radius * 1.6, WEAR_DEPOSIT);

  // Hog-line rules: must cross the near hog on delivery (handled at release) and must
  // pass the far hog line to stay in play; past the back line is out.
  if (stone.y > FAR_HOG_Y && stone.y < BACK_LINE_Y) {
    // in play band
  } else if (stone.y >= BACK_LINE_Y || stone.y <= NEAR_HOG_Y) {
    stone.alive = false;
  }
  if (speed < 0.0004) stone.settled = true;
}

function resolveCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const minDist = a.radius + b.radius;
  if (dist >= minDist || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  // Push apart so they no longer overlap.
  const overlap = minDist - dist;
  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;
  // Exchange normal velocity (elastic, equal mass), keep some energy.
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return false; // already separating
  const j = -(1 + COLLISION_BOUNCE) * velAlongNormal / 2;
  a.vx -= j * nx * 0.5;
  a.vy -= j * ny * 0.5;
  b.vx += j * nx * 0.5;
  b.vy += j * ny * 0.5;
  return true;
}

export { STONE_RADIUS, createStone, stepStone, resolveCollision };
