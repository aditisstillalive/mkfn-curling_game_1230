// The sheet: pixel-space geometry of the curling ice (button, house, hog and tee lines,
// back line, hack) and the pebble memory - a wear grid the player's own stones leave
// behind. Every stone that travels compresses the pebble a little; later stones curl into
// the worn tracks, so the sheet remembers every shot. That is the game's one visible,
// physical twist: the ice changes under your feet.
//
// All coordinates are canvas pixels. The sheet runs horizontally: the player's hack is at
// the left (HACK_X), the active house is at the right (HOUSE_X), and the across-sheet axis
// is y (CENTRE_Y at the middle). The right-hand column of the canvas is reserved for the
// broadcast panels (house cam, end-by-end scoreboard, stone rack).

export const CANVAS_W = 960;
export const CANVAS_H = 720;

// Playable sheet rectangle (between the boards). Right column starts at PANEL_X.
export const SHEET = { x0: 16, y0: 56, x1: 742, y1: 600 };
export const SHEET_W = SHEET.x1 - SHEET.x0;   // 726
export const SHEET_H = SHEET.y1 - SHEET.y0;   // 544
export const CENTRE_Y = (SHEET.y0 + SHEET.y1) / 2; // 328
export const PANEL_X = 750;                   // right broadcast column x

export const HACK_X = SHEET.x0;                      // 16
export const NEAR_HOG_X = SHEET.x0 + 0.10 * SHEET_W; // 89
export const FAR_HOG_X = SHEET.x0 + 0.50 * SHEET_W;  // 379 (Free Guard Zone is >100px before the house)
export const HOUSE_X = SHEET.x0 + 0.80 * SHEET_W;    // 597
export const HOUSE_Y = CENTRE_Y;                     // 328
export const HOUSE_RADIUS = 82;                      // 12-foot ring
// Back line is tangent to the back of the house (outer edge of the 12-foot ring).
export const BACK_LINE_X = HOUSE_X + HOUSE_RADIUS;   // 679
export const EIGHT_FOOT_RADIUS = 55;
export const FOUR_FOOT_RADIUS = 30;
export const BUTTON_RADIUS = 10;
export const STONE_RADIUS = 19;

// Aim range across the sheet: aimX in [-1, 1] maps to +/- AIM_HALF px from the centre line.
export const AIM_HALF = 200;

// Pebble-memory wear grid over the sheet, in pixel space. Long axis = columns, cross = rows.
export const WEAR_COLS = 46;
export const WEAR_ROWS = 34;
const wear = new Float32Array(WEAR_COLS * WEAR_ROWS);

/** Record wear where a stone has passed at (px, py) with a radial kernel (several cells wide). */
export function addWear(px, py, radius, strength) {
  const cx = ((px - SHEET.x0) / SHEET_W) * (WEAR_COLS - 1);
  const cy = ((py - SHEET.y0) / SHEET_H) * (WEAR_ROWS - 1);
  const rCells = Math.max(2, Math.ceil((radius / SHEET_W) * WEAR_COLS * 1.5));
  const s = strength * 0.10;
  const x0 = Math.round(cx); const y0 = Math.round(cy);
  for (let dy = -rCells; dy <= rCells; dy++) {
    const oy = y0 + dy;
    if (oy < 0 || oy >= WEAR_ROWS) continue;
    for (let dx = -rCells; dx <= rCells; dx++) {
      const ox = x0 + dx;
      if (ox < 0 || ox >= WEAR_COLS) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= rCells) {
        const fall = 1 - (d / rCells) * (d / rCells);
        const i = oy * WEAR_COLS + ox;
        wear[i] = Math.min(1, wear[i] + s * fall);
      }
    }
  }
}

/** Wear at a pixel point, 0 (fresh ice) to 1 (heavily worn track), bilinear. */
export function wearAt(px, py) {
  const cx = ((px - SHEET.x0) / SHEET_W) * (WEAR_COLS - 1);
  const cy = ((py - SHEET.y0) / SHEET_H) * (WEAR_ROWS - 1);
  const x0 = Math.floor(cx); const y0 = Math.floor(cy);
  if (x0 < 0 || x0 >= WEAR_COLS - 1 || y0 < 0 || y0 >= WEAR_ROWS - 1) return 0;
  const fx = cx - x0; const fy = cy - y0;
  const i00 = y0 * WEAR_COLS + x0;
  const i10 = y0 * WEAR_COLS + x0 + 1;
  const i01 = (y0 + 1) * WEAR_COLS + x0;
  const i11 = (y0 + 1) * WEAR_COLS + x0 + 1;
  return (
    wear[i00] * (1 - fx) * (1 - fy) +
    wear[i10] * fx * (1 - fy) +
    wear[i01] * (1 - fx) * fy +
    wear[i11] * fx * fy
  );
}

/** Clear the pebble memory (fresh ice for a new end or match). */
export function clearWear() {
  wear.fill(0);
}

export { wear };
