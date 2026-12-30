// Renderer: draws the sheet from above in pixel space - the ice, the pebble-memory wear
// ribbons, the house rings, the stones, the brush and the scoreboard. One job: turn the
// world state into pixels.

import { CANVAS_W, CANVAS_H, SHEET, SHEET_W, SHEET_H, CENTRE_Y, HACK_X, NEAR_HOG_X,
  FAR_HOG_X, BACK_LINE_X, HOUSE_X, HOUSE_Y, HOUSE_RADIUS, EIGHT_FOOT_RADIUS,
  FOUR_FOOT_RADIUS, BUTTON_RADIUS, STONE_RADIUS, WEAR_COLS, WEAR_ROWS } from './ice.js';

let canvas;
let ctx;

// Offscreen low-res canvas for the smooth pebble-memory overlay.
let wearCanvas = null;
let wearCtx = null;
let wearImage = null;
let wearSeed = 1234567;

function rnd() { wearSeed = (Math.imul(wearSeed, 1103515245) + 12345) & 0x7fffffff; return wearSeed / 0x7fffffff; }

export function createRenderer(c) {
  canvas = c;
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  ctx = canvas.getContext('2d', { alpha: false });
  // Pre-build the ice speckle positions so the sheet looks the same every frame.
  wearCanvas = document.createElement('canvas');
  wearCanvas.width = WEAR_COLS;
  wearCanvas.height = WEAR_ROWS;
  wearCtx = wearCanvas.getContext('2d');
  wearImage = wearCtx.createImageData(WEAR_COLS, WEAR_ROWS);
  return { draw };
}

const TEAM_COLOUR = { red: '#d62728', yellow: '#ffbe3b' };
const TEAM_DARK = { red: '#8f1517', yellow: '#c98a14' };
const TEAM_LIGHT = { red: '#ff6b6b', yellow: '#ffe08a' };

function draw() {
  drawBackdrop();
  drawIce();
  drawLines();
  drawHouse();
}

function drawBackdrop() {
  ctx.fillStyle = '#10162b';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawIce() {
  // Ice sheet: cool blue-white gradient, brighter toward the house end.
  const g = ctx.createLinearGradient(SHEET.x0, SHEET.y0, SHEET.x1, SHEET.y1);
  g.addColorStop(0, '#e4edf8');
  g.addColorStop(0.55, '#cfe0f1');
  g.addColorStop(1, '#b9cfe8');
  ctx.fillStyle = g;
  ctx.fillRect(SHEET.x0, SHEET.y0, SHEET_W, SHEET_H);

  // Pebble speckle (deterministic).
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  let s = 987654321;
  const r2 = () => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < 1100; i++) {
    ctx.fillRect(SHEET.x0 + r2() * SHEET_W, SHEET.y0 + r2() * SHEET_H, 2, 2);
  }
  // Soft inner shadow.
  ctx.strokeStyle = 'rgba(40,60,90,0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(SHEET.x0 + 5, SHEET.y0 + 5, SHEET_W - 10, SHEET_H - 10);
}

function drawLines() {
  // Centre line (across the sheet at y = CENTRE_Y).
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

  // Tee line through the house button.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(40,70,110,0.55)';
  ctx.lineWidth = 2;
  ctx.moveTo(HOUSE_X, HOUSE_Y - 150);
  ctx.lineTo(HOUSE_X, HOUSE_Y + 150);
  ctx.stroke();

  // Hack at the player's end.
  ctx.fillStyle = '#7a5c43';
  ctx.fillRect(HACK_X - 6, HOUSE_Y - 26, 10, 52);
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HACK', HACK_X + 8, HOUSE_Y + 44);
}

function drawHouse() {
  const cx = HOUSE_X;
  const cy = HOUSE_Y;
  // 12-foot ring (blue).
  ctx.beginPath();
  ctx.fillStyle = 'rgba(52,104,190,0.55)';
  ctx.arc(cx, cy, HOUSE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 8-foot ring (white).
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.arc(cx, cy, EIGHT_FOOT_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  // 4-foot ring (red).
  ctx.beginPath();
  ctx.fillStyle = 'rgba(200,53,44,0.85)';
  ctx.arc(cx, cy, FOUR_FOOT_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  // Button (white).
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.arc(cx, cy, BUTTON_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,90,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Ring label.
  ctx.fillStyle = 'rgba(30,50,80,0.8)';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('12 FT', cx, cy - HOUSE_RADIUS - 6);
  ctx.textAlign = 'left';
}

/** Smooth pebble-memory wear: low-res image drawn scaled up with smoothing -> soft ribbons. */
export function drawWearMap(wearArray) {
  if (!wearArray || !wearCtx) return;
  const data = wearImage.data;
  for (let i = 0; i < wearArray.length; i++) {
    const w = Math.min(1, wearArray[i] * 1.5);
    data[i * 4] = 255;
    data[i * 4 + 1] = 165;
    data[i * 4 + 2] = 60;
    data[i * 4 + 3] = Math.round(w * 150);
  }
  wearCtx.putImageData(wearImage, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.9;
  ctx.drawImage(wearCanvas, SHEET.x0, SHEET.y0, SHEET_W, SHEET_H);
  ctx.restore();
}

/** Draw a stone's own brush trail (bright dashed streak behind it). */
export function drawBrushTrail(track, team) {
  if (!track || track.length < 2) return;
  ctx.beginPath();
  ctx.strokeStyle = team === 'yellow' ? 'rgba(255,190,60,0.9)' : 'rgba(255,90,90,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.moveTo(track[0].x, track[0].y);
  for (let i = 1; i < track.length; i++) ctx.lineTo(track[i].x, track[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
}

/* ---- stones ---- */

export function drawStones(stones) {
  for (const s of stones) {
    if (s.alive) drawStone(s);
  }
}

function drawStone(s) {
  const r = s.radius || STONE_RADIUS;
  // Shadow.
  ctx.beginPath();
  ctx.fillStyle = 'rgba(20,30,50,0.35)';
  ctx.ellipse(s.px + 3, s.py + 4, r * 1.05, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  const g = ctx.createRadialGradient(s.px - r * 0.35, s.py - r * 0.35, r * 0.15, s.px, s.py, r);
  g.addColorStop(0, TEAM_LIGHT[s.team] || '#eee');
  g.addColorStop(0.6, TEAM_COLOUR[s.team] || '#aaa');
  g.addColorStop(1, TEAM_DARK[s.team] || '#555');
  ctx.beginPath();
  ctx.fillStyle = g;
  ctx.arc(s.px, s.py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = TEAM_DARK[s.team] || '#555';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Running band + handle cap.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.arc(s.px, s.py, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.arc(s.px, s.py, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Turn indicator: coloured dot offset toward the curl direction.
  ctx.beginPath();
  ctx.fillStyle = s.handle > 0 ? '#2f6fd6' : '#d63a2f';
  ctx.arc(s.px, s.py + (s.handle > 0 ? r * 0.38 : -r * 0.38), r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

/** Aim guide: straight aim line, a curl-preview arc bending with the handle, and a weight bar. */
export function drawAim(fromX, fromY, weight, handle, showMeter) {
  const ex = HOUSE_X;
  const ey = fromY;
  // Straight aim line.
  ctx.beginPath();
  ctx.strokeStyle = 'rgba(40,60,90,0.55)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 9]);
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);
  // Curl preview: the stone bends toward the handle side as it slows near the house.
  const curlPx = 34 * handle;
  ctx.beginPath();
  ctx.strokeStyle = handle > 0 ? 'rgba(47,111,214,0.85)' : 'rgba(214,58,47,0.85)';
  ctx.lineWidth = 2.5;
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo(HOUSE_X - 150, fromY, HOUSE_X, fromY + curlPx);
  ctx.stroke();
  // Weight meter, placed inside the sheet below the release point so it cannot clip the top bar.
  if (showMeter && weight != null) {
    const bx = fromX + 6;
    const by = fromY + 42;
    ctx.fillStyle = 'rgba(16,22,43,0.85)';
    ctx.fillRect(bx, by, 16, 74);
    const frac = Math.max(0, Math.min(1, (weight - 360) / 260));
    ctx.fillStyle = frac > 0.72 ? '#ff7a5c' : frac > 0.45 ? '#ffd166' : '#7bd88f';
    const h = Math.max(4, frac * 70);
    ctx.fillRect(bx + 2, by + 72 - h, 12, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, 16, 74);
    ctx.fillStyle = '#1c2a44';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillText('WEIGHT', bx, by + 88);
    ctx.fillStyle = 'rgba(40,60,90,0.7)';
    ctx.fillText(weight > 520 ? 'TAKE-OUT' : weight > 440 ? 'DRAW' : 'GUARD', bx, by - 4);
  }
}

/** Sweeping brush: drawn ahead of the stone with motion arcs when active. */
export function drawBrush(x, y, active) {
  const r = STONE_RADIUS * 1.25;
  ctx.beginPath();
  ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,209,102,0.5)';
  ctx.lineWidth = active ? 4 : 2;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = active ? 'rgba(255,209,102,0.95)' : 'rgba(255,209,102,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.arc(x, y, r * 1.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (active) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(255,209,102,${0.8 - i * 0.22})`;
      ctx.lineWidth = 2;
      ctx.arc(x, y, r * (2.1 + i * 0.5), -0.9, 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,209,102,0.95)';
    ctx.fillRect(x - 10, y - 3, 20, 6);
  }
}

/** Top bar + scoreboard + bottom telemetry and message banner. */
export function drawHud(end, hammer, scores, message, totals, phaseLabel) {
  // Top bar.
  ctx.fillStyle = 'rgba(16,22,43,0.92)';
  ctx.fillRect(0, 0, CANVAS_W, 50);
  ctx.fillStyle = '#f4e6d4';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('LAST STONE', 14, 22);
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('pebble-memory curling · 16 ends · 8 stones/team/end · 256 stones', 150, 20);
  if (phaseLabel) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(phaseLabel, 150, 38);
  }

  // Scoreboard panel top-right.
  const pw = 318;
  const px = CANVAS_W - pw - 10;
  const py = 3;
  ctx.fillStyle = 'rgba(22,30,54,0.96)';
  ctx.fillRect(px, py, pw, 46);
  ctx.strokeStyle = '#3d4a6b';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, 46);

  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(`END ${end} / 16`, px + 10, py + 16);
  const hcol = hammer === 'red' ? TEAM_COLOUR.red : TEAM_COLOUR.yellow;
  ctx.fillStyle = '#9fb3d1';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('HAMMER', px + 86, py + 16);
  ctx.fillStyle = hcol;
  ctx.beginPath();
  ctx.arc(px + 140, py + 12, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(hammer.toUpperCase(), px + 150, py + 16);

  // Score chips (below the end/hammer line) - sized so YELLOW fits comfortably.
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
    const mw = Math.min(780, 24 + ctx.measureText(message).width + 24);
    ctx.fillStyle = 'rgba(16,22,43,0.9)';
    ctx.fillRect(24, 610, mw, 30);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 610, mw, 30);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(message, 36, 630);
  }

  // Bottom telemetry strip.
  if (totals) {
    ctx.fillStyle = 'rgba(16,22,43,0.9)';
    ctx.fillRect(0, CANVAS_H - 40, CANVAS_W, 40);
    ctx.fillStyle = '#cfe0f1';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(totals, 14, CANVAS_H - 15);
  }
}

/** Big end-score banner drawn over the sheet when an end is complete. */
export function drawEndBanner(result) {
  if (!result) return;
  const cx = 350;
  const cy = 300;
  ctx.fillStyle = 'rgba(16,22,43,0.88)';
  ctx.fillRect(cx - 240, cy - 62, 480, 124);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 240, cy - 62, 480, 124);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`END ${result.end} COMPLETE`, cx, cy - 34);
  ctx.fillStyle = '#e8eef7';
  ctx.font = 'bold 30px system-ui, sans-serif';
  if (result.winner) {
    ctx.fillText(`${result.winner.toUpperCase()} +${result.points}`, cx, cy + 4);
    ctx.fillStyle = '#9fb3d1';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`TOTAL  RED ${result.scores.red} - ${result.scores.yellow} YELLOW`, cx, cy + 34);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`HAMMER TO ${result.hammer.toUpperCase()}`, cx, cy + 54);
  } else {
    ctx.fillText('BLANK END', cx, cy + 4);
    ctx.fillStyle = '#9fb3d1';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`TOTAL  RED ${result.scores.red} - ${result.scores.yellow} YELLOW`, cx, cy + 34);
  }
  ctx.textAlign = 'left';
}

export { CANVAS_W, CANVAS_H };
