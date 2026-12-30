// Input: the player aims the delivery (left/right across the sheet, up/down for weight),
// sets the handle (turn) and sweeps while the stone runs. Keyboard listeners sit on the
// window so the game works without focusing the canvas; the mouse only nudges the aim
// when it actually moves (no drift when idle), and holding it sweeps.

import { MIN_SPEED, MAX_SHOT_SPEED } from './physics.js';

const KEY_LEFT = 'ArrowLeft';
const KEY_RIGHT = 'ArrowRight';
const KEY_UP = 'ArrowUp';
const KEY_DOWN = 'ArrowDown';
const KEY_TURN_LEFT = 'KeyZ';
const KEY_TURN_RIGHT = 'KeyX';
const KEY_SWEEP = 'Space';
const KEY_CONFIRM = 'Enter';

const AIM_STEP = 0.012;       // aim nudge per frame
const POWER_STEP = 6;         // weight nudge per frame (px/s)
const MOUSE_AIM_GAIN = 0.9;

export function createInput(element) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, down: false };
  let pointerDelta = 0;       // real pointer movement seen since last read
  let aimX = 0;               // across-sheet aim offset (-1 .. 1), 0 = centre line
  let speed = 480;            // delivery weight, px/s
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
    if (keys.has(KEY_LEFT)) aimX = Math.max(-1, aimX - AIM_STEP);
    if (keys.has(KEY_RIGHT)) aimX = Math.min(1, aimX + AIM_STEP);
    if (keys.has(KEY_UP)) speed = Math.min(MAX_SHOT_SPEED, speed + POWER_STEP);
    if (keys.has(KEY_DOWN)) speed = Math.max(MIN_SPEED, speed - POWER_STEP);
    if (keys.has(KEY_TURN_LEFT)) handle = -1;
    if (keys.has(KEY_TURN_RIGHT)) handle = 1;
    // Mouse aim nudges only while the pointer is genuinely moving.
    if (pointerDelta > 0.002) {
      const dx = mouse.x - 0.5;
      aimX = Math.max(-1, Math.min(1, aimX + dx * MOUSE_AIM_GAIN * Math.min(0.2, pointerDelta * 8)));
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
