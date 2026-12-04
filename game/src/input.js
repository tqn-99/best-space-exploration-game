// Keyboard and mouse. One job: read the player's controls into one plain
// object per frame, and report the one-shot presses (scan, confirm, pause)
// exactly once. The world never touches the DOM; it only reads what this
// returns.
export const ACT_CONFIRM = 'confirm';
export const ACT_PAUSE = 'pause';
export const ACT_MUTE = 'mute';
export const ACT_RESTART = 'restart';

const HELD_KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'brake', ShiftRight: 'brake',
  KeyF: 'survey',
  Space: 'scan',
};
// One-shot keys live in read()/action(), not here: Space (and E) fire a scan
// on the press, Enter/Pause/Mute/Restart are consumed as actions.

export function makeControls(canvas) {
  const down = new Set();
  const tapped = new Set();
  let click = null;
  let gesture = false;

  function onKeyDown(e) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) tapped.add(e.code);
    down.add(e.code);
    gesture = true;
  }
  function onKeyUp(e) {
    down.delete(e.code);
  }
  function onBlur() {
    down.clear();
  }
  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    click = { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
    gesture = true;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointer);

  return {
    // The held controls for this frame. `scan` is a one-shot press.
    read() {
      return {
        up: down.has('ArrowUp') || down.has('KeyW'),
        down: down.has('ArrowDown') || down.has('KeyS'),
        left: down.has('ArrowLeft') || down.has('KeyA'),
        right: down.has('ArrowRight') || down.has('KeyD'),
        brake: down.has('ShiftLeft') || down.has('ShiftRight'),
        survey: down.has('KeyF'),
        scan: tapped.has('Space') || tapped.has('KeyE'),
      };
    },
    // One-shot actions, consumed when read.
    action() {
      if (tapped.has('Enter')) return ACT_CONFIRM;
      if (tapped.has('Escape') || tapped.has('KeyP')) return ACT_PAUSE;
      if (tapped.has('KeyM')) return ACT_MUTE;
      if (tapped.has('KeyR')) return ACT_RESTART;
      return null;
    },
    // The latest mouse click (canvas coordinates), consumed when read.
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    takeGesture() {
      const g = gesture;
      gesture = false;
      return g;
    },
    endFrame() {
      tapped.clear();
    },
  };
}
