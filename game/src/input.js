// input.js — SUNDOWN SEVENS action bindings.
// J pass · L through pass · K hold to charge, release to shoot ·
// E tackle · Q/Tab switch player · Esc pause · M mute · Shift sprint.
// Every physical input maps to a named game action through lookup tables,
// Every physical input maps to a named game action through lookup tables,
// so the match loop only ever reads actions (move, pass, shoot, press,
// sprint, confirm, restart, pause) and never sees a raw key or button.
// Held keys live in one Set; edge actions fire once per press and are
// cleared by consumeInputEdges after each frame.

// Direction keys: each code contributes a unit step on one axis.
const DIRECTION_STEPS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
// Keys that scroll the page when the game does not eat the event.
const SCROLL_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// One-shot keys: code -> the input field they raise.
const EDGE_BINDINGS = {
  KeyF: 'pressPressed',
  KeyE: 'pressPressed',
  KeyJ: 'passPressed',
  KeyL: 'throughPressed',
  KeyQ: 'switchPressed',
  Tab: 'switchPressed',
  KeyM: 'mutePressed',
  Escape: 'pausePressed',
  Enter: 'confirmPressed',
  Space: 'confirmPressed',
  KeyR: 'restartPressed',
  KeyP: 'pausePressed',
};
// Held keys that mean "run": either Shift.
const SPRINT_CODES = new Set(['ShiftLeft', 'ShiftRight']);
// One-shot input fields, cleared together after every frame.
const EDGE_FIELDS = ['passPressed', 'shootPressed', 'pressPressed', 'confirmPressed', 'restartPressed', 'pausePressed', 'throughPressed', 'switchPressed', 'mutePressed'];
// Canvas drawing space the pointer is scaled into (config.js CANVAS_W/H).
const VIEW_W = 1024;
const VIEW_H = 576;

function createInputState() {
  return {
    moveX: 0, moveY: 0,
    sprintHeld: false,
    passPressed: false,   // LMB click or J (edge)
    shootPressed: false,  // RMB release or K release (edge)
    shootChargeHeld: false, // K held or RMB held
    throughPressed: false, // L (edge)
    switchPressed: false, // Q / Tab (edge)
    mutePressed: false,   // M (edge)
    pressPressed: false,  // E or F key (edge)
    confirmPressed: false,
    restartPressed: false,
    pausePressed: false,
    pointerX: 0, pointerY: 0,
    pointerDown: false,
  };
}

function attachInput(canvas, input) {
  const held = new Set();

  // Recompute the held movement vector and the sprint level from the set.
  function refreshHeld() {
    let x = 0, y = 0;
    for (const code of held) {
      const step = DIRECTION_STEPS[code];
      if (step) { x += step[0]; y += step[1]; }
    }
    input.moveX = x;
    input.moveY = y;
    input.sprintHeld = [...SPRINT_CODES].some((c) => held.has(c));
  }

  window.addEventListener('keydown', (e) => {
    if (SCROLL_KEYS.has(e.code) || DIRECTION_STEPS[e.code]) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    refreshHeld();
    // K starts the shot charge; the shot fires on release (keyup).
    if (e.code === 'KeyK') { input.shootChargeHeld = true; return; }
    const field = EDGE_BINDINGS[e.code];
    if (field) input[field] = true;
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    refreshHeld();
    // Releasing K fires the charged shot.
    if (e.code === 'KeyK') { input.shootChargeHeld = false; input.shootPressed = true; }
  });
  // Losing the window must not leave a phantom direction or sprint held.
  window.addEventListener('blur', () => {
    held.clear();
    refreshHeld();
  });

  // Pointer position in canvas space, from a client event.
  function pointerInCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (VIEW_W / rect.width),
      y: (e.clientY - rect.top) * (VIEW_H / rect.height),
    };
  }
  let rmbHeld = false;
  canvas.addEventListener('mousedown', (e) => {
    const p = pointerInCanvas(e);
    input.pointerX = p.x; input.pointerY = p.y;
    input.pointerDown = true;
    // Left button passes; right button holds the shot charge and shoots
    // on release; middle button does nothing.
    if (e.button === 0) input.passPressed = true;
    if (e.button === 2) { rmbHeld = true; input.shootChargeHeld = true; }
  });
  window.addEventListener('mouseup', (e) => {
    input.pointerDown = false;
    if (e.button === 2 && rmbHeld) {
      rmbHeld = false;
      input.shootChargeHeld = false;
      input.shootPressed = true;
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = pointerInCanvas(e);
    input.pointerX = p.x; input.pointerY = p.y;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

function consumeInputEdges(input) {
  for (const field of EDGE_FIELDS) input[field] = false;
}
