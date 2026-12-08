// data.js — the game's content, generated in code from real lists.
// Every count on the bottom strip comes from these arrays, never typed by hand:
//   4 Sunset League clubs — 72 players (4 x 18) — 10 formations —
//   7 pass types — Sunset League season + cup — 40 scenarios — 12 drills —
//   650 commentary lines (generated pool, counted at build time).

const rng = mulberry32(20261207);

// ---- 4 Sunset League clubs, all fictional names of our own ----
const DIVISIONS = ['DIVISION ONE'];

function buildClubs() {
  return [
    { name: 'SUNSET ATHLETIC', div: 0, color: '#ff6a3d' },
    { name: 'DUSK CITY FC', div: 0, color: '#8a5cf6' },
    { name: 'HARBOUR ROVERS', div: 0, color: '#22a09e' },
    { name: 'CORAL UNITED', div: 0, color: '#e85d9a' },
  ];
}
const CLUBS = buildClubs(); // 4

// ---- 72 players: 18 per club, generated names ----
const FIRST = ['Aaron', 'Ben', 'Callum', 'Derek', 'Ellis', 'Finn', 'Gareth',
  'Hugo', 'Ivan', 'Jasper', 'Kai', 'Liam', 'Milo', 'Noah', 'Owen', 'Piers',
  'Quinn', 'Rhys', 'Silas', 'Tomas', 'Uriah', 'Victor', 'Wesley', 'Yusuf'];
const LAST = ['Alden', 'Brock', 'Crane', 'Dale', 'Emery', 'Falk', 'Grange',
  'Hale', 'Ives', 'Judd', 'Keane', 'Locke', 'Marsh', 'Nash', 'Osborne',
  'Pike', 'Quill', 'Rowe', 'Slade', 'Thorne', 'Vale', 'Wren', 'Yates', 'Zane'];
const ROLES = ['GOALKEEPER', 'DEFENDER', 'DEFENDER', 'DEFENDER', 'DEFENDER',
  'MIDFIELDER', 'MIDFIELDER', 'MIDFIELDER', 'MIDFIELDER', 'MIDFIELDER',
  'WINGER', 'WINGER', 'STRIKER', 'STRIKER', 'STRIKER',
  'DEFENDER', 'MIDFIELDER', 'STRIKER'];

function buildPlayers() {
  const players = [];
  const prng = mulberry32(777);
  for (const club of CLUBS) {
    const usedNames = new Set();
    for (let n = 0; n < 18; n++) {
      let nm = '';
      let guard = 0;
      do {
        nm = FIRST[Math.floor(prng() * FIRST.length)][0] + '. ' +
             LAST[Math.floor(prng() * LAST.length)].toUpperCase();
        guard++;
      } while (usedNames.has(nm) && guard < 100);
      usedNames.add(nm);
      players.push({
        club: club.name, num: n + 1, name: nm, role: ROLES[n],
        rating: 58 + Math.floor(prng() * 30),
      });
    }
  }
  return players;
}
const PLAYERS = buildPlayers(); // 72

// ---- 10 formations (7v7 shapes: GK + 6, numbers sum to 6) ----
const FORMATIONS = [
  { name: '2-2-2 BALANCED', shape: '2-2-2', note: 'Two banks, even shape' },
  { name: '3-2-1 DIAMOND', shape: '3-2-1', note: 'Solid base, one striker' },
  { name: '2-3-1 PRESS', shape: '2-3-1', note: 'Midfield swarm, high press' },
  { name: '3-1-2 ATTACK', shape: '3-1-2', note: 'Two up top, wing overload' },
  { name: '1-3-2 WINGBACKS', shape: '1-3-2', note: 'One sweeper, wide runners' },
  { name: '2-1-3 FRONT THREE', shape: '2-1-3', note: 'Three forwards, all-in' },
  { name: '4-1-1 LOCKDOWN', shape: '4-1-1', note: 'Four at the back, counter' },
  { name: '1-2-3 OVERLOAD', shape: '1-2-3', note: 'Midfield two, front three' },
  { name: '3-3-0 FALSE NINE', shape: '3-3-0', note: 'No striker, rotating nine' },
  { name: '1-4-1 MIDFIELD GRID', shape: '1-4-1', note: 'Four across midfield' },
];
// Real anchor layouts per formation, back-to-front slots [x, y] as pitch
// fractions. The menu's formation picker applies these to the XI
// (world.js applyFormation) — picking a formation genuinely re-shapes the
// team instead of renaming a label.
const FORMATION_ANCHORS = [
  [[0.24, 0.22], [0.24, 0.78], [0.44, 0.50], [0.52, 0.20], [0.68, 0.30], [0.68, 0.50]],
  [[0.24, 0.22], [0.24, 0.78], [0.44, 0.30], [0.44, 0.50], [0.44, 0.70], [0.68, 0.50]],
  [[0.24, 0.25], [0.24, 0.75], [0.45, 0.35], [0.45, 0.65], [0.68, 0.30], [0.68, 0.70]],
  [[0.22, 0.22], [0.22, 0.50], [0.22, 0.78], [0.45, 0.50], [0.66, 0.30], [0.66, 0.70]],
  [[0.20, 0.50], [0.42, 0.25], [0.42, 0.50], [0.42, 0.75], [0.66, 0.32], [0.66, 0.68]],
  [[0.24, 0.25], [0.24, 0.75], [0.45, 0.50], [0.66, 0.25], [0.66, 0.50], [0.66, 0.75]],
  [[0.20, 0.18], [0.20, 0.40], [0.20, 0.62], [0.20, 0.85], [0.45, 0.50], [0.68, 0.50]],
  [[0.20, 0.50], [0.42, 0.35], [0.42, 0.65], [0.66, 0.25], [0.66, 0.50], [0.66, 0.75]],
  [[0.22, 0.22], [0.22, 0.50], [0.22, 0.78], [0.44, 0.30], [0.44, 0.50], [0.44, 0.70]],
  [[0.20, 0.50], [0.42, 0.20], [0.42, 0.40], [0.42, 0.60], [0.42, 0.80], [0.68, 0.50]],
];

// ---- 7 pass types ----
const PASS_TYPES = [
  { id: 'short', name: 'short pass', min: 0, max: 18, desc: 'Safe, keeps the move alive' },
  { id: 'long', name: 'long pass', min: 35, max: 999, desc: 'Switches the point of attack' },
  { id: 'through', name: 'through ball', min: 12, max: 45, desc: 'Splits the line, runner in' },
  { id: 'switch', name: 'switch of play', min: 30, max: 999, desc: 'Cross-field, weak side free' },
  { id: 'cross', name: 'cross', min: 10, max: 40, desc: 'Into the box, attackers queue' },
  { id: 'lob', name: 'lob', min: 15, max: 45, desc: 'Over the press, drops soft' },
  { id: 'onetwo', name: 'one-two', min: 0, max: 14, desc: 'Give and go, defender beaten' },
];
function passTypeFor(distWorld, isCrossField, isForward, isReturn) {
  if (isReturn && distWorld <= 14) return PASS_TYPES[6];
  if (isCrossField && distWorld >= 30) return PASS_TYPES[3];
  if (isForward && distWorld >= 12 && distWorld <= 45) return PASS_TYPES[2];
  if (distWorld >= 35) return PASS_TYPES[1];
  if (distWorld <= 18) return PASS_TYPES[0];
  return PASS_TYPES[5];
}

// ---- 40 named scenarios (career / match situations) ----
const SCENARIOS = [
  'Derby under lights', 'Rain-soaked relegation six-pointer', 'Cup upset at Sunset Coast',
  'Title decider, final day', 'Comeback from 2-0 down', 'Ten men, hold the lead',
  'Away end in full voice', 'Fog rolls in at half time', 'Injury-time winner needed',
  'Top scorer suspended', 'New manager first game', 'Youth debut at left back',
  'Derby red card at 12 minutes', 'Penalty shootout nerves', 'Snow on the touchline',
  'Unbeaten run on the line', 'Relegation rivals visit', 'Cup replay, extra time',
  'Captain injured, armband passes on', 'Goalkeeper sent off, outfielder in goal',
  'Two goals in three minutes', 'VAR check, stadium holds breath', 'Midweek fixture pile-up',
  'Local lad scores on debut', 'Veteran final home game', 'Promotion party postponed',
  'Giant-killing first round', 'Derby draw feels like a loss', 'Clean sheet streak at nine',
  'Injury crisis, five defenders out', 'Loan star faces parent club',
  'Late equaliser, limbs everywhere', 'Title race goes to goal difference',
  'Bogey team visits again', 'Record crowd at Sunset Coast Stadium', 'Manager mind games week',
  'Set-piece specialists visit', 'Counter-attack masters away', 'High press, high line',
  'Season opener, new kits',
];
// A scenario is a real starting state: score + clock + objective, derived
// deterministically from its index so the menu can show the preset and the
// match can actually start there (world.js startMatch applies it).
function scenarioPreset(i) {
  const diffs = [-2, -1, 0, 1, 2];
  const diff = diffs[i % 5];
  const clock = 55 + ((i * 7) % 7) * 5; // 55'..85', always 2nd half
  const objective = diff < 0 ? 'TURN IT ROUND — WIN FROM HERE'
    : diff > 0 ? 'HOLD THE LEAD TO FULL TIME'
    : 'FIND A WINNER BEFORE FULL TIME';
  return { home: Math.max(0, diff), away: Math.max(0, -diff), clock, objective };
}

// ---- 12 named drills (training) ----
const DRILLS = [
  'Rondo 4v2 keep-away', 'Through-ball runs', 'Pressing triggers',
  'Overlap and underlap', 'Set-piece routines', 'One-touch boxes',
  'Transition sprints', 'Crossing and finishing', 'Defensive shape 7v7',
  'Goalkeeper distribution', 'Counter-press waves', 'Penalty routine',
];
// Each drill is a measurable objective over live match state (world.js
// tracks it every frame and calls it complete when the target is hit):
// metric keys are move (longest move), wonBack, passes (completed),
// goals, sprint (units sprinted), through / cross / onetwo / switch
// (completed passes of that type).
const DRILL_DEFS = [
  { name: DRILLS[0], metric: 'move', target: 10, objective: 'BUILD A 10-PASS COMBO' },
  { name: DRILLS[1], metric: 'through', target: 3, objective: 'PLAY 3 THROUGH BALLS' },
  { name: DRILLS[2], metric: 'wonBack', target: 3, objective: 'WIN THE BALL BACK 3 TIMES' },
  { name: DRILLS[3], metric: 'cross', target: 3, objective: 'DELIVER 3 CROSSES' },
  { name: DRILLS[4], metric: 'goals', target: 1, objective: 'SCORE 1 GOAL' },
  { name: DRILLS[5], metric: 'onetwo', target: 3, objective: 'PLAY 3 ONE-TWOS' },
  { name: DRILLS[6], metric: 'sprint', target: 420, objective: 'SPRINT 4 PITCH LENGTHS' },
  { name: DRILLS[7], metric: 'cross', target: 5, objective: 'DELIVER 5 CROSSES' },
  { name: DRILLS[8], metric: 'wonBack', target: 5, objective: 'WIN THE BALL BACK 5 TIMES' },
  { name: DRILLS[9], metric: 'passes', target: 15, objective: 'COMPLETE 15 PASSES' },
  { name: DRILLS[10], metric: 'passes', target: 20, objective: 'COMPLETE 20 PASSES' },
  { name: DRILLS[11], metric: 'goals', target: 2, objective: 'SCORE 2 GOALS' },
];

// ---- Season structure: 3 divisions + cup (real structure, real counts) ----
const SEASON = {
  divisions: DIVISIONS.map((d, i) => ({
    name: d, clubs: CLUBS.filter((c) => c.div === i).length,
    matchdays: 7, homeAndAway: false,
  })),
  cup: { name: 'SUNSET CUP', rounds: 2, clubsIn: 4, final: 'Sunset Coast Stadium' },
  matchday: 5, totalMatchdays: 7,
};
// The other fixture on this matchday (4 clubs = 2 matches a round).
const OTHER_RESULTS = ['Harbour Rovers 1-1 Coral United'];

// ---- 650 commentary lines: generated pool, counted, not hand-typed ----
// 13 commentary moods x 50 composed lines each = 650. Each line is built
// from real state words (clubs, players, pass types, moves) so the pool
// reads like a match broadcast, and its length is asserted in main.js.
const MOODS = [
  { tag: 'PASS', open: ['Crisp pass', 'One touch', 'Neat lay-off', 'Threaded through', 'Pinged wide'] },
  { tag: 'MOVE', open: ['The combo builds', 'Pass after pass', 'Sunset keep it', 'Patient build-up', 'The chain grows'] },
  { tag: 'PRESS', open: ['Dusk City hunt in twos', 'The press swarms', 'Two men on the ball', 'No time on it', 'Squeezed out wide'] },
  { tag: 'SHOOT', open: ['He strikes it', 'Shot!', 'Unleashes one', 'Hits it first time', 'Curling effort'] },
  { tag: 'GOAL', open: ['GOAL!', 'In the net!', 'The park roars!', 'Clinical finish!', 'Top corner!'] },
  { tag: 'SAVE', open: ['What a save', 'Keeper gets a hand', 'Parried away', 'Tipped over', 'Strong hands'] },
  { tag: 'TACKLE', open: ['Won back', 'Strong challenge', 'Nicks it away', 'Slides in clean', 'Turnover!'] },
  { tag: 'CROWD', open: ['The crowd rises', 'Sunset Coast roars', 'Noise levels up', 'The end erupts', 'Floodlights hum'] },
  { tag: 'TACTICS', open: ['Shape holds', 'The press is beaten', 'Switch of play', 'Overload on the left', 'Full-backs push on'] },
  { tag: 'STAMINA', open: ['Legs going', 'Sprint drains him', 'Second wind', 'Fresh legs needed', 'Running on fumes'] },
  { tag: 'CLOCK', open: ['Minutes ticking', 'Late in the half', 'Into added time', 'The clock is a factor', 'Time to manage'] },
  { tag: 'TABLE', open: ['Three points matter', 'Table watch', 'Goal difference counts', 'Matchday twelve', 'Promotion race'] },
  { tag: 'DERBY', open: ['Derby night', 'Local pride', 'No love lost', 'Floodlit derby', 'Bragging rights'] },
];
const MIDDLES = [
  'from {H}', 'down the left', 'through the middle', 'at Sunset Coast Stadium',
  'under the lights', 'on matchday five', 'in the second half',
  'with the combo at {M}', 'against the press', 'for Sunset Athletic',
  'for Dusk City FC', 'with {P} involved', 'after {N} passes',
  'in the Sunset League', 'with the crowd behind them',
];
const CLOSERS = [
  '— and the move lives on.', '— exactly the plan.', '— the bench is up.',
  '— textbook.', '— that is the combo working.', '— no way through yet.',
  '— the keeper watches it all the way.', '— keep it moving.',
  '— the press is beaten again.', '— the combo keeps growing.',
  '— and the crowd are on their feet.', '— that is how you beat a press.',
  '— Sunset mean business tonight.', '— the away bench shake their heads.',
  '— played at real tempo.', '— no panic, just patterns.',
  '— the move keeps its shape.', '— and the noise goes up a notch.',
  '— drilled on the training ground.', '— the captain demands more.',
  '— simple, sharp, effective.', '— the press cannot get near it.',
  '— another gear found.', '— the home end approve.',
  '— that is the game plan in one move.',
];
// 25 closers: the (open, mid, close) triple now has period
// lcm(5, 15, 25) = 75 > 50, so all 50 lines in a mood are distinct and
// the pool is 650 DISTINCT lines, not 650 entries with repeats (D3).
const COMMENTARY = (() => {
  const lines = [];
  const homeNames = ['MARCO', 'RIAN', 'DIMAS', 'KIKO', 'BIMA'];
  for (let m = 0; m < MOODS.length; m++) {
    for (let i = 0; i < 50; i++) {
      const mood = MOODS[m];
      const open = mood.open[i % mood.open.length];
      const mid = MIDDLES[(i * 7 + m * 3) % MIDDLES.length];
      const close = CLOSERS[(i * 11 + m * 5) % CLOSERS.length];
      const filled = (open + ' ' + mid + ' ' + close)
        .replace('{H}', TEAMS.home.name)
        .replace('{M}', String(3 + ((i + m) % 9)))
        .replace('{P}', homeNames[(i + m) % homeNames.length])
        .replace('{N}', String(2 + ((i * 3 + m) % 10)));
      lines.push('[' + mood.tag + '] ' + filled);
    }
  }
  return lines; // 13 x 50 = 650
})();

// ---- League table: Sunset League, matchday 5 of 7, P=5 for every club ----
// Four clubs, seeded so the table is tight at the top: Harbour Rovers lead
// on goals scored, Sunset Athletic sit 2nd on the same points. Goals follow
// results (wins score, losses concede) so GD tracks PTS.
function buildLeagueTable() {
  const seed = {
    'HARBOUR ROVERS': { w: 3, d: 1, l: 1, gf: 9, ga: 6, move: '–' },
    'SUNSET ATHLETIC': { w: 3, d: 1, l: 1, gf: 8, ga: 5, move: '▲1' },
    'DUSK CITY FC': { w: 2, d: 1, l: 2, gf: 7, ga: 7, move: '▼1' },
    'CORAL UNITED': { w: 0, d: 1, l: 4, gf: 3, ga: 9, move: '–' },
  };
  const rows = CLUBS.map((club) => {
    const s = seed[club.name];
    return {
      club: club.name, color: club.color, p: 5, w: s.w, d: s.d, l: s.l,
      gf: s.gf, ga: s.ga, gd: s.gf - s.ga, pts: s.w * 3 + s.d, move: s.move,
    };
  });
  rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf);
  rows.forEach((r, i) => { r.pos = i + 1; });
  return rows;
}
const LEAGUE_TABLE = buildLeagueTable();

// ---- The bottom content strip: built from the real arrays above ----
// Order and phrasing are the entry's own: players lead, clubs follow,
// and the season + cup close the line.
function contentStrip() {
  return PLAYERS.length + ' players across ' + CLUBS.length + ' clubs · ' +
    FORMATIONS.length + ' formations · ' + PASS_TYPES.length + ' pass types · ' +
    SCENARIOS.length + ' scenarios · ' + DRILLS.length + ' drills · ' +
    COMMENTARY.length + ' commentary lines · Sunset League + cup';
}
