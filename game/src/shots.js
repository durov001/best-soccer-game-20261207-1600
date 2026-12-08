// shots.js — deterministic staged states for real renders of the game's own code.
// ?shot=cover | play | bend | final — each uses a fixed seed, so the same URL
// always renders the same frame. All states are real game states (a free kick
// is a real mode, a full-time card is a real mode), never a fake overlay.

function playerByNum(state, teamKey, num) {
  return state.players.find((p) => p.team === teamKey && p.num === num);
}

function placeFormation(state) {
  state.players.forEach((p) => {
    p.x = p.anchorX; p.y = p.anchorY; p.vx = 0; p.vy = 0;
    p.isWall = false; p.diveT = 0; p.diveDir = 0;
    p.faceX = TEAMS[p.team].attackDir; p.faceY = 0;
    p.stamina = 78 + ((p.num * 7) % 18);
  });
}

function setMatchNumbers(state, clockMin, half, homeScore, awayScore) {
  state.clockMin = clockMin;
  state.half = half;
  state.score.home = homeScore;
  state.score.away = awayScore;
}

function setCommonStats(state) {
  state.stats.home.shots = 8; state.stats.away.shots = 6;
  state.stats.home.passes = 22; state.stats.away.passes = 14;
  state.stats.home.passesOk = 19; state.stats.away.passesOk = 12;
  state.stats.home.bends = 2; state.stats.away.bends = 1;
  state.stats.home.wallsBeaten = 1; state.stats.away.wallsBeaten = 0;
  state.scorers = [
    { team: 'home', name: 'VOSS', num: 9, minute: 23 },
    { team: 'away', name: 'CALLOW', num: 9, minute: 44 },
    { team: 'home', name: 'LINDE', num: 11, minute: 61 },
  ];
  state.possession.home = 54; state.possession.away = 46;
}

// The signature frame: a free kick with a 3-man wall. The ball is mid-arc,
// curling round the wall into the top corner; the keeper is set and beaten.
function stageCoverShot(state) {
  placeFormation(state);
  setMatchNumbers(state, 78 + 35 / 60, 2, 2, 1);
  setCommonStats(state);
  state.time = 1.3;
  state.crowdWave = 1;
  state.crowdEnergy = 0.85;
  const spotX = 970, spotY = 300;
  const shooter = playerByNum(state, 'home', 9);
  const wallNums = [5, 8, 10];
  const wall = wallNums.map((n, i) => {
    const w = playerByNum(state, 'away', n);
    w.x = spotX + 108;
    w.y = spotY + (i - 1) * 17;
    w.isWall = true;
    w.faceX = -1; w.faceY = 0;
    return w;
  });
  const keeper = playerByNum(state, 'away', 1);
  keeper.x = PITCH.x + PITCH.w - 16;
  keeper.y = 322;
  keeper.faceX = -1;
  shooter.x = spotX - 40;
  shooter.y = spotY + 18;
  shooter.faceX = 1; shooter.faceY = -0.2;
  state.controlled = shooter;
  state.freekick = { team: 'home', spotX, spotY, wall, shooter, taken: true };
  state.mode = 'freekick';
  state.charge = 1;
  state.charging = true;
  // Ball near the corner: simulate the real bend from the spot, take the
  // 80% point — past the wall, rising into the top corner, keeper beaten,
  // clear of the keeper's tags.
  const pts = simulateCurvePath(state);
  const idx = Math.floor(pts.length * 0.8);
  const mid = pts[Math.min(idx, pts.length - 1)];
  state.ball.x = mid.x; state.ball.y = mid.y;
  // High enough to clear the keeper's name label: at z 16 the ball sat on
  // the G of GOALKEEPER (same class as D4). At 24 it rides just above the
  // label, still tight into the top corner.
  state.ball.z = 24; state.ball.vz = -50;
  state.ball.vx = 260; state.ball.vy = -60;
  state.ball.owner = null;
  state.ball.shotTeam = 'home';
  state.ball.shooter = shooter;
  state.ball.curve = (MAX_CURVE_DEG * Math.PI) / 180;
  state.ball.curveApplied = state.ball.curve * 0.8;
  state.ball.trail = pts.slice(0, Math.min(idx, pts.length - 1));
  state.ball.passTarget = null;
  state.bendLabel = 'CURVE +38°';
  state.caption = CAPTIONS.freeKick;
  state.captionT = 99;
  state.shotMode = 'cover';
  state.frozen = true;
}

// Open play: a pass travelling between two Meridian players, a press on,
// chain 3, shape 82% — every completeness proof in one frame.
function stagePlayShot(state) {
  placeFormation(state);
  setMatchNumbers(state, 34 + 12 / 60, 1, 1, 0);
  state.time = 0.8;
  state.crowdWave = 0;
  state.crowdEnergy = 0.3;
  state.stats.home.shots = 4; state.stats.away.shots = 2;
  state.stats.home.passes = 16; state.stats.away.passes = 11;
  state.stats.home.passesOk = 14; state.stats.away.passesOk = 9;
  state.stats.home.bends = 1; state.stats.away.bends = 0;
  state.stats.home.wallsBeaten = 0; state.stats.away.wallsBeaten = 0;
  state.scorers = [{ team: 'home', name: 'VOSS', num: 9, minute: 23 }];
  state.possession.home = 55; state.possession.away = 45;
  state.passChain = 3;
  state.passChainTeam = 'home';
  state.shapeHome = 82;
  state.shapeAway = 61;
  const okafor = playerByNum(state, 'home', 7);
  const linde = playerByNum(state, 'home', 11);
  const voss = playerByNum(state, 'home', 9);
  okafor.x = 560; okafor.y = 250; okafor.faceX = 1; okafor.faceY = 0.4;
  linde.x = 790; linde.y = 430; linde.faceX = 1; linde.faceY = -0.2;
  voss.x = 880; voss.y = 320; voss.faceX = 1; voss.faceY = 0;
  const solen = playerByNum(state, 'away', 8);
  solen.x = 636; solen.y = 312; solen.stamina = 61;
  solen.faceX = -1; solen.faceY = -0.3;
  const callow = playerByNum(state, 'away', 9);
  callow.x = 730; callow.y = 288;
  state.controlled = okafor;
  state.ball.owner = null;
  state.ball.x = 668; state.ball.y = 336;
  state.ball.vx = 300; state.ball.vy = 130;
  state.ball.z = 0; state.ball.vz = 0;
  state.ball.shotTeam = null; state.ball.curve = 0;
  state.ball.passTarget = linde; state.ball.passTeam = 'home';
  state.ball.trail = [{ x: 600, y: 292, z: 0 }, { x: 634, y: 314, z: 0 }, { x: 668, y: 336, z: 0 }];
  state.ball.lastTouch = 'home';
  state.mode = 'play';
  state.caption = 'Meridian move it — pass 3 in the chain, shape 82%.';
  state.captionT = 99;
  state.shotMode = 'play';
  state.frozen = true;
}

// The mechanic, close: same free kick as the cover, ball just leaving the
// foot, keeper diving the WRONG way, TOP CORNER labelled. Camera zooms in.
function stageBendShot(state) {
  placeFormation(state);
  setMatchNumbers(state, 78 + 35 / 60, 2, 2, 1);
  setCommonStats(state);
  state.time = 1.3;
  state.crowdWave = 0.6;
  state.crowdEnergy = 0.7;
  const spotX = 970, spotY = 300;
  const shooter = playerByNum(state, 'home', 9);
  const wallNums = [5, 8, 10];
  const wall = wallNums.map((n, i) => {
    const w = playerByNum(state, 'away', n);
    w.x = spotX + 108;
    w.y = spotY + (i - 1) * 17;
    w.isWall = true;
    w.faceX = -1; w.faceY = 0;
    return w;
  });
  // Keeper mid-dive the wrong way: down toward the bottom corner, off his
  // line so the bend close-up keeps him and his label inside the frame.
  const keeper = playerByNum(state, 'away', 1);
  keeper.x = PITCH.x + PITCH.w - 60;
  keeper.y = 386;
  keeper.diveT = 0.45;
  keeper.diveDir = 1;
  keeper.faceX = -1;
  shooter.x = spotX - 26;
  shooter.y = spotY + 10;
  shooter.faceX = 1; shooter.faceY = -0.2;
  state.controlled = shooter;
  state.freekick = { team: 'home', spotX, spotY, wall, shooter, taken: true };
  state.mode = 'freekick';
  state.charge = 1;
  state.charging = true;
  const pts = simulateCurvePath(state);
  const first = pts[Math.min(3, pts.length - 1)];
  state.ball.x = first.x; state.ball.y = first.y;
  state.ball.z = 6; state.ball.vz = 170;
  state.ball.vx = 420; state.ball.vy = -90;
  state.ball.owner = null;
  state.ball.shotTeam = 'home';
  state.ball.shooter = shooter;
  state.ball.curve = (MAX_CURVE_DEG * Math.PI) / 180;
  state.ball.curveApplied = 0.08;
  state.ball.trail = pts.slice(0, Math.min(4, pts.length));
  state.ball.passTarget = null;
  state.bendLabel = 'CURVE +38°';
  state.caption = CAPTIONS.shotCharged;
  state.captionT = 99;
  state.shotMode = 'bend';
  state.frozen = true;
}

// Full time: the result card over the pitch, real stats, crowd erupting.
function stageFinalShot(state) {
  placeFormation(state);
  setMatchNumbers(state, 90, 2, 2, 1);
  state.time = 2.2;
  state.crowdWave = 1;
  state.crowdEnergy = 1;
  state.stats.home.shots = 14; state.stats.away.shots = 9;
  state.stats.home.passes = 36; state.stats.away.passes = 27;
  state.stats.home.passesOk = 31; state.stats.away.passesOk = 22;
  state.stats.home.bends = 2; state.stats.away.bends = 1;
  state.stats.home.wallsBeaten = 1; state.stats.away.wallsBeaten = 0;
  state.stats.home.onTarget = 6; state.stats.away.onTarget = 4;
  state.scorers = [
    { team: 'home', name: 'VOSS', num: 9, minute: 23 },
    { team: 'away', name: 'CALLOW', num: 9, minute: 44 },
    { team: 'home', name: 'LINDE', num: 11, minute: 89 },
  ];
  state.possession.home = 54; state.possession.away = 46;
  state.passChain = 0;
  state.shapeHome = 74;
  state.shapeAway = 58;
  const voss = playerByNum(state, 'home', 9);
  voss.stamina = 41;
  state.controlled = voss;
  state.ball.owner = null;
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = GOAL_CY;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0;
  state.ball.shotTeam = null; state.ball.curve = 0;
  state.ball.trail = [];
  spawnConfetti(state, PITCH.x + PITCH.w / 2, GOAL_CY);
  state.mode = 'fulltime';
  state.caption = CAPTIONS.fullTime;
  state.captionT = 99;
  state.shotMode = 'final';
  state.frozen = true;
}

function applyShotPreset(state, shot) {
  // Staged frames are frozen: no centre message, no ticking timers.
  state.message = '';
  state.messageT = 0;
  if (shot === 'cover') stageCoverShot(state);
  else if (shot === 'play') stagePlayShot(state);
  else if (shot === 'bend') stageBendShot(state);
  else if (shot === 'final') stageFinalShot(state);
}
