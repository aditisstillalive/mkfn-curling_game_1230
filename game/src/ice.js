// The sheet: geometry of the curling ice (button, house, hog and tee lines, centre line)
// and the pebble memory - a wear map the player's own stones leave behind. Every stone that
// travels compresses the pebble a little; later stones curl into the worn tracks, so the
// sheet remembers every shot and the player's earlier deliveries shape later ones. That is
// the game's one visible, physical twist: the ice changes under your feet.
// Coordinates: x across the sheet (-1 .. 1), y down the sheet (0 = player's hack end, 1 = far end).

const SHEET_LEFT = -1;
const SHEET_RIGHT = 1;
const SHEET_TOP = 0;      // far end
const SHEET_BOTTOM = 1;   // player's hack end

// House (scoring target) at the far end, centred on the centre line.
const HOUSE_Y = 0.82;           // centre of the far house (down the sheet)
const BUTTON_X = 0;             // button sits on the centre line
const HOUSE_RADIUS = 0.14;      // outer 12-foot ring
const FOUR_FOOT_RADIUS = 0.055;
const EIGHT_FOOT_RADIUS = 0.095;
const BUTTON_RADIUS = 0.018;

// Lines.
const NEAR_HOG_Y = 0.07;        // release must pass this
const FAR_HOG_Y = 0.93;         // stones short of the far hog line are out
const BACK_LINE_Y = 0.975;      // stones past the back line are out

// Pebble-memory wear grid, over the playable band between the two hog lines.
const WEAR_COLS = 40;
const WEAR_ROWS = 56;
const WEAR_LEFT = SHEET_LEFT;
const WEAR_RIGHT = SHEET_RIGHT;
const WEAR_TOP = NEAR_HOG_Y;
const WEAR_BOTTOM = FAR_HOG_Y;

const wear = new Float32Array(WEAR_COLS * WEAR_ROWS);
let wearDirty = true;

/** Record a little wear where a stone has passed (x, y), with the given radius and strength. */
function addWear(x, y, radius, strength) {
  const cx = Math.floor(((x - WEAR_LEFT) / (WEAR_RIGHT - WEAR_LEFT)) * (WEAR_COLS - 1));
  const cy = Math.floor(((y - WEAR_TOP) / (WEAR_BOTTOM - WEAR_TOP)) * (WEAR_ROWS - 1));
  if (cx < 0 || cx >= WEAR_COLS || cy < 0 || cy >= WEAR_ROWS) return;
  const rCells = Math.max(1, Math.round((radius / (WEAR_RIGHT - WEAR_LEFT)) * WEAR_COLS));
  const s = strength * 0.05;
  for (let dy = -rCells; dy <= rCells; dy++) {
    const oy = cy + dy;
    if (oy < 0 || oy >= WEAR_ROWS) continue;
    for (let dx = -rCells; dx <= rCells; dx++) {
      const ox = cx + dx;
      if (ox < 0 || ox >= WEAR_COLS) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= rCells) {
        const i = oy * WEAR_COLS + ox;
        wear[i] = Math.min(1, wear[i] + s * (1 - d / rCells));
      }
    }
  }
  wearDirty = true;
}

/** Wear at a point, 0 (fresh ice) to 1 (heavily worn track), bilinear-ish via nearest cell. */
function wearAt(x, y) {
  const cx = ((x - WEAR_LEFT) / (WEAR_RIGHT - WEAR_LEFT)) * (WEAR_COLS - 1);
  const cy = ((y - WEAR_TOP) / (WEAR_BOTTOM - WEAR_TOP)) * (WEAR_ROWS - 1);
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

export { SHEET_LEFT, SHEET_RIGHT, SHEET_TOP, SHEET_BOTTOM, HOUSE_Y, BUTTON_X,
  HOUSE_RADIUS, FOUR_FOOT_RADIUS, EIGHT_FOOT_RADIUS, BUTTON_RADIUS,
  NEAR_HOG_Y, FAR_HOG_Y, BACK_LINE_Y,
  WEAR_COLS, WEAR_ROWS, WEAR_LEFT, WEAR_RIGHT, WEAR_TOP, WEAR_BOTTOM,
  wear, addWear, wearAt };
