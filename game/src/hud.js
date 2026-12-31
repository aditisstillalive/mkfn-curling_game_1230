// Scoring, end and hammer state. Curling scoring: after all stones of an end are settled,
// only one team scores - the team with a stone touching the house (the 12-foot ring) that
// is closest to the button - and it scores one point for each of its stones closer to the
// button than the opponent's closest stone. Hammer (last-stone advantage) goes to the team
// that did not score; if nobody scores the hammer stays. The team WITHOUT the hammer throws
// first in the end, so the hammer team throws the last stone. The HUD keeps an end-by-end
// history for the scoreboard.

import { HOUSE_X, HOUSE_Y, HOUSE_RADIUS, STONE_RADIUS } from './ice.js';

export function createHud() {
  let end = 1;
  let hammer = 'red';   // red has hammer in end 1
  let scores = { red: 0, yellow: 0 };
  let stonesThisEnd = [];
  let message = '';
  let lastResult = null;
  let history = [];     // [{ end, red, yellow }] per completed end

  function distToButton(s) {
    return Math.sqrt((s.px - HOUSE_X) ** 2 + (s.py - HOUSE_Y) ** 2);
  }

  /** A stone scores only if it is touching the house ring. */
  function inHouse(s) {
    return distToButton(s) <= HOUSE_RADIUS + STONE_RADIUS;
  }

  function closest(team) {
    let best = null;
    let bestDist = Infinity;
    for (const s of stonesThisEnd) {
      if (s.team !== team || !s.alive || !s.settled || !inHouse(s)) continue;
      const d = distToButton(s);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return { stone: best, dist: bestDist };
  }

  function scoringStones(team, bound) {
    const out = [];
    for (const s of stonesThisEnd) {
      if (s.team !== team || !s.alive || !s.settled || !inHouse(s)) continue;
      if (distToButton(s) < bound) out.push(s);
    }
    return out;
  }

  /** Call when every stone of the end has settled. Returns the scoring summary. */
  function scoreEnd() {
    const redClose = closest('red');
    const yellowClose = closest('yellow');
    let winner = null;
    let scored = [];
    if (redClose.stone && yellowClose.stone) {
      if (redClose.dist < yellowClose.dist) { winner = 'red'; scored = scoringStones('red', yellowClose.dist); }
      else if (yellowClose.dist < redClose.dist) { winner = 'yellow'; scored = scoringStones('yellow', redClose.dist); }
    } else if (redClose.stone) {
      winner = 'red'; scored = scoringStones('red', Infinity);
    } else if (yellowClose.stone) {
      winner = 'yellow'; scored = scoringStones('yellow', Infinity);
    }
    const points = scored.length;

    if (winner) {
      scores[winner] += points;
      hammer = winner === 'red' ? 'yellow' : 'red';
      message = winner === 'red' ? `Red scores ${points} - hammer to Yellow.` : `Yellow scores ${points} - hammer to Red.`;
    } else {
      message = `Blank end - hammer stays with ${hammer}.`;
    }
    history.push({ end, red: winner === 'red' ? points : 0, yellow: winner === 'yellow' ? points : 0 });
    lastResult = { winner, points, scores: { ...scores }, hammer, end, scored, message };
    end += 1;
    stonesThisEnd = [];
    return lastResult;
  }

  function registerStone(stone) { stonesThisEnd.push(stone); }

  /** The team that delivers stone index i of the end: the non-hammer team goes first. */
  function teamFor(index) {
    const other = hammer === 'red' ? 'yellow' : 'red';
    return index % 2 === 0 ? other : hammer;
  }

  function reset() {
    end = 1;
    hammer = 'red';
    scores.red = 0;
    scores.yellow = 0;
    stonesThisEnd = [];
    message = '';
    lastResult = null;
    history = [];
  }

  function startEnd() {
    stonesThisEnd = [];
    message = '';
    lastResult = null;
  }

  return {
    get end() { return end; },
    set end(v) { end = v; },
    get hammer() { return hammer; },
    set hammer(v) { hammer = v; },
    get scores() { return scores; },
    get message() { return message; },
    get lastResult() { return lastResult; },
    get history() { return history; },
    teamFor,
    registerStone,
    scoreEnd,
    inHouse,
    reset,
    startEnd,
    setMessage(m) { message = m; },
  };
}
