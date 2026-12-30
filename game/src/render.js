// Renderer: draws the sheet from above - ice, the pebble-memory wear tracks, the house
// rings, the stones, the brush and the scoreboard. One job: turn the world state into pixels.

import { HOUSE_Y, BUTTON_X, HOUSE_RADIUS, FOUR_FOOT_RADIUS, EIGHT_FOOT_RADIUS, BUTTON_RADIUS,
  NEAR_HOG_Y, FAR_HOG_Y, BACK_LINE_Y, WEAR_COLS, WEAR_ROWS } from './ice.js';
import { STONE_RADIUS } from './physics.js';

const CANVAS_W = 960;
const CANVAS_H = 720;
const MARGIN_X = 66;
const MARGIN_Y = 44;
const ICE_BAND_X = CANVAS_W - 2 * MARGIN_X;
const ICE_BAND_Y = CANVAS_H - 2 * MARGIN_Y;

function sx(x) { return MARGIN_X + ((x + 1) / 2) * ICE_BAND_X; }
function sy(y) { return MARGIN_Y + y * ICE_BAND_Y; }
function sr(r) { return r * (ICE_BAND_X / 2); }

let canvas;
let ctx;

export function createRenderer(c) {
  canvas = c;
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  ctx = canvas.getContext('2d', { alpha: false });
  return { draw };
}

const TEAM_COLOUR = { red: '#d62728', yellow: '#ffbe3b' };
const TEAM_DARK = { red: '#8f1517', yellow: '#c98a14' };
const TEAM_LIGHT = { red: '#ff6b6b', yellow: '#ffe08a' };

function draw() {
  drawIce();
  drawBoards();
  drawCentreLine();
  drawHogLines();
  drawTeeLines();
  drawHack();
  drawHouse(HOUSE_Y, 1);
  drawHouse(0.18, 0.28);
}

function drawIce() {
  // Rink surround.
  ctx.fillStyle = '#10162b';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Ice sheet gradient - cool blue-white, brighter toward the house.
  const g = ctx.createLinearGradient(0, MARGIN_Y, 0, CANVAS_H - MARGIN_Y);
  g.addColorStop(0, '#dfe9f5');
  g.addColorStop(0.5, '#cddcee');
  g.addColorStop(1, '#b9cce4');
  ctx.fillStyle = g;
  ctx.fillRect(MARGIN_X, MARGIN_Y, ICE_BAND_X, ICE_BAND_Y);

  // Pebble speckle: deterministic small dots scattered across the ice.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 900; i++) {
    const px = MARGIN_X + rnd() * ICE_BAND_X;
    const py = MARGIN_Y + rnd() * ICE_BAND_Y;
    ctx.fillRect(px, py, 2, 2);
  }
  // Soft shadow inside the boards.
  ctx.strokeStyle = 'rgba(40,60,90,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(MARGIN_X + 5, MARGIN_Y + 5, ICE_BAND_X - 10, ICE_BAND_Y - 10);
}

function drawBoards() {
  ctx.strokeStyle = '#b08968';
  ctx.lineWidth = 8;
  ctx.strokeRect(MARGIN_X - 4, MARGIN_Y - 4, ICE_BAND_X + 8, ICE_BAND_Y + 8);
  ctx.strokeStyle = '#7a5c43';
  ctx.lineWidth = 2;
  ctx.strokeRect(MARGIN_X - 8, MARGIN_Y - 8, ICE_BAND_X + 16, ICE_BAND_Y + 16);
}

function drawCentreLine() {
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(60,90,120,0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([9, 12]);
  ctx.moveTo(sx(0), sy(0));
  ctx.lineTo(sx(0), sy(1));
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawHogLines() {
  for (const y of [NEAR_HOG_Y, FAR_HOG_Y]) {
    ctx.fillStyle = '#c8352c';
    ctx.fillRect(sx(-1), sy(y) - 2, ICE_BAND_X, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(sx(-1), sy(y) - 2, ICE_BAND_X, 1);
  }
  ctx.fillStyle = '#2c4a7c';
  ctx.fillRect(sx(-1), sy(BACK_LINE_Y) - 2, ICE_BAND_X, 4);
}

function drawTeeLines() {
  for (const y of [HOUSE_Y, 0.18]) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(40,70,110,0.55)';
    ctx.lineWidth = 2;
    ctx.moveTo(sx(-0.55), sy(y));
    ctx.lineTo(sx(0.55), sy(y));
    ctx.stroke();
  }
}

function drawHack() {
  // Hack at the player's end (y = 0): a small block the stone pushes off.
  ctx.fillStyle = '#7a5c43';
  ctx.fillRect(sx(-0.05), sy(0) - 10, sr(0.1), 8);
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', sx(0), sy(0) + 22);
  ctx.textAlign = 'left';
}

function drawHouse(y, alpha) {
  const cy = sy(y);
  const cx = sx(0);
  // Standard curling house: blue 12-foot ring, white 8-foot, red 4-foot, white button.
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(52,104,190,0.55)';
  ctx.arc(cx, cy, sr(HOUSE_RADIUS), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.arc(cx, cy, sr(EIGHT_FOOT_RADIUS), 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.fillStyle = 'rgba(200,53,44,0.85)';
  ctx.arc(cx, cy, sr(FOUR_FOOT_RADIUS), 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.arc(cx, cy, sr(BUTTON_RADIUS), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,90,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Ring label on the 12-foot ring, kept outside the cluster so it never overlaps stones.
  if (alpha === 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('12 FT', cx, cy - sr(HOUSE_RADIUS) - 6);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

/** Draw the shared pebble-memory wear map as visible cool-warm streaks on the ice. */
export function drawWearMap(wearArray) {
  if (!wearArray) return;
  const stepX = ICE_BAND_X / (WEAR_COLS - 1);
  const stepY = ICE_BAND_Y / (WEAR_ROWS - 1);
  for (let cy = 0; cy < WEAR_ROWS; cy++) {
    for (let cx = 0; cx < WEAR_COLS; cx++) {
      const w = wearArray[cy * WEAR_COLS + cx];
      if (w < 0.015) continue;
      const px = MARGIN_X + cx * stepX;
      const py = MARGIN_Y + cy * stepY;
      const a = Math.min(0.85, w * 1.6);
      // Warm diamond-dust streak: orange-tinted highlight.
      ctx.fillStyle = `rgba(255,170,60,${a})`;
      ctx.fillRect(px - stepX * 0.45, py - stepY * 0.45, stepX * 0.9, stepY * 0.9);
    }
  }
}

/** Draw the current stone's own brush trail (the line it swept) as a bright streak. */
export function drawBrushTrail(track, team) {
  if (!track || track.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = team === 'yellow' ? 'rgba(255,190,60,0.85)' : 'rgba(255,90,90,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.moveTo(sx(track[0].x), sy(track[0].y));
  for (let i = 1; i < track.length; i++) ctx.lineTo(sx(track[i].x), sy(track[i].y));
  ctx.stroke();
  ctx.setLineDash([]);
}

/* ---- stones ---- */

export function drawStones(stones) {
  for (const s of stones) {
    if (!s.alive) continue;
    drawStone(s);
  }
}

function drawStone(s) {
  const cx = sx(s.x);
  const cy = sy(s.y);
  const r = sr(s.radius);
  // Shadow.
  ctx.beginPath();
  ctx.fillStyle = 'rgba(20,30,50,0.35)';
  ctx.ellipse(cx + 3, cy + 4, r * 1.05, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stone body.
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.15, cx, cy, r);
  g.addColorStop(0, TEAM_LIGHT[s.team] || '#eee');
  g.addColorStop(0.6, TEAM_COLOUR[s.team] || '#aaa');
  g.addColorStop(1, TEAM_DARK[s.team] || '#555');
  ctx.beginPath();
  ctx.fillStyle = g;
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAM_DARK[s.team] || '#555';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Running band (white ring) and handle cap.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Handle (turn) indicator: coloured dot offset toward the curl direction.
  ctx.beginPath();
  ctx.fillStyle = s.handle > 0 ? '#2f6fd6' : '#d63a2f';
  ctx.arc(cx + (s.handle > 0 ? r * 0.34 : -r * 0.34), cy, r * 0.17, 0, Math.PI * 2);
  ctx.fill();
}

/** Aiming ghost line and weight bar while the player aims. */
export function drawAim(fromX, fromY, toX, toY, weight, showMeter) {
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(40,60,90,0.6)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 9]);
  ctx.moveTo(sx(fromX), sy(fromY));
  ctx.lineTo(sx(toX), sy(toY));
  ctx.stroke();
  ctx.setLineDash([]);
  // Weight meter near the release point (only while aiming).
  if (weight != null && showMeter) {
    const bx = sx(fromX) + 26;
    const by = sy(fromY) - 56;
    ctx.fillStyle = 'rgba(16,22,43,0.85)';
    ctx.fillRect(bx, by, 16, 80);
    ctx.fillStyle = weight > 0.32 ? '#ff7a5c' : weight > 0.22 ? '#ffd166' : '#7bd88f';
    const h = Math.min(76, Math.max(4, (weight - 0.09) / 0.33 * 76));
    ctx.fillRect(bx + 2, by + 78 - h, 12, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, 16, 80);
    ctx.fillStyle = '#e8eef7';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('WEIGHT', bx - 4, by + 94);
  }
}

/** Sweeping brush: a broom mark at the point being swept, with motion arcs when active. */
export function drawBrush(x, y, active) {
  const cx = sx(x);
  const cy = sy(y);
  const r = sr(STONE_RADIUS) * 1.25;
  ctx.beginPath();
  ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,209,102,0.5)';
  ctx.lineWidth = active ? 4 : 2;
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = active ? 'rgba(255,209,102,0.9)' : 'rgba(255,209,102,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.arc(cx, cy, r * 1.75, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (active) {
    // Sweep motion arcs.
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(255,209,102,${0.75 - i * 0.2})`;
      ctx.lineWidth = 2;
      ctx.arc(cx, cy, r * (2.2 + i * 0.5), -0.9, 0.9);
      ctx.stroke();
    }
    // Bristle mark.
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    ctx.fillRect(cx - 10, cy - 3, 20, 6);
  }
}

/** Scoreboard panel: title, end, hammer, score and the rink's counts. */
export function drawHud(end, hammer, scores, message, totals) {
  // Top bar across the sheet: title + telemetry chips.
  ctx.fillStyle = 'rgba(16,22,43,0.88)';
  ctx.fillRect(0, 0, CANVAS_W, MARGIN_Y - 2);
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('LAST STONE', 16, 28);
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('pebble-memory curling · 16 ends · 8 stones per end · 128 stones', 148, 27);

  // Scoreboard panel top-right.
  const pw = 232;
  const px = CANVAS_W - pw - 10;
  const py = 8;
  ctx.fillStyle = 'rgba(16,22,43,0.92)';
  ctx.fillRect(px, py, pw, 86);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, 86);

  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`END ${end} / 16`, px + 12, py + 24);
  const hcol = hammer === 'red' ? TEAM_COLOUR.red : TEAM_COLOUR.yellow;
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('HAMMER', px + 116, py + 24);
  ctx.fillStyle = hcol;
  ctx.beginPath();
  ctx.arc(px + 184, py + 20, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(hammer.toUpperCase(), px + 196, py + 24);

  // Score chips.
  const scoreRowY = py + 42;
  ctx.fillStyle = TEAM_COLOUR.red;
  ctx.fillRect(px + 12, scoreRowY, 82, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('RED', px + 20, scoreRowY + 14);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(String(scores.red ?? 0), px + 58, scoreRowY + 27);

  ctx.fillStyle = TEAM_COLOUR.yellow;
  ctx.fillRect(px + 112, scoreRowY, 82, 34);
  ctx.fillStyle = '#3a2a00';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('YELLOW', px + 120, scoreRowY + 14);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(String(scores.yellow ?? 0), px + 170, scoreRowY + 27);

  // Bottom telemetry strip.
  if (totals) {
    ctx.fillStyle = 'rgba(16,22,43,0.86)';
    ctx.fillRect(0, CANVAS_H - 26, CANVAS_W, 26);
    ctx.fillStyle = '#9fb3d1';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(totals, 14, CANVAS_H - 9);
  }

  // Message banner at bottom-left above the strip.
  if (message) {
    const mw = Math.min(560, 12 + ctx.measureText(message).width + 24);
    ctx.fillStyle = 'rgba(16,22,43,0.86)';
    ctx.fillRect(12, CANVAS_H - 58, mw, 26);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, CANVAS_H - 58, mw, 26);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(message, 24, CANVAS_H - 40);
  }
}

export { CANVAS_W, CANVAS_H, sx, sy, sr };
