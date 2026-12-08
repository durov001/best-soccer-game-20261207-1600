// config.js — teams, pitch, constants and the seeded RNG for BEND IT.
// BEND IT is a 5v5 arcade soccer game: MERIDIAN FC vs EMBERWICK TOWN.
// Twist: hold to charge a shot, release to bend the ball up to +38 degrees.

const CANVAS_W = 1280;
const CANVAS_H = 720;

// Pitch geometry (all in canvas pixels).
const PITCH = { x: 70, y: 92, w: 1140, h: 508 };
const GOAL_CY = PITCH.y + PITCH.h / 2;
const GOAL_MOUTH = 112;
const GOAL_DEPTH = 18;

// Match timing: 90 game-minutes compressed into about 3 real minutes.
const MATCH_MINUTES = 90;
const HALF_MINUTES = 45;
const REAL_SECONDS_PER_MATCH = 180;
const MINUTES_PER_SECOND = MATCH_MINUTES / REAL_SECONDS_PER_MATCH;

// The twist: maximum bend angle in degrees a fully charged shot curves.
// A set-piece weapon: bend it ROUND the wall into the top corner.
const MAX_CURVE_DEG = 38;
const SPENT_CURVE_DEG = 15;
const CHARGE_SECONDS = 0.9;
const SHOT_RISE = 110;
const BEND_RATE = 3.2;
const TWIST_SENTENCE = 'HOLD TO BEND IT ROUND THE WALL — CURVE +38° INTO THE TOP CORNER.';
const TWIST_SHORT = 'HOLD TO BEND IT — CURVE +38°';
const WALL_SIZE = 3;
const WALL_RANGE = 460;

// Movement and ball physics.
const PLAYER_BASE_SPEED = 148;
const SPRINT_MULTIPLIER = 1.35;
const DRIBBLE_MULTIPLIER = 0.88;
const BALL_ROLL_DRAG = 0.9;
const BALL_SHOT_DRAG = 0.12;
const PASS_SPEED = 400;
const SHOT_BASE_SPEED = 320;
const SHOT_CHARGE_SPEED = 260;
const GK_DIVE_SPEED = 240;
const TACKLE_RANGE = 15;
const PICKUP_RANGE = 15;

// Paper-ephemera palette: cream ledger, ink navy, green pitch, teal vs coral.
const INK_NAVY = '#1e2a44';
const INK_NAVY_SOFT = '#2c3a58';
const CREAM = '#f7efdb';
const CREAM_DARK = '#eadfc2';
const PAPER_EDGE = '#c9b98f';
const PITCH_GREEN_A = '#3d8b4f';
const PITCH_GREEN_B = '#357e46';
const PITCH_LINE = '#f7efdb';
const TWIST_ORANGE = '#e8722a';
const TWIST_ORANGE_DARK = '#b6541a';
const STANDS_DARK = '#22304a';
const STANDS_LIGHT = '#31436b';

// Seeded RNG (xorshift128+) so staged shots reproduce exactly.
// Written from scratch in this session: two 64-bit state words (BigInt),
// advanced by the xorshift128+ step, seeded from one 32-bit integer by a
// short xor-multiply ladder. Returns a function yielding floats in [0, 1).
function seededRandom(seed) {
  const MASK64 = (1n << 64n) - 1n;
  // Spread the 32-bit seed into two independent 64-bit words.
  let z = (BigInt(seed >>> 0) ^ 0x9e3779b97f4a7c15n) & MASK64;
  const stir = () => {
    z ^= z >> 30n;
    z = (z * 0xa24baed4963ee407n) & MASK64;
    z ^= z >> 27n;
    z = (z * 0x9fb21c651e98df25n) & MASK64;
    z ^= z >> 31n;
    return z;
  };
  let s0 = stir() | 1n; // keep both words nonzero: all-zero state is stuck
  let s1 = stir() | 1n;
  return function nextRandom() {
    const oldS1 = s1;
    let x = s0;
    s0 = oldS1;
    x ^= (x << 23n) & MASK64;
    s1 = (x ^ oldS1 ^ (x >> 18n) ^ (oldS1 >> 5n)) & MASK64;
    // Top 53 bits of the summed state, scaled into [0, 1).
    return Number(((s1 + oldS1) & MASK64) >> 11n) / 9007199254740992;
  };
}

// Teams. Original names only — no real clubs, no commercial names.
const TEAMS = {
  home: {
    key: 'MER',
    name: 'MERIDIAN FC',
    short: 'MERIDIAN',
    kit: '#0e7c7b',
    kitDark: '#0a5a59',
    kitLight: '#22a09e',
    trim: '#f7efdb',
    numColor: '#f7efdb',
    gkKit: '#d9a521',
    attackDir: 1,
  },
  away: {
    key: 'EMB',
    name: 'EMBERWICK TOWN',
    short: 'EMBERWICK',
    kit: '#e85d3d',
    kitDark: '#b23f27',
    kitLight: '#f07f5e',
    trim: '#f7efdb',
    numColor: '#1e2a44',
    gkKit: '#6b4fa1',
    attackDir: -1,
  },
};

// Squad lists: 5 per side (goalkeeper + 4 outfield), with role and pace.
const SQUADS = {
  home: [
    { num: 1, name: 'KETTLE', role: 'GOALKEEPER', spd: 58, anchor: [0.045, 0.5] },
    { num: 4, name: 'BRANN', role: 'DEFENDER', spd: 68, anchor: [0.22, 0.5] },
    { num: 7, name: 'OKAFOR', role: 'MIDFIELDER', spd: 78, anchor: [0.42, 0.3] },
    { num: 11, name: 'LINDE', role: 'WINGER', spd: 88, anchor: [0.46, 0.72] },
    { num: 9, name: 'VOSS', role: 'STRIKER', spd: 82, anchor: [0.62, 0.5] },
  ],
  away: [
    { num: 1, name: 'MARLOW', role: 'GOALKEEPER', spd: 58, anchor: [0.045, 0.5] },
    { num: 5, name: 'DRAY', role: 'DEFENDER', spd: 66, anchor: [0.22, 0.5] },
    { num: 8, name: 'SOLEN', role: 'MIDFIELDER', spd: 76, anchor: [0.42, 0.68] },
    { num: 10, name: 'FERRIS', role: 'WINGER', spd: 86, anchor: [0.46, 0.28] },
    { num: 9, name: 'CALLOW', role: 'STRIKER', spd: 84, anchor: [0.62, 0.5] },
  ],
};

// Story caption lines, picked from live game state.
const CAPTIONS = {
  buildLeft: 'Meridian build down the left — the winger has space.',
  buildRight: 'Emberwick switch it right — Callow is making the run.',
  pressing: 'Emberwick press high — Meridian must move it quick.',
  counterAttack: 'Counter on! Three against two, the pitch opens up.',
  freeKick: 'Free kick — the No.9 bends it round the wall, top corner.',
  wallSet: 'The wall is set — three men, keeper set. Bend it round them.',
  shotCharged: 'He holds… holds… the bend is on — top corner!',
  wallBeaten: 'ROUND THE WALL! The bend beats all three — top corner!',
  wallBlocked: 'Into the wall! Straight never beats three men.',
  goalScored: 'GOAL! The crowd rises as the net ripples.',
  halfTime: 'Half time — both sides catch their breath.',
  fullTime: 'Full time — the bending ball decided it.',
  kickoff: 'Kick off — ninety minutes, one bending ball.',
};
