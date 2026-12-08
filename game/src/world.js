// world.js — match simulation for SUNDOWN SEVENS: 7v7, 150-second match,
// Golden Hour Combos (0-100 points, 5 stages, anti-farm rules), press,
// shooting with the combo bonus, stamina, goals, stats, full-time table.
// All numbers on screen come from this state — nothing is hard-coded in render.

function createMatchState(seed) {
  const rng = mulberry32(seed || 20261207);
  const state = {
    seed, rng,
    mode: 'menu',           // menu | intro | play | goal | halftime | fulltime
    paused: false, frozen: false, // frozen = staged shot, no updates
    introT: 0,              // team-intro countdown before kickoff
    time: 0,                // real seconds since kickoff
    clockMin: 0,            // match minutes (float)
    half: 1,
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH_W / 2, y: PITCH_H / 2, z: 0, vx: 0, vy: 0, vz: 0,
            owner: null, passTarget: null, passTeam: null, shotTeam: null,
            shooter: null, trail: [], lastTouch: 'home' },
    controlled: null,
    move: 0,                // current combo pass count (passes in this combo)
    moveTeam: null,
    combo: 0,               // Golden Hour Combo points, 0-100 (blueprint §4)
    comboCount: 0,          // passes in the current combo (same as move)
    comboIdleT: 0,          // seconds since the last completed pass
    lastPassPair: null,     // 'carrierNum-receiverNum' of the last pass
    lastPassTime: -99,
    pairStreak: 0,          // consecutive passes on the same pair
    shootCharge: 0,         // 0..1 while K / RMB is held
    shotTag: '', shotTagT: 0, // 'SHOT 94 km/h · ROSE TO 1.8 m' after a shot
    goalBanner: '',         // full GOAL! line incl. scorer, stage, passes
    goalStage: '', goalPasses: 0,
    longestMove: 0,
    lastPassType: 'short pass',
    lastPasser: null,
    wonBack: 0,             // balls won back by pressing (home)
    pressT: 0,              // press burst timer
    pressActive: false,
    manualSwitchT: 0,       // seconds the auto-switch stays off after Q/Tab
    twoManPress: false,
    stamina: 100,           // controlled player's stamina %
    scorers: [],            // {team, name, num, minute}
    stats: {
      home: { shots: 0, onTarget: 0, passes: 0, passesOk: 0, possSec: 0,
              interceptions: 0, tackles: 0, saves: 0 },
      away: { shots: 0, onTarget: 0, passes: 0, passesOk: 0, possSec: 0,
              interceptions: 0, tackles: 0, saves: 0 },
    },
    goalT: 0,               // goal celebration timer
    goalScorer: null,
    confetti: [],
    message: '', messageT: 0,
    caption: '', captionT: 0,
    commentaryIdx: 0,
    camera: { mode: 'wide', zoom: 1, cx: PITCH_W / 2, cy: PITCH_H / 2 },
    shotMode: null,         // cover | move | goal | fulltime (staged)
    crowdEnergy: 0.35,
    // Per-match copy of the seeded table: endMatch writes the result into
    // it, so it must not alias the module-level LEAGUE_TABLE.
    table: LEAGUE_TABLE.map((r) => ({ ...r })),
    matchday: null,         // null = SEASON.matchday; endMatch ticks it over
    potm: null,
    // Menu picks (D4): formation / scenario / drill, applied by startMatch.
    formationIdx: 0,
    scenarioIdx: -1,        // -1 = plain league match
    drillIdx: -1,           // -1 = no drill
    scenarioName: null,
    objective: '',           // scenario objective line, shown during play
    scenarioResult: '',
    drill: null,            // {idx, name, metric, target, count, done}
    sprintDist: 0,          // world units sprinted (Transition Sprints drill)
    typeCounts: { through: 0, cross: 0, onetwo: 0, switch: 0 },
    menuZones: [],          // click zones drawn by drawMenu (menu mode only)
  };
  for (const side of ['home', 'away']) {
    for (const s of SQUADS[side]) {
      const ax = s.anchor[0] * PITCH_W;
      const ay = s.anchor[1] * PITCH_H;
      const x = side === 'home' ? ax : PITCH_W - ax;
      state.players.push({
        team: side, num: s.num, name: s.name, role: s.role, spd: s.spd,
        anchorX: x, anchorY: ay, x, y: ay, vx: 0, vy: 0,
        faceX: TEAMS[side].attackDir, faceY: 0, receiveT: -99,
        stamina: 82 + ((s.num * 7) % 16),
        diveT: 0, diveDir: 0, diveHold: 0,
      });
    }
  }
  state.controlled = state.players.find((p) => p.team === 'home' && p.num === 7);
  state.ball.owner = state.controlled;
  return state;
}

function kickoff(state, team) {
  state.players.forEach((p) => {
    p.x = p.anchorX; p.y = p.anchorY; p.vx = 0; p.vy = 0; p.diveT = 0;
    p.faceX = TEAMS[p.team].attackDir; p.faceY = 0;
  });
  const kickTaker = state.players.find((p) => p.team === team && p.num === 7);
  state.ball.x = PITCH_W / 2; state.ball.y = PITCH_H / 2; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.owner = kickTaker; state.ball.passTarget = null; state.ball.shotTeam = null;
  state.ball.trail = [];
  kickTaker.receiveT = 0;
  state.move = 0; state.moveTeam = team;
  state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
  state.lastPassPair = null; state.lastPassTime = -99; state.pairStreak = 0;
  state.shootCharge = 0; state.shotTag = ''; state.shotTagT = 0;
  state.controlled = team === 'home'
    ? state.players.find((p) => p.team === 'home' && p.num === 7)
    : state.players.find((p) => p.team === 'home' && p.num === 6);
}

function startMatch(state) {
  // TEAM_INTRO first (badges + fixture, ~2.5 s, skippable with Enter);
  // the clock only starts when play begins.
  state.mode = 'intro';
  state.introT = 2.5;
  state.clockMin = 0; state.time = 0; state.half = 1;
  state.score.home = 0; state.score.away = 0;
  state.scorers = []; state.longestMove = 0; state.wonBack = 0;
  state.sprintDist = 0; state.manualSwitchT = 0;
  state.typeCounts = { through: 0, cross: 0, onetwo: 0, switch: 0 };
  state.stats.home = { shots: 0, onTarget: 0, passes: 0, passesOk: 0, possSec: 0, longestMove: 0,
    interceptions: 0, tackles: 0, saves: 0 };
  state.stats.away = { shots: 0, onTarget: 0, passes: 0, passesOk: 0, possSec: 0, longestMove: 0,
    interceptions: 0, tackles: 0, saves: 0 };
  state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
  state.lastPassPair = null; state.lastPassTime = -99; state.pairStreak = 0;
  state.message = 'SUNSET ATHLETIC vs DUSK CITY FC — SUNSET COAST STADIUM';
  state.messageT = 3;
  // The menu's formation pick re-anchors the XI before kickoff.
  applyFormation(state, state.formationIdx || 0);
  kickoff(state, 'home');
  // Scenario pick: start from a real late-game situation, not 0-0.
  state.scenarioName = null; state.objective = ''; state.scenarioResult = '';
  if (state.scenarioIdx >= 0) {
    const p = scenarioPreset(state.scenarioIdx);
    state.score.home = p.home; state.score.away = p.away;
    state.clockMin = p.clock; state.half = 2;
    state.scenarioName = SCENARIOS[state.scenarioIdx];
    state.objective = p.objective;
    state.message = state.scenarioName.toUpperCase() + ' — ' + p.objective;
    state.messageT = 4;
  }
  // Drill pick: a measurable training objective tracked over the match.
  state.drill = null;
  if (state.drillIdx >= 0) {
    const d = DRILL_DEFS[state.drillIdx];
    state.drill = { idx: state.drillIdx, name: d.name, metric: d.metric,
      target: d.target, count: 0, done: false };
  }
}

// Formation anchors are back-to-front slots; players are assigned in role
// order (defenders first, striker last) so the shape genuinely changes.
const ROLE_RANK = { GOALKEEPER: -1, DEFENDER: 0, MIDFIELDER: 1, WINGER: 2, PLAYMAKER: 3, STRIKER: 4, FORWARD: 4 };
function applyFormation(state, idx) {
  const anchors = FORMATION_ANCHORS[idx] || FORMATION_ANCHORS[0];
  for (const side of ['home', 'away']) {
    const out = teamOf(state, side).filter((p) => p.role !== 'GOALKEEPER')
      .sort((a, b) => ROLE_RANK[a.role] - ROLE_RANK[b.role] || a.num - b.num);
    out.forEach((p, i) => {
      const a = anchors[i % anchors.length];
      p.anchorX = side === 'home' ? a[0] * PITCH_W : PITCH_W - a[0] * PITCH_W;
      p.anchorY = a[1] * PITCH_H;
    });
  }
}

function teamOf(state, key) { return state.players.filter((p) => p.team === key); }
function gkOf(state, key) { return state.players.find((p) => p.team === key && p.role === 'GOALKEEPER'); }

function shootBonus(state) { return shootBonusFor(state.combo); }

// The goal probability the shot resolution below uses: base from distance
// to the goal-mouth centre, plus the move bonus. Exposed so the HUD can
// show the live xG of the next shot (same number the game itself uses).
function shotXG(state, fromX, fromY, team) {
  const dir = TEAMS[team].attackDir;
  const gx = dir > 0 ? PITCH_W : 0;
  const d0 = Math.max(1, dist(fromX, fromY, gx, PITCH_H / 2));
  const base = clamp(0.62 - d0 * 0.008, 0.18, 0.6);
  return clamp(base + shootBonusFor(state.combo), 0, 0.92);
}

function nearestTeammateTo(state, team, x, y, exclude) {
  let best = null; let bd = 1e9;
  for (const p of teamOf(state, team)) {
    if (p === exclude || p.role === 'GOALKEEPER') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// --- actions ---------------------------------------------------------------
// Golden Hour Combo gain for one pass (blueprint §4, computed at pass time
// when the carrier and the receiver are both known). Base +6; open space
// +4; progressive (≥25% of the pitch toward goal) +6; line-breaking
// (through ≥2 opponents) +8; first-time (within 1.5 s of receiving) +4;
// capped at +20. Anti-farm: same pair within 3 s = half points; the same
// pair 3x in a row = 0; sideways/back passes in the own half cap at +2.
function comboGainFor(state, carrier, mate) {
  const team = carrier.team;
  const dir = TEAMS[team].attackDir;
  const fwd = (mate.x - carrier.x) * dir;
  const foes = teamOf(state, team === 'home' ? 'away' : 'home');
  const open = !foes.some((p) => dist(p.x, p.y, mate.x, mate.y) < 7);
  const progressive = fwd >= PITCH_W * 0.25;
  const between = foes.filter((p) => (p.x - carrier.x) * dir > 0 && (mate.x - p.x) * dir > 0).length;
  const lineBreak = between >= 2;
  const firstTime = (state.time - (carrier.receiveT || -99)) < 1.5;
  let gain = 6;
  if (open) gain += 4;
  if (progressive) gain += 6;
  if (lineBreak) gain += 8;
  if (firstTime) gain += 4;
  gain = Math.min(gain, 20);
  const pairKey = carrier.num + '-' + mate.num;
  if (pairKey === state.lastPassPair) state.pairStreak++;
  else { state.pairStreak = 1; state.lastPassPair = pairKey; }
  if (state.pairStreak >= 3) gain = 0;
  else if (state.pairStreak >= 2 && state.time - state.lastPassTime < 3) gain = Math.round(gain / 2);
  const ownHalf = (carrier.x - PITCH_W / 2) * dir < 0;
  if (fwd <= 0 && ownHalf) gain = Math.min(gain, 2);
  state.lastPassTime = state.time;
  const kind = lineBreak ? 'LINE BROKEN' : open ? 'SPACE CREATED' : 'NICE PASS';
  return { gain, kind, lineBreak, open, progressive };
}

function doPass(state, targetX, targetY, through) {
  const carrier = state.ball.owner;
  if (!carrier || state.mode !== 'play' || state.ball.passTarget) return false;
  const team = carrier.team;
  let mate;
  if (through) {
    // Through pass: the furthest-forward teammate in the aim direction.
    const ax = targetX - carrier.x, ay = targetY - carrier.y;
    const al = Math.hypot(ax, ay) || 1;
    let best = -1e9;
    for (const p of teamOf(state, team)) {
      if (p === carrier || p.role === 'GOALKEEPER') continue;
      const dx = p.x - carrier.x, dy = p.y - carrier.y;
      const fwd = dx * TEAMS[team].attackDir;
      const align = (dx * ax + dy * ay) / (Math.hypot(dx, dy) * al + 0.001);
      const score = fwd + align * 12;
      if (align > 0.2 && score > best) { best = score; mate = p; }
    }
    if (!mate) mate = nearestTeammateTo(state, team, targetX, targetY, carrier);
  } else {
    mate = nearestTeammateTo(state, team, targetX, targetY, carrier);
  }
  if (!mate) return false;
  const d = dist(carrier.x, carrier.y, mate.x, mate.y);
  const isReturn = state.lastPasser === mate;
  const isCross = Math.abs(mate.x - carrier.x) < 8 && Math.abs(mate.y - carrier.y) > 26;
  const isFwd = (mate.x - carrier.x) * TEAMS[team].attackDir > 6;
  const type = through ? PASS_TYPES[2] : passTypeFor(d, isCross, isFwd, isReturn);
  state.lastPassType = type.name;
  state.stats[team].passes++;
  // Combo gain is fixed at release; it is banked only if the pass arrives.
  const cg = comboGainFor(state, carrier, mate);
  state.ball.passGain = cg.gain;
  state.ball.passKind = cg.kind;
  state.ball.owner = null;
  state.ball.passTarget = mate;
  state.ball.passTeam = team;
  state.ball.lastTouch = team;
  const leadX = mate.x + mate.vx * 0.25;
  const leadY = mate.y + mate.vy * 0.25;
  const dd = Math.max(1, dist(carrier.x, carrier.y, leadX, leadY));
  state.ball.vx = (leadX - carrier.x) / dd * PASS_SPEED;
  state.ball.vy = (leadY - carrier.y) / dd * PASS_SPEED;
  state.ball.z = 0; state.ball.vz = 0;
  state.lastPasser = carrier;
  state.ball.trail = [{ x: carrier.x, y: carrier.y }];
  if (typeof Sfx !== 'undefined') { try { Sfx.pass(); } catch (e) {} }
  return true;
}

function doShoot(state) {
  const carrier = state.ball.owner;
  if (!carrier || state.mode !== 'play' || state.ball.passTarget) return false;
  const team = carrier.team;
  const dir = TEAMS[team].attackDir;
  const gx = dir > 0 ? PITCH_W : 0;
  const gy = PITCH_H / 2 + (state.rng() - 0.5) * 6;
  const d = Math.max(1, dist(carrier.x, carrier.y, gx, gy));
  const stage = comboStageFor(state.combo);
  const charge = state.shootCharge || 0;
  state.shootCharge = 0;
  state.stats[team].shots++;
  state.ball.owner = null;
  state.ball.shotTeam = team;
  state.ball.shooter = carrier;
  // Shot power: +5% per combo stage, +25% at full charge. Accuracy (the
  // goal probability at the line) uses shootBonusFor = +4% per stage.
  const speed = SHOT_SPEED * (1 + 0.05 * stage + 0.25 * charge);
  state.ball.vx = (gx - carrier.x) / d * speed;
  state.ball.vy = (gy - carrier.y) / d * speed;
  state.ball.vz = 22 + charge * 22 + stage * 2 + state.rng() * 8;
  const kmh = Math.round(speed * 1.25);
  const riseM = ((state.ball.vz * state.ball.vz / 120) * 0.35).toFixed(1);
  state.shotTag = 'SHOT ' + kmh + ' km/h · ROSE TO ' + riseM + ' m';
  state.shotTagT = 3;
  state.ball.trail = [{ x: carrier.x, y: carrier.y }];
  // Keeper dives as the shot is hit.
  const keeper = gkOf(state, team === 'home' ? 'away' : 'home');
  keeper.diveT = 0.001;
  keeper.diveDir = gy > PITCH_H / 2 ? 1 : -1;
  keeper.diveHold = 1.5; // keeper recovers to his feet after the shot resolves
  state.lastPasser = null;
  if (typeof Sfx !== 'undefined') { try { Sfx.kick(); } catch (e) {} }
  return true;
}

function doPress(state) {
  if (state.mode !== 'play') return;
  state.pressT = 1.6;
  state.pressActive = true;
}

// --- per-frame update ------------------------------------------------------
function updateMatch(state, input, dt) {
  if (state.frozen || state.mode === 'menu' || state.mode === 'fulltime') return;
  if (state.mode === 'intro') {
    state.introT -= dt;
    if (input.confirmPressed) state.introT = 0;
    if (state.introT <= 0) {
      state.mode = 'play';
      state.message = 'KICK OFF!';
      state.messageT = 1.5;
      if (typeof Sfx !== 'undefined') { try { Sfx.whistle(); } catch (e) {} }
    }
    return;
  }
  if (state.mode === 'goal') {
    state.goalT -= dt;
    updateConfetti(state, dt);
    if (state.goalT <= 0) {
      state.mode = 'play';
      kickoff(state, 'away');
      if (state.clockMin >= MATCH_MINUTES) endMatch(state);
    }
    return;
  }
  if (state.mode === 'halftime') {
    state.messageT -= dt;
    if (state.messageT <= 0) { state.mode = 'play'; }
    return;
  }
  if (state.shotTagT > 0) state.shotTagT -= dt;

  state.time += dt;
  state.clockMin += MINUTES_PER_SECOND * dt;
  if (state.half === 1 && state.clockMin >= 45) {
    state.half = 2;
    state.mode = 'halftime';
    state.message = 'HALF TIME — 2ND HALF UNDER WAY AT SUNSET COAST STADIUM';
    state.messageT = 2.5;
    kickoff(state, 'away');
    return;
  }
  if (state.clockMin >= MATCH_MINUTES) { endMatch(state); return; }

  // Possession clock.
  const possTeam = state.ball.owner ? state.ball.owner.team
    : (state.ball.lastTouch || 'home');
  state.stats[possTeam].possSec += dt;

  // Combo decay: no completed pass for 8 s while in possession drains
  // the combo at 5 points/s (blueprint §4).
  if (state.combo > 0 && state.ball.owner) {
    state.comboIdleT += dt;
    if (state.comboIdleT > 8) state.combo = Math.max(0, state.combo - 5 * dt);
  }

  // Shot charge builds while K / RMB is held by the home ball carrier.
  if (input.shootChargeHeld && state.ball.owner && state.ball.owner.team === 'home') {
    state.shootCharge = Math.min(1, state.shootCharge + dt / 0.8);
  }

  // Controlled player movement (WASD / arrows), sprint drains stamina.
  const c = state.controlled;
  if (c && state.ball.owner === c) {
    const mx = input.moveX || 0, my = input.moveY || 0;
    const len = Math.hypot(mx, my) || 1;
    const sprinting = input.sprintHeld && state.stamina > 2 && (mx || my);
    const sp = PLAYER_SPEED * c.spd * (sprinting ? SPRINT_MULT : 1) * DRIBBLE_MULT;
    c.x = clamp(c.x + (mx / len) * sp * dt, 2, PITCH_W - 2);
    c.y = clamp(c.y + (my / len) * sp * dt, 2, PITCH_H - 2);
    if (sprinting) state.sprintDist += sp * dt;
    if (mx || my) { c.faceX = mx / len; c.faceY = my / len; }
    state.stamina = clamp(state.stamina + (sprinting ? -STAMINA_DRAIN : STAMINA_REGEN) * dt, 0, 100);
  }

  // Press burst timer.
  if (state.pressT > 0) {
    state.pressT -= dt;
    if (state.pressT <= 0) state.pressActive = false;
  }

  // Actions.
  if (input.passPressed) {
    const w = screenToWorld(state, input.pointerX, input.pointerY);
    doPass(state, w.x, w.y, false);
  }
  if (input.throughPressed) {
    const w = screenToWorld(state, input.pointerX, input.pointerY);
    doPass(state, w.x, w.y, true);
  }
  if (input.shootPressed) doShoot(state);
  if (input.pressPressed) doPress(state);
  if (input.switchPressed) {
    // Cycle the controlled player to the next-nearest home outfielder
    // to the ball (Q / Tab) — manual switching, always available.
    const outs = teamOf(state, 'home').filter((p) => p.role !== 'GOALKEEPER')
      .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
    if (outs.length) {
      const i = outs.indexOf(state.controlled);
      state.controlled = outs[(i + 1) % outs.length];
      // Hold the manual pick: the auto-switch below runs every frame and
      // would otherwise snap control straight back to the ball owner.
      state.manualSwitchT = 1;
    }
  }
  if (!input.shootChargeHeld && !input.shootPressed) state.shootCharge = 0;

  updatePlayers(state, dt);
  updateBall(state, dt);
  updateAi(state, dt);

  // Drill progress is derived from live state every frame, so the drill
  // counter can never drift from what actually happened on the pitch.
  if (state.drill && !state.drill.done) {
    const d = state.drill;
    const counts = {
      move: state.longestMove, wonBack: state.wonBack,
      passes: state.stats.home.passesOk, goals: state.score.home,
      sprint: Math.floor(state.sprintDist),
      through: state.typeCounts.through, cross: state.typeCounts.cross,
      onetwo: state.typeCounts.onetwo, switch: state.typeCounts.switch,
    };
    d.count = counts[d.metric] || 0;
    if (d.count >= d.target) {
      d.done = true;
      state.message = 'DRILL COMPLETE — ' + d.name.toUpperCase();
      state.messageT = 4;
      state.crowdEnergy = 1;
    }
  }

  // 2-man press tag: two opponents within 5.5 units of the carrier.
  const carrier = state.ball.owner;
  state.twoManPress = false;
  if (carrier) {
    const foes = teamOf(state, carrier.team === 'home' ? 'away' : 'home')
      .filter((p) => dist(p.x, p.y, carrier.x, carrier.y) < 5.5);
    state.twoManPress = foes.length >= 2;
  }

  // Commentary ticker rotates every ~6 seconds.
  if (Math.floor(state.time / 6) !== Math.floor((state.time - dt) / 6)) {
    state.commentaryIdx = (state.commentaryIdx + 1) % COMMENTARY.length;
    state.caption = COMMENTARY[state.commentaryIdx];
    state.captionT = 5;
  }
  if (state.captionT > 0) state.captionT -= dt;
  if (state.messageT > 0) state.messageT -= dt;
}

function updatePlayers(state, dt) {
  const ball = state.ball;
  for (const p of state.players) {
    // Keeper dive: extends while the shot is live, then he gets back up.
    if (p.diveHold > 0) {
      p.diveHold -= dt;
      p.diveT = Math.min(1, p.diveT + dt * 1.4);
    } else if (p.diveT > 0) {
      p.diveT = Math.max(0, p.diveT - dt * 0.7);
    }
    if (p === state.controlled && ball.owner === p) continue;
    if (ball.owner === p) continue;
    let tx = p.anchorX, ty = p.anchorY;
    const isPressing = state.pressActive && p.team === 'home' && p.role !== 'GOALKEEPER';
    const isFoePress = ball.owner && ball.owner.team === 'home' &&
      p.team === 'away' && p.role !== 'GOALKEEPER';
    if (p.role === 'GOALKEEPER') {
      const goalX = p.team === 'home' ? 2.5 : PITCH_W - 2.5;
      tx = goalX;
      ty = clamp(ball.y, GOAL_Y0 - 2, GOAL_Y1 + 2);
    } else if (isPressing || isFoePress) {
      const mates = teamOf(state, p.team).filter((q) => q.role !== 'GOALKEEPER');
      mates.sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if (mates.indexOf(p) < 2) { tx = ball.x; ty = ball.y; }
      else { tx = p.anchorX * 0.7 + ball.x * 0.3; ty = p.anchorY * 0.7 + ball.y * 0.3; }
    } else {
      tx = p.anchorX * 0.75 + ball.x * 0.25;
      ty = p.anchorY * 0.75 + ball.y * 0.25;
    }
    const d = dist(p.x, p.y, tx, ty);
    if (d > 0.6) {
      const sp = PLAYER_SPEED * p.spd * (isPressing || isFoePress ? 1.15 : 0.75);
      p.x = clamp(p.x + (tx - p.x) / d * sp * dt, 1.5, PITCH_W - 1.5);
      p.y = clamp(p.y + (ty - p.y) / d * sp * dt, 1.5, PITCH_H - 1.5);
      p.faceX = (tx - p.x) / d; p.faceY = (ty - p.y) / d;
    }
  }
  // Tackle: while the press is on, a home player tight on the away carrier
  // can win the ball back — this is how the F PRESS counter moves.
  if (state.pressActive && ball.owner && ball.owner.team === 'away') {
    const tackler = teamOf(state, 'home').find((p) =>
      p.role !== 'GOALKEEPER' && dist(p.x, p.y, ball.owner.x, ball.owner.y) < TACKLE_RANGE);
    if (tackler) {
      ball.owner = tackler; ball.passTarget = null; ball.vx = 0; ball.vy = 0;
      tackler.receiveT = state.time;
      state.move = 0; state.moveTeam = 'home';
      state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
      state.stats.home.tackles++;
      state.wonBack++;
      state.message = 'WON BACK! THE PRESS PAYS OFF';
      state.messageT = 1.8;
    }
  }
  // Controlled player switches to the nearest home outfielder to the ball.
  // Suppressed briefly after a manual Q/Tab switch so the player's pick
  // survives at least a second before the auto-switch takes over again.
  if (state.manualSwitchT > 0) {
    state.manualSwitchT -= dt;
  } else if (!ball.owner || ball.owner.team !== 'home') {
    let best = null; let bd = 1e9;
    for (const p of teamOf(state, 'home')) {
      if (p.role === 'GOALKEEPER') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) state.controlled = best;
  } else if (ball.owner.team === 'home') {
    state.controlled = ball.owner;
  }
}

function updateBall(state, dt) {
  const b = state.ball;
  if (b.owner) {
    b.x = b.owner.x + b.owner.faceX * 1.6;
    b.y = b.owner.y + b.owner.faceY * 1.6;
    b.z = 0;
    b.trail = [];
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.z > 0 || b.vz !== 0) {
    b.z += b.vz * dt;
    b.vz -= 60 * dt;
    if (b.z <= 0) { b.z = 0; b.vz = 0; }
  }
  b.trail.push({ x: b.x, y: b.y });
  if (b.trail.length > 14) b.trail.shift();

  // Goal-line resolution for shots.
  if (b.shotTeam) {
    const dir = TEAMS[b.shotTeam].attackDir;
    const goalX = dir > 0 ? PITCH_W : 0;
    const crossed = dir > 0 ? b.x >= goalX : b.x <= goalX;
    if (crossed) {
      const inMouth = b.y >= GOAL_Y0 && b.y <= GOAL_Y1;
      const shooter = b.shooter;
      const d0 = shooter ? dist(shooter.x, shooter.y, goalX, PITCH_H / 2) : 30;
      const base = clamp(0.62 - d0 * 0.008, 0.18, 0.6);
      const pGoal = clamp(base + shootBonusFor(state.combo), 0, 0.92);
      if (inMouth && state.rng() < pGoal) {
        registerGoal(state, b.shotTeam, shooter);
      } else {
        const st = b.shotTeam;
        const defTeam = st === 'home' ? 'away' : 'home';
        state.stats[st].onTarget += inMouth ? 1 : 0;
        if (inMouth) {
          state.stats[defTeam].saves++;
          if (typeof Sfx !== 'undefined') { try { Sfx.save(); } catch (e) {} }
        } else if (d0 > 30) {
          // Poor shot: off target from outside the box costs 15 combo.
          state.combo = Math.max(0, state.combo - 15);
        }
        state.message = inMouth ? 'SAVED! THE KEEPER GETS A HAND TO IT'
          : 'WIDE! INCHES PAST THE POST';
        state.messageT = 2;
        b.shotTeam = null;
        b.vx = -b.vx * 0.35; b.vy = -b.vy * 0.35;
        b.x = clamp(b.x, 2, PITCH_W - 2);
        const gk = gkOf(state, st === 'home' ? 'away' : 'home');
        if (gk) b.owner = gk;
      }
      b.shotTeam = null;
      return;
    }
  }

  // Pass arrival.
  if (b.passTarget) {
    // D1 — steer the ball toward the MOVING target every frame. A
    // launch-time aim alone misses: the receiver drifts ~5 units during
    // the ~0.3 s flight, more than the 3.4 pickup radius, so chains died
    // at 1-2 passes. Steering re-aims the velocity at the target's live
    // position, so the ball homes in instead of sailing past.
    const tgt = b.passTarget;
    const dT = dist(b.x, b.y, tgt.x, tgt.y);
    if (dT > 0.01) {
      b.vx = (tgt.x - b.x) / dT * PASS_SPEED;
      b.vy = (tgt.y - b.y) / dT * PASS_SPEED;
    }
    // Mid-flight interception: an opponent standing on the lane can cut it.
    const laneFoes = teamOf(state, b.passTeam === 'home' ? 'away' : 'home');
    const cutter = laneFoes.find((p) => dist(p.x, p.y, b.x, b.y) < 3.0);
    if (cutter && state.rng() < dt * 2.2) {
      b.owner = cutter; b.passTarget = null; b.vx = 0; b.vy = 0;
      cutter.receiveT = state.time;
      state.move = 0; state.moveTeam = cutter.team;
      state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
      state.stats[cutter.team].interceptions++;
      state.lastPassType = 'intercepted';
      if (cutter.team === 'home' && state.pressActive) {
        state.wonBack++;
        state.message = 'WON BACK! THE PRESS PAYS OFF';
        state.messageT = 1.8;
      }
      return;
    }
    const t = b.passTarget;
    if (dist(b.x, b.y, t.x, t.y) < PICKUP_RANGE) {
      const foes = teamOf(state, b.passTeam === 'home' ? 'away' : 'home');
      const thief = foes.find((p) => dist(p.x, p.y, b.x, b.y) < 2.6);
      if (thief) {
        b.owner = thief; b.passTarget = null; b.vx = 0; b.vy = 0;
        thief.receiveT = state.time;
        state.move = 0; state.moveTeam = thief.team;
        state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
        state.stats[thief.team].interceptions++;
        state.lastPassType = 'intercepted';
        if (thief.team === 'home' && state.pressActive) {
          state.wonBack++;
          state.message = 'WON BACK! THE PRESS PAYS OFF';
          state.messageT = 1.8;
        }
      } else {
        b.owner = t; b.passTarget = null; b.vx = 0; b.vy = 0;
        t.receiveT = state.time;
        state.stats[b.passTeam].passesOk++;
        const TYPE_COUNT_KEY = { 'through ball': 'through', cross: 'cross', 'one-two': 'onetwo', 'switch of play': 'switch' };
        const tk = TYPE_COUNT_KEY[state.lastPassType];
        if (tk) state.typeCounts[tk]++;
        // Bank the combo gain fixed at release (0 if the pass was farmed).
        const prevStage = comboStageFor(state.combo);
        if (state.moveTeam === b.passTeam) {
          state.move++;
          state.comboCount = state.move;
          state.combo = Math.min(100, state.combo + (b.passGain || 0));
          state.longestMove = Math.max(state.longestMove, state.move);
        } else {
          state.move = 1; state.moveTeam = b.passTeam;
          state.comboCount = 1;
          state.combo = Math.min(100, b.passGain || 0);
        }
        state.comboIdleT = 0;
        const newStage = comboStageFor(state.combo);
        if (newStage > prevStage) {
          state.message = newStage >= 5 ? 'PERFECT BUILD-UP'
            : newStage === 4 ? 'GOLDEN HOUR'
            : newStage === 3 ? 'BREAKING LINES' : 'RHYTHM';
          state.messageT = 2;
        } else if (state.comboCount === 3) {
          state.message = 'COMBO x3';
          state.messageT = 1.6;
        } else if (b.passKind) {
          state.message = b.passKind;
          state.messageT = 1.4;
        }
        // Per-team longest move for the full-time stat row (the match-wide
        // longestMove alone left the away side showing "—").
        state.stats[b.passTeam].longestMove =
          Math.max(state.stats[b.passTeam].longestMove || 0, state.move);
        if (state.move === 10) {
          state.message = 'COMBO x10 — GOLDEN HOUR IS HERE';
          state.messageT = 3;
        }
      }
      return;
    }
    // D2 — a pass that reaches the boundary is out of play: resolve it
    // here, BEFORE the end-of-frame clamp pins the ball at x/y = 1. The
    // old check (b.x < 0 || b.x > PITCH_W) could never fire, because the
    // clamp ran first and the ball moves < 1 unit/frame — so a missed pass
    // pinned the ball at the boundary with passTarget still set, and play
    // soft-locked until the next kickoff. Now the ball touching the
    // boundary is a throw-in to the opposition, resolved within a second.
    if (b.x <= 1 || b.x >= PITCH_W - 1 || b.y <= 1 || b.y >= PITCH_H - 1) {
      b.passTarget = null; b.vx = 0; b.vy = 0;
      b.x = clamp(b.x, 3, PITCH_W - 3); b.y = clamp(b.y, 3, PITCH_H - 3);
      state.move = 0;
      state.combo = Math.max(0, state.combo - 20);
      state.comboCount = 0; state.comboIdleT = 0;
      const near = nearestTeammateTo(state, b.passTeam === 'home' ? 'away' : 'home', b.x, b.y, null);
      if (near) b.owner = near;
    }
  }

  // Loose-ball pickup by anyone close.
  if (!b.owner && !b.passTarget && !b.shotTeam) {
    for (const p of state.players) {
      if (dist(p.x, p.y, b.x, b.y) < PICKUP_RANGE) {
        const prevTeam = state.moveTeam;
        b.owner = p; b.vx = 0; b.vy = 0;
        p.receiveT = state.time;
        state.moveTeam = p.team;
        if (prevTeam !== p.team) {
          state.move = 0;
          state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
        }
        break;
      }
    }
  }
  // Dead-ball safety net: a loose ball pinned at the boundary with nobody
  // in pickup range is awarded to the nearest player (throw-in style), so
  // play can never stall on a dead ball even off the pass path.
  if (!b.owner && !b.passTarget && !b.shotTeam &&
      (b.x <= 1 || b.x >= PITCH_W - 1 || b.y <= 1 || b.y >= PITCH_H - 1)) {
    let near = null; let bd = 1e9;
    for (const p of state.players) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bd) { bd = d; near = p; }
    }
    if (near) {
      b.owner = near; b.vx = 0; b.vy = 0;
      near.receiveT = state.time;
      state.moveTeam = near.team; state.move = 0;
      state.combo = 0; state.comboCount = 0; state.comboIdleT = 0;
    }
  }
  b.x = clamp(b.x, 1, PITCH_W - 1);
  b.y = clamp(b.y, 1, PITCH_H - 1);
}

function updateAi(state, dt) {
  const b = state.ball;
  if (!b.owner || b.owner.team !== 'away' || state.mode !== 'play') return;
  const carrier = b.owner;
  const goalDist = dist(carrier.x, carrier.y, 0, PITCH_H / 2);
  carrier.x = clamp(carrier.x - PLAYER_SPEED * 0.9 * dt, 2, PITCH_W - 2);
  carrier.y = clamp(carrier.y + Math.sin(state.time * 0.7 + carrier.num) * 3 * dt, 3, PITCH_H - 3);
  carrier.faceX = -1; carrier.faceY = 0;
  if (goalDist < 26 && state.rng() < dt * 0.9) { doShoot(state); return; }
  if (state.rng() < dt * 0.5) {
    const mate = nearestTeammateTo(state, 'away',
      carrier.x + (state.rng() - 0.5) * 40, carrier.y + (state.rng() - 0.5) * 30, carrier);
    if (mate) doPass(state, mate.x, mate.y);
  }
}

function registerGoal(state, team, shooter) {
  state.score[team]++;
  const minute = Math.max(1, Math.floor(state.clockMin));
  const scorer = shooter || state.players.find((p) => p.team === team && p.num === 7);
  const stageName = comboStageName(state.combo);
  const passes = state.comboCount;
  const bonus = Math.round(shootBonusFor(state.combo) * 100);
  state.scorers.push({ team, name: scorer.name, num: scorer.num, minute,
    stage: stageName, passes });
  state.stats[team].onTarget++;
  state.goalScorer = scorer;
  state.goalT = 3.5;
  state.mode = 'goal';
  state.goalStage = stageName; state.goalPasses = passes;
  state.goalBanner = 'GOAL! #' + scorer.num + ' ' + scorer.name + ' ' + minute + "'" +
    ' — finishes a ' + stageName + ' · ' + passes + ' passes · +' + bonus + '% sharper';
  state.message = state.goalBanner;
  state.messageT = 3.5;
  if (typeof Sfx !== 'undefined') { try { Sfx.goal(); } catch (e) {} }
  state.crowdEnergy = 1;
  state.ball.shotTeam = null;
  state.ball.x = clamp(state.ball.x, 2, PITCH_W - 2);
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  spawnConfetti(state);
}

function spawnConfetti(state, scattered) {
  state.confetti = [];
  const crng = mulberry32(99);
  for (let i = 0; i < 160; i++) {
    state.confetti.push({
      x: crng() * 1024,
      // Live goals rain from above; staged (frozen) shots need the pieces
      // already spread across the frame or they sit off-screen forever.
      // Staged pieces stay below the HUD band (y 160..520) so confetti
      // never dims the scoreboard, half row or stadium tag.
      y: scattered ? 160 + crng() * 360 : -20 - crng() * 120,
      vy: 60 + crng() * 120, vx: (crng() - 0.5) * 40,
      s: 3 + crng() * 5, rot: crng() * Math.PI,
      color: ['#ffd21f', '#ff6a3d', '#ffffff', '#8a5cf6', '#ffb347'][i % 5],
    });
  }
}
function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.y += c.vy * dt; c.x += c.vx * dt; c.rot += dt * 3;
    if (c.y > 600) c.y = -10;
  }
}

function endMatch(state) {
  state.mode = 'fulltime';
  state.clockMin = MATCH_MINUTES;
  const home = teamOf(state, 'home');
  let best = home[0]; let bestScore = -1;
  for (const p of home) {
    const goals = state.scorers.filter((s) => s.team === 'home' && s.num === p.num).length;
    const score = goals * 10 + (p.role === 'FORWARD' ? 2 : 0) + p.stamina * 0.01;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  state.potm = best;
  state.message = '';
  state.crowdEnergy = 0.9;
  if (typeof Sfx !== 'undefined') { try { Sfx.whistle(); } catch (e) {} }
  // D4 — the season advances: this result goes into the Division One
  // table (W/D/L, GF/GA, GD, PTS all recomputed, then re-sorted) and the
  // matchday ticks over, so the full-time screen after a played match is
  // a new table, not the seeded snapshot.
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
  // Scenario verdict: did the starting situation end the way it asked?
  if (state.scenarioName) {
    const p = scenarioPreset(state.scenarioIdx);
    const won = state.score.home > state.score.away;
    const drew = state.score.home === state.score.away;
    if (p.objective.indexOf('HOLD THE LEAD') === 0) {
      state.scenarioResult = (won || drew) ? 'COMPLETE — LEAD HELD' : 'FAILED — LEAD LOST';
    } else if (p.objective.indexOf('TURN IT ROUND') === 0) {
      state.scenarioResult = won ? 'COMPLETE — COMEBACK DONE' : 'FAILED — NO COMEBACK';
    } else {
      state.scenarioResult = won ? 'COMPLETE — WINNER FOUND' : 'FAILED — NO WINNER';
    }
  }
  spawnConfetti(state);
}

// Screen (canvas px) -> world coords, honouring the camera zoom.
function screenToWorld(state, sx, sy) {
  const cam = state.camera;
  const fx = 512, fy = 300;
  const bx = fx + (sx - fx) / cam.zoom;
  const by = fy + (sy - fy) / cam.zoom;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (projectY(mid) < by) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  const halfW = 300 + (470 - 300) * t;
  const x = 52.5 + ((bx - 512) / halfW) * 52.5;
  const y = t * PITCH_H;
  return { x: clamp(x, 0, PITCH_W), y: clamp(y, 0, PITCH_H) };
}
function projectY(t) { return 150 + Math.pow(t, 1.18) * 350; }
