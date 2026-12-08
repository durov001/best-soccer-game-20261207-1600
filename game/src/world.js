// world.js — match state, clock, AI, ball physics, bend shots and free kicks.
// One job: the simulation. Drawing lives in render.js, input in input.js.

function clampNumber(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function distanceBetween(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
function goalXForTeam(teamKey) {
  return teamKey === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}
function ownGoalXForTeam(teamKey) {
  return teamKey === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}
function makeEmptyStats() {
  return { shots: 0, onTarget: 0, passes: 0, passesOk: 0, bends: 0, wallsBeaten: 0, fouls: 0 };
}

function createPlayer(teamKey, spec) {
  const team = TEAMS[teamKey];
  const fx = spec.anchor[0];
  const ax = teamKey === 'home'
    ? PITCH.x + fx * PITCH.w
    : PITCH.x + (1 - fx) * PITCH.w;
  const ay = PITCH.y + spec.anchor[1] * PITCH.h;
  return {
    team: teamKey, num: spec.num, name: spec.name, role: spec.role, spd: spec.spd,
    x: ax, y: ay, vx: 0, vy: 0, anchorX: ax, anchorY: ay,
    faceX: team.attackDir, faceY: 0, stamina: 100, hasBall: false,
    tackleClock: 0, diveT: 0, diveDir: 0, diveTargetY: GOAL_CY, isWall: false, runPush: 0,
  };
}

function createCrowd(rng) {
  const dots = [];
  const palette = ['#f7efdb', '#e8622a', '#7fb3d5', '#d9a521', '#e85d3d', '#9db8d9', '#c9b98f'];
  for (let i = 0; i < 520; i++) {
    const band = rng();
    let x, y;
    if (band < 0.45) { x = 16 + rng() * 1248; y = 56 + rng() * 32; }
    else if (band < 0.73) { x = 16 + rng() * 48; y = 96 + rng() * 500; }
    else { x = 1216 + rng() * 48; y = 96 + rng() * 500; }
    dots.push({ x, y, r: 1.6 + rng() * 2.2, color: palette[Math.floor(rng() * palette.length)], phase: rng() * 6.28 });
  }
  return dots;
}

function createMatchState(seed) {
  const rng = seededRandom(seed);
  const players = [];
  SQUADS.home.forEach((s) => players.push(createPlayer('home', s)));
  SQUADS.away.forEach((s) => players.push(createPlayer('away', s)));
  const state = {
    seed, rng, time: 0, frozen: false, paused: false,
    mode: 'kickoff', half: 1, clockMin: 0,
    score: { home: 0, away: 0 },
    players, ball: {
      x: PITCH.x + PITCH.w / 2, y: GOAL_CY, z: 0, vz: 0, vx: 0, vy: 0,
      owner: null, trail: [], curve: 0, curveApplied: 0, shotTeam: null,
      passTarget: null, looseTimer: 0, lastTouch: 'home',
    },
    controlled: players[4],
    charge: 0, charging: false,
    passChain: 0, passChainTeam: 'home',
    stats: { home: makeEmptyStats(), away: makeEmptyStats() },
    scorers: [], possession: { home: 0, away: 0 },
    goalTimer: 0, celebrateT: 0, crowdEnergy: 0, crowdWave: 0,
    caption: CAPTIONS.kickoff, captionT: 0,
    freekick: null, kickoffTimer: 1.2, halfTimer: 0,
    shotMode: null, bendLabel: null, confetti: [],
    shapeHome: 62, shapeAway: 58, message: 'KICK OFF', messageT: 1.2,
  };
  state.crowd = createCrowd(rng);
  giveBallTo(state, players[4]);
  return state;
}

function giveBallTo(state, player) {
  if (state.ball.owner) state.ball.owner.hasBall = false;
  state.ball.owner = player;
  state.ball.passTarget = null;
  state.ball.looseTimer = 0;
  if (player) {
    player.hasBall = true;
    state.ball.lastTouch = player.team;
    state.ball.x = player.x + player.faceX * 15;
    state.ball.y = player.y + player.faceY * 15;
    state.ball.z = 0; state.ball.vz = 0; state.ball.vx = 0; state.ball.vy = 0;
    state.ball.curve = 0; state.ball.curveApplied = 0; state.ball.shotTeam = null;
  }
}

function nearestPlayerTo(state, x, y, teamKey) {
  let best = null, bestD = 1e9;
  state.players.forEach((p) => {
    if (teamKey && p.team !== teamKey) return;
    const d = distanceBetween(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  });
  return best;
}

function staminaFactor(player) {
  return player.stamina < 30 ? 0.78 : 0.9 + 0.1 * (player.stamina / 100);
}

function maxCurveFor(player) {
  return player.stamina < 30 ? SPENT_CURVE_DEG : MAX_CURVE_DEG;
}

function movePlayerToward(player, tx, ty, speed, dt) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 2) { player.vx = 0; player.vy = 0; return; }
  const s = Math.min(speed, d / Math.max(dt, 0.001));
  player.vx = (dx / d) * s;
  player.vy = (dy / d) * s;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.faceX = dx / d; player.faceY = dy / d;
}

function clampToPitch(player) {
  player.x = clampNumber(player.x, PITCH.x + 8, PITCH.x + PITCH.w - 8);
  player.y = clampNumber(player.y, PITCH.y + 8, PITCH.y + PITCH.h - 8);
}

// --- Teammate movement: hold shape, shift with the ball, make forward runs. ---
function moveTeammates(state, dt) {
  const ball = state.ball;
  const cx = PITCH.x + PITCH.w / 2, cy = GOAL_CY;
  state.players.forEach((p) => {
    if (p === state.controlled || p.hasBall) return;
    if (p.role === 'GOALKEEPER') return;
    if (p.isWall) return;
    const shiftX = (ball.x - cx) * 0.22;
    const shiftY = (ball.y - cy) * 0.3;
    let tx = clampNumber(p.anchorX + shiftX, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    let ty = clampNumber(p.anchorY + shiftY, PITCH.y + 20, PITCH.y + PITCH.h - 20);
    // Make a forward run when our side has the ball and a lane opens.
    if (ball.owner && ball.owner.team === p.team && (p.role === 'STRIKER' || p.role === 'WINGER')) {
      const dir = TEAMS[p.team].attackDir;
      tx += dir * 46;
      p.runPush = 46;
    } else { p.runPush = 0; }
    const speed = PLAYER_BASE_SPEED * (p.spd / 80) * 0.82 * staminaFactor(p);
    movePlayerToward(p, tx, ty, speed, dt);
    clampToPitch(p);
  });
}

// --- Opponents press the ball carrier; the nearest two hunt, the rest mark. ---
function pressBallCarrier(state, dt) {
  const ball = state.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  const foes = state.players.filter((p) => p.team !== carrier.team && p.role !== 'GOALKEEPER' && !p.isWall);
  foes.sort((a, b) => distanceBetween(a.x, a.y, carrier.x, carrier.y) - distanceBetween(b.x, b.y, carrier.x, carrier.y));
  foes.forEach((foe, i) => {
    if (i < 2) {
      const leadX = carrier.x + carrier.vx * 0.25;
      const leadY = carrier.y + carrier.vy * 0.25;
      const speed = PLAYER_BASE_SPEED * (foe.spd / 80) * 1.06 * staminaFactor(foe);
      movePlayerToward(foe, leadX, leadY, speed, dt);
    } else {
      // Mark the nearest opponent and hold the shape behind the ball.
      const mark = nearestPlayerTo(state, foe.anchorX, foe.anchorY, carrier.team);
      const tx = mark ? (mark.x + foe.anchorX) / 2 : foe.anchorX;
      const ty = mark ? (mark.y + foe.anchorY) / 2 : foe.anchorY;
      movePlayerToward(foe, tx, ty, PLAYER_BASE_SPEED * (foe.spd / 80) * 0.8, dt);
    }
    clampToPitch(foe);
  });
}

// --- Tackles: a pressing defender close to the carrier wins it — or fouls. ---
function updateTackles(state, dt) {
  const ball = state.ball;
  if (!ball.owner || state.mode !== 'play') return;
  const carrier = ball.owner;
  state.players.forEach((foe) => {
    if (foe.team === carrier.team || foe.role === 'GOALKEEPER' || foe.isWall) return;
    const d = distanceBetween(foe.x, foe.y, carrier.x, carrier.y);
    if (d < TACKLE_RANGE) {
      foe.tackleClock += dt;
      if (foe.tackleClock > 0.38) {
        foe.tackleClock = 0;
        attemptTackle(state, foe, carrier);
      }
    } else {
      foe.tackleClock = Math.max(0, foe.tackleClock - dt * 2);
    }
  });
}

function attemptTackle(state, tackler, carrier) {
  // A tackle in the carrier's attacking third is often late: that is a foul,
  // and a foul near the box is a free kick with a wall — where BEND IT lives.
  const attackDir = TEAMS[carrier.team].attackDir;
  const goalX = goalXForTeam(carrier.team);
  const distToGoal = Math.abs(goalX - carrier.x);
  const inAttackingThird = attackDir === 1 ? carrier.x > PITCH.x + PITCH.w * 0.62 : carrier.x < PITCH.x + PITCH.w * 0.38;
  const foulChance = inAttackingThird ? 0.42 : 0.16;
  if (state.rng() < foulChance) {
    state.stats[tackler.team].fouls += 1;
    awardFreeKick(state, carrier.team, carrier.x, carrier.y);
    return;
  }
  // Clean tackle: the ball pops loose to the tackler's feet.
  state.passChain = 0;
  giveBallTo(state, tackler);
  state.caption = tackler.team === 'home' ? 'Meridian win it back — quick, move it.' : 'Emberwick steal it — Meridian caught out.';
  state.captionT = 2.2;
}

// --- Free kicks: ball on the spot, a 3-man wall, keeper set, shooter behind it. ---
function awardFreeKick(state, teamKey, x, y) {
  const spotX = clampNumber(x, PITCH.x + 60, PITCH.x + PITCH.w - 60);
  const spotY = clampNumber(y, PITCH.y + 60, PITCH.y + PITCH.h - 60);
  const defending = teamKey === 'home' ? 'away' : 'home';
  const goalX = goalXForTeam(teamKey);
  const distToGoal = Math.abs(goalX - spotX);
  const shooter = nearestPlayerTo(state, spotX, spotY, teamKey);
  const wall = [];
  if (distToGoal <= WALL_RANGE) {
    const wallDist = 108;
    const dirX = goalX > spotX ? 1 : -1;
    const baseX = spotX + dirX * wallDist;
    const baseY = spotY;
    const defenders = state.players
      .filter((p) => p.team === defending && p.role !== 'GOALKEEPER')
      .sort((a, b) => distanceBetween(a.x, a.y, spotX, spotY) - distanceBetween(b.x, b.y, spotX, spotY));
    for (let i = 0; i < Math.min(WALL_SIZE, defenders.length); i++) {
      const w = defenders[i];
      const off = (i - 1) * 22;
      w.x = baseX; w.y = clampNumber(baseY + off, PITCH.y + 24, PITCH.y + PITCH.h - 24);
      w.isWall = true; w.vx = 0; w.vy = 0;
      wall.push(w);
    }
  }
  // Everyone else clears ten yards; the keeper sets on his line.
  state.players.forEach((p) => {
    if (p === shooter || wall.includes(p)) return;
    if (p.role === 'GOALKEEPER' && p.team === defending) {
      p.x = goalX + (defending === 'home' ? 16 : -16);
      p.y = GOAL_CY;
      p.vx = 0; p.vy = 0;
      return;
    }
    const d = distanceBetween(p.x, p.y, spotX, spotY);
    if (d < 150) {
      const push = (150 - d) / Math.max(d, 1);
      p.x = clampNumber(p.x + (p.x - spotX) * push, PITCH.x + 10, PITCH.x + PITCH.w - 10);
      p.y = clampNumber(p.y + (p.y - spotY) * push, PITCH.y + 10, PITCH.y + PITCH.h - 10);
    }
  });
  state.ball.owner = null;
  state.ball.x = spotX; state.ball.y = spotY; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.passTarget = null; state.ball.shotTeam = null; state.ball.curve = 0;
  state.ball.trail = [];
  if (shooter) {
    shooter.x = spotX - TEAMS[teamKey].attackDir * 26;
    shooter.y = spotY + 10;
    shooter.faceX = TEAMS[teamKey].attackDir; shooter.faceY = 0;
    state.controlled = shooter;
  }
  state.freekick = { team: teamKey, spotX, spotY, wall, shooter, taken: false };
  state.mode = 'freekick';
  state.charge = 0; state.charging = false;
  state.caption = CAPTIONS.wallSet;
  state.captionT = 3.5;
  state.message = 'FREE KICK';
  state.messageT = 1.6;
}

function clearWall(state) {
  if (!state.freekick) return;
  state.freekick.wall.forEach((w) => { w.isWall = false; });
  state.freekick = null;
}

// --- Passing: X or click finds the best lane and the ball travels there. ---
function passToBestLane(state) {
  const ball = state.ball;
  if (!ball.owner || (state.mode !== 'play' && state.mode !== 'freekick')) return;
  const passer = ball.owner;
  const dir = TEAMS[passer.team].attackDir;
  const goalX = goalXForTeam(passer.team);
  let best = null, bestScore = -1e9;
  state.players.forEach((mate) => {
    if (mate.team !== passer.team || mate === passer) return;
    const d = distanceBetween(passer.x, passer.y, mate.x, mate.y);
    if (d < 24 || d > 460) return;
    const forward = (mate.x - passer.x) * dir;
    const nearestFoe = Math.min(...state.players
      .filter((p) => p.team !== passer.team)
      .map((p) => distanceBetween(mate.x, mate.y, p.x, p.y)));
    const openness = clampNumber(nearestFoe / 90, 0, 1);
    const score = forward * 0.9 + openness * 130 - d * 0.28;
    if (score > bestScore) { bestScore = score; best = mate; }
  });
  if (!best) return;
  const st = state.stats[passer.team];
  st.passes += 1;
  const leadX = best.x + best.vx * 0.28;
  const leadY = best.y + best.vy * 0.28;
  const dx = leadX - ball.x, dy = leadY - ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const speed = Math.min(PASS_SPEED, 240 + d * 0.9);
  ball.vx = (dx / d) * speed; ball.vy = (dy / d) * speed;
  ball.owner = null; passer.hasBall = false;
  ball.passTarget = best; ball.passTeam = passer.team;
  ball.shotTeam = null; ball.looseTimer = 0;
  ball.trail = [{ x: ball.x, y: ball.y, z: 0 }];
  if (state.mode === 'freekick') { clearWall(state); state.mode = 'play'; }
  state.caption = passer.team === 'home' ? 'Meridian move it — pass ' + (state.passChain + 1) + ' in the chain.' : 'Emberwick keep it ticking over.';
  state.captionT = 1.8;
}

// --- Shooting: hold to charge the curve, release to bend the ball. ---
// The flight integrator is shared by the shot and its dotted preview, so the
// preview shows exactly where the ball will go.
function simulateShotFlight(fromX, fromY, goalX, aimY, power, curveRad, team) {
  const dx = goalX - fromX, dy = aimY - fromY;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  let vx = (dx / d) * power, vy = (dy / d) * power;
  let applied = 0, x = fromX, y = fromY;
  const pts = [{ x, y }];
  const dt = 1 / 60;
  for (let i = 0; i < 150; i++) {
    const remaining = curveRad - applied;
    if (Math.abs(remaining) > 0.001) {
      const step = clampNumber(remaining, -BEND_RATE * dt, BEND_RATE * dt);
      const cos = Math.cos(step), sin = Math.sin(step);
      const nvx = vx * cos - vy * sin, nvy = vx * sin + vy * cos;
      vx = nvx; vy = nvy; applied += step;
    }
    x += vx * dt; y += vy * dt;
    vx *= Math.max(0, 1 - BALL_SHOT_DRAG * dt);
    vy *= Math.max(0, 1 - BALL_SHOT_DRAG * dt);
    pts.push({ x, y });
    const pastLine = team === 'home' ? x >= goalX : x <= goalX;
    if (pastLine) break;
  }
  return pts;
}

function predictShotCrossing(fromX, fromY, goalX, aimY, power, curveRad, team) {
  const pts = simulateShotFlight(fromX, fromY, goalX, aimY, power, curveRad, team);
  return pts[pts.length - 1].y;
}

// Aim the shot so that, AFTER the bend, the ball arrives at the target
// corner: a hard charge aims low and the bend carries it up to the top
// corner. The keeper commits to the initial line and dives the wrong way.
function computeShotAim(fromX, fromY, shooter, charge) {
  const goalX = goalXForTeam(shooter.team);
  const curveDeg = charge * maxCurveFor(shooter);
  const targetY = GOAL_CY + 30 - charge * 84;
  const power = (SHOT_BASE_SPEED + charge * SHOT_CHARGE_SPEED) * (0.78 + 0.22 * (shooter.stamina / 100));
  const bendSign = shooter.team === 'home' ? -1 : 1;
  const curveRad = (curveDeg * Math.PI / 180) * bendSign;
  let aimY = targetY;
  for (let i = 0; i < 5; i++) {
    const crossY = predictShotCrossing(fromX, fromY, goalX, aimY, power, curveRad, shooter.team);
    const err = targetY - crossY;
    if (Math.abs(err) < 2) break;
    aimY = clampNumber(aimY + err * 0.8, GOAL_CY - 90, GOAL_CY + 110);
  }
  return { aimY, power, curveDeg, curveRad };
}

function chargeCurveShot(state, dt) {
  const shooter = state.ball.owner
    || (state.mode === 'freekick' && state.freekick && !state.freekick.taken ? state.freekick.shooter : null);
  if (!shooter) return;
  state.charging = true;
  state.charge = clampNumber(state.charge + dt / CHARGE_SECONDS, 0, 1);
  state.caption = state.charge > 0.55 ? CAPTIONS.shotCharged : state.caption;
}

function canChargeShot(state) {
  if (state.mode === 'play') return state.ball.owner === state.controlled;
  if (state.mode === 'freekick' && state.freekick && !state.freekick.taken) {
    return state.controlled === state.freekick.shooter;
  }
  return false;
}

function releaseShot(state) {
  const ball = state.ball;
  const shooter = ball.owner
    || (state.mode === 'freekick' && state.freekick && !state.freekick.taken ? state.freekick.shooter : null);
  if (!shooter) { state.charging = false; state.charge = 0; return; }
  const team = TEAMS[shooter.team];
  const goalX = goalXForTeam(shooter.team);
  const aim = computeShotAim(ball.x, ball.y, shooter, state.charge);
  const curveDeg = aim.curveDeg;
  const dx = goalX - ball.x, dy = aim.aimY - ball.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  ball.vx = (dx / d) * aim.power; ball.vy = (dy / d) * aim.power;
  ball.vz = SHOT_RISE * (0.4 + state.charge * 0.8);
  ball.z = 0.1;
  // Bend: rotate the velocity over the flight so the ball arcs to the corner.
  ball.curve = aim.curveRad;
  ball.curveApplied = 0;
  ball.shotTeam = shooter.team;
  ball.shooter = shooter;
  ball.lastTouch = shooter.team;
  if (ball.owner) { ball.owner = null; shooter.hasBall = false; }
  ball.passTarget = null; ball.looseTimer = 0;
  ball.trail = [{ x: ball.x, y: ball.y, z: 0 }];
  const st = state.stats[shooter.team];
  st.shots += 1;
  if (curveDeg > 10) { st.bends += 1; state.bendLabel = 'CURVE +' + Math.round(curveDeg) + '°'; }
  if (state.mode === 'freekick' && state.freekick) state.freekick.taken = true;
  state.charging = false; state.charge = 0;
}

// --- The bend itself: rotate velocity a little every frame while in flight. ---
function bendBall(state, dt) {
  const ball = state.ball;
  if (ball.z <= 0 || ball.curve === 0) return;
  const remaining = ball.curve - ball.curveApplied;
  if (Math.abs(remaining) < 0.001) return;
  const step = clampNumber(remaining, -BEND_RATE * dt, BEND_RATE * dt);
  const cos = Math.cos(step), sin = Math.sin(step);
  const vx = ball.vx * cos - ball.vy * sin;
  const vy = ball.vx * sin + ball.vy * cos;
  ball.vx = vx; ball.vy = vy;
  ball.curveApplied += step;
}

// --- Goalkeeper: set on the line, track the ball, dive on shots. ---
function goalkeeperDive(state, dt) {
  const ball = state.ball;
  state.players.forEach((gk) => {
    if (gk.role !== 'GOALKEEPER' || gk.isWall) return;
    const ownX = ownGoalXForTeam(gk.team);
    const dirIn = gk.team === 'home' ? 1 : -1;
    if (ball.shotTeam && ball.shotTeam !== gk.team && Math.abs(ball.vx) > 240) {
      // A shot is coming at this keeper: he commits to one dive line, then
      // dives there — a good bend changes the crossing point after he commits,
      // so he dives the wrong way.
      if (gk.diveT === 0) {
        const timeToLine = Math.abs((ownX - ball.x) / Math.max(Math.abs(ball.vx), 1));
        gk.diveTargetY = clampNumber(ball.y + ball.vy * timeToLine, GOAL_CY - GOAL_MOUTH / 2 - 10, GOAL_CY + GOAL_MOUTH / 2 + 10);
      }
      gk.diveT += dt;
      movePlayerToward(gk, ownX + dirIn * 10, gk.diveTargetY, GK_DIVE_SPEED, dt);
      gk.diveDir = Math.sign(gk.diveTargetY - GOAL_CY) || 1;
    } else {
      gk.diveT = 0;
      const trackY = clampNumber(ball.y, GOAL_CY - GOAL_MOUTH / 2 + 6, GOAL_CY + GOAL_MOUTH / 2 - 6);
      movePlayerToward(gk, ownX + dirIn * 16, trackY, 120, dt);
      gk.diveDir = 0;
    }
    clampToPitch(gk);
  });
}

// --- Ball update: flight, bounce, goals, restarts, pickups. ---
function updateBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    ball.x = ball.owner.x + ball.owner.faceX * 15;
    ball.y = ball.owner.y + ball.owner.faceY * 15;
    ball.z = 0;
    return;
  }
  bendBall(state, dt);
  // Gravity on a rising shot; the shadow shrinks as the ball climbs.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 430 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = ball.shotTeam ? BALL_SHOT_DRAG : BALL_ROLL_DRAG;
  ball.vx *= Math.max(0, 1 - drag * dt);
  ball.vy *= Math.max(0, 1 - drag * dt);
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 26) ball.trail.shift();
  ball.looseTimer += dt;

  // The wall blocks LOW straight shots: a ball below the wall's height
  // (z < 14) that runs into a wall man is stopped dead. A hard-charged shot
  // rises OVER the wall — but the keeper reads the straight line, so only
  // the bend, curling away from his dive, finds the top corner.
  if (state.freekick && state.freekick.taken && ball.z < 14) {
    for (const w of state.freekick.wall) {
      if (distanceBetween(ball.x, ball.y, w.x, w.y) < 13) {
        ball.vx = -ball.vx * 0.35; ball.vy = -ball.vy * 0.35 + (state.rng() - 0.5) * 60;
        ball.vz = 0; ball.z = 0; ball.curve = 0; ball.shotTeam = null;
        state.caption = CAPTIONS.wallBlocked;
        state.captionT = 2.4;
        state.message = 'INTO THE WALL';
        state.messageT = 1.4;
        break;
      }
    }
  }

  // The keeper can parry a shot that comes within reach of his dive.
  if (ball.shotTeam) {
    const gk = state.players.find((p) => p.role === 'GOALKEEPER' && p.team !== ball.shotTeam);
    if (gk && ball.z < 24 && distanceBetween(ball.x, ball.y, gk.x, gk.y) < 17) {
      ball.vx = -ball.vx * 0.3;
      ball.vy = (state.rng() - 0.5) * 260;
      ball.vz = 0; ball.z = 0; ball.curve = 0; ball.shotTeam = null; ball.shooter = null;
      state.caption = 'SAVED! The keeper gets a hand to it.';
      state.captionT = 2.2;
      state.message = 'SAVED!';
      state.messageT = 1.4;
    }
  }

  // Goal lines.
  const inMouth = Math.abs(ball.y - GOAL_CY) < GOAL_MOUTH / 2;
  if (ball.x <= PITCH.x && ball.shotTeam === 'away' && inMouth && ball.z < 26) { scoreGoal(state, 'away'); return; }
  if (ball.x >= PITCH.x + PITCH.w && ball.shotTeam === 'home' && inMouth && ball.z < 26) { scoreGoal(state, 'home'); return; }
  if (ball.x <= PITCH.x - 4 || ball.x >= PITCH.x + PITCH.w + 4) {
    // Wide of the goal or over the bar: goal kick to the defending keeper.
    if (ball.x <= PITCH.x - 4) restartGoalKick(state, 'home');
    else restartGoalKick(state, 'away');
    return;
  }
  // Touchlines: throw-in to the other side, ball placed on the line.
  if (ball.y <= PITCH.y || ball.y >= PITCH.y + PITCH.h) {
    const throwTeam = ball.lastTouch === 'home' ? 'away' : 'home';
    ball.x = clampNumber(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    ball.y = ball.y <= PITCH.y ? PITCH.y + 12 : PITCH.y + PITCH.h - 12;
    ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0; ball.shotTeam = null; ball.curve = 0;
    const taker = nearestPlayerTo(state, ball.x, ball.y, throwTeam);
    if (taker) giveBallTo(state, taker);
    state.passChain = 0;
    state.caption = throwTeam === 'home' ? 'Meridian throw — keep the shape.' : 'Emberwick throw — Meridian press now.';
    state.captionT = 1.6;
    return;
  }
  // Pass arrival and loose-ball pickups.
  if (ball.passTarget) {
    const t = ball.passTarget;
    if (distanceBetween(ball.x, ball.y, t.x, t.y) < 18) {
      state.stats[ball.passTeam].passesOk += 1;
      if (ball.passTeam === state.passChainTeam) state.passChain += 1; else { state.passChain = 1; state.passChainTeam = ball.passTeam; }
      giveBallTo(state, t);
      updateShape(state);
      return;
    }
  }
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed < 300 && ball.looseTimer > 0.12) {
    const near = nearestPlayerTo(state, ball.x, ball.y, null);
    if (near && distanceBetween(near.x, near.y, ball.x, ball.y) < PICKUP_RANGE) {
      if (near.team !== state.passChainTeam) state.passChain = 0;
      giveBallTo(state, near);
    }
  }
  // A free-kick shot that settles without a goal returns to open play.
  if (state.mode === 'freekick' && state.freekick && state.freekick.taken && speed < 40 && ball.z === 0) {
    clearWall(state);
    state.mode = 'play';
  }
}

function restartGoalKick(state, defendingTeam) {
  const gk = state.players.find((p) => p.team === defendingTeam && p.role === 'GOALKEEPER');
  const gx = ownGoalXForTeam(defendingTeam);
  const dir = TEAMS[defendingTeam].attackDir;
  state.ball.x = gx + dir * 90; state.ball.y = GOAL_CY;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0; state.ball.z = 0;
  state.ball.shotTeam = null; state.ball.curve = 0; state.ball.trail = [];
  if (gk) giveBallTo(state, gk);
  clearWall(state);
  if (state.mode === 'freekick') state.mode = 'play';
  state.passChain = 0;
}

function scoreGoal(state, teamKey) {
  const ball = state.ball;
  state.score[teamKey] += 1;
  const scorerName = ball.shooter || state.controlled;
  state.scorers.push({
    team: teamKey,
    name: scorerName ? scorerName.name : 'VOSS',
    num: scorerName ? scorerName.num : 9,
    minute: Math.floor(state.clockMin) + 1,
  });
  if (state.freekick && state.freekick.taken && state.freekick.wall.length > 0 && teamKey === state.freekick.team) {
    state.stats[teamKey].wallsBeaten += 1;
    state.caption = CAPTIONS.wallBeaten;
  } else {
    state.caption = CAPTIONS.goalScored;
  }
  state.captionT = 3;
  state.mode = 'goal';
  state.goalTimer = 2.8;
  state.celebrateT = 0;
  state.crowdEnergy = 1;
  state.crowdWave = 1;
  state.message = 'GOAL!';
  state.messageT = 2.4;
  state.bendLabel = null;
  spawnConfetti(state, ball.x, ball.y);
  clearWall(state);
}

function spawnConfetti(state, x, y) {
  state.confetti = [];
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: x + (state.rng() - 0.5) * 160, y: y + (state.rng() - 0.5) * 60,
      vx: (state.rng() - 0.5) * 90, vy: 40 + state.rng() * 120,
      color: ['#e8622a', '#f7efdb', '#d9a521', '#0e7c7b', '#e85d3d'][Math.floor(state.rng() * 5)],
      t: 0, life: 1.6 + state.rng() * 1.2, size: 2 + state.rng() * 3,
    });
  }
}

function resetKickoff(state, teamKey) {
  state.players.forEach((p) => {
    p.x = p.anchorX; p.y = p.anchorY; p.vx = 0; p.vy = 0;
    p.isWall = false; p.diveT = 0; p.faceX = TEAMS[p.team].attackDir; p.faceY = 0;
  });
  state.ball.x = PITCH.x + PITCH.w / 2; state.ball.y = GOAL_CY;
  state.ball.z = 0; state.ball.vz = 0; state.ball.vx = 0; state.ball.vy = 0;
  state.ball.trail = []; state.ball.shotTeam = null; state.ball.curve = 0; state.ball.passTarget = null;
  const taker = nearestPlayerTo(state, PITCH.x + PITCH.w / 2, GOAL_CY, teamKey);
  if (taker) giveBallTo(state, taker);
  state.controlled = taker || state.players[4];
  state.mode = 'kickoff';
  state.kickoffTimer = 1.1;
  state.message = 'KICK OFF';
  state.messageT = 1.1;
  state.passChain = 0;
}

function updateShape(state) {
  const total = state.possession.home + state.possession.away;
  const homeShare = total > 1 ? state.possession.home / total : 0.5;
  state.shapeHome = clampNumber(Math.round(58 + Math.min(state.passChain, 5) * 6 + (homeShare - 0.5) * 20), 40, 96);
  state.shapeAway = clampNumber(Math.round(58 + (0.5 - homeShare) * 20), 40, 92);
}

function formatClock(minutes) {
  const m = Math.floor(minutes);
  const s = Math.floor((minutes - m) * 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

// --- The controlled player: move, sprint, drain stamina, auto-switch. ---
function updateControlled(state, input, dt) {
  const p = state.controlled;
  if (!p || state.mode === 'goal' || state.mode === 'halftime' || state.mode === 'fulltime') return;
  const mx = input.moveX, my = input.moveY;
  const moving = mx !== 0 || my !== 0;
  const sprinting = input.sprintHeld && moving && p.stamina > 4;
  let speed = PLAYER_BASE_SPEED * (p.spd / 80) * staminaFactor(p);
  if (sprinting) speed *= SPRINT_MULTIPLIER;
  if (p.hasBall) speed *= DRIBBLE_MULTIPLIER;
  if (moving) {
    const len = Math.sqrt(mx * mx + my * my) || 1;
    p.vx = (mx / len) * speed; p.vy = (my / len) * speed;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.faceX = mx / len; p.faceY = my / len;
  } else { p.vx = 0; p.vy = 0; }
  clampToPitch(p);
  if (sprinting) p.stamina = Math.max(0, p.stamina - 9 * dt);
  else p.stamina = Math.min(100, p.stamina + (moving ? 1.5 : 3.2) * dt);
  // Auto-switch to the home player nearest the ball when it changes hands.
  if (state.ball.owner && state.ball.owner.team === 'home' && state.ball.owner !== p) {
    const dNow = distanceBetween(p.x, p.y, state.ball.x, state.ball.y);
    const dOwner = distanceBetween(state.ball.owner.x, state.ball.owner.y, state.ball.x, state.ball.y);
    if (dOwner < dNow - 26) state.controlled = state.ball.owner;
  }
  if (!state.ball.owner) {
    const near = nearestPlayerTo(state, state.ball.x, state.ball.y, 'home');
    if (near && near !== p && distanceBetween(near.x, near.y, state.ball.x, state.ball.y) < distanceBetween(p.x, p.y, state.ball.x, state.ball.y) - 40) {
      state.controlled = near;
    }
  }
}

// --- Main update: clock, modes, AI, ball, stats. ---
function updateMatch(state, input, dt) {
  if (state.frozen || state.paused) return;
  state.time += dt;
  state.captionT = Math.max(0, state.captionT - dt);
  state.messageT = Math.max(0, state.messageT - dt);
  state.crowdEnergy = Math.max(0, state.crowdEnergy - dt * 0.35);
  state.crowdWave = Math.max(0, state.crowdWave - dt * 0.25);
  state.confetti.forEach((c) => { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 60 * dt; });
  state.confetti = state.confetti.filter((c) => c.t < c.life && c.y < PITCH.y + PITCH.h + 40);

  if (state.mode === 'kickoff') {
    state.kickoffTimer -= dt;
    if (state.kickoffTimer <= 0) state.mode = 'play';
    return;
  }
  if (state.mode === 'goal') {
    state.goalTimer -= dt;
    state.celebrateT += dt;
    if (state.goalTimer <= 0) {
      const conceding = state.scorers.length && state.scorers[state.scorers.length - 1].team === 'home' ? 'away' : 'home';
      resetKickoff(state, conceding);
    }
    return;
  }
  if (state.mode === 'halftime') {
    state.halfTimer -= dt;
    if (state.halfTimer <= 0 || input.confirmPressed) startSecondHalf(state);
    return;
  }
  if (state.mode === 'fulltime') {
    if (input.restartPressed) restartMatch(state);
    return;
  }

  // Clock runs in open play and during free kicks.
  state.clockMin += MINUTES_PER_SECOND * dt;
  if (state.clockMin >= HALF_MINUTES && state.half === 1) {
    state.half = 2;
    state.mode = 'halftime';
    state.halfTimer = 6;
    state.caption = CAPTIONS.halfTime;
    state.message = 'HALF TIME';
    state.messageT = 5;
    return;
  }
  if (state.clockMin >= MATCH_MINUTES) {
    state.clockMin = MATCH_MINUTES;
    state.mode = 'fulltime';
    state.caption = CAPTIONS.fullTime;
    state.crowdEnergy = 1;
    state.crowdWave = 1;
    state.message = 'FULL TIME';
    state.messageT = 3;
    return;
  }

  // Possession clock.
  if (state.ball.owner) state.possession[state.ball.owner.team] += dt;
  else if (state.ball.lastTouch) state.possession[state.ball.lastTouch] += dt * 0.5;

  updateControlled(state, input, dt);
  moveTeammates(state, dt);
  pressBallCarrier(state, dt);
  updateTackles(state, dt);
  goalkeeperDive(state, dt);

  // Pass on edge, charge while held, shoot on release.
  if (input.passPressed) passToBestLane(state);
  if (state.mode === 'play' || state.mode === 'freekick') {
    if (input.shootHeld && canChargeShot(state)) chargeCurveShot(state, dt);
    if (input.shootReleased) releaseShot(state);
  }
  updateBall(state, dt);
  updateShape(state);
}

function startSecondHalf(state) {
  state.half = 2;
  state.clockMin = HALF_MINUTES;
  resetKickoff(state, 'away');
}

function restartMatch(state) {
  const fresh = createMatchState(state.seed + 1);
  Object.keys(fresh).forEach((k) => { state[k] = fresh[k]; });
  state.shotMode = null;
}
