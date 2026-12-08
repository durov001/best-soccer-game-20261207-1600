// shots.js — frozen-frame staging for the four dossier screenshots.
// SUNDOWN SEVENS: cover (stage-4 combo), attacking combo (stage 5),
// goal celebration (real goal state), full time (real completed match).
// Each ?shot= preset writes real match state (clock, score, move chain,
// positions, stats, league table) into the live state object, then the
// frame is drawn by the normal renderer — the shots are the game itself,
// paused, never a mock-up painted over it.

function playerByNum(state, team, num) {
  return state.players.find((p) => p.team === team && p.num === num);
}

// Staged stamina is role-based, not a copy of the live-match formula:
// keepers start freshest, strikers most drained, with a small shirt-number
// wobble so no two players in a staged frame share the same number.
const STAGED_STAMINA = { GOALKEEPER: 96, DEFENDER: 88, MIDFIELDER: 84, WINGER: 82, PLAYMAKER: 80, STRIKER: 78, FORWARD: 78 };
function resetPositions(state) {
  state.players.forEach((p) => {
    p.x = p.anchorX; p.y = p.anchorY; p.vx = 0; p.vy = 0;
    p.diveT = 0; p.diveDir = 0;
    p.stamina = STAGED_STAMINA[p.role] - ((p.num * 3) % 7);
  });
}

function setNumbers(state, clockMin, half, home, away) {
  state.clockMin = clockMin;
  state.half = half;
  state.score.home = home;
  state.score.away = away;
}

function setStats(state, h, a) {
  state.stats.home.shots = h.shots; state.stats.away.shots = a.shots;
  state.stats.home.onTarget = h.onTarget; state.stats.away.onTarget = a.onTarget;
  state.stats.home.passes = h.passes; state.stats.away.passes = a.passes;
  state.stats.home.passesOk = h.passesOk; state.stats.away.passesOk = a.passesOk;
  state.stats.home.possSec = h.poss; state.stats.away.possSec = a.poss;
  state.stats.home.longestMove = h.longestMove || 0;
  state.stats.away.longestMove = a.longestMove || 0;
  state.stats.home.tackles = h.tackles || 0; state.stats.away.tackles = a.tackles || 0;
  state.stats.home.saves = h.saves || 0; state.stats.away.saves = a.saves || 0;
  state.stats.home.interceptions = h.interceptions || 0;
  state.stats.away.interceptions = a.interceptions || 0;
}
// The staged full-time table must show the result: bump the two clubs
// (W/D/L, GF/GA, GD, PTS, P) and re-sort, like a real endMatch does.
function applyStagedResult(state) {
  const bump = (name, gf, ga) => {
    const row = state.table.find((r) => r.club === name);
    if (!row) return;
    row.gf += gf; row.ga += ga; row.gd = row.gf - row.ga;
    if (gf > ga) row.w++;
    else if (gf === ga) row.d++;
    else row.l++;
    row.p = row.w + row.d + row.l;
    row.pts = row.w * 3 + row.d;
  };
  bump('SUNSET ATHLETIC', state.score.home, state.score.away);
  bump('DUSK CITY FC', state.score.away, state.score.home);
  state.table.sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf);
  state.table.forEach((r, i) => { r.pos = i + 1; });
  state.matchday = (state.matchday || SEASON.matchday) + 1;
}

// COVER — broadcast play, 61:40, 2-1, MOVE 11, dotted pass lane, 2-MAN PRESS.
function stageCover(state) {
  resetPositions(state);
  setNumbers(state, 61 + 40 / 60, 2, 2, 1);
  setStats(state,
    { shots: 9, onTarget: 5, passes: 88, passesOk: 74, poss: 2050 },
    { shots: 6, onTarget: 2, passes: 71, passesOk: 55, poss: 1690 });
  state.scorers = [
    { team: 'home', name: 'MARCO', num: 7, minute: 16, stage: 'RHYTHM', passes: 3 },
    { team: 'away', name: 'NOOR', num: 7, minute: 38, stage: 'BREAKING LINES', passes: 4 },
    { team: 'home', name: 'KIKO', num: 6, minute: 57, stage: 'GOLDEN HOUR ATTACK', passes: 6 },
  ];
  state.move = 11; state.moveTeam = 'home'; state.longestMove = 11;
  state.combo = 64; state.comboCount = 11;
  state.lastPassType = 'switch of play';
  state.wonBack = 17;
  state.stamina = 72;
  state.time = 1.3;
  state.crowdEnergy = 0.7;
  state.camera = { mode: 'wide', zoom: 1, cx: PITCH_W / 2, cy: PITCH_H / 2 };
  // Midfield shape: carrier + pass lane running down the middle.
  const fenn = playerByNum(state, 'home', 6);
  const marlowe = playerByNum(state, 'home', 7);
  const kestrel = playerByNum(state, 'home', 4);
  const corvin = playerByNum(state, 'home', 5);
  fenn.x = 52; fenn.y = 40; fenn.faceX = 0.4; fenn.faceY = 1;
  marlowe.x = 46; marlowe.y = 30; marlowe.faceX = 1; marlowe.faceY = 0.3;
  kestrel.x = 38; kestrel.y = 44; kestrel.faceX = 1; kestrel.faceY = -0.2;
  corvin.x = 72; corvin.y = 34; corvin.faceX = 1; corvin.faceY = 0;
  const larkin = playerByNum(state, 'away', 4);
  const quill = playerByNum(state, 'away', 7);
  larkin.x = 50; larkin.y = 37; larkin.faceX = -1; larkin.faceY = 0;
  quill.x = 53.5; quill.y = 42.5; quill.faceX = -1; quill.faceY = 0;
  state.controlled = fenn;
  state.ball.owner = null;
  state.ball.x = 51; state.ball.y = 39;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
  // Long dotted lane: FENN switches it to CORVIN up the middle.
  state.ball.passTarget = corvin; state.ball.passTeam = 'home';
  state.ball.shotTeam = null;
  state.ball.trail = [{ x: 52, y: 40 }, { x: 58, y: 38 }, { x: 64, y: 36 }];
  state.twoManPress = true;
  state.mode = 'play';
  state.message = '';
  state.messageT = 0;
  state.caption = '';
  state.shotMode = 'cover';
  state.frozen = true;
}

// COMBO — close behind-play camera, COMBO 10, huge thesis text, minimap.
function stageMove(state) {
  resetPositions(state);
  setNumbers(state, 74 + 17 / 60, 2, 0, 0);
  setStats(state,
    { shots: 7, onTarget: 3, passes: 104, passesOk: 89, poss: 2500 },
    { shots: 5, onTarget: 1, passes: 82, passesOk: 60, poss: 2050 });
  state.scorers = [];
  state.move = 10; state.moveTeam = 'home'; state.longestMove = 10;
  state.combo = 90; state.comboCount = 10;
  state.shotTag = 'SHOT 94 km/h · ROSE TO 1.8 m'; state.shotTagT = 99;
  state.lastPassType = 'short pass';
  state.wonBack = 10;
  state.stamina = 76;
  state.time = 0.8;
  state.crowdEnergy = 0.55;
  // Close 2D follow-cam on the ball (zoom 1.7, focus 88,34): the carrier
  // stays big like the original V5, and the attacking goal stays complete
  // in frame with margin — the flat 2D net needs no wide pull-back.
  state.camera = { mode: 'close', zoom: 1.7, cx: 88, cy: 34 };
  const marlowe = playerByNum(state, 'home', 4);
  const fenn = playerByNum(state, 'home', 6);
  const corvin = playerByNum(state, 'home', 7);
  const kestrel = playerByNum(state, 'home', 5);
  marlowe.x = 76; marlowe.y = 36; marlowe.faceX = 1; marlowe.faceY = 0.2;
  fenn.x = 70; fenn.y = 44; fenn.faceX = 1; fenn.faceY = -0.3;
  corvin.x = 88; corvin.y = 34; corvin.faceX = 1; corvin.faceY = 0;
  kestrel.x = 64; kestrel.y = 30; kestrel.faceX = 1; kestrel.faceY = 0.4;
  const quill = playerByNum(state, 'away', 7);
  const dunne = playerByNum(state, 'away', 6);
  const bramble = playerByNum(state, 'away', 1);
  quill.x = 74; quill.y = 33; quill.faceX = -1; quill.faceY = 0;
  dunne.x = 79; dunne.y = 41; dunne.faceX = -1; dunne.faceY = 0;
  bramble.x = 102.5; bramble.y = 34; bramble.faceX = -1; bramble.faceY = 0;
  state.controlled = marlowe;
  state.ball.owner = null;
  state.ball.x = 75; state.ball.y = 35.5;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
  state.ball.passTarget = corvin; state.ball.passTeam = 'home';
  state.ball.shotTeam = null;
  state.ball.trail = [{ x: 75, y: 35.5 }, { x: 79, y: 35 }, { x: 83, y: 34.5 }];
  state.twoManPress = true;
  state.mode = 'play';
  state.message = '';
  state.messageT = 0;
  state.caption = '';
  state.shotMode = 'move';
  state.frozen = true;
}

// GOAL — tight goal camera, the park-roars moment, confetti, diving keeper.
function stageGoal(state) {
  resetPositions(state);
  setNumbers(state, 86 + 55 / 60, 2, 1, 1);
  setStats(state,
    { shots: 11, onTarget: 6, passes: 122, passesOk: 98, poss: 2900 },
    { shots: 8, onTarget: 3, passes: 96, passesOk: 70, poss: 2350 });
  state.scorers = [
    { team: 'away', name: 'NOOR', num: 7, minute: 44, stage: 'RHYTHM', passes: 3 },
    { team: 'home', name: 'MARCO', num: 7, minute: 86, stage: 'BREAKING LINES', passes: 5 },
  ];
  state.move = 5; state.moveTeam = 'home'; state.longestMove = 10;
  state.combo = 45; state.comboCount = 5;
  state.goalBanner = "GOAL! #7 MARCO 86' — finishes a BREAKING LINES · 5 passes · +12% sharper";
  state.goalStage = 'BREAKING LINES'; state.goalPasses = 5;
  state.lastPassType = 'short pass';
  state.wonBack = 19;
  state.stamina = 66;
  state.time = 1.6;
  state.crowdEnergy = 1;
  // Tight goal camera (zoom 2.0, focus 96,34): the flat 2D net fits whole
  // with margin at this zoom — no wide pull-back needed.
  state.camera = { mode: 'goal', zoom: 2.0, cx: 96, cy: 34 };
  const marlowe = playerByNum(state, 'home', 7);
  const corvin = playerByNum(state, 'home', 6);
  const bramble = playerByNum(state, 'away', 1);
  const wren = playerByNum(state, 'away', 3);
  // WREN's anchor puts his head over the stadium tag at this zoom —
  // drop him down the pitch so the stadium tag stays clean, and far
  // enough that his label clears the mechanic cards (which end at y 132).
  wren.x = 80; wren.y = 28;
  marlowe.x = 84; marlowe.y = 30; marlowe.faceX = 1; marlowe.faceY = 0.2;
  corvin.x = 90; corvin.y = 40; corvin.faceX = 1; corvin.faceY = -0.2;
  // Keeper mid-dive the wrong way (down, away from the ball) — close to
  // the line so he reads as inside the standing frame, not beside it.
  bramble.x = 103.5; bramble.y = 38;
  bramble.diveT = 0.55; bramble.diveDir = 1; bramble.faceX = -1;
  state.controlled = marlowe;
  state.goalScorer = marlowe;
  state.ball.owner = null;
  // Ball low and central in the flat net (102.5,34) so it reads as inside
  // the goalmouth, not floating above it.
  state.ball.x = 102.5; state.ball.y = 34;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 6; state.ball.vz = 0;
  state.ball.passTarget = null; state.ball.shotTeam = null;
  state.ball.trail = [{ x: 88, y: 31 }, { x: 96, y: 32.5 }, { x: 102.5, y: 34 }];
  state.twoManPress = false;
  state.mode = 'goal';
  state.goalT = 99;
  state.message = state.goalBanner;
  state.messageT = 99;
  spawnConfetti(state, true);
  state.caption = '';
  state.shotMode = 'goal';
  state.frozen = true;
}

// FULLTIME — results screen + league table from real match state.
function stageFulltime(state) {
  resetPositions(state);
  setNumbers(state, MATCH_MINUTES, 2, 2, 0);
  setStats(state,
    { shots: 9, onTarget: 4, passes: 149, passesOk: 98, poss: 1485, longestMove: 12, tackles: 6, saves: 1, interceptions: 5 },
    { shots: 5, onTarget: 2, passes: 120, passesOk: 88, poss: 1815, longestMove: 9, tackles: 8, saves: 3, interceptions: 7 });
  state.scorers = [
    { team: 'home', name: 'MARCO', num: 7, minute: 16, stage: 'RHYTHM', passes: 3 },
    { team: 'home', name: 'KIKO', num: 6, minute: 70, stage: 'GOLDEN HOUR ATTACK', passes: 6 },
  ];
  state.move = 0; state.moveTeam = null; state.longestMove = 12;
  state.combo = 0; state.comboCount = 0;
  state.lastPassType = 'through ball';
  state.wonBack = 20;
  state.stamina = 75;
  state.time = 2.2;
  state.crowdEnergy = 0.9;
  state.camera = { mode: 'wide', zoom: 1, cx: PITCH_W / 2, cy: PITCH_H / 2 };
  state.ball.owner = null;
  state.ball.x = PITCH_W / 2; state.ball.y = PITCH_H / 2;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
  state.ball.passTarget = null; state.ball.shotTeam = null;
  state.ball.trail = [];
  state.twoManPress = false;
  state.mode = 'fulltime';
  applyStagedResult(state);
  state.potm = playerByNum(state, 'home', 7);
  state.message = '';
  state.messageT = 0;
  state.caption = '';
  spawnConfetti(state, true);
  state.shotMode = 'fulltime';
  state.frozen = true;
}

function applyShotPreset(state, shot) {
  state.message = '';
  state.messageT = 0;
  if (shot === 'cover') stageCover(state);
  else if (shot === 'move') stageMove(state);
  else if (shot === 'goal') stageGoal(state);
  else if (shot === 'fulltime') stageFulltime(state);
}
