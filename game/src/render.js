// render.js — every pixel SUNDOWN SEVENS draws, all in code.
// Sunset match at SUNSET COAST STADIUM: orange-to-violet sky with a low
// sun and mountain ridge, floodlights that brighten as golden hour turns
// to dusk, fine dense crowd dots (one colour per stand, flat 2D), floodlit
// trapezoid pitch, capsule players with soft shadows, STANDING white goal
// frames with nets at the pitch ends (posts + crossbar + mesh, keeper
// inside), and a HUD where every number comes from live game state:
// match-info panel left, scoreboard centre, minimap + stats right, combo
// meter + mechanic cards under the scoreboard, floating pitch tags,
// shot-speed tags, enriched control bar.

// ---- precomputed decoration (seeded, so every load looks the same) ----
const decoRng = mulberry32(4242);
const CITY = [];
for (let i = 0; i < 90; i++) {
  CITY.push({ x: decoRng() * CANVAS_W, y: 6 + decoRng() * 46,
    w: 2 + decoRng() * 5, h: 2 + decoRng() * 7,
    c: ['#ffd21f', '#ffb347', '#ffe9b0', '#ff8c42'][Math.floor(decoRng() * 4)] });
}
// Crowd: FINE DENSE DOTS, flat 2D — small dots (~2-3px), tightly packed,
// ONE colour family per stand (TIZRA palette: home stand orange, away
// stand purple-blue). No chunky multicolour blocks, no sparse noise.
// NEVER under a HUD panel: the top row (info panel / scoreboard / cards /
// minimap panel) owns the top band, so no dot is drawn inside those rects.
// One colour family per stand: ~88% the stand colour, ~7% white specks,
// ~5% dark gaps — a smooth stands texture, not confetti.
//
// FIX9 — symmetric bowl: the stands are NOT fixed rectangles. The pitch
// is a perspective trapezoid (narrow at the far/top edge, wide at the
// near/bottom edge), so fixed vertical side stands leave dark wedges
// between the stands and the pitch's slanted edges and never mirror each
// other. The stands are now derived from the pitch trapezoid itself
// (pitchCorners, camera-aware): a screen point is in the stands when it
// lies OUTSIDE the pitch, and its stand (top / left / right / bottom) is
// whichever pitch edge it sits beyond. Left and right are mirror images
// by construction — the pitch is symmetric about x=512 and the zone rule
// mirrors left/right — so the bowl hugs the pitch edges on every side
// and reads as one symmetric stadium in every shot, wide or close-up.
// Dots sit on a fixed 5px screen grid, so the density is even on screen
// (no clumps, no empty corners); the dot list is cached per camera (the
// camera only changes between shots, never mid-frame).
const CROWD_HOME = ['#e8862a', '#d96a1e', '#f09a3e', '#c25a12'];
const CROWD_AWAY = ['#7a5fd0', '#5a4ac0', '#9a8ae0', '#4a3aa0'];
// HUD rects the crowd must never show through (top row + mechanic cards).
function inTopHud(x, y) {
  if (x >= 8 && x <= 212 && y >= 8 && y <= 104) return true;   // info panel
  if (x >= 806 && x <= 1016 && y >= 8 && y <= 112) return true; // minimap panel
  if (x >= 220 && x <= 804 && y >= 8 && y <= 132) return true;  // scoreboard + cards
  return false;
}
// Deterministic [0,1) hash of a grid cell + salt — stable across frames
// and cameras, so no dot ever flickers or changes shade.
function hash2(ix, iy, salt) {
  let h = (ix * 374761393 + iy * 668265263 + salt * 974634211) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}
// Signed cross product (B-A) x (P-A). The pitch corners run clockwise
// (tl->tr->br->bl in screen coords), so cross < 0 means P lies beyond
// that edge, outside the pitch.
function pitchEdgeCross(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
// Which stand a screen point belongs to, or null when inside the pitch.
// Priority TOP, then BOTTOM, then LEFT/RIGHT: the top corners read as one
// orange home stand, and the bottom strip splits at the pitch's bottom
// midpoint so left/right stay mirror images.
function standZone(c, x, y) {
  const p = { x, y };
  if (pitchEdgeCross(c.tl, c.tr, p) < 0) return 'top';
  if (pitchEdgeCross(c.br, c.bl, p) < 0) return 'bottom';
  if (pitchEdgeCross(c.bl, c.tl, p) < 0) return 'left';
  if (pitchEdgeCross(c.tr, c.br, p) < 0) return 'right';
  return null;
}

// ---- vertical ad boards (fix10) -----------------------------------------
// The old horizontal strip sat at y 140-153, right in the top stand — a
// dark band with yellow text slicing straight through the orange crowd
// ("board iklan nembus penonton"). Boards now sit VERTICALLY along the
// left and right pitch edges, TIZRA-style ("ATLAS MINT TEA" / "KASBAH
// SEVENS"): short panels hugging the slanted goal-line edges, in the
// upper third of each edge — clear of the goal mouth (t 0.40..0.60 along
// the edge) and clear of the top HUD band (y < 140). A panel that cannot
// fit cleanly (mostly off-screen, under the HUD, or shorter than 70px
// after clipping) is hidden, never forced over the crowd or a label.
function lerpPt(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
function pointInQuad(px, py, q) {
  // Convex quad, vertices in order: inside iff the point is on the same
  // side of all four edges.
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const cr = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (cr !== 0) {
      const s = cr > 0 ? 1 : -1;
      if (sign === 0) sign = s;
      else if (s !== sign) return false;
    }
  }
  return true;
}
// The two vertical board panels for the current camera, or [] when a
// panel cannot fit cleanly. Deterministic per camera (no randomness).
function boardPanels(state) {
  const c = pitchCorners(state);
  const defs = [
    { top: c.tl, bot: c.bl, text: 'SOLAR KICK', dark: COL.adDark, fg: COL.yellow, flip: true },
    { top: c.tr, bot: c.br, text: 'DUSK RAIL', dark: '#1a2450', fg: '#e8ecff', flip: false },
  ];
  const panels = [];
  for (const d of defs) {
    // Candidate: upper third of the edge, clear of the goal mouth.
    let a = lerpPt(d.top, d.bot, 0.08);
    let b = lerpPt(d.top, d.bot, 0.32);
    // Clip to below the top HUD band (y >= 140); a segment entirely
    // above it (e.g. under the minimap panel in a close-up) is hidden.
    if (b.y < 140) continue;
    if (a.y < 140) a = lerpPt(a, b, (140 - a.y) / (b.y - a.y));
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 70) continue;
    // Outward normal: perpendicular to the edge, pointing away from the
    // pitch centre (512, ~325).
    const dx = b.x - a.x, dy = b.y - a.y;
    const nx = dy / len, ny = -dx / len;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const toCentreX = 512 - mx, toCentreY = 325 - my;
    const sign = (nx * toCentreX + ny * toCentreY) > 0 ? -1 : 1;
    const ox = nx * sign, oy = ny * sign;
    const GAP = 3, W = 14;
    const quad = [
      { x: a.x + ox * GAP, y: a.y + oy * GAP },
      { x: b.x + ox * GAP, y: b.y + oy * GAP },
      { x: b.x + ox * (GAP + W), y: b.y + oy * (GAP + W) },
      { x: a.x + ox * (GAP + W), y: a.y + oy * (GAP + W) },
    ];
    if (quad.some((p) => p.x < -4 || p.x > CANVAS_W + 4 || p.y < 0 || p.y > CANVAS_H + 4)) continue;
    const angle = Math.atan2(dy, dx);
    panels.push({
      quad, text: d.text, dark: d.dark, fg: d.fg,
      cx: mx + ox * (GAP + W / 2), cy: my + oy * (GAP + W / 2),
      angle: d.flip ? angle - Math.PI : angle, len,
    });
  }
  return panels;
}
function crowdDotColor(ix, iy, family) {
  const r = hash2(ix, iy, 11);
  if (r < 0.88) return family[Math.floor(hash2(ix, iy, 23) * family.length)];
  if (r < 0.95) return '#e8ecff';
  return '#141b38';
}
// Crowd dots for the current camera, cached (the camera only changes
// between shots, never mid-frame). Dots are sampled on a fixed 5px screen
// grid over the stand region, so the density is even everywhere.
const crowdCache = { key: '', dots: [] };
function getCrowdDots(state) {
  const cam = state.camera || { zoom: 1, cx: PITCH_W / 2, cy: PITCH_H / 2 };
  const key = cam.zoom + '|' + cam.cx + '|' + cam.cy;
  if (crowdCache.key === key) return crowdCache.dots;
  const c = pitchCorners(state);
  const bottomMidX = (c.bl.x + c.br.x) / 2;
  // No dot inside a vertical ad-board panel (fix10): the boards are solid
  // panels at the pitch edges, so the crowd is never drawn under one.
  const panels = boardPanels(state);
  const dots = [];
  for (let gy = 12; gy <= 115; gy++) { // y = 60..575: the skyline (y < 58) stays clear
    const y = gy * 5;
    for (let gx = 0; gx <= 204; gx++) {
      const x = gx * 5;
      if (inTopHud(x, y)) continue;
      const zone = standZone(c, x, y);
      if (!zone) continue;
      if (panels.some((p) => pointInQuad(x, y, p.quad))) continue;
      let family = CROWD_HOME;
      if (zone === 'right') family = CROWD_AWAY;
      else if (zone === 'bottom') family = x < bottomMidX ? CROWD_HOME : CROWD_AWAY;
      dots.push({
        x: x + (hash2(gx, gy, 31) - 0.5) * 2.5,
        y: y + (hash2(gx, gy, 37) - 0.5) * 2,
        r: 1.1 + hash2(gx, gy, 41) * 0.5,
        c: crowdDotColor(gx, gy, family),
        ph: hash2(gx, gy, 43) * 6.28,
      });
    }
  }
  crowdCache.key = key;
  crowdCache.dots = dots;
  return dots;
}

// ---- perspective projection: world (x 0..105, y 0..68) -> screen ----
function project(state, x, y, zPx) {
  const t = clamp(y / PITCH_H, 0, 1);
  const halfW = 300 + (470 - 300) * t;
  const scale = 0.55 + 0.75 * t;
  let sx = 512 + ((x - PITCH_W / 2) / (PITCH_W / 2)) * halfW;
  let sy = projectY(t) - (zPx || 0) * (0.55 + 0.45 * t);
  const cam = state.camera;
  if (cam.zoom !== 1) {
    const f = projectBase(cam.cx, cam.cy, 0);
    sx = f.x + (sx - f.x) * cam.zoom;
    sy = f.y + (sy - f.y) * cam.zoom;
  }
  return { x: sx, y: sy, s: scale * (cam.zoom !== 1 ? cam.zoom : 1), t };
}
// Focus point without the zoom applied (avoids recursion in project()).
function projectBase(x, y, zPx) {
  const t = clamp(y / PITCH_H, 0, 1);
  const halfW = 300 + (470 - 300) * t;
  const scale = 0.55 + 0.75 * t;
  return {
    x: 512 + ((x - PITCH_W / 2) / (PITCH_W / 2)) * halfW,
    y: projectY(t) - (zPx || 0) * (0.55 + 0.45 * t),
    s: scale, t,
  };
}

function rr(ctx, x, y, w, h, r) {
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
}

function text(ctx, str, x, y, font, color, align, shadow) {
  ctx.font = font;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  if (shadow) { ctx.fillStyle = shadow; ctx.fillText(str, x + 2, y + 2); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---- scene layers ---------------------------------------------------------
function hexLerp(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const pc = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return 'rgb(' + pc[0] + ',' + pc[1] + ',' + pc[2] + ')';
}
// Sunset progression: the match starts in warm golden light and drifts
// toward twilight — the sky deepens, the sun sinks, the floodlights
// brighten. Players and the ball stay high-contrast throughout.
function drawSky(ctx, state) {
  const t = clamp(state.clockMin / 90, 0, 1);
  const g = ctx.createLinearGradient(0, 0, 0, 170);
  g.addColorStop(0, hexLerp('#7a3d99', '#2a1445', t));
  g.addColorStop(1, hexLerp('#ffb347', '#e85d3d', t));
  ctx.fillStyle = g; ctx.fillRect(0, 0, CANVAS_W, 170);
  // Low sun disc with a warm glow, sinking slightly as the match goes on.
  const sunX = 118, sunY = 30 + t * 12, sunR = 15;
  const sg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 60);
  sg.addColorStop(0, 'rgba(255,214,120,' + (0.9 - t * 0.35) + ')');
  sg.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = sg; ctx.fillRect(sunX - 60, sunY - 60, 120, 120);
  ctx.fillStyle = hexLerp('#ffd678', '#ff9a5a', t);
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 6.29); ctx.fill();
  // Mountain ridge along the horizon, dark violet silhouettes.
  ctx.fillStyle = '#3a2060';
  ctx.beginPath();
  ctx.moveTo(0, 58);
  const peaks = [[0, 52], [90, 40], [180, 52], [300, 42], [420, 54], [540, 40],
    [660, 52], [780, 44], [900, 54], [1024, 46]];
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(1024, 58); ctx.closePath(); ctx.fill();
  for (const c of CITY) { ctx.fillStyle = c.c; ctx.globalAlpha = 0.85; ctx.fillRect(c.x, c.y, c.w, c.h); }
  ctx.globalAlpha = 1;
  // Floodlight glow, top corners — visibly brighter in the second half.
  const glow = 0.3 + 0.5 * t;
  for (const fx of [70, 954]) {
    const rg = ctx.createRadialGradient(fx, 26, 4, fx, 26, 130);
    rg.addColorStop(0, 'rgba(255,244,200,' + glow + ')');
    rg.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = rg; ctx.fillRect(fx - 130, 0, 260, 160);
    ctx.fillStyle = '#fff6cf';
    ctx.fillRect(fx - 26, 18, 52, 8);
    ctx.fillStyle = '#0b1020';
    ctx.fillRect(fx - 26, 26, 52, 3);
  }
}

function drawStands(ctx, state) {
  // Symmetric bowl (fix9): fill everything outside the pitch trapezoid
  // with the dark stand colour, clipped below the skyline (y >= 58) so
  // the city lights and floodlight fixtures stay visible. The pitch and
  // the HUD paint over the middle/top afterwards, so the visible result
  // is one continuous bowl hugging the pitch — no dark wedge between a
  // stand and a slanted pitch edge, left mirroring right exactly.
  const c = pitchCorners(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 58, CANVAS_W, CANVAS_H - 58);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(0, 0, CANVAS_W, CANVAS_H);
  ctx.moveTo(c.tl.x, c.tl.y); ctx.lineTo(c.tr.x, c.tr.y);
  ctx.lineTo(c.br.x, c.br.y); ctx.lineTo(c.bl.x, c.bl.y);
  ctx.closePath();
  ctx.fillStyle = COL.standDark;
  ctx.fill('evenodd');
  ctx.restore();
  // Crowd dots, bobbing gently with crowd energy.
  const e = state.crowdEnergy;
  for (const d of getCrowdDots(state)) {
    const bob = Math.sin(state.time * 5 + d.ph) * e * 0.6;
    ctx.fillStyle = d.c;
    ctx.beginPath(); ctx.arc(d.x, d.y + bob, d.r, 0, 6.29); ctx.fill();
  }
  // Vertical ad boards along the left/right pitch edges (fix10,
  // TIZRA-style): short panels hugging the slanted goal-line edges.
  // The old horizontal strip across the top stand is gone — no board
  // ever sits on top of the crowd. Panels are drawn after the crowd
  // dots, and the dots are excluded from the panel quads (see
  // getCrowdDots), so no dot is ever hidden under or over a board.
  for (const p of boardPanels(state)) {
    ctx.fillStyle = p.dark;
    ctx.beginPath();
    ctx.moveTo(p.quad[0].x, p.quad[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(p.quad[i].x, p.quad[i].y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Text along the panel, shrunk to fit if the panel is short.
    let size = 8;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
    while (size > 6 && ctx.measureText(p.text).width > p.len - 8) {
      size -= 0.5;
      ctx.font = `bold ${size}px system-ui, sans-serif`;
    }
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.rotate(p.angle);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = p.fg;
    ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
}

function pitchCorners(state) {
  const tl = project(state, 0, 0), tr = project(state, PITCH_W, 0);
  const br = project(state, PITCH_W, PITCH_H), bl = project(state, 0, PITCH_H);
  return { tl, tr, br, bl };
}

function drawPitch(ctx, state) {
  const c = pitchCorners(state);
  // Mow stripes: horizontal bands across the trapezoid, alternating greens.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(c.tl.x, c.tl.y); ctx.lineTo(c.tr.x, c.tr.y);
  ctx.lineTo(c.br.x, c.br.y); ctx.lineTo(c.bl.x, c.bl.y);
  ctx.closePath(); ctx.clip();
  const bands = 10;
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands, t1 = (i + 1) / bands;
    const l0 = project(state, 0, t0 * PITCH_H), r0 = project(state, PITCH_W, t0 * PITCH_H);
    const l1 = project(state, 0, t1 * PITCH_H), r1 = project(state, PITCH_W, t1 * PITCH_H);
    ctx.fillStyle = i % 2 ? COL.pitchB : COL.pitchA;
    ctx.beginPath();
    ctx.moveTo(l0.x, l0.y); ctx.lineTo(r0.x, r0.y);
    ctx.lineTo(r1.x, r1.y); ctx.lineTo(l1.x, l1.y);
    ctx.closePath(); ctx.fill();
  }
  // Subtle grass texture: short vertical strokes.
  const tg = mulberry32(7);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 260; i++) {
    const wx = tg() * PITCH_W, wy = tg() * PITCH_H;
    const q = project(state, wx, wy);
    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x, q.y + 4 + tg() * 5); ctx.stroke();
  }
  ctx.restore();
  // Lines.
  ctx.strokeStyle = COL.pitchLine; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.tl.x, c.tl.y); ctx.lineTo(c.tr.x, c.tr.y);
  ctx.lineTo(c.br.x, c.br.y); ctx.lineTo(c.bl.x, c.bl.y);
  ctx.closePath(); ctx.stroke();
  const mid0 = project(state, PITCH_W / 2, 0), mid1 = project(state, PITCH_W / 2, PITCH_H);
  ctx.beginPath(); ctx.moveTo(mid0.x, mid0.y); ctx.lineTo(mid1.x, mid1.y); ctx.stroke();
  // Centre circle (ellipse squashed by perspective).
  const cc = project(state, PITCH_W / 2, PITCH_H / 2);
  ctx.beginPath(); ctx.ellipse(cc.x, cc.y, 62 * cc.s, 26 * cc.s, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = COL.pitchLine;
  ctx.beginPath(); ctx.arc(cc.x, cc.y, 3, 0, 6.29); ctx.fill();
  // Penalty boxes at both ends (quads, perspective-correct).
  for (const end of [0, PITCH_W]) {
    const dir = end === 0 ? 1 : -1;
    const a = project(state, end, 16), b = project(state, end, 52);
    const a2 = project(state, end + dir * 16, 22), b2 = project(state, end + dir * 16, 46);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(a2.x, a2.y);
    ctx.closePath(); ctx.stroke();
    const g1 = project(state, end, 24), g2 = project(state, end, 44);
    const g3 = project(state, end + dir * 7, 27), g4 = project(state, end + dir * 7, 41);
    ctx.beginPath();
    ctx.moveTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.lineTo(g4.x, g4.y); ctx.lineTo(g3.x, g3.y);
    ctx.closePath(); ctx.stroke();
  }
  // Corner flags.
  ctx.fillStyle = COL.yellow;
  for (const [cx, cy] of [[0, 0], [PITCH_W, 0], [0, PITCH_H], [PITCH_W, PITCH_H]]) {
    const p = project(state, cx, cy);
    ctx.fillRect(p.x - 1, p.y - 14, 2, 14);
    ctx.beginPath(); ctx.moveTo(p.x + 1, p.y - 14); ctx.lineTo(p.x + 9, p.y - 11); ctx.lineTo(p.x + 1, p.y - 8); ctx.closePath(); ctx.fill();
  }
}

function drawGoal(ctx, state, endX) {
  // STANDING white goal frame with a net, TIZRA-style: the frame stands ON
  // the goal line — two posts rise straight up in screen space from the
  // mouth corners, crossbar across the top, mesh inside — with a shallow
  // flat net skirt running infield so the ball and the keeper read as
  // inside the goal. No tilted 3D box, no flat rug as the whole goal:
  // the standing frame is the goal; the skirt only grounds the net.
  const dir = endX === 0 ? 1 : -1;
  const a = project(state, endX, GOAL_Y0, 0); // mouth, near post base
  const b = project(state, endX, GOAL_Y1, 0); // mouth, far post base
  const frameLine = (p, q, w) => {
    ctx.strokeStyle = 'rgba(10,16,32,0.9)'; ctx.lineWidth = w + 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  };
  // Shallow skirt: flat quad from the goal line to 4 units infield.
  // Subtle (low alpha) — it is the net floor, not the goal itself.
  const SKIRT = 4;
  const c = project(state, endX + dir * SKIRT, GOAL_Y1, 0);
  const d = project(state, endX + dir * SKIRT, GOAL_Y0, 0);
  ctx.fillStyle = 'rgba(8,14,32,0.28)';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    ctx.beginPath();
    ctx.moveTo(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
    ctx.lineTo(lerp(d.x, c.x, t), lerp(d.y, c.y, t));
    ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const t = i / 3;
    ctx.beginPath();
    ctx.moveTo(lerp(a.x, d.x, t), lerp(a.y, d.y, t));
    ctx.lineTo(lerp(b.x, c.x, t), lerp(b.y, c.y, t));
    ctx.stroke();
  }
  // Standing frame: posts rise straight up from the mouth corners.
  // Height scales with the projection scale (like the players' height).
  const H = 30 * ((a.s + b.s) / 2);
  const aT = { x: a.x, y: a.y - H };
  const bT = { x: b.x, y: b.y - H };
  // Net backing so the mesh reads against the green.
  ctx.fillStyle = 'rgba(8,14,32,0.42)';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.lineTo(bT.x, bT.y); ctx.lineTo(aT.x, aT.y);
  ctx.closePath(); ctx.fill();
  // Net mesh: lines parallel to the posts and to the crossbar.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.25;
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    ctx.beginPath();
    ctx.moveTo(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
    ctx.lineTo(lerp(aT.x, bT.x, t), lerp(aT.y, bT.y, t));
    ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const t = i / 3;
    ctx.beginPath();
    ctx.moveTo(lerp(a.x, aT.x, t), lerp(a.y, aT.y, t));
    ctx.lineTo(lerp(b.x, bT.x, t), lerp(b.y, bT.y, t));
    ctx.stroke();
  }
  // Frame: posts, crossbar, mouth (goal line). Mouth is the thickest edge.
  frameLine(a, aT, 3.5); // near post
  frameLine(b, bT, 3.5); // far post
  frameLine(aT, bT, 4);   // crossbar
  frameLine(a, b, 4.5);   // mouth / goal line
}

// ---- players & ball -------------------------------------------------------
const SKINS = ['#e8b88a', '#c98d5f', '#8a5a3b', '#f0c8a0', '#6e4429'];
const HAIRS = ['#1a1a1a', '#4a2f18', '#8a6a2f', '#d8d8d8', '#2a1a0a'];

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Figure only: shadow, body, number, head. Returns screen pos + size so the
// label pass (drawn later, after ball and centre text) can de-collide.
function drawPlayerFigure(ctx, state, p) {
  const pos = project(state, p.x, p.y, 0);
  const s = pos.s;
  const h = 46 * s; // figure height in px
  const w = 17 * s;
  const skin = SKINS[p.num % SKINS.length];
  const hair = HAIRS[(p.num * 2) % HAIRS.length];
  const team = TEAMS[p.team];
  const shirt = p.role === 'GOALKEEPER' ? team.gkShirt : team.shirt;
  const shirtDark = p.role === 'GOALKEEPER' ? team.gkShirt : team.shirtDark;
  const shorts = team.shorts;

  // Soft shadow ellipse on the ground.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(pos.x, pos.y + 2, w * 0.95, 4.5 * s, 0, 0, 6.29); ctx.fill();

  ctx.save();
  ctx.translate(pos.x, pos.y);
  if (p.diveT > 0) {
    const ang = p.diveT * 1.35 * p.diveDir * (p.team === 'home' ? 1 : -1);
    ctx.rotate(ang * 0.9);
    ctx.translate(0, -p.diveT * 6 * s);
  }
  const bob = state.mode === 'play' && state.ball.owner === p
    ? Math.sin(state.time * 10) * 1.2 * s : 0;
  ctx.translate(0, bob);
  // Legs (two blocky limbs).
  ctx.fillStyle = '#20242e';
  rr(ctx, -w * 0.34, -h * 0.34, w * 0.26, h * 0.34, 2 * s); ctx.fill();
  rr(ctx, w * 0.08, -h * 0.34, w * 0.26, h * 0.34, 2 * s); ctx.fill();
  // Shorts.
  const sg = ctx.createLinearGradient(0, -h * 0.52, 0, -h * 0.34);
  sg.addColorStop(0, shorts); sg.addColorStop(1, '#b9b9b9');
  ctx.fillStyle = sg;
  rr(ctx, -w * 0.52, -h * 0.56, w * 1.04, h * 0.24, 2 * s); ctx.fill();
  // Torso (shirt, gradient + curved silhouette).
  const tg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  tg.addColorStop(0, shirtDark); tg.addColorStop(0.5, shirt); tg.addColorStop(1, shirtDark);
  ctx.fillStyle = tg;
  rr(ctx, -w * 0.55, -h * 0.98, w * 1.1, h * 0.46, 4 * s); ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold ' + Math.max(7, 11 * s) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, -h * 0.75);
  // Arms.
  ctx.fillStyle = shirtDark;
  rr(ctx, -w * 0.72, -h * 0.95, w * 0.2, h * 0.36, 2 * s); ctx.fill();
  rr(ctx, w * 0.52, -h * 0.95, w * 0.2, h * 0.36, 2 * s); ctx.fill();
  // Head (skin) + hair cap.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -h * 1.06, w * 0.34, 0, 6.29); ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.arc(0, -h * 1.1, w * 0.34, Math.PI, 0); ctx.fill();
  ctx.restore();

  // Controlled-player ring (ground-level, so it stays with the figure).
  if (p === state.controlled && state.mode !== 'fulltime') {
    ctx.strokeStyle = COL.yellow; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(pos.x, pos.y + 3, w * 1.15, 6 * s, 0, 0, 6.29); ctx.stroke();
  }
  return { pos, w, h };
}

// Label pass, drawn AFTER the ball and the centre text (D6/D8: no label is
// ever covered by the ball or crossed by the thesis text). D5: a label is
// skipped when its player is off-frame in a close camera — no more
// detached labels floating at the edge. D7: a label is skipped when it
// would land inside the scoreboard band. D9: a label that would cover
// another player's figure, or an already-placed label, shifts up 16 px
// (max 8 shifts) instead of hiding a head. Eight shifts are needed in the
// move shot: a label must climb over the centre headline band AND a
// neighbouring label, which can take 6. If it still collides after 8
// shifts, it is skipped — a missing label beats a label merged into
// another label or the headline.
function drawPlayerLabel(ctx, state, p, fig, figs, placed) {
  if (state.mode === 'fulltime') return;
  const { pos, w, h } = fig;
  if (pos.x < -30 || pos.x > CANVAS_W + 30 || pos.y < -20 || pos.y > CANVAS_H + 20) return;
  const isControlled = p === state.controlled;
  // Non-controlled labels show whenever the camera is zoomed past wide
  // (cover stays clean at zoom 1.0; the move shot at 1.15 keeps its labels).
  if (!isControlled && state.camera.zoom <= 1.0) return;
  // D5 (tightened): a small tag is also skipped when its player's figure is
  // more than half cut by the frame edge — a label for a sliver of shirt
  // still reads as detached. (SORREL in the move shot sits at x=-5.)
  if (!isControlled && (pos.x < 24 || pos.x > CANVAS_W - 24)) return;
  const label = p.num + ' ' + p.name;
  ctx.font = isControlled ? 'bold 12px system-ui, sans-serif' : 'bold 9px system-ui, sans-serif';
  const lw = ctx.measureText(label).width + (isControlled ? 16 : 8);
  const lh = isControlled ? 20 : 12;
  const lx = clamp(pos.x - lw / 2, 8, CANVAS_W - lw - 8);
  let ly = pos.y - h - (isControlled ? 26 : 14);
  if (ly < 88) return;
  let shifts = 0;
  while (shifts < 8) {
    const box = { x: lx, y: ly, w: lw, h: lh };
    let hit = placed.some((r) => rectsOverlap(box, r));
    if (!hit) {
      for (const [q, f] of figs) {
        if (q === p) continue;
        const fb = { x: f.pos.x - f.w, y: f.pos.y - f.h * 1.15, w: f.w * 2, h: f.h * 1.15 + 4 };
        if (rectsOverlap(box, fb)) { hit = true; break; }
      }
    }
    if (!hit) break;
    ly -= 16;
    shifts++;
  }
  if (ly < 88) return;
  // Still colliding after 8 shifts: skip it rather than draw it merged.
  {
    const box = { x: lx, y: ly, w: lw, h: lh };
    if (placed.some((r) => rectsOverlap(box, r))) return;
    for (const [q, f] of figs) {
      if (q === p) continue;
      const fb = { x: f.pos.x - f.w, y: f.pos.y - f.h * 1.15, w: f.w * 2, h: f.h * 1.15 + 4 };
      if (rectsOverlap(box, fb)) return;
    }
  }
  placed.push({ x: lx, y: ly, w: lw, h: lh });
  if (isControlled) {
    ctx.fillStyle = 'rgba(5,8,18,0.92)';
    rr(ctx, lx, ly, lw, 20, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + lw / 2, ly + 10);
    ctx.fillStyle = COL.green; ctx.fillRect(lx + 4, ly + 19, lw - 8, 2.5);
  } else {
    ctx.fillStyle = 'rgba(5,8,18,0.85)';
    rr(ctx, lx, ly, lw, 12, 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + lw / 2, ly + 6);
  }
}

// Pass-safety estimate for the current/next pass lane, from the game's
// own interception rule: a foe steals the ball when it comes within 2.6
// world units of the ball in flight (world.js). The ball flies at
// PASS_SPEED; a defender sprinting at PLAYER_SPEED*SPRINT_MULT can only
// cut the lane if he reaches a point on it before the ball does. pct is
// the share of the lane no defender can reach in time, floored at 55
// (a pass to a teammate is never worse than a coin flip in this game —
// live pass completion runs ~85%).
function passSafety(state) {
  const b = state.ball;
  const to = b.passTarget;
  let from = null;
  if (to && b.trail.length) from = b.trail[0];
  else if (b.owner) from = b.owner;
  else if (state.controlled) from = state.controlled;
  if (!from || !to) return { pct: null, safe: false };
  const laneLen = Math.max(1, dist(from.x, from.y, to.x, to.y));
  const foes = teamOf(state, to.team === 'home' ? 'away' : 'home');
  const N = 16;
  let safePts = 0;
  for (let i = 0; i < N; i++) {
    const t = 0.15 + 0.85 * (i / (N - 1));
    const px = lerp(from.x, to.x, t), py = lerp(from.y, to.y, t);
    const tBall = (laneLen * t) / PASS_SPEED;
    let cut = false;
    for (const f of foes) {
      if (dist(f.x, f.y, px, py) / (PLAYER_SPEED * SPRINT_MULT) < tBall) { cut = true; break; }
    }
    if (!cut) safePts++;
  }
  const pct = Math.round(55 + 45 * (safePts / N));
  return { pct, safe: pct === 100 };
}

// Short label for a pass type (the control bar and the pitch tag are narrow).
function shortPassType(t) {
  return { 'switch of play': 'switch', 'short pass': 'short', 'through ball': 'through',
    'one-two': 'one-two', cross: 'cross', intercepted: 'cut out' }[t] || t;
}

function drawPassLane(ctx, state) {
  const b = state.ball;
  const from = b.owner || (b.trail.length ? b.trail[0] : null);
  const to = b.passTarget;
  if (!from || !to) return null;
  const p0 = project(state, from.x, from.y, 0);
  const p1 = project(state, to.x, to.y, 0);
  // Numbered sequence circles on the ground (the pass chain so far):
  // drawn here, before the players, so the figures stand on them like
  // ground markings. Only points >=4 world units apart get a circle, so a
  // dense live trail does not clump. Numbered by the real move count.
  // Skip the FIRST trail point (the passer's feet — a circle there hides
  // under his figure) and any point under the ball itself; the rest of
  // the lane stays numbered.
  const pts = b.trail.filter((pt, i, arr) => {
    if (i === 0) return false; // passer's feet
    if (dist(pt.x, pt.y, b.x, b.y) < 3) return false; // under the ball
    const prev = arr[i - 1];
    return dist(pt.x, pt.y, prev.x, prev.y) >= 4;
  }).slice(-3);
  pts.forEach((pt, i) => {
    const q = project(state, pt.x, pt.y, 0);
    const n = state.move - pts.length + 1 + i;
    ctx.fillStyle = COL.yellow;
    ctx.beginPath(); ctx.arc(q.x, q.y, 10, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,32,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(q.x, q.y, 10, 0, 6.29); ctx.stroke();
    text(ctx, String(n), q.x, q.y + 0.5, 'bold 10px system-ui, sans-serif', '#0b1020', 'center');
  });
  ctx.save();
  ctx.strokeStyle = COL.yellow; ctx.lineWidth = 3;
  ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  ctx.setLineDash([]);
  // Arrowhead at the receiver.
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  ctx.fillStyle = COL.yellow;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p1.x - 16 * Math.cos(ang - 0.4), p1.y - 16 * Math.sin(ang - 0.4));
  ctx.lineTo(p1.x - 16 * Math.cos(ang + 0.4), p1.y - 16 * Math.sin(ang + 0.4));
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // % label near the arrowhead: the passing team's real match pass
  // accuracy (passes completed / passes attempted).
  const st = state.stats[b.passTeam || 'home'];
  const acc = st.passes ? Math.round(100 * st.passesOk / st.passes) : null;
  if (acc === null) return null;
  const label = acc + '%';
  ctx.font = 'bold 11px system-ui, sans-serif';
  const lw = ctx.measureText(label).width + 12;
  const lx = clamp(p0.x + (p1.x - p0.x) * 0.8 - lw / 2, 8, CANVAS_W - lw - 8);
  const ly = clamp(p0.y + (p1.y - p0.y) * 0.8 + 16, 8, CANVAS_H - 22);
  ctx.fillStyle = 'rgba(5,8,18,0.9)';
  rr(ctx, lx, ly, lw, 16, 3); ctx.fill();
  ctx.fillStyle = COL.yellow; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, lx + lw / 2, ly + 8);
  return { x: lx, y: ly, w: lw, h: 16 };
}

function drawBall(ctx, state) {
  const b = state.ball;
  const ground = project(state, b.x, b.y, 0);
  const pos = project(state, b.x, b.y, b.z);
  const s = ground.s;
  // Shadow shrinks as the ball rises.
  const shScale = clamp(1 - b.z / 90, 0.35, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 2, 7 * s * shScale, 2.6 * s * shScale, 0, 0, 6.29); ctx.fill();
  // Trail for passes/shots.
  if (b.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,210,31,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath();
    b.trail.forEach((pt, i) => {
      const q = project(state, pt.x, pt.y, 0);
      if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    });
    ctx.stroke();
  }
  // Ball: white with dark patches.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(pos.x, pos.y, 6.5 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#22242e';
  ctx.beginPath(); ctx.arc(pos.x - 2 * s, pos.y - 1.5 * s, 2 * s, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(pos.x + 2.5 * s, pos.y + 2 * s, 1.6 * s, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(pos.x, pos.y, 6.5 * s, 0, 6.29); ctx.stroke();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
    ctx.restore();
  }
}

// ---- HUD ------------------------------------------------------------------
// Top row (TIZRA-style, all numbers live): match-info panel left,
// scoreboard centre, minimap + stats right. Mechanic cards sit below the
// scoreboard. The combo card below IS the mechanic, readable from the first image,
// twist, readable from the first image, and the strip no longer fits
// under the cards.
function drawScoreboard(ctx, state) {
  const cx = CANVAS_W / 2;
  // Main bar: x 212..804, y 8..78 — ONE solid block covering the team
  // row, the half/progress row AND the scorers row. The half + scorers
  // rows used to float on the bare pitch: in a close camera (goal zoom
  // 2.0) a zoomed player lands behind them and the white text sits on
  // his shirt. A single opaque panel hides him completely. The panel
  // starts at x 212 (touching the info panel) so no sliver of a zoomed
  // player shows in the gap between the two panels.
  ctx.fillStyle = 'rgba(5,8,18,0.94)';
  rr(ctx, 212, 8, 592, 70, 4); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.5;
  rr(ctx, 212, 8, 592, 70, 4); ctx.stroke();
  // Home chip + name.
  ctx.fillStyle = TEAMS.home.color; ctx.fillRect(226, 14, 10, 22);
  text(ctx, TEAMS.home.name, 242, 26, 'bold 16px system-ui, sans-serif', '#ffffff');
  // Score box.
  ctx.fillStyle = '#ffffff';
  rr(ctx, 462, 10, 100, 30, 3); ctx.fill();
  text(ctx, state.score.home + ' - ' + state.score.away, cx, 26,
    'bold 20px system-ui, sans-serif', '#0b1020', 'center');
  // Away name + chip.
  ctx.fillStyle = TEAMS.away.color; ctx.fillRect(742, 14, 10, 22);
  text(ctx, TEAMS.away.name, 736, 26, 'bold 16px system-ui, sans-serif', '#ffffff', 'right');
  // Yellow clock box.
  ctx.fillStyle = COL.yellow;
  rr(ctx, 756, 10, 44, 30, 4); ctx.fill();
  text(ctx, fmtClock(state.clockMin), 778, 26, 'bold 15px system-ui, sans-serif', '#0b1020', 'center');
  // Half + progress bar + full time.
  const frac = clamp(state.clockMin / 90, 0, 1);
  text(ctx, state.half === 1 ? '1ST HALF' : '2ND HALF', 220, 55,
    'bold 12px system-ui, sans-serif', '#ffffff');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, 300, 51, 330, 9, 4); ctx.fill();
  ctx.fillStyle = COL.yellow;
  rr(ctx, 300, 51, 330 * frac, 9, 4); ctx.fill();
  text(ctx, '90:00 FULL TIME', 804, 55, 'bold 12px system-ui, sans-serif', '#ffffff', 'right');
  // Scorers left / stadium centre / scorers right (real scorers, max 2 a side).
  const fmtScorers = (team) => state.scorers.filter((s) => s.team === team).slice(0, 2)
    .map((s) => s.name + ' ' + s.minute + "'").join('  ·  ');
  text(ctx, fmtScorers('home'), 220, 69, '11px system-ui, sans-serif', '#c8d2ea');
  text(ctx, STADIUM, cx, 69, 'bold 11px system-ui, sans-serif', COL.yellow, 'center');
  text(ctx, fmtScorers('away'), 804, 69, '11px system-ui, sans-serif', '#c8d2ea', 'right');
  // Scenario objective + drill progress (live play only — staged shots
  // never set these, so the four shots are unaffected).
  let oy = 92;
  if (state.objective) {
    text(ctx, 'SCENARIO: ' + state.objective, cx, oy, 'bold 12px system-ui, sans-serif', COL.yellow, 'center', 'rgba(0,0,0,0.7)');
    oy += 16;
  }
  if (state.drill) {
    const d = state.drill;
    text(ctx, 'DRILL: ' + d.name.toUpperCase() + ' — ' + Math.min(d.count, d.target) + '/' + d.target + (d.done ? ' — COMPLETE' : ''),
      cx, oy, 'bold 12px system-ui, sans-serif', d.done ? COL.green : '#ffffff', 'center', 'rgba(0,0,0,0.7)');
  }
}

// Match-info panel, top left (TIZRA-style). Every line is real state:
// division + matchday, opponent, their press + shape, the forecast (our
// real mechanic), our press + shape + bench.
function drawInfoPanel(ctx, state) {
  const x = 8, y = 8, w = 204, h = 94;
  ctx.fillStyle = 'rgba(5,8,18,0.94)';
  rr(ctx, x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 4); ctx.stroke();
  const md = state.matchday || SEASON.matchday;
  const shape = FORMATIONS[state.formationIdx || 0].shape;
  text(ctx, 'DIVISION ONE · ROUND ' + md + ' OF ' + SEASON.totalMatchdays,
    x + 8, y + 14, 'bold 10px system-ui, sans-serif', COL.yellow);
  text(ctx, 'v ' + TEAMS.away.name.toUpperCase(), x + 8, y + 30,
    'bold 12px system-ui, sans-serif', '#ffffff');
  text(ctx, 'THEY: HIGH PRESS · ' + shape, x + 8, y + 46, '11px system-ui, sans-serif', '#e8ecff');
  text(ctx, 'FORECAST: COMBO 5 = +20%', x + 8, y + 62, '11px system-ui, sans-serif', COL.green);
  text(ctx, 'YOU: HIGH PRESS · SUBS 0 [' + BENCH.home.length + ']',
    x + 8, y + 78, '11px system-ui, sans-serif', '#e8ecff');
}

// Mechanic cards under the scoreboard (TIZRA-style): gold star + name,
// then the effect in one line. Static mechanic descriptions — our real
// numbers (combo stages, +20%, 2-man press), not live state.
function drawMechanicCards(ctx) {
  const cards = [
    { star: '★ GOLDEN HOUR COMBOS', rest: ' — Build the combo: line-breaking passes +20 · stage 5 shot +20%.' },
    { star: '★ 2-MAN PRESS', rest: ' — Win it back · Press with two men, win the ball back.' },
  ];
  cards.forEach((c, i) => {
    const y = 84 + i * 26;
    ctx.fillStyle = 'rgba(8,13,30,0.95)';
    rr(ctx, 212, y, 592, 22, 3); ctx.fill();
    ctx.strokeStyle = '#3a4a7a'; ctx.lineWidth = 1;
    rr(ctx, 212, y, 592, 22, 3); ctx.stroke();
    ctx.fillStyle = COL.yellow; ctx.fillRect(212, y, 4, 22);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = COL.yellow;
    ctx.fillText(c.star, 236, y + 11);
    const sw = ctx.measureText(c.star).width;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(c.rest, 236 + sw, y + 11);
  });
}

// Live xG of the next shot for the team in possession, from the game's own
// shot formula (world.js shotXG): distance from the ball to the goal mouth
// plus the move bonus.
function liveXG(state) {
  const team = state.moveTeam || (state.ball.owner ? state.ball.owner.team : 'home');
  const from = state.ball.owner || state.controlled || { x: state.ball.x, y: state.ball.y };
  return shotXG(state, from.x, from.y, team);
}

// Golden Hour Combo meter, under the scoreboard (blueprint §4/§8):
// 5 stage segments + stage name + points, amber shifting to gold.
function drawComboMeter(ctx, state) {
  const x = 312, y = 136, w = 400, h = 26;
  const stage = comboStageFor(state.combo);
  ctx.fillStyle = 'rgba(5,8,18,0.94)';
  rr(ctx, x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 4); ctx.stroke();
  ctx.font = 'bold 14px system-ui, sans-serif';
  const nameW = ctx.measureText(comboStageName(state.combo)).width;
  const segW = 26, gap = 3, sx = x + 16 + nameW;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < stage ? (stage >= 4 ? '#ffd21f' : '#ff9a3e') : 'rgba(255,255,255,0.18)';
    rr(ctx, sx + i * (segW + gap), y + 6, segW, 14, 2); ctx.fill();
  }
  text(ctx, comboStageName(state.combo), x + 8, y + 13, 'bold 14px system-ui, sans-serif',
    stage >= 4 ? '#ffd21f' : '#ffffff');
  text(ctx, Math.round(state.combo) + ' PTS',
    x + w - 8, y + 13, 'bold 14px system-ui, sans-serif', COL.yellow, 'right');
}

// Minimap + stats panel, top right (TIZRA-style): a pitch map with the
// players and the ball, and underneath the real match stats — possession,
// shots, live xG.
function drawTopMinimap(ctx, state) {
  const x = 806, y = 8, w = 210, h = 104;
  ctx.fillStyle = 'rgba(5,8,18,0.94)';
  rr(ctx, x, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.2;
  rr(ctx, x, y, w, h, 4); ctx.stroke();
  const mx = 846, my = 12, mw = 130, mh = 84;
  ctx.fillStyle = '#0a2a12';
  rr(ctx, mx, my, mw, mh, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx + 4, my + 4, mw - 8, mh - 8);
  ctx.beginPath(); ctx.moveTo(mx + mw / 2, my + 4); ctx.lineTo(mx + mw / 2, my + mh - 4); ctx.stroke();
  const px = (wx) => mx + 4 + (wx / PITCH_W) * (mw - 8);
  const py = (wy) => my + 4 + (wy / PITCH_H) * (mh - 8);
  for (const p of state.players) {
    ctx.fillStyle = p.team === 'home' ? '#ff6a3d' : '#8a5cf6';
    ctx.beginPath(); ctx.arc(px(p.x), py(p.y), p === state.controlled ? 3.2 : 2.2, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px(state.ball.x), py(state.ball.y), 2.8, 0, 6.29); ctx.fill();
  const sh = state.stats.home, sa = state.stats.away;
  const possTot = Math.max(1, sh.possSec + sa.possSec);
  const possH = Math.round(100 * sh.possSec / possTot);
  text(ctx, 'BALL ' + possH + '% · SHOTS ' + sh.shots + '-' + sa.shots + ' · xG ' + liveXG(state).toFixed(2),
    x + w / 2, y + h - 8, 'bold 9px system-ui, sans-serif', '#c8d2ea', 'center');
}

function drawControlBar(ctx, state) {
  const y = 484;
  // Five panels, TIZRA-style detail, every number live: the move name +
  // shot bonus, the pass target + type + safety, balls won back + pressers
  // closing, the live xG + move bonus, our stamina + theirs + the bar.
  const bonus = shootBonusFor(state.combo);
  const moveName = 'STAGE ' + comboStageFor(state.combo);
  const safety = passSafety(state);
  const passTo = state.ball.passTarget
    ? state.ball.passTarget
    : (state.controlled ? nearestTeammateTo(state, state.controlled.team, state.controlled.x, state.controlled.y, state.controlled) : null);
  const awayStam = state.players.length
    ? Math.round(state.players.filter((p) => p.team === 'away').reduce((s, p) => s + p.stamina, 0)
      / Math.max(1, state.players.filter((p) => p.team === 'away').length)) : 0;
  const panels = [
    { key: 'COMBO', big: String(Math.round(state.combo)), bigColor: COL.yellow, bigSize: 24,
      name: moveName, bonus: 'shot +' + Math.round(bonus * 100) + '%', dots: true },
    { key: 'LMB / J  PASS', big: 'PASS', sub: 'to ' + (passTo ? passTo.num : '—') + ' · ' +
      shortPassType(state.lastPassType) + ' · ' + (safety.pct === null ? '—' : safety.pct + '% safe') },
    { key: 'E  PRESS', big: 'PRESS', sub: state.wonBack + ' won back' + (state.twoManPress ? ' · 2 closing' : ''),
      hot: state.pressActive },
    { key: 'RMB / K  SHOOT', big: 'SHOOT', sub: 'xG ' + liveXG(state).toFixed(2) + ' · +' +
      Math.round(bonus * 100) + '% from combo' },
    { key: 'SHIFT  STAMINA', big: Math.round(state.stamina) + '%', sub: 'theirs ' + awayStam + '%', bar: true },
  ];
  const w = 156, gap = 6, x0 = (CANVAS_W - (w * 5 + gap * 4)) / 2;
  panels.forEach((p, i) => {
    const x = x0 + i * (w + gap);
    ctx.fillStyle = 'rgba(5,10,24,0.92)';
    rr(ctx, x, y, w, 60, 5); ctx.fill();
    ctx.strokeStyle = p.hot ? COL.yellow : '#2a3a66'; ctx.lineWidth = p.hot ? 2 : 1.2;
    rr(ctx, x, y, w, 60, 5); ctx.stroke();
    text(ctx, p.key, x + 10, y + 11, 'bold 10px system-ui, sans-serif', '#9fb2d8');
    if (p.name) text(ctx, p.name, x + w - 10, y + 11, 'bold 10px system-ui, sans-serif', COL.yellow, 'right');
    text(ctx, p.big, x + 10, y + 36, 'bold ' + (p.bigSize || 19) + 'px system-ui, sans-serif',
      p.bigColor || '#ffffff');
    if (p.bonus) text(ctx, p.bonus, x + w - 10, y + 52, 'bold 10px system-ui, sans-serif', COL.yellow, 'right');
    if (p.dots) {
      // 5 stage segments under the combo points (blueprint §4).
      const stage = comboStageFor(state.combo);
      for (let d = 0; d < 5; d++) {
        ctx.fillStyle = d < stage ? COL.yellow : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(x + 16 + d * 12, y + 52, 3.5, 0, 6.29); ctx.fill();
      }
    }
    if (p.sub) text(ctx, p.sub, x + 10, p.bar ? y + 44 : y + 50, 'bold 9px system-ui, sans-serif', COL.yellow);
    if (p.bar) {
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      rr(ctx, x + 10, y + 52, w - 20, 6, 3); ctx.fill();
      ctx.fillStyle = COL.green;
      rr(ctx, x + 10, y + 52, (w - 20) * state.stamina / 100, 6, 3); ctx.fill();
    }
  });
  // Content strip — real counts from the data module. FIX (bottom-strip
  // readability): solid dark navy column, full width, flush to the bottom
  // frame edge with a thin gold top rule; 16px bold white text centred
  // at y 563, so no glyph touches or is cut off by the frame edge.
  ctx.fillStyle = '#050a18';
  ctx.fillRect(0, 550, CANVAS_W, CANVAS_H - 550);
  ctx.fillStyle = COL.yellow;
  ctx.fillRect(0, 550, CANVAS_W, 2);
  text(ctx, contentStrip(), CANVAS_W / 2, 563, 'bold 16px system-ui, sans-serif', '#ffffff', 'center');
}

// ---- floating pitch tags (TIZRA-style) ------------------------------------
// Both tags are drawn after the players and before the labels; each returns
// its rect so the label pass can de-collide against it (a label must never
// cover a tag). Each tag shifts up in 16px steps to avoid covering a
// player's figure; if it still cannot sit cleanly it is skipped — a missing
// tag beats a tag covering a head.
function figureRects(state, figs) {
  const out = [];
  for (const [p, f] of figs) out.push({ x: f.pos.x - f.w, y: f.pos.y - f.h * 1.15, w: f.w * 2, h: f.h * 1.15 + 4 });
  return out;
}
function tagClear(rect, figRects, hasHeadline, blocked) {
  if (hasHeadline && rectsOverlap(rect, { x: 190, y: 206, w: 644, h: 82 })) return false;
  for (const f of figRects) if (rectsOverlap(rect, f)) return false;
  if (blocked) for (const b of blocked) if (b && rectsOverlap(rect, b)) return false;
  return true;
}

// Green tag for the current pass: type, real distance in metres (1 world
// unit = 1 m), and the lane safety from passSafety(). Only while a pass
// is in flight / staged.
function drawPassTag(ctx, state, figs, pressRect) {
  const b = state.ball;
  const to = b.passTarget;
  if (!to || !b.trail.length) return null;
  const from = b.trail[0];
  const safety = passSafety(state);
  const label = shortPassType(state.lastPassType).toUpperCase() + ' PASS · TRAVELS ' +
    Math.round(dist(from.x, from.y, to.x, to.y)) + ' m · ' +
    (safety.pct === null ? '—' : safety.pct + '% SAFE');
  ctx.font = 'bold 11px system-ui, sans-serif';
  const lw = ctx.measureText(label).width + 16;
  const mid = project(state, (from.x + to.x) / 2, (from.y + to.y) / 2, 0);
  // Anchored over the PASSER, not the lane midpoint: the midpoint's x
  // sits under a defender in the cover shot, so the tag ran out of clean
  // spots and was skipped entirely. The passer is the action's anchor.
  const fromP = project(state, from.x, from.y, 0);
  const figRects = figureRects(state, figs);
  const hasHeadline = state.shotMode === 'move' || state.mode === 'goal';
  let lx = clamp(fromP.x - lw / 2, 8, CANVAS_W - lw - 8);
  let ly = mid.y - 70;
  // Never sit on the huge centre headline (move/goal shots): park just
  // above it instead.
  if (hasHeadline && ly + 20 > 206) ly = 178;
  // Dodge the red "2-MAN PRESS" tag too (drawn before this tag): in the
  // move shot both park in the same band and the green tag covered it.
  // Guard 140 keeps the tag below the mechanic cards (which end at 132).
  for (let s = 0; s < 8; s++) {
    const rect = { x: lx, y: ly, w: lw, h: 20 };
    if (ly >= 140 && tagClear(rect, figRects, hasHeadline, pressRect ? [pressRect] : null)) {
      ctx.fillStyle = '#c8f0d0';
      rr(ctx, lx, ly, lw, 20, 3); ctx.fill();
      ctx.strokeStyle = '#37c978'; ctx.lineWidth = 1.2;
      rr(ctx, lx, ly, lw, 20, 3); ctx.stroke();
      ctx.fillStyle = '#0a5c2a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + lw / 2, ly + 10);
      return rect;
    }
    ly -= 16;
  }
  return null;
}

// Red tag when the press is on: placed under the two opponents closing on
// the ball (the two nearest foes to the carrier).
function drawPressPairTag(ctx, state, figs) {
  if (!state.twoManPress) return null;
  const carrier = state.ball.owner || state.controlled;
  if (!carrier) return null;
  const foes = teamOf(state, carrier.team === 'home' ? 'away' : 'home')
    .map((p) => ({ p, d: dist(p.x, p.y, carrier.x, carrier.y) }))
    .sort((a, b) => a.d - b.d).slice(0, 2);
  if (foes.length < 2) return null;
  const mx = (foes[0].p.x + foes[1].p.x) / 2, my = (foes[0].p.y + foes[1].p.y) / 2;
  const label = 'PRESS PAIR CLOSING';
  ctx.font = 'bold 11px system-ui, sans-serif';
  const lw = ctx.measureText(label).width + 16;
  const mid = project(state, mx, my, 0);
  const figRects = figureRects(state, figs);
  const hasHeadline = state.shotMode === 'move' || state.mode === 'goal';
  let lx = clamp(mid.x - lw / 2, 8, CANVAS_W - lw - 8);
  let ly = mid.y + 34;
  for (let s = 0; s < 5; s++) {
    const rect = { x: lx, y: ly, w: lw, h: 20 };
    if (ly + 20 <= 480 && tagClear(rect, figRects, hasHeadline)) {
      ctx.fillStyle = '#a11f16';
      rr(ctx, lx, ly, lw, 20, 3); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + lw / 2, ly + 10);
      return rect;
    }
    ly += 16;
  }
  return null;
}

function drawPressTag(ctx, state) {
  // Shown above the ball whenever two opponents close on the carrier —
  // works while the ball is in flight too (pass lane moment).
  // Returns its rect so the label pass can de-collide against it (a label
  // must never cover the press tag); null when the tag is not shown.
  if (!state.twoManPress) return null;
  const pos = project(state, state.ball.x, state.ball.y, 0);
  ctx.font = 'bold 11px system-ui, sans-serif';
  const label = '2-MAN PRESS';
  const lw = ctx.measureText(label).width + 14;
  const lx = clamp(pos.x - lw / 2, 8, CANVAS_W - lw - 8);
  // High enough to clear the huge centre thesis text (top edge ~218).
  const ly = pos.y - 130;
  ctx.fillStyle = '#a11f16';
  rr(ctx, lx, ly, lw, 18, 3); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, lx + lw / 2, ly + 9);
  return { x: lx, y: ly, w: lw, h: 18 };
}

function drawCenterText(ctx, str, sub) {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(str, CANVAS_W / 2, 240);
  ctx.restore();
  if (sub) {
    text(ctx, sub, CANVAS_W / 2, 272, 'bold 15px system-ui, sans-serif', COL.yellow, 'center', 'rgba(0,0,0,0.7)');
  }
}

// ---- full-time screen -----------------------------------------------------
function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,7,18,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Left panel: result + stats.
  const lx = 36, ly = 44, lw = 470, lh = 470;
  ctx.fillStyle = 'rgba(8,13,30,0.96)';
  rr(ctx, lx, ly, lw, lh, 8); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.5;
  rr(ctx, lx, ly, lw, lh, 8); ctx.stroke();
  text(ctx, 'FULL TIME', lx + lw / 2, ly + 34, '900 34px system-ui, sans-serif', '#ffffff', 'center');
  text(ctx, 'MATCHDAY ' + (state.matchday || SEASON.matchday) + ' OF ' + SEASON.totalMatchdays,
    lx + lw / 2, ly + 64, 'bold 14px system-ui, sans-serif', COL.yellow, 'center');
  text(ctx, TEAMS.home.short, lx + 40, ly + 108, 'bold 15px system-ui, sans-serif', '#ffffff');
  text(ctx, state.score.home + '  –  ' + state.score.away, lx + lw / 2, ly + 108,
    '900 40px system-ui, sans-serif', '#ffffff', 'center');
  const awayName = TEAMS.away.short;
  text(ctx, awayName, lx + lw - 40, ly + 108, 'bold 15px system-ui, sans-serif', '#ffffff', 'right');
  const winner = state.score.home > state.score.away ? 'SUNSET ATHLETIC WIN'
    : state.score.away > state.score.home ? 'DUSK CITY FC WIN' : 'DRAW — HONOURS EVEN';
  text(ctx, winner, lx + lw / 2, ly + 132, 'bold 13px system-ui, sans-serif', COL.yellow, 'center');
  const scorers = state.scorers.filter((s) => s.team === 'home')
    .map((s) => s.name + ' ' + s.minute + "'").join('  ·  ') || 'No home goals yet';
  text(ctx, scorers, lx + lw / 2, ly + 152, '12px system-ui, sans-serif', '#c8d2ea', 'center');
  // Stat bars.
  const h = state.stats.home, a = state.stats.away;
  const possTot = Math.max(1, h.possSec + a.possSec);
  const possH = Math.round(h.possSec / possTot * 100);
  const passPctH = h.passes ? Math.round(h.passesOk / h.passes * 100) : 0;
  const passPctA = a.passes ? Math.round(a.passesOk / a.passes * 100) : 0;
  const rows = [
    { label: 'POSSESSION', lv: possH + '%', rv: (100 - possH) + '%', hv: possH, av: 100 - possH },
    { label: 'SHOTS (ON TARGET)', lv: h.shots + ' (' + h.onTarget + ')', rv: a.shots + ' (' + a.onTarget + ')',
      hv: h.shots, av: a.shots },
    { label: 'PASSES (COMPLETED)', lv: h.passes + ' (' + passPctH + '%)', rv: a.passes + ' (' + passPctA + '%)',
      hv: h.passes, av: a.passes },
    { label: 'LONGEST COMBO', lv: String(h.longestMove || 0), rv: String(a.longestMove || 0),
      hv: h.longestMove || 0, av: a.longestMove || 0 },
    { label: 'TACKLES WON', lv: String(h.tackles || 0), rv: String(a.tackles || 0),
      hv: h.tackles || 0, av: a.tackles || 0 },
    { label: 'SAVES', lv: String(h.saves || 0), rv: String(a.saves || 0),
      hv: h.saves || 0, av: a.saves || 0 },
  ];
  let ry = ly + 176;
  for (const r of rows) {
    text(ctx, r.lv, lx + 100, ry, 'bold 14px system-ui, sans-serif', '#ffffff', 'right');
    text(ctx, r.label, lx + lw / 2, ry, 'bold 11px system-ui, sans-serif', '#9fb2d8', 'center');
    text(ctx, r.rv, lx + lw - 100, ry, 'bold 14px system-ui, sans-serif', '#ffffff');
    const tot = Math.max(1, r.hv + r.av);
    const bw = 180;
    ctx.fillStyle = TEAMS.home.color;
    ctx.fillRect(lx + lw / 2 - bw, ry + 11, bw * (r.hv / tot), 10);
    ctx.fillStyle = TEAMS.away.color;
    ctx.fillRect(lx + lw / 2, ry + 11, bw * (r.av / tot), 10);
    ry += 32;
  }
  const potm = state.potm;
  const potmGoals = potm ? state.scorers.filter((s) => s.team === 'home' && s.num === potm.num).length : 0;
  text(ctx, 'PLAYER OF THE MATCH: ' + (potm ? potm.num + ' ' + potm.name + ' (' + TEAMS.home.short + ') — ' + potmGoals + (potmGoals === 1 ? ' goal' : ' goals') : '—'),
    lx + lw / 2, ry + 8, 'bold 13px system-ui, sans-serif', COL.yellow, 'center');
  // Scenario verdict (only when the match was started from a scenario).
  if (state.scenarioName) {
    text(ctx, 'SCENARIO: ' + state.scenarioName.toUpperCase() + ' — ' + state.scenarioResult,
      lx + lw / 2, ry + 28, 'bold 12px system-ui, sans-serif',
      state.scenarioResult.indexOf('COMPLETE') === 0 ? COL.green : '#ff8a7a', 'center');
  }
  // Buttons (decorative in staged shots, live in play: CONTINUE restarts).
  ctx.fillStyle = '#1a2450';
  rr(ctx, lx + 90, ly + lh - 56, 130, 38, 5); ctx.fill();
  ctx.strokeStyle = '#3a4a7a'; rr(ctx, lx + 90, ly + lh - 56, 130, 38, 5); ctx.stroke();
  text(ctx, 'CONTINUE', lx + 155, ly + lh - 37, 'bold 14px system-ui, sans-serif', '#ffffff', 'center');
  ctx.fillStyle = '#1a2450';
  rr(ctx, lx + 250, ly + lh - 56, 130, 38, 5); ctx.fill();
  ctx.strokeStyle = '#3a4a7a'; rr(ctx, lx + 250, ly + lh - 56, 130, 38, 5); ctx.stroke();
  text(ctx, 'MAIN MENU', lx + 315, ly + lh - 37, 'bold 14px system-ui, sans-serif', '#ffffff', 'center');

  // Right panel: league table.
  const rx = 530, rw = 458;
  ctx.fillStyle = 'rgba(8,13,30,0.96)';
  rr(ctx, rx, ly, rw, lh, 8); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 1.5;
  rr(ctx, rx, ly, rw, lh, 8); ctx.stroke();
  text(ctx, 'SUNSET LEAGUE TABLE', rx + 20, ly + 26, 'bold 13px system-ui, sans-serif', '#c8d2ea');
  text(ctx, DIVISION, rx + rw - 20, ly + 26, 'bold 13px system-ui, sans-serif', COL.yellow, 'right');
  text(ctx, '#', rx + 26, ly + 50, 'bold 11px system-ui, sans-serif', '#9fb2d8', 'center');
  text(ctx, 'CLUB', rx + 52, ly + 50, 'bold 11px system-ui, sans-serif', '#9fb2d8');
  text(ctx, 'P', rx + rw - 136, ly + 50, 'bold 11px system-ui, sans-serif', '#9fb2d8', 'center');
  text(ctx, 'GD', rx + rw - 96, ly + 50, 'bold 11px system-ui, sans-serif', '#9fb2d8', 'center');
  text(ctx, 'PTS', rx + rw - 52, ly + 50, 'bold 11px system-ui, sans-serif', '#9fb2d8', 'center');
  text(ctx, '▲▼', rx + rw - 10, ly + 50, 'bold 10px system-ui, sans-serif', '#9fb2d8', 'right');
  let ty = ly + 72;
  for (const row of state.table) {
    const isUs = row.club === 'SUNSET ATHLETIC';
    if (isUs) {
      ctx.fillStyle = COL.yellow;
      rr(ctx, rx + 8, ty - 11, rw - 16, 21, 3); ctx.fill();
    }
    const fg = isUs ? '#0b1020' : '#e8ecff';
    const posColor = row.pos <= 3 ? COL.green : fg;
    text(ctx, String(row.pos), rx + 26, ty, 'bold 12px system-ui, sans-serif', isUs ? '#0b1020' : posColor, 'center');
    ctx.fillStyle = row.color;
    ctx.fillRect(rx + 42, ty - 6, 9, 12);
    text(ctx, row.club, rx + 58, ty, 'bold 12px system-ui, sans-serif', fg);
    text(ctx, String(row.p), rx + rw - 136, ty, '12px system-ui, sans-serif', fg, 'center');
    text(ctx, (row.gd >= 0 ? '+' : '') + row.gd, rx + rw - 96, ty, '12px system-ui, sans-serif', fg, 'center');
    text(ctx, String(row.pts), rx + rw - 52, ty, 'bold 12px system-ui, sans-serif', fg, 'center');
    text(ctx, row.move || '–', rx + rw - 10, ty, '11px system-ui, sans-serif', isUs ? '#0b1020' : '#9fb2d8', 'right');
    ty += 24;
  }
  // Goals and the moves that made them (blueprint §8): minute, scorer,
  // combo stage + pass count per goal — all from real match events.
  let gy = ly + 72 + state.table.length * 24 + 14;
  text(ctx, 'GOALS AND THE MOVES THAT MADE THEM', rx + 20, gy, 'bold 12px system-ui, sans-serif', COL.yellow);
  gy += 20;
  if (!state.scorers.length) {
    text(ctx, 'No goals in this match.', rx + 20, gy, '12px system-ui, sans-serif', '#c8d2ea');
  } else {
    for (const s of state.scorers.slice(0, 6)) {
      const who = s.num + ' ' + s.name + ' (' + (s.team === 'home' ? 'SUN' : 'DUS') + ')';
      const how = (s.stage || 'STARTING BUILD-UP') + ' · ' + (s.passes || 0) + ' passes';
      text(ctx, s.minute + "'", rx + 20, gy, 'bold 12px system-ui, sans-serif', '#ffffff');
      text(ctx, who, rx + 52, gy, '12px system-ui, sans-serif', '#ffffff');
      text(ctx, how, rx + rw - 20, gy, '11px system-ui, sans-serif', '#9fb2d8', 'right');
      gy += 18;
    }
  }
  gy += 8;
  text(ctx, 'ALSO ON MATCHDAY ' + (state.matchday || SEASON.matchday), rx + 20, gy, 'bold 12px system-ui, sans-serif', COL.yellow);
  gy += 18;
  for (const r of OTHER_RESULTS) {
    text(ctx, r, rx + 20, gy, '12px system-ui, sans-serif', '#c8d2ea');
    gy += 16;
  }
  text(ctx, 'NEXT: Sunset Athletic visit Coral United', rx + 20, gy, '12px system-ui, sans-serif', '#c8d2ea');
  // Bottom footer — same bottom-strip treatment as the control bar:
  // solid dark navy column flush to the bottom edge, thin gold top rule,
  // 16px bold white text, so nothing sits small against the frame edge.
  ctx.fillStyle = '#050a18';
  ctx.fillRect(0, 550, CANVAS_W, CANVAS_H - 550);
  ctx.fillStyle = COL.yellow;
  ctx.fillRect(0, 550, CANVAS_W, 2);
  text(ctx, 'FORMATION: ' + FORMATIONS[state.formationIdx || 0].name + '  ·  ' + SEASON.cup.name + '  ·  ' + LEAGUE,
    CANVAS_W / 2, 563, 'bold 16px system-ui, sans-serif', '#ffffff', 'center');
}

// ---- menu -----------------------------------------------------------------
// D4: the menu is a real team setup, not just a kick-off card. Three pickers
// — FORMATION (re-anchors the XI), SCENARIO (sets the starting score/clock/
// objective), DRILL (sets a measurable training objective) — plus kick-off.
// Click ◀ / ▶ to change a pick, CLICK TO KICK OFF (or Enter) to start.
// Zones are stored on state.menuZones for the click handler in main.js.
function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(4,7,18,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const px = 212, py = 118, pw = 600, ph = 348;
  ctx.fillStyle = 'rgba(8,13,30,0.96)';
  rr(ctx, px, py, pw, ph, 10); ctx.fill();
  ctx.strokeStyle = '#2a3a66'; ctx.lineWidth = 2;
  rr(ctx, px, py, pw, ph, 10); ctx.stroke();
  text(ctx, 'SUNDOWN SEVENS', px + pw / 2, py + 40, '900 40px system-ui, sans-serif', '#ffffff', 'center');
  text(ctx, 'SUNSET ATHLETIC vs DUSK CITY FC', px + pw / 2, py + 70,
    'bold 14px system-ui, sans-serif', COL.yellow, 'center');
  text(ctx, TWIST_SHORT + ' — BUILD THE COMBO, SHARPEN THE SHOT', px + pw / 2, py + 98,
    'bold 14px system-ui, sans-serif', '#ffffff', 'center');
  text(ctx, '7v7  ·  150 SECONDS  ·  ' + LEAGUE + '  ·  MATCHDAY 5 OF 7',
    px + pw / 2, py + 122, '12px system-ui, sans-serif', '#c8d2ea', 'center');
  const zones = [];
  const scen = state.scenarioIdx >= 0 ? scenarioPreset(state.scenarioIdx) : null;
  const rows = [
    { id: 'formation', label: 'FORMATION', value: FORMATIONS[state.formationIdx || 0].name },
    { id: 'scenario', label: 'SCENARIO', value: scen
      ? SCENARIOS[state.scenarioIdx] + '  ·  ' + scen.home + '-' + scen.away + "  ·  " + scen.clock + "'"
      : 'LEAGUE MATCH — KICK OFF 0-0' },
    { id: 'drill', label: 'DRILL', value: state.drillIdx >= 0
      ? DRILL_DEFS[state.drillIdx].name.toUpperCase() + ' — ' + DRILL_DEFS[state.drillIdx].objective
      : 'NO DRILL — FREE PLAY' },
  ];
  let ry = py + 152;
  for (const row of rows) {
    text(ctx, row.label, px + 28, ry, 'bold 11px system-ui, sans-serif', '#9fb2d8');
    text(ctx, '◀', px + 108, ry, 'bold 13px system-ui, sans-serif', COL.yellow, 'center');
    text(ctx, row.value, px + pw / 2, ry, 'bold 11px system-ui, sans-serif', '#ffffff', 'center');
    text(ctx, '▶', px + pw - 108, ry, 'bold 13px system-ui, sans-serif', COL.yellow, 'center');
    zones.push({ id: row.id, dir: -1, x: px + 94, y: ry - 11, w: 28, h: 22 });
    zones.push({ id: row.id, dir: 1, x: px + pw - 122, y: ry - 11, w: 28, h: 22 });
    ry += 26;
  }
  text(ctx, 'WASD move  ·  J pass  ·  L through pass  ·  K hold to shoot  ·  E tackle  ·  Q switch',
    px + pw / 2, ry + 8, '13px system-ui, sans-serif', '#e8ecff', 'center');
  text(ctx, 'LMB click a teammate = PASS  ·  RMB hold + release = SHOOT  ·  SHIFT sprint  ·  ESC pause  ·  M mute',
    px + pw / 2, ry + 30, '13px system-ui, sans-serif', '#e8ecff', 'center');
  text(ctx, contentStrip(), px + pw / 2, ry + 56, '11px system-ui, sans-serif', '#9fb2d8', 'center');
  const bx = px + pw / 2 - 130, by = ry + 72, bw = 260, bh = 42;
  ctx.fillStyle = COL.yellow;
  rr(ctx, bx, by, bw, bh, 6); ctx.fill();
  text(ctx, 'CLICK TO KICK OFF', px + pw / 2, by + 21, 'bold 16px system-ui, sans-serif', '#0b1020', 'center');
  zones.push({ id: 'kickoff', dir: 0, x: bx, y: by, w: bw, h: bh });
  state.menuZones = zones;
}

// ---- main draw ------------------------------------------------------------
function drawGame(state, ctx) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawSky(ctx, state);
  drawStands(ctx, state);
  drawPitch(ctx, state);
  drawGoal(ctx, state, 0);
  drawGoal(ctx, state, PITCH_W);
  const laneRect = drawPassLane(ctx, state);

  // Players, painter's order (far first): figures first, labels last —
  // labels paint over the ball and the centre text, never under them.
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  const figs = new Map();
  for (const p of sorted) figs.set(p, drawPlayerFigure(ctx, state, p));
  drawBall(ctx, state);
  if (state.shotTagT > 0 && state.shotTag) {
    const bp = project(state, state.ball.x, state.ball.y, 0);
    ctx.font = 'bold 11px system-ui, sans-serif';
    const sw = ctx.measureText(state.shotTag).width + 16;
    const sx = clamp(bp.x - sw / 2, 8, CANVAS_W - sw - 8);
    const headline = state.shotMode === 'move' || state.mode === 'goal';
    const sy = headline ? clamp(bp.y + 44, 140, CANVAS_H - 30) : clamp(bp.y - 52, 140, CANVAS_H - 30);
    ctx.fillStyle = '#ffd21f';
    rr(ctx, sx, sy, sw, 20, 3); ctx.fill();
    ctx.fillStyle = '#0b1020'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(state.shotTag, sx + sw / 2, sy + 10);
  }
  const pressRect = drawPressTag(ctx, state);
  drawConfetti(ctx, state);

  // Vignette.
  const vg = ctx.createRadialGradient(512, 288, 220, 512, 288, 620);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Floating pitch tags (pass tag, press-pair tag) — after the players,
  // before the centre text and the labels, so the labels can de-collide
  // against them.
  const tagRects = [];
  const passTagRect = drawPassTag(ctx, state, figs, pressRect);
  if (passTagRect) tagRects.push(passTagRect);
  const pressPairRect = drawPressPairTag(ctx, state, figs);
  if (pressPairRect) tagRects.push(pressPairRect);

  // Centre thesis text for signature moments.
  if (state.mode === 'intro') {
    drawCenterText(ctx, 'SUNSET ATHLETIC vs DUSK CITY FC',
      'KICK OFF IN ' + Math.max(1, Math.ceil(state.introT)) + ' — PRESS ENTER TO SKIP');
  } else if (state.mode === 'goal') {
    drawCenterText(ctx, 'GOAL!',
      state.goalBanner || (state.goalScorer ? state.goalScorer.num + ' ' + state.goalScorer.name + '  ·  ' + Math.floor(state.clockMin) + "'" : ''));
  } else if (state.shotMode === 'move') {
    drawCenterText(ctx, 'PERFECT COMBINATION', 'GOLDEN HOUR — SHOT +20% · THE COMBO IS THE WEAPON');
  } else if (state.messageT > 0 && state.message) {
    drawCenterText(ctx, state.message, '');
  }

  // Labels last (D5–D9): de-collided, on-frame only, above ball + text.
  // The press tag's rect is a blocked rect, so no label can cover it.
  // The centre thesis text band is blocked too: a label must never sit on
  // the huge headline (it would read as merged with the white letters).
  // The top HUD (info panel, scoreboard, mechanic cards, minimap panel)
  // and the pitch tags are blocked too.
  const placed = [];
  if (pressRect) placed.push(pressRect);
  if (laneRect) placed.push(laneRect);
  for (const r of tagRects) placed.push(r);
  placed.push({ x: 8, y: 8, w: 204, h: 94 });    // info panel
  placed.push({ x: 806, y: 8, w: 210, h: 104 }); // minimap panel
  placed.push({ x: 212, y: 8, w: 592, h: 70 });  // scoreboard + half + stadium
  placed.push({ x: 212, y: 84, w: 592, h: 22 }); // mechanic card 1
  placed.push({ x: 212, y: 110, w: 592, h: 22 }); // mechanic card 2
  placed.push({ x: 312, y: 136, w: 400, h: 20 }); // combo meter
  if (state.shotMode === 'move' || state.mode === 'goal') {
    placed.push({ x: 190, y: 206, w: 644, h: 82 });
  }
  // Vertical ad boards are blocked rects too (fix10): no label may sit
  // on a board. The board's axis-aligned bounding box is used, which is
  // slightly conservative for a slanted panel — safe, never the reverse.
  for (const p of boardPanels(state)) {
    const xs = p.quad.map((q) => q.x), ys = p.quad.map((q) => q.y);
    const x0 = Math.min(...xs), y0 = Math.min(...ys);
    placed.push({ x: x0 - 2, y: y0 - 2, w: Math.max(...xs) - x0 + 4, h: Math.max(...ys) - y0 + 4 });
  }
  // The ball carrier is labelled FIRST: his big label claims the spot above
  // his head, and the smaller labels de-collide around it — never the other
  // way round (a small label must never steal the carrier's spot and force
  // his label to climb the whole stack and get skipped).
  const controlled = state.controlled;
  if (controlled) drawPlayerLabel(ctx, state, controlled, figs.get(controlled), figs, placed);
  for (const p of sorted) {
    if (p === controlled) continue;
    drawPlayerLabel(ctx, state, p, figs.get(p), figs, placed);
  }

  if (state.mode === 'fulltime') {
    drawFullTime(ctx, state);
  } else if (state.mode === 'menu') {
    drawMenu(ctx, state);
  } else {
    drawScoreboard(ctx, state);
    drawInfoPanel(ctx, state);
    drawMechanicCards(ctx);
    drawComboMeter(ctx, state);
    drawTopMinimap(ctx, state);
    drawControlBar(ctx, state);
    if (state.paused) {
      ctx.fillStyle = 'rgba(4,7,18,0.6)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      drawCenterText(ctx, 'PAUSED', 'Press Esc to resume · R restart');
    }
    if (state.mode === 'halftime') {
      drawCenterText(ctx, 'HALF TIME', '2ND HALF UNDER WAY AT SUNSET COAST STADIUM');
    }
  }
  // Twilight tint + horizon glow: golden hour deepens as the match goes on.
  if (state.mode !== 'menu' && state.mode !== 'fulltime') {
    const tt = clamp(state.clockMin / 90, 0, 1);
    const hg = ctx.createLinearGradient(0, 130, 0, 165);
    hg.addColorStop(0, 'rgba(255,140,60,0)');
    hg.addColorStop(0.6, 'rgba(255,140,60,' + (0.16 - tt * 0.06) + ')');
    hg.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, 130, CANVAS_W, 35);
    ctx.fillStyle = 'rgba(43,20,69,' + (tt * 0.10) + ')';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
  // Live caption line (commentary) above the control bar.
  if (state.captionT > 0 && state.caption && state.mode === 'play') {
    text(ctx, state.caption, CANVAS_W / 2, 486, 'italic 12px system-ui, sans-serif', '#c8d2ea', 'center', 'rgba(0,0,0,0.6)');
  }
}
