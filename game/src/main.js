// main.js — SUNDOWN SEVENS boot and frame pump.
//
// Wiring only: read the URL, build one match, then pump frames until the
// tab closes. The match itself lives in world.js, the drawing in
// render.js, the staged dossier frames in shots.js. A frame does four
// things in order: read the phase keys (pause, restart, menu, mute),
// advance the world one clamped step, draw, then clear the edge flags
// so a single key press or click is never read twice.
//
// Staged URLs (?shot=cover|move|goal|fulltime) freeze the world, so the
// same URL always renders the same frame. A live URL plays a fresh match
// from a clock-derived seed; ?seed=N forces a seed for either case.
//
// Headless harness handle: window.__sundown (state, input, the world
// verbs, the menu verbs, the scenario lookup and the combo helpers) and
// window.__sundownCounts (the content counts asserted at boot).

// Every staged shot renders from this seed, so the dossier frames are
// reproducible run after run.
const FROZEN_SEED = 20261208;
// A live match draws its seed from the clock inside this range.
const SEED_SPAN = 100000;
// One frame never advances the world by more than a 30fps step, and
// never by zero (a zero step would stall the ball and the clock).
const STEP_MAX = 1 / 30;
const STEP_MIN = 1 / 1000;

// Content the entry promises on its cover and in its README. Boot logs
// a console error for any count that drifted, instead of failing
// silently and shipping a wrong number on a panel.
const CONTENT_CHECKS = [
  ['clubs', () => CLUBS.length, 4],
  ['players', () => PLAYERS.length, 72],
  ['formations', () => FORMATIONS.length, 10],
  ['pass types', () => PASS_TYPES.length, 7],
  ['scenarios', () => SCENARIOS.length, 40],
  ['drills', () => DRILLS.length, 12],
  ['commentary lines', () => COMMENTARY.length, 650],
  // The strip claims 650 DISTINCT lines, so length alone is not enough:
  // duplicates would pass a length check and still break the promise.
  ['commentary distinct', () => new Set(COMMENTARY).size, 650],
];

function verifyContent() {
  const got = {};
  for (const [name, read, want] of CONTENT_CHECKS) {
    const value = read();
    got[name] = value;
    if (value !== want) {
      console.error(`[sundown] content count mismatch: ${name} = ${value}, want ${want}`);
    }
  }
  if (typeof window !== 'undefined') window.__sundownCounts = got;
}

function urlParams() {
  const search = typeof window !== 'undefined' && window.location ? window.location.search : '';
  try { return new URLSearchParams(search); } catch (e) { return new URLSearchParams(); }
}

// An explicit ?seed= wins. Otherwise a staged shot takes the frozen
// seed and a live match takes a clock seed.
function seedFor(params, staged) {
  const raw = params.get('seed');
  if (raw) return parseInt(raw, 10) || FROZEN_SEED;
  if (staged) return FROZEN_SEED;
  return Date.now() % SEED_SPAN;
}

// The menu's three pickers, as one table instead of three branches.
// Each picker stores its choice as an index into its list, except
// scenario and drill, which store -1 for "none" — so their table index
// is the stored value shifted by one, and the list length counts the
// extra "none" slot.
const PICKERS = {
  formation: {
    slots: () => FORMATIONS.length,
    read: (s) => s.formationIdx || 0,
    write: (s, v) => { s.formationIdx = v; },
  },
  scenario: {
    slots: () => SCENARIOS.length + 1,
    read: (s) => s.scenarioIdx + 1,
    write: (s, v) => { s.scenarioIdx = v - 1; },
  },
  drill: {
    slots: () => DRILLS.length + 1,
    read: (s) => s.drillIdx + 1,
    write: (s, v) => { s.drillIdx = v - 1; },
  },
};

// Step one picker one notch, wrapping around both ends.
function cyclePicker(state, id, dir) {
  const picker = PICKERS[id];
  if (!picker) return;
  const n = picker.slots();
  picker.write(state, (((picker.read(state) + dir) % n) + n) % n);
}

// A menu click: the kickoff zone starts the match, a picker zone steps
// its picker, anywhere else does nothing. Returns what the click did,
// or null when it hit no zone.
function menuClick(state, x, y) {
  for (const z of state.menuZones || []) {
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      if (z.id === 'kickoff') { startMatch(state); return 'kickoff'; }
      cyclePicker(state, z.id, z.dir);
      return z.id;
    }
  }
  return null;
}

// Rebuild the match from its own seed and kick off again (restart key,
// full-time screen). The state object is kept and refilled in place, so
// the debug handle and the renderer keep pointing at the same match.
function rebuildMatch(state) {
  const fresh = createMatchState(state.seed);
  for (const k of Object.keys(fresh)) state[k] = fresh[k];
  startMatch(state);
}

// Phase keys for one frame. Returns false when the world must not
// advance this frame (paused). Menu clicks and the full-time restart
// are handled here too; live-play keys are left for updateMatch.
function phaseKeys(state, input) {
  if (input.pausePressed && !state.frozen && state.mode !== 'menu' && state.mode !== 'intro') {
    state.paused = !state.paused;
  }
  if (input.restartPressed && !state.frozen) rebuildMatch(state);
  if (input.mutePressed && typeof Sfx !== 'undefined') Sfx.toggleMute();
  if (state.paused) return false;
  if (state.mode === 'menu') return menuKeys(state, input);
  if (state.mode === 'fulltime' && (input.confirmPressed || input.passPressed)) {
    rebuildMatch(state);
  }
  return true;
}

// Menu keys: Enter/Space kicks off; a click goes through the picker zones.
function menuKeys(state, input) {
  if (input.confirmPressed) startMatch(state);
  else if (input.passPressed) menuClick(state, input.pointerX, input.pointerY);
  return true;
}

// Page chrome from index.html: the SOUND toggle and the CONTROLS dialog.
// Both are plain buttons, so they work with keyboard alone (Tab + Enter);
// the dialog is a native <dialog>, so Esc closes it. The mute button
// mirrors the M key and the Sfx state, so the label never lies about
// whether sound is on.
function wireChrome() {
  if (typeof document === 'undefined') return;
  const muteBtn = document.getElementById('muteBtn');
  const helpBtn = document.getElementById('helpBtn');
  const help = document.getElementById('help');
  const closeHelp = document.getElementById('closeHelp');
  if (muteBtn && typeof Sfx !== 'undefined') {
    const paintMute = () => {
      const muted = !!Sfx.muted;
      muteBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      muteBtn.setAttribute('aria-pressed', String(muted));
    };
    muteBtn.addEventListener('click', () => { Sfx.toggleMute(); paintMute(); });
    paintMute();
  }
  if (helpBtn && help && typeof help.showModal === 'function') {
    helpBtn.addEventListener('click', () => {
      help.showModal();
      helpBtn.setAttribute('aria-expanded', 'true');
    });
    help.addEventListener('close', () => helpBtn.setAttribute('aria-expanded', 'false'));
  }
  if (closeHelp && help) closeHelp.addEventListener('click', () => help.close());
}

function boot() {
  verifyContent();
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const input = createInputState();
  attachInput(canvas, input);
  wireChrome();
  const params = urlParams();
  const shot = params.get('shot');
  const state = createMatchState(seedFor(params, !!shot));
  if (shot) applyShotPreset(state, shot);
  if (typeof window !== 'undefined') {
    window.__sundown = {
      state, input, startMatch, updateMatch, doPass, doShoot, doPress,
      kickoff, cycleMenu: cyclePicker, handleMenuClick: menuClick,
      applyFormation, scenarioPreset, comboStageFor, comboStageName,
      shootBonusFor,
    };
  }
  let last = 0;
  function frame(now) {
    const dt = Math.min(STEP_MAX, Math.max(STEP_MIN, (now - last) / 1000 || STEP_MIN));
    last = now;
    const advance = phaseKeys(state, input);
    if (advance && !state.frozen) updateMatch(state, input, dt);
    drawGame(state, ctx);
    consumeInputEdges(input);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });
}

if (typeof document !== 'undefined' && document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
