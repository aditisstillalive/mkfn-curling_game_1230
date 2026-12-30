// Opponent AI: picks an aim, handle and weight for each of its deliveries. It prefers
// draw shots toward the button when the house is open and take-outs (higher weight, aimed
// at the opponent's closest stone) when it needs to clear the house. Simple, predictable
// and beatable - the human still throws the last stone when they hold the hammer.

import { HOUSE_X, HOUSE_Y, HOUSE_RADIUS, AIM_HALF, CENTRE_Y } from './ice.js';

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

  function pick(world, team) {
    const stones = world.stones;
    const oppIn = stones.filter((s) => s.team !== team && s.alive && s.settled && inHouse(s));
    const myIn = stones.filter((s) => s.team === team && s.alive && s.settled && inHouse(s));

    let aimPx, handle, speed;
    if (oppIn.length > 0 && myIn.length === 0) {
      // Take-out: aim at the opponent's stone nearest the button, heavier weight.
      const target = oppIn.reduce((a, b) => {
        const da = (a.px - HOUSE_X) ** 2 + (a.py - HOUSE_Y) ** 2;
        const db = (b.px - HOUSE_X) ** 2 + (b.py - HOUSE_Y) ** 2;
        return da < db ? a : b;
      });
      aimPx = target.py + (rng() - 0.5) * 10;
      handle = rng() < 0.5 ? -1 : 1;
      speed = 555 + rng() * 45;
    } else {
      // Draw: aim at the button with a little spread, softer weight.
      aimPx = HOUSE_Y + (rng() - 0.5) * 30;
      handle = rng() < 0.5 ? -1 : 1;
      speed = 445 + rng() * 45;
    }
    const aimX = Math.max(-1, Math.min(1, (aimPx - CENTRE_Y) / AIM_HALF));
    return { aimX, handle, speed };
  }

  return { seed, pick };
}
