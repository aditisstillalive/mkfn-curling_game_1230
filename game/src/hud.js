// Scoring, end and hammer state. Curling scoring: after all stones of an end are settled,
// only one team scores - the team whose stone is closest to the button - and it scores one
// point for each of its stones closer to the button than the opponent's closest stone.
// Hammer (last-stone advantage) goes to the team that did not score; if nobody scores the
// hammer stays.

const BUTTON_Y = 0.82;   // far house centre (sheet coords)
const BUTTON_X = 0;

export function createHud() {
  let end = 1;
  let hammer = 'red';   // red delivers last stone of end 1
  let scores = { red: 0, yellow: 0 };
  let stonesThisEnd = [];
  let message = '';

  function distanceToButton(stone) {
    const dx = stone.x - BUTTON_X;
    const dy = stone.y - BUTTON_Y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function closest(team) {
    let best = null;
    let bestDist = Infinity;
    for (const s of stonesThisEnd) {
      if (s.team !== team || !s.alive || !s.settled) continue;
      const d = distanceToButton(s);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return { stone: best, dist: bestDist };
  }

  /** Call when every stone of the end has settled. Returns the scoring summary. */
  function scoreEnd() {
    const redClose = closest('red');
    const yellowClose = closest('yellow');
    let winner = null;
    let points = 0;
    if (redClose.stone && yellowClose.stone) {
      if (redClose.dist < yellowClose.dist) { winner = 'red'; points = countCloser('red', yellowClose.dist); }
      else if (yellowClose.dist < redClose.dist) { winner = 'yellow'; points = countCloser('yellow', redClose.dist); }
    } else if (redClose.stone) { winner = 'red'; points = countCloser('red', Infinity); }
    else if (yellowClose.stone) { winner = 'yellow'; points = countCloser('yellow', Infinity); }

    if (winner) {
      scores[winner] += points;
      // Hammer switches to the team that did NOT score.
      hammer = winner === 'red' ? 'yellow' : 'red';
      message = winner === 'red' ? 'Red scores ' + points + ' (hammer to Yellow).' : 'Yellow scores ' + points + ' (hammer to Red).';
    } else {
      message = 'Blank end - hammer stays with ' + hammer + '.';
    }
    end += 1;
    stonesThisEnd = [];
    return { winner, points, scores, hammer, end, message };
  }

  function countCloser(team, limit) {
    let n = 0;
    const ref = closest(team === 'red' ? 'yellow' : 'red');
    const bound = ref.stone ? ref.dist : Infinity;
    for (const s of stonesThisEnd) {
      if (s.team !== team || !s.alive || !s.settled) continue;
      if (distanceToButton(s) < bound) n += 1;
    }
    return n;
  }

  function registerStone(stone) { stonesThisEnd.push(stone); }

  return {
    get end() { return end; },
    set end(v) { end = v; },
    get hammer() { return hammer; },
    set hammer(v) { hammer = v; },
    get scores() { return scores; },
    get message() { return message; },
    registerStone,
    scoreEnd,
    setMessage(m) { message = m; },
  };
}

export { BUTTON_X, BUTTON_Y };
