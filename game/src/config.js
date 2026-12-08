// config.js — SUNDOWN SEVENS (written fresh for this entry).
// Sunset 7v7: SUNSET ATHLETIC (coral orange + deep navy, home) vs
// DUSK CITY FC (electric violet + charcoal, away) at SUNSET COAST STADIUM.
// Signature mechanic: GOLDEN HOUR COMBOS — smart passes build a 0-100
// combo through 5 stages; each stage sharpens the shot (+4% per stage).
// Match: 90 scaled minutes in 150 real seconds (70s a half + half-time).

const CANVAS_W = 1024;
const CANVAS_H = 576;

// World pitch: 105 x 68 units. Home attacks +x (right), away attacks -x.
const PITCH_W = 105;
const PITCH_H = 68;
const GOAL_MOUTH = 14; // goal mouth width in world units (y 27..41)
const GOAL_Y0 = (PITCH_H - GOAL_MOUTH) / 2;
const GOAL_Y1 = (PITCH_H + GOAL_MOUTH) / 2;

// Match timing: 90 match-minutes compressed into 150 real seconds.
const MATCH_MINUTES = 90;
const HALF_MINUTES = 45;
const REAL_SECONDS_PER_MATCH = 150;
const MINUTES_PER_SECOND = MATCH_MINUTES / REAL_SECONDS_PER_MATCH;

// Movement / ball.
const PLAYER_SPEED = 26;      // world units per second
const SPRINT_MULT = 1.45;
const DRIBBLE_MULT = 0.9;
const PASS_SPEED = 55;
const SHOT_SPEED = 78;
const TACKLE_RANGE = 3.2;
const PICKUP_RANGE = 3.4;
const STAMINA_DRAIN = 14;     // per second sprinting
const STAMINA_REGEN = 7;      // per second otherwise

// Golden Hour Combos: 5 stages over 0-100 combo points.
// Stage thresholds: 0-19 / 20-39 / 40-59 / 60-84 / 85-100.
const COMBO_STAGES = [
  'STARTING BUILD-UP',
  'RHYTHM',
  'BREAKING LINES',
  'GOLDEN HOUR ATTACK',
  'PERFECT COMBINATION',
];
function comboStageFor(points) {
  if (points >= 85) return 5;
  if (points >= 60) return 4;
  if (points >= 40) return 3;
  if (points >= 20) return 2;
  return 1;
}
function comboStageName(points) { return COMBO_STAGES[comboStageFor(points) - 1]; }
// Shot bonus from the combo: +4% accuracy/power per stage, max +20%.
// A stage-5 shot from distance is still saveable — never an auto-goal.
function shootBonusFor(points) { return comboStageFor(points) * 0.04; }

const TWIST_STRIP = 'GOLDEN HOUR COMBOS — BUILD THE COMBO, SHARPEN THE SHOT.';
const TWIST_SHORT = 'GOLDEN HOUR COMBOS';
const STADIUM = 'SUNSET COAST STADIUM';
const LEAGUE = 'SUNSET LEAGUE';
const DIVISION = 'DIVISION ONE';

// Palette: sunset — warm orange horizon, deep violet sky, coral vs violet.
const COL = {
  skyTop: '#5b2a72', skyBot: '#ff8c42',
  standDark: '#241536', standMid: '#3a2060',
  pitchA: '#3f9a4e', pitchB: '#35853f', pitchLine: '#f4f8f0',
  adDark: '#2a1445', adText: '#e8ecff',
  home: '#ff6a3d', homeDark: '#c23a17', homeShorts: '#16233f',
  away: '#8a5cf6', awayDark: '#5b34b8', awayShorts: '#23272e',
  gkHome: '#ffd21f', gkAway: '#22c1a3',
  yellow: '#ffd21f', yellowDark: '#c9a100',
  ink: '#0b1020', panel: '#101a33', panelEdge: '#2a3a66',
  cream: '#f7efdb', white: '#ffffff', red: '#ff5a4a', blue: '#8a5cf6',
  green: '#37c978',
};

const TEAMS = {
  home: {
    key: 'home', name: 'SUNSET ATHLETIC', short: 'SUNSET', code: 'SUN',
    shirt: COL.home, shirtDark: COL.homeDark, shorts: COL.homeShorts,
    gkShirt: COL.gkHome, attackDir: 1, color: COL.home,
  },
  away: {
    key: 'away', name: 'DUSK CITY FC', short: 'DUSK CITY', code: 'DUS',
    shirt: COL.away, shirtDark: COL.awayDark, shorts: COL.awayShorts,
    gkShirt: COL.gkAway, attackDir: -1, color: COL.away,
  },
};

// 7v7 squads (GK + 6 outfield). Anchor = home-formation position, x/y in
// 0..1 of the pitch; away anchors are mirrored. Formation (blueprint §2):
// GK, left DEF, right DEF, central MID, left MID, right FWD, central FWD.
// All names are short fictional first names of our own invention.
const SQUADS = {
  home: [
    { num: 1, name: 'TOMAS',  role: 'GOALKEEPER', spd: 0.82, anchor: [0.04, 0.50] },
    { num: 2, name: 'BIMA',   role: 'DEFENDER',   spd: 0.90, anchor: [0.24, 0.22] },
    { num: 3, name: 'SENO',   role: 'DEFENDER',   spd: 0.88, anchor: [0.24, 0.78] },
    { num: 4, name: 'RIAN',   role: 'MIDFIELDER', spd: 0.96, anchor: [0.44, 0.50] },
    { num: 5, name: 'DIMAS',  role: 'MIDFIELDER', spd: 1.06, anchor: [0.52, 0.20] },
    { num: 6, name: 'KIKO',   role: 'FORWARD',    spd: 1.05, anchor: [0.68, 0.30] },
    { num: 7, name: 'MARCO',  role: 'FORWARD',    spd: 1.04, anchor: [0.68, 0.50] },
  ],
  away: [
    { num: 1, name: 'IVAN',   role: 'GOALKEEPER', spd: 0.82, anchor: [0.04, 0.50] },
    { num: 2, name: 'KIAN',   role: 'DEFENDER',   spd: 0.90, anchor: [0.24, 0.24] },
    { num: 3, name: 'ARLO',   role: 'DEFENDER',   spd: 0.88, anchor: [0.24, 0.76] },
    { num: 4, name: 'EZRA',   role: 'MIDFIELDER', spd: 0.96, anchor: [0.44, 0.50] },
    { num: 5, name: 'MILO',   role: 'MIDFIELDER', spd: 1.05, anchor: [0.52, 0.80] },
    { num: 6, name: 'FELIX',  role: 'FORWARD',    spd: 1.05, anchor: [0.68, 0.70] },
    { num: 7, name: 'NOOR',   role: 'FORWARD',    spd: 1.03, anchor: [0.68, 0.50] },
  ],
};

// Bench names shown as data on the full-time screen (subs, unused in 7v7).
const BENCH = {
  home: ['T. ALBA 8', 'J. REYES 9', 'O. FINN 10', 'L. WADE 11'],
  away: ['R. VOSS 8', 'D. HALE 9', 'S. ORIN 10', 'M. KENT 11'],
};

// Small deterministic RNG (mulberry32) — staged shots must reproduce exactly.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function fmtClock(minFloat) {
  const m = Math.floor(minFloat);
  let s = Math.round((minFloat - m) * 60);
  let mm = m;
  if (s === 60) { mm = m + 1; s = 0; } // 61.999' reads 62:00, not 61:60
  return String(mm).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
