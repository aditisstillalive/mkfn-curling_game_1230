// Input: the player aims the delivery (left/right across the sheet, down the sheet for
// weight), sets the handle (turn) and sweeps while the stone runs. Keyboard and mouse both
// work; the brush follows the mouse so sweeping is a visible, physical action.

const KEY_LEFT = 'ArrowLeft';
const KEY_RIGHT = 'ArrowRight';
const KEY_UP = 'ArrowUp';
const KEY_DOWN = 'ArrowDown';
const KEY_TURN_LEFT = 'KeyZ';
const KEY_TURN_RIGHT = 'KeyX';
const KEY_SWEEP = 'Space';
const KEY_CONFIRM = 'Enter';

const AIM_STEP = 0.006;      // aim nudge per frame
const POWER_STEP = 0.012;    // weight nudge per frame
const MIN_SPEED = 0.09;
const MAX_SPEED = 0.42;

export function createInput(element) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  let aimX = 0;      // across-sheet aim offset (-1 .. 1), 0 = centre line
  let aimY = 0.5;    // down-sheet aim target (0 .. 1)
  let handle = 1;    // -1 or +1 turn
  let speed = 0.20;  // delivery weight
  let sweeping = false;

  element.addEventListener('keydown', (e) => { if (!e.repeat) keys.add(e.code); });
  element.addEventListener('keyup', (e) => { keys.delete(e.code); });
  element.addEventListener('mousemove', (e) => {
    const rect = element.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = (e.clientY - rect.top) / rect.height;
  });
  element.addEventListener('mousedown', () => { mouse.down = true; });
  element.addEventListener('mouseup', () => { mouse.down = false; });
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; sweeping = false; });

  function readAim() {
    if (keys.has(KEY_LEFT)) aimX = Math.max(-1, aimX - AIM_STEP);
    if (keys.has(KEY_RIGHT)) aimX = Math.min(1, aimX + AIM_STEP);
    if (keys.has(KEY_UP)) speed = Math.min(MAX_SPEED, speed + POWER_STEP);
    if (keys.has(KEY_DOWN)) speed = Math.max(MIN_SPEED, speed - POWER_STEP);
    if (keys.has(KEY_TURN_LEFT)) handle = -1;
    if (keys.has(KEY_TURN_RIGHT)) handle = 1;
    sweeping = keys.has(KEY_SWEEP) || mouse.down;
    // Mouse aim: horizontal position nudges across-sheet aim.
    aimX += (mouse.x - 0.5) * 0.02;
    aimX = Math.max(-1, Math.min(1, aimX));
  }

  function takeActions() {
    let flags = 0;
    readAim();
    if (keys.has(KEY_CONFIRM)) flags |= 1;   // ACTION_DELIVER
    if (sweeping) flags |= 2;                 // ACTION_SWEEP
    return flags;
  }

  return {
    takeActions,
    get state() { return { aimX, aimY, handle, speed, sweeping }; },
    set aim(v) { aimX = v; },
    get aimX() { return aimX; },
    get aimY() { return aimY; },
    get handle() { return handle; },
    get speed() { return speed; },
    get isSweeping() { return sweeping; },
    get mouseX() { return mouse.x; },
    get mouseY() { return mouse.y; },
  };
}

export { KEY_CONFIRM };
