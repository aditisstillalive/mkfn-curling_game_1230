// Opponent AI: picks an aim, handle and weight for each of its deliveries by simulating
// candidate throws with the game's own physics (simulateShot), so it compensates for curl
// and actually lands its draws in the house. It draws to the button when the house is open
// and takes out the opponent's closest stone when it needs to clear the house.

import { HOUSE_X, HOUSE_Y, HOUSE_RADIUS, AIM_HALF, CENTRE_Y } from './ice.js';
import { simulateShot, MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';

export function createOpponent() {
  let rng = () => Math.random();

  function seed(s) {
    let state = s >>> 0;
    rng = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function inHouse(s) {
    return Math.hypot(s.px - HOUSE_X, s.py - HOUSE_Y) <= HOUSE_RADIUS + s.radius;
  }

  function clampAim(y) {
    return Math.max(CENTRE_Y - AIM_HALF, Math.min(CENTRE_Y + AIM_HALF, y));
  }

  /** Solve a throw that comes to rest nearest (targetX, targetY) with the given handle. */
  function solve(handle, targetX, targetY) {
    let startY = clampAim(targetY);
    let lo = MIN_SPEED;
    let hi = MAX_SHOT_SPEED;
    let best = null;
    for (let iter = 0; iter < 4; iter++) {
      lo = MIN_SPEED; hi = MAX_SHOT_SPEED;
      for (let k = 0; k < 16; k++) {
        const mid = (lo + hi) / 2;
        const r = simulateShot(startY, handle, mid, false);
        if (!r.alive || r.px < targetX) lo = mid; else hi = mid;
      }
      const sp = (lo + hi) / 2;
      const r = simulateShot(startY, handle, sp, false);
      best = { speed: sp, startY, endX: r.px, endY: r.py, alive: r.alive };
      const errY = targetY - r.py;
      if (Math.abs(errY) < 1.5) break;
      startY = clampAim(startY + errY);
    }
    return best;
  }

  function pick(world, team) {
    const stones = world.stones;
    const oppIn = stones.filter((s) => s.team !== team && s.alive && s.settled && inHouse(s));
    const myIn = stones.filter((s) => s.team === team && s.alive && s.settled && inHouse(s));

    let targetX, targetY, handle;
    if (oppIn.length > 0 && myIn.length === 0) {
      // Take-out: aim at the opponent's stone nearest the button, heavier weight.
      const target = oppIn.reduce((a, b) => {
        const da = (a.px - HOUSE_X) ** 2 + (a.py - HOUSE_Y) ** 2;
        const db = (b.px - HOUSE_X) ** 2 + (b.py - HOUSE_Y) ** 2;
        return da < db ? a : b;
      });
      targetX = target.px + (rng() - 0.5) * 8;
      targetY = target.py + (rng() - 0.5) * 8;
      handle = rng() < 0.5 ? -1 : 1;
    } else {
      // Draw: aim at the button with a little spread, softer weight.
      targetX = HOUSE_X - 4 + (rng() - 0.5) * 24;
      targetY = HOUSE_Y + (rng() - 0.5) * 44;
      handle = rng() < 0.5 ? -1 : 1;
    }

    const shot = solve(handle, targetX, targetY);
    const aimX = Math.max(-1, Math.min(1, (shot.startY - CENTRE_Y) / AIM_HALF));
    return { aimX, handle, speed: shot.speed };
  }

  return { seed, pick };
}
