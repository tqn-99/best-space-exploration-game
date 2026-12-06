// Starfall Survey — keyboard and mouse input (written from scratch).
//
// Owns the live key set and turns it into a frame input the physics step
// understands. Keys are edge-triggered where they should be (Space fires one
// scan, Enter starts the game, R restarts), and held where they should be
// (thrust, F, Shift). A click on the canvas sets a navigation target.

/**
 * Create the input state for a canvas. Returns an object with:
 *  - keys: the live Set of pressed key codes (for debugging / staging)
 *  - frame(): the input for one physics step
 *  - consume(): clear the edge-triggered flags after the step read them
 *  - click: { x, y } set by a mouse click, cleared by consume()
 *  - enterPressed, escapePressed, restartPressed, mutePressed: edge flags
 */
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    click: null,
    enterPressed: false,
    escapePressed: false,
    restartPressed: false,
    mutePressed: false,
    scanPressed: false,
    zoomInPressed: false,
    zoomOutPressed: false,
    zoomResetPressed: false,
    wheelDelta: 0,
  };

  const isThrustKey = (code) =>
    code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
    || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight';

  function onKeyDown(e) {
    if (isThrustKey(e.code) || e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') input.scanPressed = true;
    if (e.code === 'Enter') input.enterPressed = true;
    if (e.code === 'Escape') input.escapePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (e.code === 'KeyZ') input.zoomInPressed = true;
    if (e.code === 'KeyX') input.zoomOutPressed = true;
    if (e.code === 'KeyC') input.zoomResetPressed = true;
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onBlur() {
    keys.clear();
  }

  function onClick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    input.click = { x, y };
  }

  function onWheel(e) {
    // Mouse-wheel zoom, centred on the ship (the follow camera): wheel up
    // zooms in, wheel down zooms out. Accumulated and applied once per
    // frame, so one notch is one step.
    e.preventDefault();
    input.wheelDelta += e.deltaY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  /** The input for one physics step. */
  input.frame = function frame() {
    let tx = 0;
    let ty = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) ty -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) ty += 1;
    return {
      tx,
      ty,
      brake: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      scan: input.scanPressed,
      survey: keys.has('KeyF'),
    };
  };

  /** Clear the one-shot flags after a step has read them. */
  input.consume = function consume() {
    input.scanPressed = false;
    input.enterPressed = false;
    input.escapePressed = false;
    input.restartPressed = false;
    input.mutePressed = false;
    input.zoomInPressed = false;
    input.zoomOutPressed = false;
    input.zoomResetPressed = false;
    input.wheelDelta = 0;
    input.click = null;
  };

  return input;
}

/**
 * A steering helper for scripted play (the shot autopilot): given the ship
 * and a destination, return a thrust direction that flies toward it and
 * slows down as it arrives. Pure math, no input needed.
 */
export function seekSteering(ship, dest, arriveRadius = 40, maxSpeed = 320) {
  const dx = dest.x - ship.x;
  const dy = dest.y - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { tx: 0, ty: 0, brake: d < arriveRadius };
  const speed = Math.hypot(ship.vx, ship.vy);
  // Desired speed grows with distance, so the ship eases in instead of
  // arriving hot and overshooting: full ahead far away, gentle up close.
  const want = Math.min(maxSpeed, Math.max(60, d * 1.2));
  // Desired velocity points at the target; thrust is the difference.
  const dvx = (dx / d) * want - ship.vx;
  const dvy = (dy / d) * want - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv < 8) return { tx: 0, ty: 0, brake: speed > want + 40 };
  return { tx: dvx / dv, ty: dvy / dv, brake: false };
}

/**
 * A point offset from a body, at a fixed distance and angle, used by the
 * autopilot to park the ship beside a planet or site.
 */
export function parkPoint(body, distance, angle = -Math.PI / 2) {
  return {
    x: body.x + Math.cos(angle) * distance,
    y: body.y + Math.sin(angle) * distance,
  };
}
