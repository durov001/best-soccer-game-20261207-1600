// render.js — every pixel BEND IT draws.
// Vintage paper ephemera: cream ledger panels, ink-navy type, layered stands,
// mow-striped pitch, bezier players with gradient kits and soft shadows.
// HUD is drawn unscaled; the world layer zooms in for the ?shot=bend frame.

let grainCanvas = null;

function getGrainCanvas() {
  if (grainCanvas) return grainCanvas;
  grainCanvas = document.createElement('canvas');
  grainCanvas.width = 320; grainCanvas.height = 180;
  const g = grainCanvas.getContext('2d');
  const rng = seededRandom(90210);
  for (let i = 0; i < 2600; i++) {
    const v = rng();
    g.fillStyle = v < 0.5 ? 'rgba(30,42,68,0.05)' : 'rgba(247,239,219,0.06)';
    g.fillRect(rng() * 320, rng() * 180, 1 + rng() * 1.6, 1 + rng() * 1.6);
  }
  return grainCanvas;
}

// Rounded panel drawn with quadratic curves (no flat-corner rectangles).
function ledgerPanel(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, CREAM);
  grad.addColorStop(1, CREAM_DARK);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = PAPER_EDGE;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(30,42,68,0.55)';
  ctx.strokeRect(x + 3.5, y + 3.5, w - 7, h - 7);
}

// The ?shot=bend close-up transform. Scale 1.15 around (900, 520): the pitch
// bottom lands at screen y 612, exactly where the unzoomed ad boards sit,
// so the boards, caption, stat panels and footer all stay in frame while
// the free-kick action still reads as a close-up.
const BEND_ZOOM = { scale: 1.15, cx: 900, cy: 520 };
function bendZoom(state) {
  return state.shotMode === 'bend' ? BEND_ZOOM : null;
}

// Clamp a centred label's x so the whole label stays inside the frame,
// accounting for the bend zoom (which scales the label's half-width too).
// Returns a world-space x; under the zoom the caller draws at that x and
// the transform puts the label inside the frame.
function clampLabelX(state, x, halfW) {
  const zoom = bendZoom(state);
  if (!zoom) return clampNumber(x, halfW + 6, CANVAS_W - halfW - 6);
  const halfWScreen = halfW * zoom.scale;
  const sx = clampNumber(zoom.cx + (x - zoom.cx) * zoom.scale,
    halfWScreen + 6, CANVAS_W - halfWScreen - 6);
  return zoom.cx + (sx - zoom.cx) / zoom.scale;
}

// Measure a tag's half-width in its font, then clamp its centre x.
function clampedTagX(state, ctx, text, x, font) {
  ctx.font = font;
  return clampLabelX(state, x, ctx.measureText(text).width / 2 + 4);
}

function textLabel(ctx, text, x, y, font, fill, stroke) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawTwistStrip(ctx, state) {
  ctx.fillStyle = '#fdfaf0';
  ctx.fillRect(0, 0, CANVAS_W, 30);
  ctx.fillStyle = TWIST_ORANGE;
  ctx.fillRect(0, 28, CANVAS_W, 2);
  const text = state.shotMode === 'play' ? TWIST_SHORT : TWIST_SENTENCE;
  textLabel(ctx, text, CANVAS_W / 2, 15, 'bold 19px Georgia, serif', TWIST_ORANGE, null);
}

function drawCountsStrip(ctx, state) {
  ctx.fillStyle = INK_NAVY;
  ctx.fillRect(0, 30, CANVAS_W, 24);
  const s = state.stats;
  const goals = state.score.home + state.score.away;
  const shots = s.home.shots + s.away.shots;
  const passes = s.home.passesOk + s.away.passesOk;
  const bends = s.home.bends + s.away.bends;
  const walls = s.home.wallsBeaten + s.away.wallsBeaten;
  const plural = (n, one, many) => (n === 1 ? one : many);
  const text = '5V5  ·  ' + formatClock(state.clockMin) + '  ·  ' + goals + ' ' + plural(goals, 'GOAL', 'GOALS') +
    '  ·  ' + shots + ' SHOTS  ·  ' + passes + ' PASSES  ·  ' + bends + ' ' + plural(bends, 'BEND', 'BENDS') +
    '  ·  ' + walls + ' ' + plural(walls, 'WALL BEATEN', 'WALLS BEATEN');
  textLabel(ctx, text, CANVAS_W / 2, 42, 'bold 14px Verdana, sans-serif', CREAM, null);
}

function drawScoreboard(ctx, state) {
  ledgerPanel(ctx, 430, 54, 420, 36, 7);
  const half = state.half === 1 ? '1ST HALF' : '2ND HALF';
  const text = 'MER ' + state.score.home + ' — ' + state.score.away + ' EMB   ·   ' +
    formatClock(state.clockMin) + '   ·   ' + half;
  textLabel(ctx, text, 640, 73, 'bold 18px Georgia, serif', INK_NAVY, null);
}

function drawPhaseTag(ctx, state) {
  ledgerPanel(ctx, 16, 54, 252, 36, 7);
  let phase = 'OPEN PLAY';
  if (state.mode === 'freekick') phase = 'FREE KICK — WALL SET';
  else if (state.mode === 'goal') phase = 'GOAL!';
  else if (state.mode === 'halftime') phase = 'HALF TIME';
  else if (state.mode === 'fulltime') phase = 'FULL TIME';
  else if (state.mode === 'kickoff') phase = 'KICK OFF';
  textLabel(ctx, phase, 142, 73, 'bold 14px Verdana, sans-serif', INK_NAVY, null);
}

function drawCurveMeter(ctx, state) {
  ledgerPanel(ctx, 1010, 54, 254, 36, 7);
  const p = state.controlled;
  const maxCurve = p ? maxCurveFor(p) : MAX_CURVE_DEG;
  const liveDeg = Math.round(state.charge * maxCurve);
  const spent = p && p.stamina < 30;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('CURVE', 1022, 73);
  const bx = 1084, by = 64, bw = 108, bh = 12;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 6);
  ctx.fillStyle = '#d8cba6';
  ctx.fill();
  const fillW = bw * (state.charge || 0);
  if (fillW > 1) {
    const grad = ctx.createLinearGradient(bx, by, bx + bw, by);
    grad.addColorStop(0, '#f09a4e');
    grad.addColorStop(1, TWIST_ORANGE);
    ctx.beginPath();
    ctx.roundRect(bx, by, fillW, bh, 6);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  // Tick at the staged +38° mark.
  const tickX = bx + (38 / 45) * bw;
  ctx.strokeStyle = INK_NAVY;
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(tickX, by - 3); ctx.lineTo(tickX, by + bh + 3); ctx.stroke();
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = spent ? TWIST_ORANGE_DARK : TWIST_ORANGE;
  ctx.fillText('+' + liveDeg + '°', 1200, 73);
  if (spent) {
    ctx.font = 'bold 9px Verdana, sans-serif';
    ctx.fillStyle = TWIST_ORANGE_DARK;
    ctx.fillText('SPENT', 1200, 60);
  }
}

function drawStands(ctx, state) {
  const grad = ctx.createLinearGradient(0, 54, 0, CANVAS_H);
  grad.addColorStop(0, STANDS_LIGHT);
  grad.addColorStop(0.12, STANDS_DARK);
  grad.addColorStop(1, '#1a2438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 54, CANVAS_W, CANVAS_H - 54);
  // Crowd dots, waving on a goal or a bend-goal.
  const wave = state.crowdWave > 0 || state.crowdEnergy > 0.4;
  state.crowd.forEach((dot) => {
    let dy = 0;
    if (wave) dy = -Math.abs(Math.sin(state.time * 7 + dot.x * 0.045 + dot.phase)) * 7 * state.crowdWave
      - Math.abs(Math.sin(state.time * 5 + dot.phase)) * 3 * state.crowdEnergy;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + dy, dot.r, 0, 6.2832);
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.85;
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function drawAdBoards(ctx) {
  const boards = ['BEND IT', 'MERIDIAN FC', 'EMBERWICK TOWN', 'CURVE +38°', 'TOP CORNER', '5V5'];
  const bw = 190;
  for (let i = 0; i < 6; i++) {
    const x = 70 + i * 190;
    const grad = ctx.createLinearGradient(x, 600, x, 612);
    grad.addColorStop(0, CREAM);
    grad.addColorStop(1, CREAM_DARK);
    ctx.fillStyle = grad;
    ctx.fillRect(x + 2, 600, bw - 4, 12);
    ctx.fillStyle = i % 2 === 0 ? TWIST_ORANGE : INK_NAVY;
    ctx.font = 'bold 9px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(boards[i], x + bw / 2, 606);
  }
}

function drawPitch(ctx) {
  // Mow stripes: two close greens, vertical bands.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? PITCH_GREEN_A : PITCH_GREEN_B;
    ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10 + 1, PITCH.h);
  }
  // Soft light from the stands.
  const sheen = ctx.createLinearGradient(PITCH.x, PITCH.y, PITCH.x, PITCH.y + PITCH.h);
  sheen.addColorStop(0, 'rgba(247,239,219,0.10)');
  sheen.addColorStop(0.5, 'rgba(247,239,219,0)');
  sheen.addColorStop(1, 'rgba(30,42,68,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Markings in cream, slightly hand-drawn (two passes, low alpha offset).
  ctx.strokeStyle = PITCH_LINE;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.9;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CY, 62, 0, 6.2832);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CY, 5, 0, 6.2832);
  ctx.fillStyle = PITCH_LINE;
  ctx.fill();
  // Boxes, six-yard boxes, penalty spots, corner arcs.
  [[PITCH.x, 1], [PITCH.x + PITCH.w, -1]].forEach(([gx, dir]) => {
    ctx.strokeRect(Math.min(gx, gx + dir * 150), GOAL_CY - 110, 150, 220);
    ctx.strokeRect(Math.min(gx, gx + dir * 58), GOAL_CY - 62, 58, 124);
    ctx.beginPath();
    ctx.arc(gx + dir * 108, GOAL_CY, 4, 0, 6.2832);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 26, GOAL_CY - GOAL_MOUTH / 2 - 34, 22, dir === 1 ? 0.3 : Math.PI - 0.3, dir === 1 ? 1.35 : Math.PI + 1.35);
    ctx.stroke();
  });
  // Corner arcs.
  [[PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
   [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2], [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI]].forEach(([cx, cy, a0]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

function drawGoals(ctx, state) {
  [[PITCH.x, -1], [PITCH.x + PITCH.w, 1]].forEach(([gx, dir]) => {
    const nx = gx + dir * GOAL_DEPTH;
    // Net: cross-hatch inside the goal box.
    ctx.save();
    ctx.beginPath();
    ctx.rect(Math.min(gx, nx), GOAL_CY - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
    ctx.clip();
    ctx.strokeStyle = 'rgba(247,239,219,0.75)';
    ctx.lineWidth = 0.8;
    const ripple = state.mode === 'goal' && state.celebrateT < 1 ? Math.sin(state.celebrateT * 18) * 3 : 0;
    for (let i = -4; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx) - 8, GOAL_CY - GOAL_MOUTH / 2 + i * 14 + ripple);
      ctx.lineTo(Math.max(gx, nx) + 8, GOAL_CY - GOAL_MOUTH / 2 + i * 14 + 18 + ripple);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx) - 8, GOAL_CY - GOAL_MOUTH / 2 + i * 14 + 18 - ripple);
      ctx.lineTo(Math.max(gx, nx) + 8, GOAL_CY - GOAL_MOUTH / 2 + i * 14 - ripple);
      ctx.stroke();
    }
    ctx.restore();
    // Frame: posts and crossbar with a soft gradient, not flat white.
    const postGrad = ctx.createLinearGradient(gx, GOAL_CY - GOAL_MOUTH / 2, gx, GOAL_CY + GOAL_MOUTH / 2);
    postGrad.addColorStop(0, '#ffffff');
    postGrad.addColorStop(1, '#cfd4da');
    ctx.fillStyle = postGrad;
    ctx.fillRect(gx - 3, GOAL_CY - GOAL_MOUTH / 2 - 3, 6, GOAL_MOUTH + 6);
    ctx.fillRect(Math.min(gx, nx) - 2, GOAL_CY - GOAL_MOUTH / 2 - 3, GOAL_DEPTH + 4, 5);
    ctx.fillRect(Math.min(gx, nx) - 2, GOAL_CY + GOAL_MOUTH / 2 - 2, GOAL_DEPTH + 4, 5);
  });
}

function drawPlayerFigure(ctx, p) {
  const team = TEAMS[p.team];
  const kit = p.role === 'GOALKEEPER' ? team.gkKit : team.kit;
  const kitDark = p.role === 'GOALKEEPER' ? '#8a6d14' : team.kitDark;
  const kitLight = p.role === 'GOALKEEPER' ? '#e8c85a' : team.kitLight;
  // Soft contact shadow.
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 11, 13, 5, 0, 0, 6.2832);
  ctx.fillStyle = 'rgba(20,30,20,0.35)';
  ctx.fill();
  // Legs in stride, pointing where the player faces.
  ctx.strokeStyle = '#20242a';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  const fx = p.faceX, fy = p.faceY;
  const px = -fy, py = fx;
  ctx.beginPath();
  ctx.moveTo(p.x - px * 3, p.y + 6);
  ctx.lineTo(p.x - px * 3 + fx * 7, p.y + 12);
  ctx.moveTo(p.x + px * 3, p.y + 6);
  ctx.lineTo(p.x + px * 3 - fx * 5, p.y + 12);
  ctx.stroke();
  // Torso: a bezier kit silhouette, gradient shaded, trim stripe at the hem.
  const grad = ctx.createLinearGradient(p.x, p.y - 12, p.x, p.y + 8);
  grad.addColorStop(0, kitLight);
  grad.addColorStop(0.55, kit);
  grad.addColorStop(1, kitDark);
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y + 7);
  ctx.quadraticCurveTo(p.x - 11, p.y - 4, p.x - 7, p.y - 11);
  ctx.quadraticCurveTo(p.x, p.y - 14, p.x + 7, p.y - 11);
  ctx.quadraticCurveTo(p.x + 11, p.y - 4, p.x + 8, p.y + 7);
  ctx.quadraticCurveTo(p.x, p.y + 10, p.x - 8, p.y + 7);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(20,30,20,0.35)';
  ctx.stroke();
  // Trim stripe.
  ctx.beginPath();
  ctx.moveTo(p.x - 8.4, p.y + 3.5);
  ctx.quadraticCurveTo(p.x, p.y + 6.4, p.x + 8.4, p.y + 3.5);
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Shirt number.
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = team.numColor;
  ctx.fillText(String(p.num), p.x, p.y - 4);
  // Head: shaded sphere with a hair cap.
  const hg = ctx.createRadialGradient(p.x - 2, p.y - 17, 1, p.x, p.y - 15, 6);
  hg.addColorStop(0, '#f2c9a0');
  hg.addColorStop(1, '#c98f5f');
  ctx.beginPath();
  ctx.arc(p.x, p.y - 15, 5.4, 0, 6.2832);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(p.x, p.y - 16.5, 5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fillStyle = p.team === 'home' ? '#2a2118' : '#4a2c14';
  ctx.fill();
}

function bestPassTarget(state) {
  const ball = state.ball;
  if (!ball.owner) return null;
  const passer = ball.owner;
  const dir = TEAMS[passer.team].attackDir;
  let best = null, bestScore = -1e9;
  state.players.forEach((mate) => {
    if (mate.team !== passer.team || mate === passer) return;
    const d = distanceBetween(passer.x, passer.y, mate.x, mate.y);
    if (d < 24 || d > 460) return;
    const forward = (mate.x - passer.x) * dir;
    const nearestFoe = Math.min(...state.players
      .filter((q) => q.team !== passer.team)
      .map((q) => distanceBetween(mate.x, mate.y, q.x, q.y)));
    const openness = clampNumber(nearestFoe / 90, 0, 1);
    const score = forward * 0.9 + openness * 130 - d * 0.28;
    if (score > bestScore) { bestScore = score; best = mate; }
  });
  return best;
}

function drawPlayers(ctx, state) {
  const callTarget = bestPassTarget(state);
  const carrier = state.ball.owner;
  // A press can also hunt a ball in flight on a pass.
  const pressTarget = carrier || (state.ball.passTarget
    ? { x: state.ball.x, y: state.ball.y, team: state.ball.passTeam } : null);
  state.players.forEach((p) => {
    drawPlayerFigure(ctx, p);
    // Controlled ring: the player you drive.
    if (p === state.controlled) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 11, 17, 7, 0, 0, 6.2832);
      ctx.strokeStyle = TWIST_ORANGE;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    // Floating label on every player: number, name, role, pace.
    // Wall men share one tag instead of three overlapping labels.
    if (!p.isWall) {
      const label = 'NO.' + p.num + ' ' + p.name + ' · ' + p.role + ' · SPD ' + p.spd;
      const font = 'bold 9.5px Verdana, sans-serif';
      ctx.font = font;
      const halfW = ctx.measureText(label).width / 2 + 4;
      const lx = clampLabelX(state, p.x, halfW);
      // At full time the result card covers the middle of the pitch: skip
      // any name tag the card would slice in half (D7). The two keepers at
      // the edges fall outside the card and stay visible.
      let hideLabel = false;
      if (state.mode === 'fulltime') {
        const card = { x: 340, y: 150, w: 600, h: 420 };
        const top = p.y - 30;
        hideLabel = lx + halfW > card.x && lx - halfW < card.x + card.w &&
          top + 7 > card.y && top - 7 < card.y + card.h;
      }
      // In the bend close-up a player cut off by the frame edge (KETTLE,
      // left) would have his long name label shoved across the frame into
      // the next player's label. A half-visible player keeps his small
      // tags but loses the name label.
      if (!hideLabel) {
        const zoom = bendZoom(state);
        if (zoom) {
          const sx = zoom.cx + (p.x - zoom.cx) * zoom.scale;
          if (sx < 24 || sx > CANVAS_W - 24) hideLabel = true;
        }
      }
      if (!hideLabel) {
        textLabel(ctx, label, lx, p.y - 30, font,
          p === state.controlled ? '#ffd9a8' : CREAM, INK_NAVY);
      }
    }
    if (p === state.controlled) {
      textLabel(ctx, 'YOU', clampedTagX(state, ctx, 'YOU', p.x, 'bold 9px Verdana, sans-serif'), p.y - 42, 'bold 9px Verdana, sans-serif', TWIST_ORANGE, INK_NAVY);
    }
    if (p.role === 'GOALKEEPER' && state.mode === 'freekick') {
      // Below the keeper, not above: the staged ball curls into the top
      // corner right where the old above-keeper tag sat, and covered its K
      // (D4). Below the feet the tag is clear of the ball, the name label
      // and the goal frame in every shot.
      textLabel(ctx, 'KEEPER SET', clampedTagX(state, ctx, 'KEEPER SET', p.x, 'bold 9px Verdana, sans-serif'), p.y + 30, 'bold 9px Verdana, sans-serif', '#ffd9a8', INK_NAVY);
    }
    if (p === callTarget && carrier && carrier.team === 'home') {
      textLabel(ctx, 'CALL!', clampedTagX(state, ctx, 'CALL!', p.x, 'bold 10px Verdana, sans-serif'), p.y - 42, 'bold 10px Verdana, sans-serif', TWIST_ORANGE, INK_NAVY);
    }
    if (pressTarget && p.team !== pressTarget.team && p.role !== 'GOALKEEPER' &&
      distanceBetween(p.x, p.y, pressTarget.x, pressTarget.y) < 42) {
      textLabel(ctx, 'PRESS!', clampedTagX(state, ctx, 'PRESS!', p.x, 'bold 9px Verdana, sans-serif'), p.y - 42, 'bold 9px Verdana, sans-serif', '#ffd9a8', INK_NAVY);
    }
    // Stamina tick under the controlled player.
    if (p === state.controlled) {
      const bw = 34;
      ctx.fillStyle = 'rgba(20,30,20,0.5)';
      ctx.beginPath();
      ctx.roundRect(p.x - bw / 2, p.y + 17, bw, 4, 2);
      ctx.fill();
      ctx.fillStyle = p.stamina < 30 ? TWIST_ORANGE : '#7dc383';
      ctx.beginPath();
      ctx.roundRect(p.x - bw / 2, p.y + 17, bw * (p.stamina / 100), 4, 2);
      ctx.fill();
    }
  });
  // Wall tag over the middle wall man.
  if (state.freekick && state.freekick.wall.length > 0) {
    const mid = state.freekick.wall[1] || state.freekick.wall[0];
    const tag = state.shotMode === 'bend' ? 'WALL BEATEN' : 'WALL — 3 MEN';
    textLabel(ctx, tag, clampedTagX(state, ctx, tag, mid.x, 'bold 11px Verdana, sans-serif'), mid.y - 56, 'bold 11px Verdana, sans-serif', TWIST_ORANGE, INK_NAVY);
  }
}

// Simulate the charged shot so the dotted preview matches the real flight.
function simulateCurvePath(state) {
  const ball = state.ball;
  const shooter = ball.owner || (state.freekick ? state.freekick.shooter : null) || state.controlled;
  if (!shooter) return [];
  const ox = state.freekick ? state.freekick.spotX : ball.x;
  const oy = state.freekick ? state.freekick.spotY : ball.y;
  const goalX = goalXForTeam(shooter.team);
  const aim = computeShotAim(ox, oy, shooter, state.charge);
  return simulateShotFlight(ox, oy, goalX, aim.aimY, aim.power, aim.curveRad, shooter.team);
}

function drawCurvePreview(ctx, state) {
  if (!state.charging || state.charge < 0.05) return;
  const pts = simulateCurvePath(state);
  ctx.fillStyle = TWIST_ORANGE;
  for (let i = 2; i < pts.length; i += 2) {
    const fade = 1 - i / pts.length;
    ctx.globalAlpha = 0.35 + 0.6 * fade;
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 3.4, 0, 6.2832);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Live curve tag on the arc, early enough to stay clear of the wall.
  // It rides 54 px above the 25% point and 30 px left of it: at the old
  // spot (25% point, 16 px up) the ball leaving the foot covered the tag's
  // C in the bend shot (D5) and its right end sat on wall man #8 in the
  // cover (D6). Up here it clears the ball below, the shooter's YOU / name
  // tags to the left, and the wall tag above.
  const mid = pts[Math.floor(pts.length * 0.25)] || pts[pts.length - 1];
  if (mid) {
    const p = state.controlled;
    const deg = Math.round(state.charge * (p ? maxCurveFor(p) : MAX_CURVE_DEG));
    const tag = 'CURVE +' + deg + '°';
    textLabel(ctx, tag, clampedTagX(state, ctx, tag, mid.x - 30, 'bold 13px Georgia, serif'), mid.y - 54, 'bold 13px Georgia, serif', TWIST_ORANGE, INK_NAVY);
  }
  // Target tag on the top corner, left of the post so it clears the keeper tag.
  const last = pts[pts.length - 1];
  if (last) {
    textLabel(ctx, 'TOP CORNER', clampedTagX(state, ctx, 'TOP CORNER', last.x - 90, 'bold 10px Verdana, sans-serif'), last.y - 34, 'bold 10px Verdana, sans-serif', '#ffd9a8', INK_NAVY);
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  // Trail: fading marks of where the ball has travelled.
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if (speed > 140 && ball.trail.length > 2) {
    ball.trail.forEach((t, i) => {
      const a = (i / ball.trail.length) * 0.4;
      ctx.beginPath();
      ctx.arc(t.x, t.y - t.z * 0.9, 3 + (i / ball.trail.length) * 3, 0, 6.2832);
      ctx.fillStyle = ball.shotTeam ? TWIST_ORANGE : '#ffffff';
      ctx.globalAlpha = a;
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  // Shadow stays on the grass and shrinks as the ball rises.
  const lift = ball.z * 0.9;
  const shadowR = Math.max(3, 10 - ball.z * 0.12);
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y, shadowR, shadowR * 0.45, 0, 0, 6.2832);
  ctx.fillStyle = 'rgba(20,30,20,' + Math.max(0.08, 0.32 - ball.z * 0.004) + ')';
  ctx.fill();
  // The ball itself: a shaded sphere with navy patches, lifted by its height.
  const bx = ball.x, by = ball.y - lift;
  const bg = ctx.createRadialGradient(bx - 2.5, by - 3, 1, bx, by, 8);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.7, '#e8e4d8');
  bg.addColorStop(1, '#b9b3a4');
  ctx.beginPath();
  ctx.arc(bx, by, 7, 0, 6.2832);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(30,42,68,0.5)';
  ctx.stroke();
  ctx.fillStyle = INK_NAVY;
  ctx.beginPath(); ctx.arc(bx - 1.5, by - 1, 2.1, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(bx + 3, by + 2.5, 1.6, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(bx + 1, by - 4, 1.3, 0, 6.2832); ctx.fill();
  // Bending label rides on the ball while it arcs — hidden while the dotted
  // preview is up, so the two CURVE tags never stack on one another.
  if (state.bendLabel && !state.charging && ball.shotTeam && (ball.z > 0 || speed > 200)) {
    textLabel(ctx, state.bendLabel, clampedTagX(state, ctx, state.bendLabel, bx, 'bold 12px Georgia, serif'), by - 18, 'bold 12px Georgia, serif', TWIST_ORANGE, INK_NAVY);
  }
}

function drawCaption(ctx, state) {
  textLabel(ctx, state.caption, CANVAS_W / 2, 621, 'italic 14px Georgia, serif', CREAM, null);
}

function barMeter(ctx, x, y, w, h, frac, fill, empty) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = empty;
  ctx.fill();
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x, y, w * clampNumber(frac, 0, 1), h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function drawStatPanels(ctx, state) {
  const s = state.stats;
  const p = state.controlled;
  const total = state.possession.home + state.possession.away;
  const homeShare = total > 1 ? state.possession.home / total : 0.5;
  const panels = [
    { x: 16, w: 304 }, { x: 336, w: 304 }, { x: 656, w: 304 }, { x: 976, w: 288 },
  ];
  panels.forEach((pn) => ledgerPanel(ctx, pn.x, 632, pn.w, 62, 7));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Panel 1 — stamina of the controlled player + team bars.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('STAMINA', 28, 644);
  ctx.font = '12px Georgia, serif';
  ctx.fillText('NO.' + (p ? p.num : 9) + ' ' + (p ? p.name : 'VOSS') + '  ' + Math.round(p ? p.stamina : 78) + '%', 28, 662);
  barMeter(ctx, 28, 674, 150, 9, (p ? p.stamina : 78) / 100, p && p.stamina < 30 ? TWIST_ORANGE : '#3d8b4f', '#d8cba6');
  ctx.font = '10px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY_SOFT;
  ctx.fillText('MER ' + Math.round(homeShare * 100) + '%  ·  EMB ' + Math.round((1 - homeShare) * 100) + '%', 190, 679);

  // Panel 2 — bend / curve meter, 0–45°, with the +38° mark.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('BEND / CURVE', 348, 644);
  barMeter(ctx, 348, 656, 200, 10, state.charge, TWIST_ORANGE, '#d8cba6');
  const tickX = 348 + (38 / 45) * 200;
  ctx.strokeStyle = INK_NAVY;
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(tickX, 653); ctx.lineTo(tickX, 669); ctx.stroke();
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('BENDS ' + (s.home.bends + s.away.bends) + '  ·  WALLS BEATEN ' + (s.home.wallsBeaten + s.away.wallsBeaten) + '  ·  MAX +38°', 348, 682);

  // Panel 3 — shape and passing.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('SHAPE / PASSING', 668, 644);
  ctx.font = '12px Georgia, serif';
  ctx.fillText('SHAPE ' + state.shapeHome + '%  ·  PASS CHAIN ' + state.passChain, 668, 662);
  ctx.fillText('PASSES ' + (s.home.passesOk + s.away.passesOk) + '/' + (s.home.passes + s.away.passes) +
    '  ·  SHOTS ' + (s.home.shots + s.away.shots), 668, 682);

  // Panel 4 — crowd.
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY;
  ctx.fillText('CROWD', 988, 644);
  const erupting = state.crowdEnergy > 0.4 || state.mode === 'goal' || state.mode === 'fulltime';
  ctx.font = '12px Georgia, serif';
  ctx.fillText(erupting ? 'CROWD ERUPTING' : 'CROWD WATCHING', 988, 662);
  barMeter(ctx, 988, 674, 150, 9, erupting ? 0.95 : 0.35 + state.crowdEnergy * 0.5, TWIST_ORANGE, '#d8cba6');
  ctx.font = '10px Verdana, sans-serif';
  ctx.fillStyle = INK_NAVY_SOFT;
  ctx.fillText(erupting ? 'ON THEIR FEET' : 'QUIET — FOR NOW', 1146, 679);
}

function drawFooterCounts(ctx) {
  textLabel(ctx, '5V5  ·  90:00  ·  2 HALVES  ·  FREE KICKS  ·  3-MAN WALLS  ·  BEND METER  ·  CROWD WAVE  ·  FULL-TIME CARD',
    CANVAS_W / 2, 706, 'bold 11px Verdana, sans-serif', CREAM, null);
}

function drawConfetti(ctx, state) {
  state.confetti.forEach((c) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - c.t / c.life);
    ctx.translate(c.x, c.y);
    ctx.rotate(c.t * 3);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
    ctx.restore();
  });
}

function drawCentreMessage(ctx, state) {
  if (state.messageT <= 0 || state.mode === 'goal') return;
  const alpha = clampNumber(state.messageT, 0, 1);
  ctx.globalAlpha = alpha;
  textLabel(ctx, state.message, CANVAS_W / 2, 300, 'bold 44px Georgia, serif', CREAM, INK_NAVY);
  ctx.globalAlpha = 1;
}

function drawGoalBanner(ctx, state) {
  if (state.mode !== 'goal') return;
  const pop = 1 + Math.max(0, 0.25 - state.celebrateT) * 1.2;
  ctx.save();
  ctx.translate(CANVAS_W / 2, 300);
  ctx.scale(pop, pop);
  ledgerPanel(ctx, -230, -58, 460, 116, 10);
  textLabel(ctx, 'GOAL!', 0, -18, 'bold 56px Georgia, serif', TWIST_ORANGE, null);
  const last = state.scorers[state.scorers.length - 1];
  if (last) {
    textLabel(ctx, 'NO.' + last.num + ' ' + last.name + '  ·  ' + last.minute + "'  ·  " +
      (last.team === 'home' ? 'MERIDIAN FC' : 'EMBERWICK TOWN'), 0, 32,
      'bold 15px Verdana, sans-serif', INK_NAVY, null);
  }
  ctx.restore();
}

function drawHalfTime(ctx, state) {
  if (state.mode !== 'halftime') return;
  ctx.fillStyle = 'rgba(20,30,20,0.45)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ledgerPanel(ctx, 390, 240, 500, 200, 12);
  textLabel(ctx, 'HALF TIME', 640, 285, 'bold 40px Georgia, serif', INK_NAVY, null);
  textLabel(ctx, 'MERIDIAN FC ' + state.score.home + ' — ' + state.score.away + ' EMBERWICK TOWN',
    640, 330, 'bold 18px Verdana, sans-serif', INK_NAVY, null);
  textLabel(ctx, 'PRESS ENTER FOR THE 2ND HALF', 640, 375, 'bold 14px Verdana, sans-serif', TWIST_ORANGE, null);
  textLabel(ctx, 'Catch your breath — the wall waits.', 640, 405, 'italic 13px Georgia, serif', INK_NAVY_SOFT, null);
}

function drawFullTime(ctx, state) {
  if (state.mode !== 'fulltime') return;
  ctx.fillStyle = 'rgba(20,30,20,0.5)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ledgerPanel(ctx, 340, 150, 600, 420, 12);
  textLabel(ctx, 'FULL TIME', 640, 195, 'bold 44px Georgia, serif', INK_NAVY, null);
  textLabel(ctx, 'MERIDIAN FC ' + state.score.home + ' — ' + state.score.away + ' EMBERWICK TOWN',
    640, 245, 'bold 22px Verdana, sans-serif', INK_NAVY, null);
  const last = state.scorers[state.scorers.length - 1];
  textLabel(ctx, last ? 'BEND IT WINS IT — +38° IN ' + last.minute + "'" : 'THE WALL HELD — NO BEND, NO GLORY',
    640, 285, 'bold 15px Georgia, serif', TWIST_ORANGE, null);
  // Scorers.
  let y = 320;
  textLabel(ctx, 'SCORERS', 640, y, 'bold 12px Verdana, sans-serif', INK_NAVY_SOFT, null);
  y += 24;
  state.scorers.forEach((sc) => {
    textLabel(ctx, sc.minute + "'  NO." + sc.num + ' ' + sc.name + '  (' + (sc.team === 'home' ? 'MERIDIAN' : 'EMBERWICK') + ')',
      640, y, '13px Georgia, serif', INK_NAVY, null);
    y += 20;
  });
  if (state.scorers.length === 0) {
    textLabel(ctx, 'No goals — the keepers owned the day.', 640, y, 'italic 13px Georgia, serif', INK_NAVY, null);
    y += 20;
  }
  y += 8;
  const s = state.stats;
  const total = state.possession.home + state.possession.away;
  const homeShare = total > 1 ? Math.round((state.possession.home / total) * 100) : 50;
  textLabel(ctx, 'SHOTS ' + s.home.shots + '–' + s.away.shots + '   ·   PASSES ' +
    s.home.passesOk + '–' + s.away.passesOk + '   ·   BENDS ' + (s.home.bends + s.away.bends) +
    '   ·   WALLS BEATEN ' + (s.home.wallsBeaten + s.away.wallsBeaten) +
    '   ·   POSSESSION ' + homeShare + '%–' + (100 - homeShare) + '%',
    640, y, '13px Georgia, serif', INK_NAVY, null);
  textLabel(ctx, 'PRESS R FOR A REMATCH', 640, 530, 'bold 15px Verdana, sans-serif', TWIST_ORANGE, null);
}

function drawPause(ctx, state) {
  if (!state.paused) return;
  ctx.fillStyle = 'rgba(20,30,20,0.5)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  textLabel(ctx, 'PAUSED — PRESS P TO RESUME', CANVAS_W / 2, 360, 'bold 30px Georgia, serif', CREAM, INK_NAVY);
}

function drawControlsHint(ctx, state) {
  textLabel(ctx, 'WASD MOVE  ·  X / CLICK PASS  ·  HOLD SPACE TO BEND, RELEASE TO SHOOT  ·  SHIFT SPRINT  ·  P PAUSE',
    CANVAS_W / 2, 621, '9.5px Verdana, sans-serif', 'rgba(247,239,219,0.75)', null);
}

// Master draw: world layer (stands, pitch, players, ball) then HUD.
function drawGame(state, ctx) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.save();
  const zoom = bendZoom(state);
  if (zoom) {
    ctx.translate(zoom.cx, zoom.cy);
    ctx.scale(zoom.scale, zoom.scale);
    ctx.translate(-zoom.cx, -zoom.cy);
  }
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoals(ctx, state);
  drawCurvePreview(ctx, state);
  drawPlayers(ctx, state);
  drawBall(ctx, state);
  drawConfetti(ctx, state);
  ctx.restore();

  // HUD (never zoomed). The ad boards live here, not in the world layer:
  // zoomed, they slid half off the bottom edge and the cream footer text
  // sat invisible on top of them (D2). Unzoomed they sit on the touchline
  // the zoomed pitch bottom lands on (screen y 612), as in every other shot.
  drawAdBoards(ctx);
  drawTwistStrip(ctx, state);
  drawCountsStrip(ctx, state);
  drawPhaseTag(ctx, state);
  drawScoreboard(ctx, state);
  drawCurveMeter(ctx, state);
  // First seconds of live play show the controls; afterwards the story caption.
  if (!state.shotMode && state.time < 6 && state.mode !== 'fulltime' && state.mode !== 'halftime') drawControlsHint(ctx, state);
  else drawCaption(ctx, state);
  drawStatPanels(ctx, state);
  drawFooterCounts(ctx);
  drawCentreMessage(ctx, state);
  drawGoalBanner(ctx, state);
  drawHalfTime(ctx, state);
  drawFullTime(ctx, state);
  drawPause(ctx, state);

  // Paper grain + vignette over everything.
  ctx.globalAlpha = 0.5;
  ctx.drawImage(getGrainCanvas(), 0, 0, CANVAS_W, CANVAS_H);
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.45, CANVAS_W / 2, CANVAS_H / 2, CANVAS_H * 0.95);
  vg.addColorStop(0, 'rgba(30,42,68,0)');
  vg.addColorStop(1, 'rgba(30,42,68,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}
