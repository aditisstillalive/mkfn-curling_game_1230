// Input: the player aims across the sheet (which is vertical on screen: Up/Down or mouse
// up/down), sets the weight (Left/Right), sets the handle (turn) with Z/X, delivers with
// Enter and sweeps while the stone runs (Space or mouse hold). Keyboard listeners sit on
// the window so the game works without focusing the canvas; the mouse only nudges the aim
// when it actually moves (no drift when idle).

import { CANVAS_H, CENTRE_Y, AIM_HALF } from './ice.js';
import { MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';

const KEY_AIM_UP = 'ArrowUp';
const KEY_AIM_DOWN = 'ArrowDown';
const KEY_HEAVY = 'ArrowRight';
const KEY_LIGHT = 'ArrowLeft';
const KEY_TURN_LEFT = 'KeyZ';
const KEY_TURN_RIGHT = 'KeyX';
const KEY_SWEEP = 'Space';
const KEY_CONFIRM = 'Enter';

const AIM_STEP = 0.012;     // aim nudge per frame (fraction of AIM_HALF)
const POWER_STEP = 3;       // weight nudge per frame (px/s)
const MOUSE_AIM_GAIN = 0.9;

export function createInput(element) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, down: false };
  let pointerDelta = 0;       // real pointer movement seen since last read
  let aimX = 0;               // across-sheet aim offset (-1 .. 1), 0 = centre line
  let speed = 370;            // delivery weight, px/s
  let handle = 1;             // -1 or +1 turn
  let sweeping = false;
  let deliverQueued = false;  // a discrete Enter press, latched so a quick tap is never missed

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === KEY_CONFIRM && !e.repeat) deliverQueued = true;
    if (e.code === KEY_SWEEP || e.code === KEY_CONFIRM) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  element.addEventListener('mousemove', (e) => {
    const rect = element.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    pointerDelta += Math.abs(nx - mouse.x) + Math.abs(ny - mouse.y);
    mouse.x = nx;
    mouse.y = ny;
  });
  element.addEventListener('mousedown', () => { mouse.down = true; });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; sweeping = false; });

  function readAim() {
    // Up/Down aim across the sheet (the across-sheet axis is vertical on screen).
    if (keys.has(KEY_AIM_UP)) aimX = Math.max(-1, aimX - AIM_STEP);
    if (keys.has(KEY_AIM_DOWN)) aimX = Math.min(1, aimX + AIM_STEP);
    // Left/Right set the weight.
    if (keys.has(KEY_HEAVY)) speed = Math.min(MAX_SHOT_SPEED, speed + POWER_STEP);
    if (keys.has(KEY_LIGHT)) speed = Math.max(MIN_SPEED, speed - POWER_STEP);
    if (keys.has(KEY_TURN_LEFT)) handle = -1;
    if (keys.has(KEY_TURN_RIGHT)) handle = 1;
    // Mouse up/down aims across the sheet, only while the pointer is genuinely moving.
    if (pointerDelta > 0.002) {
      const targetY = mouse.y * CANVAS_H;
      const targetAim = Math.max(-1, Math.min(1, (targetY - CENTRE_Y) / AIM_HALF));
      aimX += (targetAim - aimX) * MOUSE_AIM_GAIN * Math.min(0.5, pointerDelta * 8);
      aimX = Math.max(-1, Math.min(1, aimX));
    }
    pointerDelta = 0;
    sweeping = keys.has(KEY_SWEEP) || mouse.down;
  }

  function takeActions() {
    let flags = 0;
    readAim();
    if (deliverQueued) { flags |= 1; deliverQueued = false; }   // ACTION_DELIVER
    if (sweeping) flags |= 2;                                   // ACTION_SWEEP
    return flags;
  }

  return {
    takeActions,
    get aimX() { return aimX; },
    set aimX(v) { aimX = v; },
    get handle() { return handle; },
    set handle(v) { handle = v; },
    get speed() { return speed; },
    set speed(v) { speed = v; },
    get isSweeping() { return sweeping; },
    get mouseX() { return mouse.x; },
    get mouseY() { return mouse.y; },
  };
}

export { KEY_CONFIRM };
