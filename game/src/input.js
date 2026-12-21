// Unified keyboard, mouse and touch input. Keys give held flight axes and one-shot presses;
// pointers emit logical-frame events so the controller can hit-test buttons, start mouse drags
// (horizontal = swing, vertical = reel) and hold touch buttons. Nothing here touches game state.

import { VIEW } from './config.js';
import { clamp } from './math.js';

const KEY_TO_ACTION = {
  Space: 'confirm',
  Enter: 'confirm',
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  KeyG: 'gear',
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

const HOLD_AXIS = {
  'touch:left': { steer: -1 },
  'touch:right': { steer: 1 },
  'touch:reelIn': { reel: 1 },
  'touch:reelOut': { reel: -1 },
  'touch:surge': { surge: true },
};

export function createInput(canvas) {
  const keys = new Set();
  const presses = [];
  const pointers = new Map();
  const pointerEvents = [];
  const heldHotspots = new Map();
  let dragId = null;

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(rect.width, 1)) * VIEW.width,
      y: ((clientY - rect.top) / Math.max(rect.height, 1)) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const action = KEY_TO_ACTION[event.code];
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      keys.add('Shift');
      event.preventDefault();
      return;
    }
    if (!action) return;
    keys.add(event.code);
    if (!event.repeat) presses.push(action);
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.delete('Shift');
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    pointerEvents.length = 0;
    pointers.clear();
    heldHotspots.clear();
    dragId = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const pos = toLogical(event.clientX, event.clientY);
    pointers.set(event.pointerId, { x: pos.x, y: pos.y, startX: pos.x, startY: pos.y });
    pointerEvents.push({ type: 'down', x: pos.x, y: pos.y, pointerType: event.pointerType || 'mouse', id: event.pointerId });
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture can fail on synthetic pointers; the window listeners still deliver moves.
    }
    event.preventDefault();
  });

  window.addEventListener('pointermove', (event) => {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    const pos = toLogical(event.clientX, event.clientY);
    p.x = pos.x;
    p.y = pos.y;
  });

  function releasePointer(event) {
    const p = pointers.get(event.pointerId);
    if (!p) return;
    const pos = toLogical(event.clientX, event.clientY);
    p.x = pos.x;
    p.y = pos.y;
    pointerEvents.push({ type: 'up', x: pos.x, y: pos.y, pointerType: event.pointerType || 'mouse', id: event.pointerId });
    pointers.delete(event.pointerId);
    heldHotspots.delete(event.pointerId);
    if (dragId === event.pointerId) dragId = null;
  }
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
    },
    { passive: false },
  );

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** One-shot key presses since the last call. */
    takePresses() {
      if (presses.length === 0) return [];
      const taken = presses.slice();
      presses.length = 0;
      return taken;
    },
    /** Pointer events since the last call. */
    takePointerEvents() {
      if (pointerEvents.length === 0) return [];
      const taken = pointerEvents.slice();
      pointerEvents.length = 0;
      return taken;
    },
    beginHold(pointerId, action) {
      heldHotspots.set(pointerId, action);
    },
    beginDrag(pointerId) {
      dragId = pointerId;
    },
    endDrag(pointerId) {
      if (dragId === pointerId) dragId = null;
    },
    clearPointers() {
      dragId = null;
      heldHotspots.clear();
      pointers.clear();
      pointerEvents.length = 0;
    },
    isDown() {
      return keys.has('KeyW') || keys.has('ArrowUp');
    },
    /** Combined flight axes from keyboard, touch buttons and mouse drag. */
    flightControls() {
      let steer = 0;
      let reel = 0;
      let surge = false;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) reel += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) reel -= 1;
      if (keys.has('Shift')) surge = true;
      for (const action of heldHotspots.values()) {
        const axis = HOLD_AXIS[action];
        if (!axis) continue;
        if (axis.steer) steer += axis.steer;
        if (axis.reel) reel += axis.reel;
        if (axis.surge) surge = true;
      }
      let dragSteer = 0;
      let dragReel = 0;
      if (dragId !== null && pointers.has(dragId)) {
        const p = pointers.get(dragId);
        const dx = p.x - p.startX;
        const dy = p.y - p.startY;
        const dead = 9;
        if (Math.abs(dx) > dead) dragSteer = clamp((dx - Math.sign(dx) * dead) / 105, -1, 1);
        if (Math.abs(dy) > dead) dragReel = clamp(-(dy - Math.sign(dy) * dead) / 95, -1, 1);
      }
      const result = {
        steer: clamp(steer + dragSteer, -1, 1),
        reel: clamp(reel + dragReel, -1, 1),
        surge,
        dragActive: dragId !== null,
      };
      return result;
    },
  };
}
