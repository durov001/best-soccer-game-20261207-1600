// main.js — boot and the game loop. One job: wire input, world and render.
// ?shot=cover|play|bend|final stages a deterministic frame; no param = kickoff.
// ?seed=N picks the match seed (default: a fresh seed each load).

function readQueryParam(name) {
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch (e) {
    return null;
  }
}

function bootGame() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const input = createInputState();
  const attached = attachInput(canvas, input);
  const shot = readQueryParam('shot');
  const seedParam = readQueryParam('seed');
  const seed = seedParam ? parseInt(seedParam, 10) || 20261207 : (shot ? 20261207 : (Date.now() % 100000));
  const state = createMatchState(seed);
  if (shot) applyShotPreset(state, shot);

  // Debug handle for headless checks: window.__bendIt.state.
  window.__bendIt = { state, input };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
    last = now;
    attached.pollInputEdges();
    if (input.pausePressed && !state.frozen) state.paused = !state.paused;
    if (!state.paused) updateMatch(state, input, dt);
    consumeInputEdges(input);
    drawGame(state, ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

document.addEventListener('DOMContentLoaded', bootGame);
