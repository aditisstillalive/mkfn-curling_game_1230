// Renderer: draws the sheet from above in pixel space - the ice and rink boards, the
// pebble-memory wear grooves, the house rings, the granite stones, the angled broom, the
// physics-based aim preview, the broadcast panels (house cam with shot distances, end-by-end
// scoreboard, stone rack) and the scoreboard. One job: turn the world state into pixels.

import { CANVAS_W, CANVAS_H, SHEET, SHEET_W, SHEET_H, CENTRE_Y, HACK_X, NEAR_HOG_X,
  FAR_HOG_X, BACK_LINE_X, HOUSE_X, HOUSE_Y, HOUSE_RADIUS, EIGHT_FOOT_RADIUS,
  FOUR_FOOT_RADIUS, BUTTON_RADIUS, STONE_RADIUS, WEAR_COLS, WEAR_ROWS, PANEL_X, AIM_HALF } from './ice.js';
import { simulateShot, MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';

let canvas;
let ctx;
let wearCanvas = null;
let wearCtx = null;
let wearImage = null;

export function createRenderer(c) {
  canvas = c;
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  ctx = canvas.getContext('2d', { alpha: false });
  wearCanvas = document.createElement('canvas');
  wearCanvas.width = WEAR_COLS;
  wearCanvas.height = WEAR_ROWS;
  wearCtx = wearCanvas.getContext('2d');
  wearImage = wearCtx.createImageData(WEAR_COLS, WEAR_ROWS);
  return { draw };
}

const TEAM_COLOUR = { red: '#d62728', yellow: '#ffbe3b' };
const TEAM_DARK = { red: '#8f1517', yellow: '#c98a14' };
const TEAM_LIGHT = { red: '#ff8a8a', yellow: '#ffe9a8' };

/* ---------- sheet ---------- */

function draw() {
  drawBackdrop();
  drawIce();
  drawBoards();
  drawLines();
  drawHouse();
}

function drawBackdrop() {
  ctx.fillStyle = '#0c1222';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawIce() {
  const g = ctx.createLinearGradient(SHEET.x0, SHEET.y0, SHEET.x1, SHEET.y1);
  g.addColorStop(0, '#e7eff9');
  g.addColorStop(0.55, '#d2e2f3');
  g.addColorStop(1, '#bcd2ea');
  ctx.fillStyle = g;
  ctx.fillRect(SHEET.x0, SHEET.y0, SHEET_W, SHEET_H);

  // Pebble speckle (deterministic).
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  let s = 987654321;
  const r2 = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 900; i++) {
    ctx.fillRect(SHEET.x0 + r2() * SHEET_W, SHEET.y0 + r2() * SHEET_H, 2, 2);
  }
  ctx.strokeStyle = 'rgba(40,60,90,0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(SHEET.x0, SHEET.y0, SHEET_W, SHEET_H);
}

function drawBoards() {
  // Wooden rink boards around the ice.
  ctx.strokeStyle = '#a97c50';
  ctx.lineWidth = 10;
  ctx.strokeRect(SHEET.x0 - 5, SHEET.y0 - 5, SHEET_W + 10, SHEET_H + 10);
  ctx.strokeStyle = '#6f4f34';
  ctx.lineWidth = 2;
  ctx.strokeRect(SHEET.x0 - 10, SHEET.y0 - 10, SHEET_W + 20, SHEET_H + 20);
  // Rink name sits just inside the top edge of the ice (below the HUD bar, never under it).
  ctx.fillStyle = 'rgba(16,22,43,0.72)';
  const label = 'LAST STONE RINK  ·  PEBBLE MEMORY';
  ctx.font = 'bold 11px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.fillRect(SHEET.x0 + SHEET_W / 2 - tw / 2 - 8, SHEET.y0 + 6, tw + 16, 18);
  ctx.fillStyle = '#f1dcc0';
  ctx.textAlign = 'center';
  ctx.fillText(label, SHEET.x0 + SHEET_W / 2, SHEET.y0 + 19);
  ctx.textAlign = 'left';
}

function drawLines() {
  // Centre line across the sheet.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(50,80,115,0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([9, 12]);
  ctx.moveTo(SHEET.x0, CENTRE_Y);
  ctx.lineTo(SHEET.x1, CENTRE_Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Hog lines (red) and back line (blue) across the sheet.
  for (const x of [NEAR_HOG_X, FAR_HOG_X]) {
    ctx.fillStyle = '#c8352c';
    ctx.fillRect(x - 2, SHEET.y0, 4, SHEET_H);
  }
  ctx.fillStyle = '#2c4a7c';
  ctx.fillRect(BACK_LINE_X - 2, SHEET.y0, 4, SHEET_H);

  // Tee line through the house button, board to board.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(40,70,110,0.55)';
  ctx.lineWidth = 2;
  ctx.moveTo(HOUSE_X, SHEET.y0);
  ctx.lineTo(HOUSE_X, SHEET.y1);
  ctx.stroke();

  // Hack at the player's end.
  ctx.fillStyle = '#7a5c43';
  ctx.fillRect(HACK_X - 6, CENTRE_Y - 28, 12, 56);
  ctx.fillStyle = '#1c2a44';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('HACK', HACK_X + 2, CENTRE_Y + 44);
}

function drawHouse() {
  drawHouseRings(HOUSE_X, HOUSE_Y, 1, false);
}

/** The house rings at (cx, cy) scaled by k; labels marks the 12-foot ring when in the main sheet. */
function drawHouseRings(cx, cy, k, labels) {
  ctx.beginPath();
  ctx.fillStyle = 'rgba(52,104,190,0.6)';
  ctx.arc(cx, cy, HOUSE_RADIUS * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.arc(cx, cy, EIGHT_FOOT_RADIUS * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(200,53,44,0.88)';
  ctx.arc(cx, cy, FOUR_FOOT_RADIUS * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.arc(cx, cy, BUTTON_RADIUS * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,90,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (labels) {
    ctx.fillStyle = 'rgba(30,50,80,0.85)';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('12 FT', cx, cy - HOUSE_RADIUS * k - 5);
    ctx.textAlign = 'left';
  }
}

/* ---------- pebble memory + grooves ---------- */

/** Smooth pebble-memory wear: low-res image scaled up with smoothing -> soft ribbons. */
export function drawWearMap(wearArray) {
  if (!wearArray || !wearCtx) return;
  const data = wearImage.data;
  for (let i = 0; i < wearArray.length; i++) {
    const w = Math.min(1, wearArray[i] * 1.4);
    data[i * 4] = 255;
    data[i * 4 + 1] = 150;
    data[i * 4 + 2] = 70;
    data[i * 4 + 3] = Math.round(w * 60);
  }
  wearCtx.putImageData(wearImage, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.85;
  ctx.drawImage(wearCanvas, SHEET.x0, SHEET.y0, SHEET_W, SHEET_H);
  ctx.restore();
}

/** Clean groove: a solid, soft-edged line showing where a stone has passed (no dashes). */
export function drawGroove(track, team, width = 5) {
  if (!track || track.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = team === 'yellow' ? 'rgba(200,140,20,0.55)' : 'rgba(200,50,50,0.55)';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.moveTo(track[0].x, track[0].y);
  for (let i = 1; i < track.length; i++) ctx.lineTo(track[i].x, track[i].y);
  ctx.stroke();
  // brighter core
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(255,190,90,0.55)';
  ctx.lineWidth = Math.max(1, width * 0.4);
  ctx.moveTo(track[0].x, track[0].y);
  for (let i = 1; i < track.length; i++) ctx.lineTo(track[i].x, track[i].y);
  ctx.stroke();
}

/* ---------- stones ---------- */

export function drawStones(stones, scoredSet) {
  for (const s of stones) {
    if (!s.alive) continue;
    drawStone(s, scoredSet && scoredSet.has(s));
  }
  // Number the scoring stones after the drawing pass, ranked by distance to the button so
  // the on-ice badges match the HOUSE CAM order (1 = closest to the button).
  if (scoredSet) {
    const scored = stones
      .filter((s) => s.alive && scoredSet.has(s))
      .sort((a, b) => Math.hypot(a.px - HOUSE_X, a.py - HOUSE_Y) - Math.hypot(b.px - HOUSE_X, b.py - HOUSE_Y));
    scored.forEach((s, i) => {
      const n = i + 1;
      ctx.beginPath();
      ctx.fillStyle = '#ffd166';
      ctx.arc(s.px + s.radius * 0.95, s.py - s.radius * 0.95, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c2a44';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(n), s.px + s.radius * 0.95, s.py - s.radius * 0.95 + 4);
      ctx.textAlign = 'left';
    });
  }
}

function drawStone(s, highlight) {
  const r = s.radius || STONE_RADIUS;
  // Shadow.
  ctx.beginPath();
  ctx.fillStyle = 'rgba(20,30,50,0.35)';
  ctx.ellipse(s.px + 2, s.py + 3, r * 1.05, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body (grey speckled).
  const g = ctx.createRadialGradient(s.px - r * 0.35, s.py - r * 0.35, r * 0.15, s.px, s.py, r);
  g.addColorStop(0, '#e4e6ea');
  g.addColorStop(0.65, '#9aa0aa');
  g.addColorStop(1, '#565c66');
  ctx.beginPath();
  ctx.fillStyle = g;
  ctx.arc(s.px, s.py, r, 0, Math.PI * 2);
  ctx.fill();
  // Granite speckle.
  ctx.fillStyle = 'rgba(40,44,52,0.5)';
  const sp = [[-0.3, -0.4], [0.25, -0.25], [0.4, 0.3], [-0.4, 0.25], [0.05, -0.5], [-0.15, 0.5], [0.5, -0.05]];
  for (const [dx, dy] of sp) {
    ctx.fillRect(s.px + dx * r, s.py + dy * r, 2, 2);
  }
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.px, s.py, r, 0, Math.PI * 2);
  ctx.stroke();
  // Coloured cap (team colour).
  ctx.beginPath();
  ctx.fillStyle = TEAM_COLOUR[s.team] || '#aaa';
  ctx.arc(s.px, s.py, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAM_DARK[s.team] || '#555';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Rotating handle bar + knob.
  const ang = (s.spin || 0) + (s.handle > 0 ? 0 : Math.PI);
  const hx = Math.cos(ang) * r * 0.62;
  const hy = Math.sin(ang) * r * 0.62;
  ctx.beginPath();
  ctx.strokeStyle = '#2c313a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.moveTo(s.px, s.py);
  ctx.lineTo(s.px + hx, s.py + hy);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = '#f5f5f5';
  ctx.arc(s.px + hx, s.py + hy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c313a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Highlight ring for scoring stones.
  if (highlight) {
    ctx.beginPath();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.arc(s.px, s.py, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/* ---------- aim preview (physics-based) ---------- */

export function drawAim(startY, handle, speed, showMeter) {
  // Simulate the throw with the same physics so the line and the curl match the shot.
  const sim = simulateShot(startY, handle, speed, false);
  const path = sim.path;
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(30,50,90,0.75)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.moveTo(path[0].x, path[0].y);
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
  ctx.stroke();
  // End marker: ring where the stone will come to rest, or an X if it runs out.
  ctx.beginPath();
  if (sim.alive) {
    ctx.strokeStyle = 'rgba(30,50,90,0.85)';
    ctx.lineWidth = 2;
    ctx.arc(sim.px, sim.py, STONE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(200,40,40,0.9)';
    ctx.lineWidth = 3;
    const ex = Math.min(sim.px, SHEET.x1 - 6);
    ctx.moveTo(ex - 8, sim.py - 8); ctx.lineTo(ex + 8, sim.py + 8);
    ctx.moveTo(ex + 8, sim.py - 8); ctx.lineTo(ex - 8, sim.py + 8);
    ctx.stroke();
  }
  // Handle side preview arc.
  if (showMeter) {
    const fromX = NEAR_HOG_X;
    const bx = fromX + 8;
    const by = startY + 40;
    ctx.fillStyle = 'rgba(16,22,43,0.85)';
    ctx.fillRect(bx, by, 16, 74);
    const frac = Math.max(0, Math.min(1, (speed - MIN_SPEED) / (MAX_SHOT_SPEED - MIN_SPEED)));
    ctx.fillStyle = frac > 0.72 ? '#ff7a5c' : frac > 0.42 ? '#ffd166' : '#7bd88f';
    const h = Math.max(4, frac * 70);
    ctx.fillRect(bx + 2, by + 72 - h, 12, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, 16, 74);
    ctx.fillStyle = '#1c2a44';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('WEIGHT', bx, by + 88);
    // Weight label comes from the simulated result, not a fixed threshold.
    let label;
    if (!sim.alive) label = 'TAKE-OUT';
    else if (Math.hypot(sim.px - HOUSE_X, sim.py - HOUSE_Y) <= HOUSE_RADIUS + STONE_RADIUS) label = 'DRAW';
    else label = 'GUARD';
    ctx.fillStyle = 'rgba(40,60,90,0.85)';
    ctx.fillText(label, bx, by - 4);
    ctx.fillStyle = handle > 0 ? '#2f6fd6' : '#d63a2f';
    ctx.fillText(handle > 0 ? 'CURL DOWN' : 'CURL UP', bx + 22, by + 12);
  }
}

/* ---------- broom ---------- */

export function drawBrush(x, y, active) {
  // Frost spray scattered ahead of the broom.
  const spray = active ? 1 : 0.45;
  ctx.fillStyle = `rgba(255,255,255,${0.85 * spray})`;
  const dots = [[14, -10], [22, 6], [30, -4], [38, 10], [46, -8], [26, 16], [12, 14], [44, 4], [20, -18], [34, 20]];
  for (const [dx, dy] of dots) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, active ? 2.2 : 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Angled broom: stick + brush head with bristles.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  // Stick.
  ctx.strokeStyle = '#c98a3b';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  // Brush head.
  ctx.fillStyle = active ? '#3f6fb5' : '#57708f';
  ctx.fillRect(4, -9, 20, 18);
  ctx.strokeStyle = '#22334d';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4, -9, 20, 18);
  // Bristles.
  ctx.strokeStyle = '#d9c39a';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(7 + i * 3, -7);
    ctx.lineTo(7 + i * 3, 7);
    ctx.stroke();
  }
  ctx.restore();
  if (active) {
    ctx.strokeStyle = 'rgba(255,209,102,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(x + 16, y, 30, -0.8, 0.8);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/* ---------- broadcast panels ---------- */

/** House cam: zoomed house on the left with a ranked distance list beside it (no overlapping labels). */
export function drawHouseCam(stones) {
  const px = PANEL_X, py = 56, w = 198, h = 198;
  ctx.fillStyle = 'rgba(16,22,43,0.97)';
  ctx.fillRect(px, py, w, h);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, w, h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('HOUSE CAM', px + 8, py + 15);
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '9px system-ui, sans-serif';
  ctx.fillText('ranked · distance to button (m)', px + 8, py + 27);

  // Zoomed house: one scale k for both the rings and the stones (k=0.52 keeps a stone on
  // the 12-foot ring inside the left margin and clear of the ranked sidebar).
  const cx = px + 64;
  const cy = py + 106;
  const k = 0.52;
  drawHouseRings(cx, cy, k, false);

  const inHouseList = [];
  for (const s of stones) {
    if (!s.alive) continue;
    if (Math.hypot(s.px - HOUSE_X, s.py - HOUSE_Y) > HOUSE_RADIUS + STONE_RADIUS) continue;
    inHouseList.push(s);
  }
  inHouseList.sort((a, b) => Math.hypot(a.px - HOUSE_X, a.py - HOUSE_Y) - Math.hypot(b.px - HOUSE_X, b.py - HOUSE_Y));

  for (const s of inHouseList) {
    const dx = (s.px - HOUSE_X) * k;
    const dy = (s.py - HOUSE_Y) * k;
    ctx.beginPath();
    ctx.fillStyle = TEAM_COLOUR[s.team];
    ctx.arc(cx + dx, cy + dy, STONE_RADIUS * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TEAM_DARK[s.team];
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Ranked sidebar list with a coloured pill per entry.
  const lx = px + 134;
  let ly = py + 42;
  if (inHouseList.length === 0) {
    ctx.fillStyle = '#9fb3d1';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('house empty', lx, ly);
  } else {
    inHouseList.slice(0, 8).forEach((s, i) => {
      const d = Math.hypot(s.px - HOUSE_X, s.py - HOUSE_Y);
      const metres = (d / HOUSE_RADIUS) * 1.83;
      ctx.fillStyle = i === 0 ? 'rgba(255,209,102,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(lx - 3, ly - 10, 58, 14);
      ctx.fillStyle = TEAM_COLOUR[s.team];
      ctx.beginPath();
      ctx.arc(lx + 5, ly - 3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8eef7';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText(`${i + 1} ${s.team[0].toUpperCase()} ${metres.toFixed(1)}`, lx + 13, ly);
      ly += 16;
    });
  }
  ctx.textAlign = 'left';
}

/** End-by-end scoreboard: 16 ends in two blocks of 8, red row and yellow row. */
export function drawEndScoreboard(history, currentEnd) {
  const px = PANEL_X, py = 262, w = 198, h = 210;
  ctx.fillStyle = 'rgba(16,22,43,0.95)';
  ctx.fillRect(px, py, w, h);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, w, h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('END SCORES', px + 8, py + 15);

  const cellW = 20;
  const startX = px + 12;
  const blocks = [[1, 8], [9, 16]];
  blocks.forEach(([from, to], bi) => {
    const by = py + 24 + bi * 92;
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillStyle = '#9fb3d1';
    ctx.fillText('END', px + 8, by + 12);
    for (let e = from; e <= to; e++) {
      const x = startX + (e - from) * cellW + 22;
      ctx.fillStyle = e === currentEnd ? '#ffd166' : '#9fb3d1';
      ctx.fillText(String(e), x, by + 12);
    }
    // Red row.
    ctx.fillStyle = '#d62728';
    ctx.fillText('R', px + 8, by + 32);
    ctx.fillStyle = '#ff7a7a';
    for (let e = from; e <= to; e++) {
      const rec = history.find((r) => r.end === e);
      const x = startX + (e - from) * cellW + 22;
      ctx.fillText(rec && rec.red ? String(rec.red) : '·', x, by + 32);
    }
    // Yellow row.
    ctx.fillStyle = '#ffbe3b';
    ctx.fillText('Y', px + 8, by + 50);
    ctx.fillStyle = '#ffe08a';
    for (let e = from; e <= to; e++) {
      const rec = history.find((r) => r.end === e);
      const x = startX + (e - from) * cellW + 22;
      ctx.fillText(rec && rec.yellow ? String(rec.yellow) : '·', x, by + 50);
    }
  });
}

/** Stone rack: 8 stones per team; filled = still to throw (left), hollow = already delivered. */
export function drawRack(redRemaining, yellowRemaining) {
  const px = PANEL_X, py = 480, w = 198, h = 120;
  ctx.fillStyle = 'rgba(16,22,43,0.97)';
  ctx.fillRect(px, py, w, h);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, w, h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('STONES LEFT · 8 EACH', px + 8, py + 15);

  const rows = [
    { label: 'RED', team: 'red', remaining: redRemaining, y: py + 46 },
    { label: 'YELLOW', team: 'yellow', remaining: yellowRemaining, y: py + 86 },
  ];
  for (const row of rows) {
    ctx.fillStyle = TEAM_COLOUR[row.team];
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(row.label, px + 10, row.y - 14);
    for (let i = 0; i < 8; i++) {
      const cx = px + 20 + i * 22;
      const cy = row.y;
      ctx.beginPath();
      if (i < row.remaining) {
        ctx.fillStyle = TEAM_COLOUR[row.team];
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = TEAM_COLOUR[row.team];
        ctx.lineWidth = 2;
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.textAlign = 'left';
}

/* ---------- HUD, banner, overlays ---------- */

export function drawHud(end, hammer, scores, message, totals, phaseLabel) {
  // Top bar (opaque so no sheet art bleeds through).
  ctx.fillStyle = '#10162b';
  ctx.fillRect(0, 0, CANVAS_W, 50);
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('LAST STONE', 14, 22);
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('pebble-memory curling', 150, 20);
  if (phaseLabel) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(phaseLabel, 150, 38);
  }

  // Scoreboard panel top-right.
  const pw = 318;
  const px = CANVAS_W - pw - 10;
  const py = 3;
  ctx.fillStyle = 'rgba(22,30,54,0.97)';
  ctx.fillRect(px, py, pw, 46);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, 46);

  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`END ${Math.min(end, 16)} / 16`, px + 10, py + 16);
  const hcol = hammer === 'red' ? TEAM_COLOUR.red : TEAM_COLOUR.yellow;
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('HAMMER', px + 92, py + 16);
  ctx.fillStyle = hcol;
  ctx.beginPath();
  ctx.arc(px + 156, py + 12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(hammer.toUpperCase(), px + 168, py + 16);

  // Score chips.
  const cy = py + 21;
  ctx.fillStyle = TEAM_COLOUR.red;
  ctx.fillRect(px + 10, cy, 100, 22);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('RED', px + 16, cy + 15);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(String(scores.red ?? 0), px + 76, cy + 17);

  ctx.fillStyle = TEAM_COLOUR.yellow;
  ctx.fillRect(px + 118, cy, 100, 22);
  ctx.fillStyle = '#3a2a00';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('YELLOW', px + 124, cy + 15);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(String(scores.yellow ?? 0), px + 196, cy + 17);

  // Bottom message banner.
  if (message) {
    ctx.font = 'bold 13px system-ui, sans-serif';
    const mw = Math.min(720, 24 + ctx.measureText(message).width + 24);
    ctx.fillStyle = 'rgba(16,22,43,0.94)';
    ctx.fillRect(16, 606, mw, 30);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(16, 606, mw, 30);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(message, 28, 626);
  }

  // Bottom telemetry strip.
  if (totals) {
    ctx.fillStyle = 'rgba(16,22,43,0.94)';
    ctx.fillRect(0, CANVAS_H - 40, CANVAS_W, 40);
    ctx.fillStyle = '#cfe0f1';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(totals, 14, CANVAS_H - 15);
  }
}

/** Opaque end-score banner over the sheet. */
export function drawEndBanner(result) {
  if (!result) return;
  // Kept fully left of the house so the numbered scoring stones stay visible.
  const cx = 235;
  const cy = 320;
  const hw = 180;
  ctx.fillStyle = '#10162b';
  ctx.fillRect(cx - hw, cy - 70, hw * 2, 140);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - hw, cy - 70, hw * 2, 140);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`END ${result.end} COMPLETE`, cx, cy - 40);
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 26px system-ui, sans-serif';
  if (result.winner) {
    ctx.fillText(`${result.winner.toUpperCase()} +${result.points}`, cx, cy - 4);
    ctx.fillStyle = '#9fb3d1';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`TOTAL  RED ${result.scores.red} - ${result.scores.yellow} YELLOW`, cx, cy + 26);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`HAMMER TO ${result.hammer.toUpperCase()}`, cx, cy + 46);
    ctx.fillStyle = '#9fb3d1';
    ctx.fillText('SCORING STONES NUMBERED →', cx, cy + 62);
  } else {
    ctx.fillText('BLANK END', cx, cy - 4);
    ctx.fillStyle = '#9fb3d1';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`TOTAL  RED ${result.scores.red} - ${result.scores.yellow} YELLOW`, cx, cy + 26);
  }
  ctx.textAlign = 'left';
}

/** Title screen overlay with the how-to-play. */
export function drawTitleOverlay() {
  ctx.fillStyle = 'rgba(8,12,24,0.82)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const cx = CANVAS_W / 2;
  ctx.fillStyle = '#10162b';
  ctx.fillRect(cx - 300, 130, 600, 460);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 300, 130, 600, 460);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('LAST STONE', cx, 200);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('pebble-memory curling', cx, 232);
  ctx.fillStyle = '#cfe0f1';
  ctx.font = '15px system-ui, sans-serif';
  const lines = [
    'Aim across the sheet:  Up / Down  or move the mouse',
    'Set the weight:  Left / Right        Set the turn:  Z / X',
    'Deliver:  ENTER          Sweep while it runs:  hold SPACE or mouse',
    '',
    '16 ends · 8 stones per team per end · 256 stones · hammer advantage',
    'The sheet remembers: every stone wears a groove that later stones curl into.',
    'First five stones: Free Guard Zone - no taking out a guard.',
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, cx, 282 + i * 28));
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO START', cx, 530);
  ctx.textAlign = 'left';
}

/** Game-over overlay with the final score. */
export function drawGameOverOverlay(scores) {
  ctx.fillStyle = 'rgba(8,12,24,0.86)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const cx = CANVAS_W / 2;
  ctx.fillStyle = '#10162b';
  ctx.fillRect(cx - 280, 180, 560, 340);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 280, 180, 560, 340);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText('GAME OVER', cx, 250);
  const winner = scores.red > scores.yellow ? 'RED WINS' : scores.yellow > scores.red ? 'YELLOW WINS' : 'A DRAW';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(winner, cx, 310);
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${scores.red}  -  ${scores.yellow}`, cx, 380);
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('16 ends complete · 256 stones thrown', cx, 430);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS ENTER TO PLAY AGAIN', cx, 488);
  ctx.textAlign = 'left';
}

export { CANVAS_W, CANVAS_H };
