// input.js — keyboard + mouse mapped to named actions.
// Gameplay reads actions (move, pass, chargeShot, sprint), never raw keys.
// Edge actions (pressed/released this frame) are consumed once per update.

function createInputState() {
  return {
    moveX: 0, moveY: 0,
    sprintHeld: false,
    shootHeld: false,
    shootReleased: false,
    passPressed: false,
    confirmPressed: false,
    restartPressed: false,
    pausePressed: false,
    pointerDown: false,
    pointerX: 0, pointerY: 0,
  };
}

// Keys held down right now (raw), translated into actions each frame.
const keysDown = {};

function isMoveKey(code) {
  return ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
}

function attachInput(canvas, input) {
  let shootWasHeld = false;
  let pointerDownAt = 0;

  function readMoveKeys() {
    let x = 0, y = 0;
    if (keysDown.KeyA || keysDown.ArrowLeft) x -= 1;
    if (keysDown.KeyD || keysDown.ArrowRight) x += 1;
    if (keysDown.KeyW || keysDown.ArrowUp) y -= 1;
    if (keysDown.KeyS || keysDown.ArrowDown) y += 1;
    input.moveX = x;
    input.moveY = y;
    input.sprintHeld = !!(keysDown.ShiftLeft || keysDown.ShiftRight);
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keysDown[e.code] = true;
    readMoveKeys();
    if (e.code === 'KeyX' || e.code === 'KeyK') input.passPressed = true;
    if (e.code === 'Enter') input.confirmPressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'KeyP') input.pausePressed = true;
  });
  window.addEventListener('keyup', (e) => {
    keysDown[e.code] = false;
    readMoveKeys();
  });
  window.addEventListener('blur', () => {
    Object.keys(keysDown).forEach((k) => { keysDown[k] = false; });
    readMoveKeys();
  });

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (CANVAS_W / rect.width),
      y: (e.clientY - rect.top) * (CANVAS_H / rect.height),
    };
  }
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.pointerDown = true;
    input.pointerX = p.x; input.pointerY = p.y;
    pointerDownAt = performance.now();
  });
  window.addEventListener('mouseup', (e) => {
    if (!input.pointerDown) return;
    const heldMs = performance.now() - pointerDownAt;
    input.pointerDown = false;
    const p = canvasPos(e);
    input.pointerX = p.x; input.pointerY = p.y;
    // A quick click is a pass; a longer hold is a charged shot (released by edge).
    if (heldMs < 160) input.passPressed = true;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Per-frame edge detection: shootHeld is a level, shootReleased is an edge.
  // The mouse only counts as "held" after 160 ms, so a click stays a pass.
  function pollInputEdges() {
    const mouseCharging = input.pointerDown && (performance.now() - pointerDownAt > 160);
    const held = !!(keysDown.Space || mouseCharging);
    input.shootHeld = held;
    input.shootReleased = shootWasHeld && !held;
    shootWasHeld = held;
  }

  return { pollInputEdges };
}

// Edges are consumed after each update so a press fires exactly once.
function consumeInputEdges(input) {
  input.passPressed = false;
  input.confirmPressed = false;
  input.restartPressed = false;
  input.pausePressed = false;
  input.shootReleased = false;
}
