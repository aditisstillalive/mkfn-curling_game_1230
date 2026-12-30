// Stone physics in pixel space: sliding, curl, sweeping and collisions. A stone keeps its
// handle (turn) through the whole delivery; curl grows as the stone slows (a real stone
// curls most at the end of its run), sweeping eases the friction and the curl so the stone
// runs farther and straighter, and the pebble memory (ice.js) pulls a stone into the tracks
// earlier stones wore - so a played shot reshapes the sheet for every shot after it.

import { STONE_RADIUS, SHEET, NEAR_HOG_X, FAR_HOG_X, BACK_LINE_X, addWear, wearAt } from './ice.js';

const FRICTION = 0.988;           // per 1/60 s step on fresh ice
const SWEEP_FRICTION = 0.991;     // swept ice keeps more speed (about +20% distance)
const CURL_K = 12;                // lateral curl acceleration, px/s^2
const SLOW_BOOST = 1.4;           // curl grows as speed drops (end-of-run curl)
const SWEEP_CURL_REDUCE = 0.55;   // sweeping cuts curl by about half
const MAX_SPEED = 640;            // reference top speed for the slow-curl factor
const COLLISION_BOUNCE = 0.5;     // stones keep this fraction of impact speed
const WEAR_DEPOSIT = 0.35;        // wear a stone lays down per step while moving
const SETTLE_SPEED = 14;          // px/s below which a stone is at rest
const MIN_SPEED = 360;            // draw weight just reaches the house
const MAX_SHOT_SPEED = 620;       // take-out weight runs through the house

/** Create a stone delivered from the near hog line. speedPx is in px/s toward the house. */
export function createStone(team, handle, speedPx, startY) {
  return {
    team,                  // 'red' | 'yellow'
    handle,                // -1 | +1 turn direction
    px: NEAR_HOG_X,
    py: startY,
    vx: speedPx,
    vy: 0,
    radius: STONE_RADIUS,
    alive: true,
    settled: false,
    wearTrack: [],         // points this stone wore (its brush trail)
  };
}

export function stepStone(stone, dt, sweeping) {
  if (!stone.alive || stone.settled) return;
  const f = sweeping ? SWEEP_FRICTION : FRICTION;
  stone.vx *= f;
  stone.vy *= f;

  const speed = Math.sqrt(stone.vx * stone.vx + stone.vy * stone.vy);
  if (speed < 1e-6) { settle(stone); return; }

  // Curl: lateral acceleration perpendicular to velocity, stronger as the stone slows.
  const slow = Math.max(0, 1 - speed / MAX_SPEED);
  let curl = CURL_K * (1 + SLOW_BOOST * slow);
  if (sweeping) curl *= SWEEP_CURL_REDUCE;
  const nx = -stone.vy / speed;
  const ny = stone.vx / speed;
  stone.vx += stone.handle * curl * nx * dt;
  stone.vy += stone.handle * curl * ny * dt;

  // Pebble memory: the stone drifts toward the worn track under it.
  const w = wearAt(stone.px, stone.py);
  if (w > 0.05) {
    const gy = wearAt(stone.px, stone.py + 6) - wearAt(stone.px, stone.py - 6);
    stone.vy += gy * 24 * w * dt;
  }

  stone.px += stone.vx * dt;
  stone.py += stone.vy * dt;

  // Deposit wear along the path (the stone's brush trail).
  stone.wearTrack.push({ x: stone.px, y: stone.py });
  addWear(stone.px, stone.py, stone.radius * 1.5, WEAR_DEPOSIT);

  // Out of play: past the back line, or into the side boards / behind the hack.
  if (stone.px > BACK_LINE_X || stone.px < SHEET.x0 || stone.py < SHEET.y0 + stone.radius || stone.py > SHEET.y1 - stone.radius) {
    stone.alive = false;
    return;
  }
  if (speed < SETTLE_SPEED) settle(stone);
}

/** A stone at rest: if it never reached the far hog line it is out of play. */
function settle(stone) {
  stone.settled = true;
  stone.vx = 0; stone.vy = 0;
  if (stone.px < FAR_HOG_X) stone.alive = false;
}

/** Circle-circle collision in pixel space (equal mass, elastic-ish). Returns true if hit. */
export function resolveCollision(a, b) {
  if (!a.alive || !b.alive) return false;
  const dx = b.px - a.px;
  const dy = b.py - a.py;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const minDist = a.radius + b.radius;
  if (dist >= minDist || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = minDist - dist;
  a.px -= nx * overlap * 0.5;
  a.py -= ny * overlap * 0.5;
  b.px += nx * overlap * 0.5;
  b.py += ny * overlap * 0.5;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) return false;
  const j = -(1 + COLLISION_BOUNCE) * velAlongNormal / 2;
  a.vx -= j * nx * 0.5;
  a.vy -= j * ny * 0.5;
  b.vx += j * nx * 0.5;
  b.vy += j * ny * 0.5;
  // A settled stone that gets hit is moving again.
  if (a.settled && (Math.abs(a.vx) + Math.abs(a.vy)) > 2) a.settled = false;
  if (b.settled && (Math.abs(b.vx) + Math.abs(b.vy)) > 2) b.settled = false;
  return true;
}

export { STONE_RADIUS, MIN_SPEED, MAX_SHOT_SPEED };
