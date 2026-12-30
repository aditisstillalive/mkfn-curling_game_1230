// Opponent AI: picks an aim, handle and weight for each of its deliveries. It prefers
// draw shots toward the button when the house is open and take-outs (higher weight, aimed
// at the opponent's closest stone) when it needs to clear the house. Simple, predictable
// and beatable - the human still has the last stone when they hold the hammer.

import { BUTTON_X, BUTTON_Y } from './hud.js';
import { NEAR_HOG_Y } from './ice.js';

export function createOpponent() {
  let rng = () => Math.random();

  function seed(s) {
    let state = s;
    rng = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return (state >>> 0) / 4294967296;
    };
  }

  function pick(world, team) {
    const stones = world.stones;
    const myStones = stones.filter((s) => s.team === team && s.alive);
    const oppStones = stones.filter((s) => s.team !== team && s.alive);
    const inHouse = (s) => {
      const dx = s.x - BUTTON_X;
      const dy = s.y - BUTTON_Y;
      return Math.sqrt(dx * dx + dy * dy) < 0.14;
    };
    const oppInHouse = oppStones.filter(inHouse);
    const myInHouse = myStones.filter(inHouse);

    let aimX, handle, speed;
    if (oppInHouse.length > 0 && myInHouse.length === 0) {
      // Take-out: aim at the opponent's stone nearest the button, heavier weight.
      const target = oppInHouse.reduce((a, b) => {
        const da = (a.x - BUTTON_X) ** 2 + (a.y - BUTTON_Y) ** 2;
        const db = (b.x - BUTTON_X) ** 2 + (b.y - BUTTON_Y) ** 2;
        return da < db ? a : b;
      });
      aimX = target.x + (rng() - 0.5) * 0.06;
      handle = rng() < 0.5 ? -1 : 1;
      speed = 0.34 + rng() * 0.06;
    } else {
      // Draw: aim at the button with a little spread, softer weight.
      aimX = (rng() - 0.5) * 0.12;
      handle = rng() < 0.5 ? -1 : 1;
      speed = 0.22 + rng() * 0.08;
    }
    // Clamp.
    aimX = Math.max(-0.9, Math.min(0.9, aimX));
    speed = Math.max(0.15, Math.min(0.4, speed));
    return { aimX, handle, speed };
  }

  return { seed, pick };
}
