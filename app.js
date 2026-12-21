'use strict';
/* Daisy Bloom - a never-wilting bouquet, rendered live.
   Sine petal geometry, a cup profile and smoothstep shaping, drawn into a
   9:16 frame above a scrolling python panel. Loops every 15 seconds. */

const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d', { alpha: false });

const DW = 1080, DH = 1920;       // design frame
const DUR = 15;                   // loop length, seconds
const PANEL_Y = 1286;             // top of the code panel
const BASE = { x: 540, y: 1152 }; // where the stems gather
const PIVOT = { x: 540, y: 820 }; // push-in origin
const TAU = Math.PI * 2;

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- view ---------- */
let view = { s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
let BOUNDS = { x: -60, y: -60, w: DW + 120, h: DH + 120 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  cvs.width = Math.max(1, Math.round(w * dpr));
  cvs.height = Math.max(1, Math.round(h * dpr));
  cvs.style.width = w + 'px';
  cvs.style.height = h + 'px';
  const s = Math.min(w / DW, h / DH);
  view = { s, ox: (w - DW * s) / 2, oy: (h - DH * s) / 2, w, h, dpr };
}
window.addEventListener('resize', resize, { passive: true });
resize();

/* ---------- bouquet layout ---------- */
/* openAt: each head opens in its own turn, low and outer first, crown last */
const FLOWERS = [
  { dx: 0,    dy: -604, r: 114, n: 15, spin: 0.10, openAt: 3.60, phase: 0.0, tone: 0.00 },
  { dx: -232, dy: -496, r: 94,  n: 13, spin: 0.42, openAt: 2.30, phase: 1.7, tone: 0.06 },
  { dx: 226,  dy: -524, r: 97,  n: 14, spin: 0.71, openAt: 2.68, phase: 3.1, tone: 0.04 },
  { dx: 8,    dy: -332, r: 89,  n: 13, spin: 0.24, openAt: 1.78, phase: 4.4, tone: 0.02 },
  { dx: -364, dy: -352, r: 86,  n: 12, spin: 0.88, openAt: 1.96, phase: 5.6, tone: 0.08 },
  { dx: 368,  dy: -344, r: 83,  n: 12, spin: 0.33, openAt: 2.14, phase: 2.4, tone: 0.05 },
  { dx: -146, dy: -206, r: 74,  n: 11, spin: 0.60, openAt: 3.08, phase: 0.9, tone: 0.03 },
  { dx: 164,  dy: -214, r: 78,  n: 12, spin: 0.15, openAt: 3.34, phase: 3.8, tone: 0.07 }
];

/* stems: quadratic curves from the gathering point out to each flower */
const STEMS = FLOWERS.map((f, i) => ({
  f, i,
  cx: BASE.x + f.dx * 0.28 + (i % 2 ? 26 : -26),
  cy: BASE.y + f.dy * 0.55,
  w: 7 + f.r * 0.028,
  growAt: 0.42 + i * 0.085,   // stems rise one after another out of the bow
  lean: (i % 2 ? 1 : -1) * (18 + (i * 7) % 22)
}));

/* ---------- petal sprites ---------- */
function petalSprite(warm) {
  const W = 220, H = 460;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2, baseY = H - 6, len = H - 26, wid = W * 0.46;

  g.beginPath();
  g.moveTo(cx, baseY);
  g.bezierCurveTo(cx + wid * 0.98, baseY - len * 0.22, cx + wid * 0.90, baseY - len * 0.80, cx + wid * 0.30, baseY - len * 0.985);
  g.quadraticCurveTo(cx, baseY - len * 1.03, cx - wid * 0.30, baseY - len * 0.985);
  g.bezierCurveTo(cx - wid * 0.90, baseY - len * 0.80, cx - wid * 0.98, baseY - len * 0.22, cx, baseY);
  g.closePath();

  const grd = g.createLinearGradient(0, baseY, 0, baseY - len);
  if (warm) {
    grd.addColorStop(0.00, '#e6d3a3');
    grd.addColorStop(0.16, '#f7ecc9');
    grd.addColorStop(0.62, '#fffaf0');
    grd.addColorStop(1.00, '#ffeecb');
  } else {
    grd.addColorStop(0.00, '#d9d2c0');
    grd.addColorStop(0.14, '#f4efe1');
    grd.addColorStop(0.60, '#fdfbf5');
    grd.addColorStop(1.00, '#ffffff');
  }
  g.fillStyle = grd;
  g.fill();

  // soft shading down the two flanks, so petals read as cupped
  g.save();
  g.clip();
  const sh = g.createLinearGradient(cx - wid, 0, cx + wid, 0);
  sh.addColorStop(0.00, 'rgba(120,104,78,0.20)');
  sh.addColorStop(0.28, 'rgba(120,104,78,0.02)');
  sh.addColorStop(0.52, 'rgba(255,255,255,0.10)');
  sh.addColorStop(0.78, 'rgba(120,104,78,0.05)');
  sh.addColorStop(1.00, 'rgba(120,104,78,0.22)');
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);

  // faint veins, a couple only, so the petal catches light like a real one
  for (const k of [-0.34, -0.10, 0.16, 0.38]) {
    g.beginPath();
    g.moveTo(cx + k * wid * 0.5, baseY - len * 0.04);
    g.quadraticCurveTo(cx + k * wid * 1.05, baseY - len * 0.55, cx + k * wid * 0.9, baseY - len * 0.92);
    g.strokeStyle = 'rgba(126,112,86,0.10)';
    g.lineWidth = 3;
    g.stroke();
  }

  // crease at the base
  const base = g.createRadialGradient(cx, baseY, 2, cx, baseY, len * 0.28);
  base.addColorStop(0, 'rgba(150,130,96,0.34)');
  base.addColorStop(1, 'rgba(150,130,96,0)');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  g.restore();

  g.strokeStyle = warm ? 'rgba(150,124,72,0.22)' : 'rgba(126,118,98,0.22)';
  g.lineWidth = 2.4;
  g.stroke();
  return c;
}

function centreSprite() {
  const S = 320, R = S / 2;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(R * 0.86, R * 0.80, R * 0.08, R, R, R);
  grd.addColorStop(0.00, '#ffe9a8');
  grd.addColorStop(0.34, '#ffc85e');
  grd.addColorStop(0.68, '#f0a02c');
  grd.addColorStop(1.00, '#b46a13');
  g.beginPath();
  g.arc(R, R, R - 2, 0, TAU);
  g.fillStyle = grd;
  g.fill();

  const rnd = mulberry32(4711);
  for (let i = 0; i < 190; i++) {
    const a = rnd() * TAU, rr = Math.sqrt(rnd()) * (R - 10);
    const x = R + Math.cos(a) * rr, y = R + Math.sin(a) * rr;
    const rad = 2.0 + rnd() * 4.4;
    g.beginPath();
    g.arc(x, y, rad, 0, TAU);
    g.fillStyle = rnd() > 0.45 ? 'rgba(255,236,170,0.5)' : 'rgba(150,84,12,0.30)';
    g.fill();
  }
  const rim = g.createRadialGradient(R, R, R * 0.72, R, R, R);
  rim.addColorStop(0, 'rgba(120,62,6,0)');
  rim.addColorStop(1, 'rgba(96,48,4,0.42)');
  g.beginPath();
  g.arc(R, R, R - 1, 0, TAU);
  g.fillStyle = rim;
  g.fill();
  return c;
}

/* soft white halo used for petal glow and out-of-focus motes */
function softSprite(inner, outer) {
  const S = 256, R = S / 2;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(R, R, 0, R, R, R);
  grd.addColorStop(0.00, inner);
  grd.addColorStop(0.42, outer);
  grd.addColorStop(1.00, 'rgba(255,214,150,0)');
  g.beginPath();
  g.arc(R, R, R, 0, TAU);
  g.fillStyle = grd;
  g.fill();
  return c;
}

/* film grain: three tiles, cycled so it shimmers instead of sitting still */
function grainTile(seed) {
  const S = 220;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const rnd = mulberry32(seed);
  for (let i = 0; i < S * S; i++) {
    const v = 118 + Math.round((rnd() - 0.5) * 150);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

const PETAL_COOL = petalSprite(false);
const PETAL_WARM = petalSprite(true);
const CENTRE = centreSprite();
const GLOW = softSprite('rgba(255,253,246,0.95)', 'rgba(255,240,214,0.34)');
/* a small loose petal, softened at the edges so it reads as a petal
   rather than a shard when it is only a few pixels wide */
function loosePetalSprite() {
  const W = 140, H = 210;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if ('filter' in g) g.filter = 'blur(1.1px)';
  const cx = W / 2;
  g.beginPath();
  g.moveTo(cx, H - 6);
  g.bezierCurveTo(cx + W * 0.50, H * 0.60, cx + W * 0.46, H * 0.12, cx + W * 0.14, H * 0.03);
  g.quadraticCurveTo(cx, -2, cx - W * 0.14, H * 0.03);
  g.bezierCurveTo(cx - W * 0.46, H * 0.12, cx - W * 0.50, H * 0.60, cx, H - 6);
  g.closePath();
  const grd = g.createLinearGradient(0, H, 0, 0);
  grd.addColorStop(0, 'rgba(226,218,196,0.95)');
  grd.addColorStop(0.35, 'rgba(250,246,236,0.98)');
  grd.addColorStop(1, 'rgba(255,255,252,1)');
  g.fillStyle = grd;
  g.fill();
  return c;
}

const LOOSE = loosePetalSprite();
const MOTE = softSprite('rgba(255,236,206,0.55)', 'rgba(255,206,150,0.16)');
const GRAIN = [grainTile(11), grainTile(29), grainTile(57)];

/* ---------- stems, leaves ---------- */
function qpoint(s, p) {
  const m = 1 - p;
  return {
    x: m * m * BASE.x + 2 * m * p * s.cx + p * p * (BASE.x + s.f.dx),
    y: m * m * BASE.y + 2 * m * p * s.cy + p * p * (BASE.y + s.f.dy)
  };
}

function drawStem(s, p) {
  if (p <= 0.001) return;
  const steps = 22;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const q = qpoint(s, (i / steps) * p);
    i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1e3a22';
  ctx.lineWidth = s.w;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(122,176,116,0.55)';
  ctx.lineWidth = s.w * 0.34;
  ctx.stroke();
  // light catching one edge of the stem
  ctx.strokeStyle = 'rgba(214,240,196,0.20)';
  ctx.lineWidth = s.w * 0.14;
  ctx.stroke();
}

function drawLeaf(x, y, ang, size, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(size * 0.55, -size * 0.42, size * 0.86, -size * 0.10, size, 0);
  ctx.bezierCurveTo(size * 0.86, size * 0.30, size * 0.55, size * 0.36, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -size * 0.3, size, size * 0.3);
  g.addColorStop(0, '#2f6b39');
  g.addColorStop(0.55, '#3f8347');
  g.addColorStop(1, '#255a2d');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.06, 0);
  ctx.lineTo(size * 0.92, 0);
  ctx.strokeStyle = 'rgba(180,225,170,0.30)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ---------- silk ribbon ----------
   Gold satin: broad soft shading, creases that follow the fold, and a
   specular that travels along the loops as the bow sways. */
const GOLD = ['#8a5a1e', '#c9a057', '#e8cd90', '#fdf3d0', '#452a08'];

function silkCreases(dir, span) {
  // creases fanning out from the knot; light on one side, shadow on the other
  for (let k = 0; k < 4; k++) {
    const u = (k + 1) / 5;
    const x0 = dir * 6, y0 = -6 + u * 10;
    const x1 = dir * span * (0.42 + u * 0.62);
    const y1 = -70 + u * 150;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(dir * span * (0.30 + u * 0.3), -30 + u * 70, x1, y1);
    ctx.strokeStyle = 'rgba(92,60,18,' + (0.09 + 0.06 * u) + ')';
    ctx.lineWidth = 5 + 3 * u;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0 + dir * 7, y0 + 2);
    ctx.quadraticCurveTo(dir * span * (0.30 + u * 0.3) + dir * 7, -28 + u * 70, x1 + dir * 9, y1);
    ctx.strokeStyle = 'rgba(255,250,226,0.13)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

function drawRibbon(t, open, gold) {
  if (open <= 0.01) return;
  const sway = Math.sin(t * 0.78) * 0.016 + Math.sin(t * 1.63 + 0.7) * 0.006;
  const lift = Math.sin(t * 0.61 + 0.4) * 3.2;
  const sheen = clamp(0.5 + 0.5 * Math.sin(t * 0.86 - 0.6), 0, 1);
  const s = lerp(0.90, 1.14, open);
  const gold0 = GOLD[0], gold1 = GOLD[1], gold2 = GOLD[2], gold3 = GOLD[3], gold4 = GOLD[4];
  const bright = 0.62 + 0.38 * gold;

  ctx.save();
  ctx.translate(BASE.x, BASE.y - 34 + lift);
  ctx.rotate(sway);
  ctx.scale(s, s);
  ctx.globalAlpha *= open;

  // shadow the bow throws onto the stems
  ctx.save();
  ctx.globalAlpha *= 0.55;
  const rs = ctx.createRadialGradient(0, 40, 20, 0, 40, 190);
  rs.addColorStop(0, 'rgba(0,0,0,0.60)');
  rs.addColorStop(0.65, 'rgba(0,0,0,0.26)');
  rs.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.ellipse(0, 40, 190, 88, 0, 0, TAU);
  ctx.fillStyle = rs;
  ctx.fill();
  ctx.restore();

  tail(-1); tail(1);
  loop(-1); loop(1);
  knot();
  ctx.restore();

  /* --- a hanging tail: folded strap, brighter panel, V-notched end --- */
  function tail(dir) {
    const tip = 152, swing = 30;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dir * 2, 8);
    ctx.bezierCurveTo(dir * (swing - 4), 46, dir * (swing + 14), 100, dir * (swing + 10), tip);
    ctx.lineTo(dir * (swing + 4), tip - 20);
    ctx.lineTo(dir * (swing - 16), tip - 2);
    ctx.bezierCurveTo(dir * (swing - 26), 96, dir * (swing - 20), 44, dir * -6, 8);
    ctx.closePath();

    const g = ctx.createLinearGradient(dir * -14, 0, dir * (swing + 20), tip);
    g.addColorStop(0.00, gold4);
    g.addColorStop(0.22, gold1);
    g.addColorStop(0.46, gold2);
    g.addColorStop(0.70, gold1);
    g.addColorStop(1.00, gold0);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // the fold down the middle of the strap
    ctx.beginPath();
    ctx.moveTo(dir * 2, 6);
    ctx.bezierCurveTo(dir * (swing - 6), 44, dir * (swing + 2), 100, dir * (swing - 2), tip);
    ctx.strokeStyle = 'rgba(58,36,6,0.42)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    // lit panel on the outside of the fold
    ctx.beginPath();
    ctx.moveTo(dir * 8, 8);
    ctx.bezierCurveTo(dir * (swing + 2), 46, dir * (swing + 10), 100, dir * (swing + 6), tip - 4);
    ctx.strokeStyle = 'rgba(255,250,226,' + (0.16 + 0.30 * sheen) * bright + ')';
    ctx.lineWidth = 9;
    ctx.stroke();
    // shadow side
    ctx.beginPath();
    ctx.moveTo(dir * -8, 10);
    ctx.bezierCurveTo(dir * (swing - 16), 46, dir * (swing - 14), 100, dir * (swing - 18), tip - 2);
    ctx.strokeStyle = 'rgba(48,28,4,0.34)';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(dir * 2, 8);
    ctx.bezierCurveTo(dir * (swing - 4), 46, dir * (swing + 14), 100, dir * (swing + 10), tip);
    ctx.lineTo(dir * (swing + 4), tip - 20);
    ctx.lineTo(dir * (swing - 16), tip - 2);
    ctx.bezierCurveTo(dir * (swing - 26), 96, dir * (swing - 20), 44, dir * -6, 8);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(58,36,6,0.28)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  /* --- one loop of the bow: silk bellied out, creased toward the knot --- */
  function loop(dir) {
    const tip = Math.sin(t * 1.05 + dir * 1.3) * 0.028;
    ctx.save();
    ctx.translate(0, -12);
    ctx.rotate(tip);
    ctx.beginPath();
    ctx.moveTo(dir * 2, -12);
    ctx.bezierCurveTo(dir * 58, -80, dir * 148, -98, dir * 184, -50);
    ctx.bezierCurveTo(dir * 206, -18, dir * 194, 26, dir * 166, 42);
    ctx.bezierCurveTo(dir * 116, 66, dir * 46, 54, dir * 2, 24);
    ctx.closePath();

    const g = ctx.createLinearGradient(0, -6, dir * 190, 6);
    g.addColorStop(0.00, gold4);
    g.addColorStop(0.18, gold1);
    g.addColorStop(0.46, gold2);
    g.addColorStop(0.74, gold3);
    g.addColorStop(1.00, gold1);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // belly of the silk: light pools out toward the tip
    const belly = ctx.createRadialGradient(dir * 120, -34, 10, dir * 108, -14, 150);
    belly.addColorStop(0, 'rgba(255,252,232,' + (0.16 + 0.26 * sheen) * bright + ')');
    belly.addColorStop(0.55, 'rgba(255,240,206,0.05)');
    belly.addColorStop(1, 'rgba(52,32,6,0.34)');
    ctx.fillStyle = belly;
    ctx.fillRect(-210, -140, 420, 240);

    // creases running out of the knot, dark line with a lit neighbour
    for (let k = 0; k < 3; k++) {
      const u = (k + 1) / 4;
      const x1 = dir * (120 + u * 70), y1 = -70 + u * 116;
      ctx.beginPath();
      ctx.moveTo(dir * 6, -6 + u * 16);
      ctx.quadraticCurveTo(dir * (70 + u * 20), -46 + u * 74, x1, y1);
      ctx.strokeStyle = 'rgba(58,36,6,' + (0.20 - 0.05 * u) + ')';
      ctx.lineWidth = 4.6 - u * 1.6;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 6 + dir * 7, -4 + u * 16);
      ctx.quadraticCurveTo(dir * (70 + u * 20) + dir * 7, -44 + u * 74, x1 + dir * 8, y1);
      ctx.strokeStyle = 'rgba(255,250,228,0.14)';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    // shadow where the loop tucks behind the knot
    const inner = ctx.createRadialGradient(dir * 8, 6, 4, dir * 8, 6, 96);
    inner.addColorStop(0, 'rgba(40,24,2,0.55)');
    inner.addColorStop(1, 'rgba(40,24,2,0)');
    ctx.fillStyle = inner;
    ctx.fillRect(-210, -140, 420, 240);

    // travelling specular along the top of the loop
    const hx = dir * (46 + sheen * 118), hy = -58 + 16 * Math.sin(t * 0.9 + dir);
    const sp = ctx.createRadialGradient(hx, hy, 1, hx, hy, 58);
    sp.addColorStop(0, 'rgba(255,255,250,' + (0.95 * bright) + ')');
    sp.addColorStop(0.45, 'rgba(255,248,222,' + (0.34 * bright) + ')');
    sp.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = sp;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 76, 30, dir * 0.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    // lit rim along the upper edge of the loop
    ctx.beginPath();
    ctx.moveTo(dir * 4, -12);
    ctx.bezierCurveTo(dir * 58, -80, dir * 148, -98, dir * 184, -50);
    ctx.strokeStyle = 'rgba(255,252,236,' + (0.22 + 0.26 * sheen) * bright + ')';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  /* --- the knot --- */
  function knot() {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 6, 34, 27, 0.06, 0, TAU);
    const kg = ctx.createRadialGradient(-12, -6, 3, 0, 6, 42);
    kg.addColorStop(0, gold3);
    kg.addColorStop(0.38, gold2);
    kg.addColorStop(0.72, gold1);
    kg.addColorStop(1, gold4);
    ctx.fillStyle = kg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,36,6,0.40)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // wrap band across the knot
    ctx.beginPath();
    ctx.moveTo(-30, 12);
    ctx.quadraticCurveTo(0, 24, 30, 12);
    ctx.strokeStyle = 'rgba(48,28,4,0.34)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, -20);
    ctx.lineTo(2, 28);
    ctx.strokeStyle = 'rgba(58,36,6,0.28)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    const kn = ctx.createRadialGradient(-12 + sheen * 6, -4, 1, -12, -4, 22);
    kn.addColorStop(0, 'rgba(255,255,248,' + (0.70 * bright) + ')');
    kn.addColorStop(1, 'rgba(255,246,214,0)');
    ctx.beginPath();
    ctx.ellipse(-12 + sheen * 6, -4, 19, 12, 0.2, 0, TAU);
    ctx.fillStyle = kn;
    ctx.fill();
    ctx.restore();
  }
}

/* ---------- flowers ---------- */
function drawFlower(f, t, open, warmMix) {
  if (open <= 0.004) return;
  const sway = Math.sin(t * 1.12 + f.phase) * 7 + Math.sin(t * 2.37 + f.phase * 1.7) * 2.5;
  const bob = Math.cos(t * 1.44 + f.phase) * 5;
  const cx = BASE.x + f.dx + sway * (0.5 + f.r / 210);
  const cy = BASE.y + f.dy + bob;

  // unfurl: the head starts as a tight bud and opens outward
  const o = open * open * (3 - 2 * open);
  const scale = lerp(0.72, 1, o);
  const petalLen = f.r * 2 * lerp(0.34, 1.0, o);
  const petalWid = petalLen * lerp(0.90, 0.40, o);
  const tuck = (1 - o) * 0.46;      // petals spiral in while still a bud

  // soft glow around the head: lifts the petals off the black
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowR = f.r * lerp(1.5, 2.15, o);
  ctx.globalAlpha = (0.035 + 0.075 * warmMix) * o + (1 - o) * 0.02;
  ctx.drawImage(GLOW, cx - glowR, cy - glowR, glowR * 2, glowR * 2);
  ctx.restore();

  // soft shadow under the head
  ctx.save();
  ctx.globalAlpha *= 0.72 * o;
  const sg = ctx.createRadialGradient(cx + 10, cy + 16, f.r * 0.2, cx + 10, cy + 16, f.r * 1.34);
  sg.addColorStop(0, 'rgba(0,0,0,0.72)');
  sg.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 14, f.r * 1.3, 0, TAU);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // green calyx, only while the head is still a bud
  if (o < 0.82) {
    ctx.save();
    ctx.globalAlpha *= (1 - o) * 0.95;
    const rr = f.r * 0.46;
    const cg = ctx.createRadialGradient(0, rr * 0.35, 2, 0, rr * 0.35, rr * 1.35);
    cg.addColorStop(0, 'rgba(66,116,70,0.95)');
    cg.addColorStop(0.55, 'rgba(44,88,50,0.75)');
    cg.addColorStop(1, 'rgba(24,54,30,0)');
    ctx.beginPath();
    ctx.ellipse(0, rr * 0.3, rr, rr * 0.85, 0, 0, TAU);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  const N = f.n;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const swirl = tuck * ((i % 2 ? 1 : -1) * (0.55 + 0.45 * Math.sin(i * 2.3 + f.phase)));
      const a = f.spin + (i / N) * TAU + Math.sin(t * 1.9 + i * 0.7 + f.phase) * 0.012 + swirl;
      const back = Math.sin(a) < 0;
      if ((pass === 0) !== back) continue;
      const jitter = 0.94 + 0.12 * Math.sin(i * 12.9898 + f.phase);
      const h = petalLen * jitter;
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      ctx.globalAlpha *= back ? 0.92 : 1;
      ctx.drawImage(PETAL_COOL, -petalWid / 2, -h, petalWid, h);
      if (warmMix > 0.02) {
        ctx.globalAlpha *= warmMix;
        ctx.drawImage(PETAL_WARM, -petalWid / 2, -h, petalWid, h);
      }
      ctx.restore();
    }
  }

  const cr = f.r * 0.62 * lerp(0.34, 1, o);
  ctx.drawImage(CENTRE, -cr, -cr, cr * 2, cr * 2);
  ctx.beginPath();
  ctx.arc(-cr * 0.28, -cr * 0.30, cr * 0.42, 0, TAU);
  ctx.fillStyle = 'rgba(255,246,206,' + (0.22 + 0.16 * warmMix) + ')';
  ctx.fill();
  ctx.restore();
}

/* ---------- drifting petals + sparkles ---------- */
const prnd = mulberry32(90210);
const DRIFT = [];
for (let i = 0; i < 30; i++) {
  DRIFT.push({
    a: prnd() * TAU, rad: 170 + prnd() * 430, sp: 7.5 + prnd() * 5.5,
    size: 11 + prnd() * 15, ph: prnd() * TAU, rot: prnd() * TAU,
    vr: (prnd() - 0.5) * 0.8, off: prnd() * 9
  });
}
const SPARK = [];
for (let i = 0; i < 38; i++) {
  SPARK.push({
    x: 150 + prnd() * 780, y: 470 + prnd() * 700,
    ph: prnd() * TAU, sz: 5 + prnd() * 13, sp: 1.1 + prnd() * 1.6
  });
}

/* out-of-focus motes drifting in front of the bouquet */
const MOTES = [];
for (let i = 0; i < 18; i++) {
  MOTES.push({
    x: 90 + prnd() * 900, y0: 240 + prnd() * 900,
    rise: 240 + prnd() * 420, size: 34 + prnd() * 96,
    ph: prnd() * TAU, amp: 12 + prnd() * 34, sp: 0.22 + prnd() * 0.30,
    a: 0.016 + prnd() * 0.030
  });
}

/* a few petals that come loose after the gold pass */
const FALL = [
  { f: 1, at: 11.10, dx: -58, spin: 0.9, sway: 62, size: 70 },
  { f: 2, at: 11.62, dx: 56, spin: -1.2, sway: 54, size: 62 },
  { f: 0, at: 12.10, dx: -26, spin: 1.5, sway: 70, size: 78 },
  { f: 5, at: 12.62, dx: 42, spin: -0.8, sway: 46, size: 56 },
  { f: 4, at: 13.10, dx: -34, spin: 1.1, sway: 58, size: 66 }
];

function drawDrift(t, amount) {
  for (const p of DRIFT) {
    const life = 9;
    const u = (((t + p.off) % life) + life) % life / life;
    const y = lerp(BASE.y - 120, -80, u);
    const x = BASE.x + Math.cos(p.a) * p.rad * (0.75 + 0.45 * u) + Math.sin(t * 0.9 + p.ph) * 38;
    const a = Math.sin(u * Math.PI) * 0.8 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.rot + t * p.vr);
    ctx.globalAlpha = a;
    ctx.drawImage(LOOSE, -p.size * 0.5, -p.size * 0.75, p.size, p.size * 1.5);
    ctx.restore();
  }
}

function drawFalling(t, amount, warmMix) {
  for (const p of FALL) {
    const u = (t - p.at) / 2.0;
    if (u <= 0 || u >= 1) continue;
    const f = FLOWERS[p.f];
    const x0 = BASE.x + f.dx + p.dx;
    const y0 = BASE.y + f.dy + f.r * 0.5;
    const fall = 660 * u * u + 40 * u;
    const x = x0 + p.sway * Math.sin(u * 5.2) * u;
    const y = y0 + fall;
    const a = Math.sin(clamp(u, 0, 1) * Math.PI) * 0.95 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.spin * u * 3.4 + 0.4);
    // its own shadow, so a white petal still reads over the white flowers
    ctx.globalAlpha = a * 0.30;
    const sh = ctx.createRadialGradient(7, 10, 1, 7, 10, p.size * 0.72);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(7, 10, p.size * 0.72, p.size * 0.9, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.drawImage(LOOSE, -p.size * 0.5, -p.size * 0.75, p.size, p.size * 1.5);
    if (warmMix > 0.02) {
      ctx.globalAlpha = a * warmMix;
      ctx.drawImage(PETAL_WARM, -p.size * 0.35, -p.size * 0.75, p.size * 0.7, p.size * 1.5);
    }
    ctx.restore();
  }
}

function drawSparkles(t, amount) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of SPARK) {
    const tw = Math.pow(Math.max(0, Math.sin(t * s.sp + s.ph)), 5) * amount;
    if (tw < 0.02) continue;
    const x = s.x + Math.sin(t * 0.6 + s.ph) * 12;
    const y = s.y + Math.cos(t * 0.5 + s.ph * 1.3) * 10;
    const r = s.sz * (0.5 + 0.7 * tw);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    g.addColorStop(0, 'rgba(255,246,214,' + (0.85 * tw) + ')');
    g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,252,236,' + (0.9 * tw) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMotes(t, amount) {
  if (amount <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of MOTES) {
    const u = ((t * m.sp + m.ph) % TAU) / TAU;
    const y = m.y0 - m.rise * u;
    const x = m.x + Math.sin(t * 0.42 + m.ph) * m.amp;
    const a = Math.sin(u * Math.PI) * m.a * amount;
    if (a <= 0.004) continue;
    ctx.globalAlpha = a;
    const s = m.size;
    ctx.drawImage(MOTE, x - s, y - s, s * 2, s * 2);
  }
  ctx.restore();
}

/* ---------- code panel ---------- */
const CODE_SRC = `import numpy as np
from petal_cup import smoothstep, grain

# PETAL_CUP: how far a petal curls toward the light
PETAL_CUP = 0.34
PETALS    = 15
RADIUS    = 126.0
TUCK      = 0.26          # bud -> open, petals spiral out

def petal(u, phase):
    """sinusoidal petal edge, softened by a cup profile"""
    sway = 0.62 + 0.18 * np.sin(u * np.pi * 3.0 + phase)
    cup  = smoothstep(0.0, 1.0, u) ** 0.7
    return RADIUS * u * sway * (1.0 - PETAL_CUP * cup)

def unfurl(head, t, at):
    """stems first, then one head at a time"""
    o = smoothstep(at, at + 0.95, t)
    head.length = 0.30 + 0.70 * o
    head.tuck   = TUCK * (1.0 - o)
    return head

def daisy(n=PETALS, seed=20261221):
    rng = np.random.default_rng(seed)
    head = []
    for i in range(n):
        angle = i / n * 2 * np.pi
        u = np.linspace(0.0, 1.0, 48)
        r = petal(u, phase=rng.uniform(0, 6.28))
        head.append(np.stack([r * np.cos(angle),
                              r * np.sin(angle)], axis=-1))
    return np.array(head)

def bouquet(stems=8):
    flowers = []
    for k in range(stems):
        x = np.cos(k / stems * 2 * np.pi) * 320
        y = -np.sin(k / stems * np.pi) * 520 - 120
        flowers.append(daisy(seed=k) + [x, y])
    return flowers

def silk(bow, t, sheen=0.86):
    """folds that follow the drape, highlight riding the sway"""
    bow.crease(4, depth=0.16)
    bow.specular(u=0.5 + 0.32 * np.sin(t * sheen))
    return bow

# warm gold pass, then the loose petals fall
light = smoothstep(8.6, 11.4, t) * 0.42
render(bouquet(), light=light, cup=PETAL_CUP, grain=grain(0.06))
`;
const CODE = [];
(function tokenize() {
  const KW = /\b(import|from|as|def|return|for|in|if|else|with|lambda|None|True|False|class|and|or|not)\b/;
  CODE_SRC.split('\n').forEach((line) => {
    const out = [];
    let rest = line, guard = 0;
    while (rest.length && guard++ < 60) {
      const ci = rest.indexOf('#');
      if (ci === 0) { out.push([rest, '#5a6472']); rest = ''; break; }
      if (ci > 0 && rest.slice(0, ci).trim().length === 0) { out.push([rest, '#5a6472']); rest = ''; break; }
      let m = rest.match(/^(\s+)/);
      if (m) { out.push([m[1], '#cfd6e4']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
      if (m) { out.push([m[1], '#a6e3a1']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^(\d+\.?\d*)/);
      if (m) { out.push([m[1], '#ffb86c']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (m) {
        const w = m[1];
        const col = KW.test(w) ? '#ff7ab6' : (rest[m[1].length] === '(' ? '#8ab4ff' : (/^[A-Z_]{2,}$/.test(w) ? '#c792ea' : '#cfd6e4'));
        out.push([w, col]); rest = rest.slice(w.length); continue;
      }
      out.push([rest[0], '#cfd6e4']); rest = rest.slice(1);
    }
    CODE.push(out);
  });
})();
const CODE_H = CODE.length * 37;

function drawPanel(t) {
  const g = ctx.createLinearGradient(0, PANEL_Y, 0, DH);
  g.addColorStop(0, '#0c0e14');
  g.addColorStop(1, '#06070b');
  ctx.fillStyle = g;
  ctx.fillRect(BOUNDS.x, PANEL_Y, BOUNDS.w, BOUNDS.y + BOUNDS.h - PANEL_Y);

  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(0, PANEL_Y, DW, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fillRect(0, PANEL_Y + 2, DW, 1);

  const dots = ['#ff5f57', '#febc2e', '#28c840'];
  dots.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(56 + i * 40, PANEL_Y + 40, 11, 0, TAU);
    ctx.fillStyle = c;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  ctx.font = '500 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(214,222,240,0.55)';
  ctx.textAlign = 'right';
  ctx.fillText('petal_cup.py', DW - 56, PANEL_Y + 50);
  ctx.textAlign = 'left';

  const top = PANEL_Y + 86;
  const LH = 37;
  const font = '26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.font = font;
  const visible = Math.ceil((DH - top) / LH) + 1;
  const scroll = ((t * 46) % CODE_H + CODE_H) % CODE_H;
  const first = Math.floor(scroll / LH);
  const frac = scroll % LH;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, DW, DH - top);
  ctx.clip();
  for (let i = 0; i < visible + 1; i++) {
    const idx = ((first + i) % CODE.length + CODE.length) % CODE.length;
    const y = top + i * LH - frac;
    ctx.font = font;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillText(String(idx + 1).padStart(2, ' '), 44, y);
    let x = 108;
    for (const [s, col] of CODE[idx]) {
      ctx.fillStyle = col;
      ctx.fillText(s, x, y);
      x += ctx.measureText(s).width;
      if (x > DW) break;
    }
  }
  const fade = ctx.createLinearGradient(0, top, 0, top + 90);
  fade.addColorStop(0, 'rgba(9,10,15,0.95)');
  fade.addColorStop(1, 'rgba(9,10,15,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, top, DW, 90);
  ctx.restore();
}

/* ---------- scene ---------- */
function drawBouquet(t, bloomAlpha, warmMix) {
  ctx.save();
  ctx.globalAlpha = bloomAlpha;

  // stems rise out of the bow, one after another
  for (const s of STEMS) {
    const p = smoothstep(s.growAt, s.growAt + 1.05, t);
    drawStem(s, p);
    if (p > 0.5) {
      const la = smoothstep(0.5, 0.95, p);
      for (const at of [0.44, 0.72]) {
        if (p < at) continue;
        const q = qpoint(s, at);
        const side = at > 0.6 ? 1 : -1;
        drawLeaf(q.x, q.y, (s.lean > 0 ? 0.6 : -0.6) + side * 0.9 + Math.sin(t * 1.1 + s.lean) * 0.04,
          74 + s.f.r * 0.12, la * 0.95);
      }
    }
  }

  drawRibbon(t, smoothstep(0.05, 0.95, t), warmMix);

  const order = FLOWERS.map((f, i) => i).sort((a, b) => FLOWERS[a].dy - FLOWERS[b].dy);
  for (const i of order) {
    const f = FLOWERS[i];
    drawFlower(f, t, smoothstep(f.openAt, f.openAt + 0.95, t), warmMix);
  }

  ctx.restore();
}

/* vignette, warm side light and grain: the film finish */
function drawFinish(gold, bloomAlpha) {
  // vignette over the bouquet half
  const v = ctx.createRadialGradient(DW * 0.5, 830, 280, DW * 0.5, 830, 1000);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  v.addColorStop(1, 'rgba(0,0,0,0.78)');
  ctx.fillStyle = v;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);

  // warm rim light raking in from the left
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = bloomAlpha * (0.85 + 0.35 * gold);
  const rim = ctx.createLinearGradient(0, 0, DW * 0.58, 0);
  rim.addColorStop(0.00, 'rgba(255,170,96,0.13)');
  rim.addColorStop(0.35, 'rgba(255,164,92,0.062)');
  rim.addColorStop(0.72, 'rgba(255,158,86,0.016)');
  rim.addColorStop(1.00, 'rgba(255,150,80,0)');
  ctx.fillStyle = rim;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);
  const sideGlow = ctx.createRadialGradient(120, 720, 20, 120, 720, 460);
  sideGlow.addColorStop(0, 'rgba(255,188,118,0.055)');
  sideGlow.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = sideGlow;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);
  ctx.restore();

  // fine grain is composited by the browser as a layer, not painted per frame
}

function drawWatermark() {
  ctx.save();
  ctx.font = '400 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.textAlign = 'left';
  ctx.fillText('sine petals  ·  smoothstep cup', 46, 92);
  ctx.restore();
}

const QS = new URLSearchParams(location.search);
const frozen = parseFloat(QS.get('t'));

/* film grain: a static noise layer above the canvas, blended by the
   compositor, so the frame loop never pays for it */
(function installGrain() {
  if (typeof CSS === 'undefined' || !CSS.supports || !CSS.supports('mix-blend-mode', 'overlay')) return;
  const d = document.createElement('div');
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0.17;' +
    'mix-blend-mode:overlay;background-image:url(' + GRAIN[0].toDataURL('image/png') + ');' +
    'background-repeat:repeat;will-change:background-position';
  document.body.appendChild(d);
  setInterval(function () {
    d.style.backgroundPosition = ((Math.random() * 220) | 0) + 'px ' + ((Math.random() * 220) | 0) + 'px';
  }, 80);
})();

function render(t) {
  const gold = smoothstep(8.6, 11.4, t) * (1 - smoothstep(12.9, 14.5, t));
  const bloomAlpha = 1 - smoothstep(13.2, 14.7, t);
  const zoom = 1 + 0.065 * smoothstep(0, 12.6, t);
  const loopFade = Math.max(1 - smoothstep(0, 0.42, t), smoothstep(14.45, 14.98, t));

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, view.w, view.h);
  BOUNDS = {
    x: -view.ox / view.s - 4,
    y: -view.oy / view.s - 4,
    w: view.w / view.s + 8,
    h: view.h / view.s + 8
  };
  ctx.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.ox, view.dpr * view.oy);

  ctx.save();
  ctx.translate(PIVOT.x, PIVOT.y);
  ctx.scale(zoom, zoom);
  ctx.translate(-PIVOT.x, -PIVOT.y);

  ctx.fillStyle = '#050506';
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, BOUNDS.h);

  drawBouquet(t, bloomAlpha, gold);
  drawSparkles(t, bloomAlpha * smoothstep(2.0, 3.8, t) * (0.35 + 0.65 * gold));
  drawDrift(t, bloomAlpha * smoothstep(2.4, 4.4, t));
  drawFalling(t, smoothstep(11.1, 11.5, t), gold);

  if (gold > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(BASE.x, BASE.y - 400, 30, BASE.x, BASE.y - 400, 680);
    g.addColorStop(0.0, 'rgba(255,186,104,' + (0.14 * gold) + ')');
    g.addColorStop(0.4, 'rgba(255,168,84,' + (0.095 * gold) + ')');
    g.addColorStop(0.7, 'rgba(255,156,68,' + (0.045 * gold) + ')');
    g.addColorStop(1.0, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);
    ctx.restore();
  }

  drawMotes(t, bloomAlpha * smoothstep(2.2, 4.6, t));
  drawWatermark();
  drawFinish(gold, bloomAlpha);
  drawPanel(t);
  ctx.restore();

  if (loopFade > 0.001) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = 'rgba(5,5,6,' + loopFade + ')';
    ctx.fillRect(0, 0, view.w, view.h);
  }
}

const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const t0 = performance.now();

function nowT() {
  const d = (performance.now() - t0) / 1000;
  return ((d % DUR) + DUR) % DUR;
}

function frame() {
  requestAnimationFrame(frame);
  try { render(nowT()); } catch (e) { /* never let one frame stop the loop */ }
}

if (isFinite(frozen)) {
  render(frozen);
} else if (reduce) {
  render(7.2);
} else {
  render(0);
  requestAnimationFrame(frame);
}
