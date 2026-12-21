'use strict';
/* Daisy Bloom - a never-wilting bouquet, rendered live.
   Sine petal geometry, a cup profile and smoothstep shaping, drawn into a
   9:16 frame above a scrolling python panel. Loops every 15 seconds. */

const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d', { alpha: false });

const DW = 1080, DH = 1920;      // design frame
const DUR = 15;                  // loop length, seconds
const PANEL_Y = 1286;            // top of the code panel
const BASE = { x: 540, y: 1152 }; // where the stems gather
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
const FLOWERS = [
  { dx: 0,    dy: -568, r: 126, n: 15, spin: 0.10, delay: 0.55, phase: 0.0,  tone: 0.00 },
  { dx: -208, dy: -470, r: 103, n: 13, spin: 0.42, delay: 0.30, phase: 1.7,  tone: 0.06 },
  { dx: 202,  dy: -496, r: 107, n: 14, spin: 0.71, delay: 0.38, phase: 3.1,  tone: 0.04 },
  { dx: 8,    dy: -318, r: 99,  n: 13, spin: 0.24, delay: 0.72, phase: 4.4,  tone: 0.02 },
  { dx: -326, dy: -338, r: 95,  n: 12, spin: 0.88, delay: 0.46, phase: 5.6,  tone: 0.08 },
  { dx: 330,  dy: -330, r: 92,  n: 12, spin: 0.33, delay: 0.62, phase: 2.4,  tone: 0.05 },
  { dx: -128, dy: -196, r: 82,  n: 11, spin: 0.60, delay: 0.86, phase: 0.9,  tone: 0.03 },
  { dx: 148,  dy: -206, r: 86,  n: 12, spin: 0.15, delay: 0.80, phase: 3.8,  tone: 0.07 }
];

/* stems: quadratic curves from the gathering point out to each flower */
const STEMS = FLOWERS.map((f, i) => ({
  f,
  cx: BASE.x + f.dx * 0.28 + (i % 2 ? 26 : -26),
  cy: BASE.y + f.dy * 0.55,
  w: 7 + f.r * 0.028,
  delay: f.delay * 0.55,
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

const PETAL_COOL = petalSprite(false);
const PETAL_WARM = petalSprite(true);
const CENTRE = centreSprite();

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
}

function drawLeaf(x, y, ang, size, alpha) {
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

/* ---------- gold ribbon ---------- */
function drawRibbon(t, open, gold) {
  if (open <= 0.01) return;
  const cx = BASE.x, cy = BASE.y - 34;
  const s = lerp(0.90, 1.14, open);
  const shine = 0.5 + 0.5 * gold;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.globalAlpha *= open;

  const gold0 = '#a97a33', gold1 = '#d9b96f', gold2 = '#f6e6b4', gold3 = '#fff6dc', gold4 = '#6f4a18';

  // shadow under the bow
  ctx.save();
  ctx.globalAlpha *= 0.55;
  const rs = ctx.createRadialGradient(0, 34, 20, 0, 34, 200);
  rs.addColorStop(0, 'rgba(0,0,0,0.55)');
  rs.addColorStop(0.65, 'rgba(0,0,0,0.25)');
  rs.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.ellipse(0, 34, 200, 92, 0, 0, TAU);
  ctx.fillStyle = rs;
  ctx.fill();
  ctx.restore();

  // band wrapping the stems
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.lineTo(36, -6);
  ctx.quadraticCurveTo(46, -6, 46, 4);
  ctx.lineTo(46, 24);
  ctx.quadraticCurveTo(46, 34, 36, 34);
  ctx.lineTo(-36, 34);
  ctx.quadraticCurveTo(-46, 34, -46, 24);
  ctx.lineTo(-46, 4);
  ctx.quadraticCurveTo(-46, -6, -36, -6);
  ctx.closePath();
  const bg = ctx.createLinearGradient(-46, 0, 46, 0);
  bg.addColorStop(0, gold0);
  bg.addColorStop(0.42, gold2);
  bg.addColorStop(1, gold1);
  ctx.fillStyle = bg;
  ctx.fill();

  function tail(dir) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(dir * 6, 8);
    ctx.bezierCurveTo(dir * 58, 78, dir * 62, 150, dir * 40, 226);
    ctx.lineTo(dir * 2, 222);
    ctx.bezierCurveTo(dir * 16, 148, dir * 10, 76, -dir * 4, 10);
    ctx.closePath();
    const g = ctx.createLinearGradient(-dir * 10, 0, dir * 62, 220);
    g.addColorStop(0, gold4);
    g.addColorStop(0.30, gold1);
    g.addColorStop(0.58, gold3);
    g.addColorStop(1, gold0);
    ctx.fillStyle = g;
    ctx.fill();
    // centre crease
    ctx.beginPath();
    ctx.moveTo(dir * 2, 12);
    ctx.bezierCurveTo(dir * 34, 80, dir * 34, 150, dir * 22, 220);
    ctx.strokeStyle = 'rgba(92,60,18,0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 30, 22);
    ctx.bezierCurveTo(dir * 48, 92, dir * 46, 152, dir * 32, 212);
    ctx.strokeStyle = 'rgba(255,250,230,' + (0.45 * shine) + ')';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  function loop(dir) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(dir * 74, -104, dir * 202, -96, dir * 196, -4);
    ctx.bezierCurveTo(dir * 190, 70, dir * 70, 80, 0, 18);
    ctx.closePath();
    const g = ctx.createLinearGradient(dir * 10, -96, dir * 150, 74);
    g.addColorStop(0, gold3);
    g.addColorStop(0.30, gold2);
    g.addColorStop(0.62, gold1);
    g.addColorStop(0.88, gold0);
    g.addColorStop(1, gold4);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(88,58,16,0.16)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // inner fold
    ctx.save();
    ctx.clip();
    const fold = ctx.createLinearGradient(dir * 150, -70, dir * 40, 40);
    fold.addColorStop(0, 'rgba(255,250,228,0)');
    fold.addColorStop(1, 'rgba(96,64,20,0.45)');
    ctx.fillStyle = fold;
    ctx.fillRect(-220, -120, 440, 220);
    // specular streak
    ctx.beginPath();
    ctx.moveTo(dir * 24, -18);
    ctx.bezierCurveTo(dir * 82, -80, dir * 146, -74, dir * 172, -34);
    ctx.strokeStyle = 'rgba(255,253,238,' + (0.75 * shine) + ')';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  tail(-1); tail(1); loop(-1); loop(1);

  // folds where the ribbon enters the knot
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(dir * 44, -34, dir * 56, 6);
    ctx.quadraticCurveTo(dir * 30, 12, 0, 12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(104,70,22,0.32)';
    ctx.fill();
  }

  // knot
  ctx.beginPath();
  ctx.ellipse(0, 2, 32, 24, 0.08, 0, TAU);
  const kg = ctx.createRadialGradient(-10, -8, 2, 0, 2, 40);
  kg.addColorStop(0, gold3);
  kg.addColorStop(0.42, gold2);
  kg.addColorStop(0.78, gold1);
  kg.addColorStop(1, gold0);
  ctx.fillStyle = kg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(88,58,16,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -18);
  ctx.lineTo(2, 22);
  ctx.strokeStyle = 'rgba(96,64,20,0.30)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/* ---------- flowers ---------- */
function drawFlower(f, t, open, warmMix) {
  if (open <= 0.005) return;
  const sway = Math.sin(t * 1.12 + f.phase) * 7 + Math.sin(t * 2.37 + f.phase * 1.7) * 2.5;
  const bob = Math.cos(t * 1.44 + f.phase) * 5;
  const cx = BASE.x + f.dx + sway * (0.5 + f.r / 210);
  const cy = BASE.y + f.dy + bob;
  const scale = lerp(0.40, 1, open);
  const petalLen = f.r * 2 * lerp(0.62, 1.0, open);
  const petalWid = petalLen * 0.40;

  // soft shadow under the head
  ctx.save();
  ctx.globalAlpha *= 0.5 * open;
  const sg = ctx.createRadialGradient(cx + 8, cy + 14, f.r * 0.15, cx + 8, cy + 14, f.r * 1.3);
  sg.addColorStop(0, 'rgba(0,0,0,0.55)');
  sg.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.arc(cx + 8, cy + 14, f.r * 1.3, 0, TAU);
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const N = f.n;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const a = f.spin + (i / N) * TAU + Math.sin(t * 1.9 + i * 0.7 + f.phase) * 0.012;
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

  const cr = f.r * 0.62;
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
for (let i = 0; i < 46; i++) {
  DRIFT.push({
    a: prnd() * TAU, rad: 170 + prnd() * 430, sp: 7.5 + prnd() * 5.5,
    size: 6 + prnd() * 11, ph: prnd() * TAU, rot: prnd() * TAU,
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

function drawDrift(t, amount) {
  for (const p of DRIFT) {
    const life = 9;
    const u = (((t + p.off) % life) + life) % life / life;
    const y = lerp(BASE.y - 120, -80, u);
    const x = BASE.x + Math.cos(p.a) * p.rad * (0.75 + 0.45 * u) + Math.sin(t * 0.9 + p.ph) * 38;
    const a = Math.sin(u * Math.PI) * 0.95 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.rot + t * p.vr);
    ctx.globalAlpha = a;
    ctx.drawImage(PETAL_COOL, -p.size / 2, -p.size, p.size, p.size * 2.1);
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

/* ---------- code panel ---------- */
const CODE_SRC = `import numpy as np
from petal_cup import smoothstep

# PETAL_CUP: how far a petal curls toward the light
PETAL_CUP = 0.34
PETALS    = 15
RADIUS    = 126.0

def petal(u, phase):
    """sinusoidal petal edge, softened by a cup profile"""
    sway = 0.62 + 0.18 * np.sin(u * np.pi * 3.0 + phase)
    cup  = smoothstep(0.0, 1.0, u) ** 0.7
    return RADIUS * u * sway * (1.0 - PETAL_CUP * cup)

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

# warm gold pass: lift the ribbons, keep the petals cool
light = smoothstep(8.6, 11.4, t) * 0.42
render(bouquet(), light=light, cup=PETAL_CUP)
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

function drawPanel(t) {
  const g = ctx.createLinearGradient(0, PANEL_Y, 0, DH);
  g.addColorStop(0, '#0c0e14');
  g.addColorStop(1, '#06070b');
  ctx.fillStyle = g;
  ctx.fillRect(0, PANEL_Y, DW, DH - PANEL_Y);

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
  const scroll = Math.max(0, t * 46);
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
function drawBackground(gold) {
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, DW, PANEL_Y);
}

function drawBouquet(t, bloomAlpha, warmMix) {
  ctx.save();
  ctx.globalAlpha = bloomAlpha;

  // stems + leaves
  for (const s of STEMS) {
    const p = smoothstep(0.10, 1.45, t - s.delay * 0.22);
    drawStem(s, p);
    if (p > 0.55) {
      const la = smoothstep(0.55, 1, p);
      for (const at of [0.44, 0.72]) {
        if (p < at) continue;
        const q = qpoint(s, at);
        const side = at > 0.6 ? 1 : -1;
        drawLeaf(q.x, q.y, (s.lean > 0 ? 0.6 : -0.6) + side * 0.9 + Math.sin(t * 1.1 + s.lean) * 0.04,
          74 + s.f.r * 0.12, la * 0.95);
      }
    }
  }

  drawRibbon(t, smoothstep(1.15, 2.35, t), warmMix);

  const order = FLOWERS.map((f, i) => i).sort((a, b) => FLOWERS[a].dy - FLOWERS[b].dy);
  for (const i of order) {
    const f = FLOWERS[i];
    const open = smoothstep(0.85 + f.delay * 0.55, 2.45 + f.delay * 0.55, t);
    drawFlower(f, t, open, warmMix);
  }

  ctx.restore();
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

function render(t) {
  const gold = smoothstep(8.6, 11.4, t) * (1 - smoothstep(12.9, 14.5, t));
  const bloomAlpha = 1 - smoothstep(13.4, 14.9, t);

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = '#050506';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.ox, view.dpr * view.oy);

  drawBackground(gold);
  drawBouquet(t, bloomAlpha, gold);
  drawSparkles(t, bloomAlpha * smoothstep(2.0, 3.8, t) * (0.35 + 0.65 * gold));
  drawDrift(t, bloomAlpha * smoothstep(2.4, 4.4, t));

  if (gold > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(BASE.x, BASE.y - 400, 30, BASE.x, BASE.y - 400, 680);
    g.addColorStop(0.0, 'rgba(255,190,110,' + (0.075 * gold) + ')');
    g.addColorStop(0.4, 'rgba(255,170,86,' + (0.05 * gold) + ')');
    g.addColorStop(0.7, 'rgba(255,158,70,' + (0.022 * gold) + ')');
    g.addColorStop(1.0, 'rgba(255,140,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, DW, PANEL_Y);
    ctx.restore();
  }

  drawWatermark();
  drawPanel(t);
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
