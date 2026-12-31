// Stone physics in pixel space: sliding, curl, sweeping and collisions. A stone keeps its
// handle (turn) through the whole delivery; curl grows as the stone slows (a real stone
// curls most at the end of its run), sweeping eases the friction and roughly halves the
// curl so the stone runs farther and straighter, and the pebble memory (ice.js) pulls a
// stone into the tracks earlier stones wore - so a played shot reshapes the sheet.
// simulateShot() runs the same physics on a throwaway stone, which is what the aim preview
// and the AI both use, so what the player plans is what the stone does.

import { STONE_RADIUS, SHEET, NEAR_HOG_X, FAR_HOG_X, BACK_LINE_X, HOUSE_X, HOUSE_Y, HOUSE_RADIUS, addWear, wearAt } from './ice.js';

const FRICTION = 0.988;           // per 1/60 s step on fresh ice
const SWEEP_FRICTION = 0.9895;    // swept ice keeps more speed (about +15% distance)
const CURL_K = 7;                 // lateral curl acceleration, px/s^2
const SLOW_BOOST = 1.4;           // curl grows as speed drops (end-of-run curl)
const SWEEP_CURL_REDUCE = 0.5;    // sweeping roughly halves the curl
const MAX_SPEED = 640;            // reference top speed for the slow-curl factor
const COLLISION_BOUNCE = 0.88;    // stones keep this fraction of impact speed (crisp take-outs)
const WEAR_DEPOSIT = 0.35;        // wear a stone lays down per step while moving
const SETTLE_SPEED = 14;          // px/s below which a stone is at rest
const MIN_SPEED = 260;            // lightest weight: a guard in the Free Guard Zone (clears the hog with curl)
const MAX_SHOT_SPEED = 520;       // take-out weight runs through the house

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
    delivered: false,      // true for the stone of the current delivery (hog rule applies)
    spin: 0,               // added to the handle angle while the stone moves
    wearTrack: [],         // points this stone wore (its brush trail)
  };
}

/** True if a point is in the Free Guard Zone: past the far hog line, before the tee line, outside the house. */
export function isFreeGuard(stone) {
  if (!stone.alive) return false;
  if (stone.px - stone.radius <= FAR_HOG_X) return false;
  if (stone.px >= HOUSE_X) return false;
  return Math.hypot(stone.px - HOUSE_X, stone.py - HOUSE_Y) > HOUSE_RADIUS + stone.radius;
}

export function stepStone(stone, dt, sweeping, delivered) {
  if (!stone.alive || stone.settled) return;
  // Pebble memory: the stone drifts toward the worn track under it.
  const w = wearAt(stone.px, stone.py);
  if (w > 0.05) {
    const gy = wearAt(stone.px, stone.py + 6) - wearAt(stone.px, stone.py - 6);
    stone.vy += gy * 24 * w * dt;
  }
  stepCore(stone, dt, sweeping, delivered);
  if (stone.alive) {
    stone.wearTrack.push({ x: stone.px, y: stone.py });
    addWear(stone.px, stone.py, stone.radius * 1.5, WEAR_DEPOSIT);
  }
}

/** Shared motion kernel (no wear): friction, curl, bounds, settle. */
function stepCore(s, dt, sweeping, delivered) {
  const f = sweeping ? SWEEP_FRICTION : FRICTION;
  s.vx *= f;
  s.vy *= f;

  const speed = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  if (speed < 1e-6) { settle(s, delivered); return; }

  // Curl: lateral acceleration perpendicular to velocity, stronger as the stone slows.
  const slow = Math.max(0, 1 - speed / MAX_SPEED);
  let curl = CURL_K * (1 + SLOW_BOOST * slow);
  if (sweeping) curl *= SWEEP_CURL_REDUCE;
  const nx = -s.vy / speed;
  const ny = s.vx / speed;
  s.vx += s.handle * curl * nx * dt;
  s.vy += s.handle * curl * ny * dt;

  s.px += s.vx * dt;
  s.py += s.vy * dt;
  s.spin += speed * dt * 0.0009;

  // Out of play (full stone clearance): completely past the back line, behind the hack,
  // or fully into the side boards.
  if (s.px - s.radius > BACK_LINE_X || s.px + s.radius < SHEET.x0 ||
      s.py - s.radius < SHEET.y0 || s.py + s.radius > SHEET.y1) {
    s.alive = false;
    return;
  }
  if (speed < SETTLE_SPEED) settle(s, delivered);
}

/** A stone at rest. Only a freshly delivered stone must have fully crossed the far hog line. */
function settle(s, delivered) {
  s.settled = true;
  s.vx = 0; s.vy = 0;
  if (delivered && s.px - s.radius <= FAR_HOG_X) s.alive = false;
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
  // Equal masses: impulse magnitude (1 + e) * v_n / 2 applied to each body.
  const j = -(1 + COLLISION_BOUNCE) * velAlongNormal / 2;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
  // A settled stone that gets hit is moving again.
  if (a.settled && (Math.abs(a.vx) + Math.abs(a.vy)) > 2) a.settled = false;
  if (b.settled && (Math.abs(b.vx) + Math.abs(b.vy)) > 2) b.settled = false;
  return true;
}

/**
 * Simulate a throw on fresh ice with the same physics (no wear, no collisions): used by the
 * aim preview and by the AI to pick a weight that actually lands where it means to.
 */
export function simulateShot(startY, handle, speedPx, sweeping) {
  const s = { px: NEAR_HOG_X, py: startY, vx: speedPx, vy: 0, radius: STONE_RADIUS, handle,
    alive: true, settled: false, spin: 0 };
  const dt = 1 / 60;
  const path = [{ x: s.px, y: s.py }];
  let steps = 0;
  while (s.alive && !s.settled && steps < 4000) {
    stepCore(s, dt, sweeping, true);
    steps += 1;
    if (steps % 3 === 0) path.push({ x: s.px, y: s.py });
  }
  return { px: s.px, py: s.py, alive: s.alive, path };
}

export { STONE_RADIUS, MIN_SPEED, MAX_SHOT_SPEED, FAR_HOG_X, BACK_LINE_X };
