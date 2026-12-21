'use strict';
/* Daisy Bloom - a never-wilting bouquet, rendered live.
   Sine petal geometry with a cup profile, a dense daisy dome, a champagne
   silk bow tied last, a warm gold pass and a scrolling python panel.
   Loops every 15 seconds. */

const cvs = document.getElementById('c');
const ctx = cvs.getContext('2d', { alpha: false });

const DW = 1080, DH = 1920;        // design frame
const DUR = 15;                    // loop length, seconds
const PANEL_Y = 1176;              // top of the code panel
const BASE = { x: 540, y: 1146 };  // where the stems gather
const PIVOT = { x: 540, y: 700 };  // push-in origin
const BG = '#000000';
const PANEL_BG = '#030303';
const TAU = Math.PI * 2;
const LIGHT_A = -Math.PI * 0.62;   // key light, upper left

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

/* ---------- bouquet layout ----------
   x/y are absolute in the design frame. depth 1 sits behind and is dimmed.
   openAt staggers the heads so the dome opens from the outer, low heads in. */
const FLOWERS = [
  { x: 634, y: 89, r: 124, n: 35, spin: 0.12, openAt: 2.70, phase: 3.1, depth: 0.18 },
  { x: 357, y: 220, r: 120, n: 34, spin: 0.52, openAt: 2.30, phase: 4.4, depth: 0.26 },
  { x: 460, y: 205, r: 134, n: 37, spin: 0.94, openAt: 2.40, phase: 5.6, depth: 0.12 },
  { x: 591, y: 220, r: 130, n: 36, spin: 0.20, openAt: 2.34, phase: 2.4, depth: 0.16 },
  { x: 695, y: 247, r: 113, n: 32, spin: 0.68, openAt: 2.22, phase: 0.9, depth: 0.36 },
  { x: 326, y: 372, r: 107, n: 31, spin: 0.36, openAt: 2.14, phase: 3.8, depth: 0.44 },
  { x: 426, y: 359, r: 128, n: 35, spin: 0.78, openAt: 2.24, phase: 1.1, depth: 0.14 },
  { x: 556, y: 374, r: 136, n: 38, spin: 0.08, openAt: 2.28, phase: 5.0, depth: 0.10 },
  { x: 658, y: 369, r: 120, n: 34, spin: 0.62, openAt: 2.16, phase: 2.8, depth: 0.30 },
  { x: 746, y: 408, r: 97, n: 28, spin: 0.44, openAt: 2.06, phase: 0.4, depth: 0.52 },
  { x: 380, y: 515, r: 116, n: 33, spin: 0.90, openAt: 1.98, phase: 4.1, depth: 0.34 },
  { x: 487, y: 493, r: 130, n: 36, spin: 0.26, openAt: 2.04, phase: 3.3, depth: 0.20 },
  { x: 618, y: 484, r: 114, n: 32, spin: 0.72, openAt: 1.94, phase: 1.3, depth: 0.40 },
  { x: 466, y: 609, r: 103, n: 30, spin: 0.40, openAt: 1.86, phase: 5.2, depth: 0.50 },
];

/* stems: quadratic curves from the gathering point out to each head */
const STEMS = FLOWERS.map((f, i) => ({
  f, i,
  cx: BASE.x + (f.x - BASE.x) * 0.16,
  cy: BASE.y + (f.y - BASE.y) * 0.66,
  w: 7.2 + f.r * 0.032 + (i % 3) * 0.9,
  tone: ['#2b5622', '#33662a', '#3c7430', '#46803a', '#2a4f1f'][i % 5],
  growAt: 0.18 + i * 0.052,
  lean: (i % 2 ? 1 : -1) * (14 + (i * 7) % 18)
}));

/* ---------- petal sprites ----------
   A daisy petal: narrow at the base, widening to a soft shoulder, then a
   pointed tip split by a small notch. Two palettes: bone white and amber. */
function petalSprite(warm, dark) {
  const W = 200, H = 520;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2, baseY = H - 8, len = H - 30, wid = W * 0.44;
  const top = baseY - len;

  g.beginPath();
  g.moveTo(cx - wid * 0.20, baseY);
  g.bezierCurveTo(cx - wid * 0.54, baseY - len * 0.26, cx - wid * 0.46, baseY - len * 0.70, cx - wid * 0.28, top + len * 0.12);
  g.quadraticCurveTo(cx - wid * 0.19, top + len * 0.03, cx - wid * 0.09, top);
  g.lineTo(cx, top + len * 0.10);           // the notch
  g.lineTo(cx + wid * 0.09, top);
  g.quadraticCurveTo(cx + wid * 0.19, top + len * 0.03, cx + wid * 0.28, top + len * 0.12);
  g.bezierCurveTo(cx + wid * 0.46, baseY - len * 0.70, cx + wid * 0.54, baseY - len * 0.26, cx + wid * 0.20, baseY);
  g.closePath();

  const grd = g.createLinearGradient(0, baseY, 0, top);
  if (warm && dark) {
    grd.addColorStop(0.00, '#1d0c01');
    grd.addColorStop(0.18, '#4a2405');
    grd.addColorStop(0.58, '#77460d');
    grd.addColorStop(1.00, '#9c6116');
  } else if (warm) {
    grd.addColorStop(0.00, '#3c1d04');
    grd.addColorStop(0.18, '#7c4610');
    grd.addColorStop(0.58, '#c07d1d');
    grd.addColorStop(1.00, '#e39b2c');
  } else {
    grd.addColorStop(0.00, '#8e8574');
    grd.addColorStop(0.16, '#b9b09d');
    grd.addColorStop(0.58, '#ded7c8');
    grd.addColorStop(1.00, '#eae4d6');
  }
  g.fillStyle = grd;
  g.fill();

  g.save();
  g.clip();
  // flanks fall away from the light, so the petal reads cupped
  const sh = g.createLinearGradient(cx - wid * 0.6, 0, cx + wid * 0.6, 0);
  sh.addColorStop(0.00, 'rgba(38,28,14,0.56)');
  sh.addColorStop(0.22, 'rgba(38,28,14,0.14)');
  sh.addColorStop(0.48, 'rgba(255,252,242,0.20)');
  sh.addColorStop(0.74, 'rgba(38,28,14,0.16)');
  sh.addColorStop(1.00, 'rgba(38,28,14,0.58)');
  g.fillStyle = sh;
  g.fillRect(0, 0, W, H);

  // woven fabric: long fibres down the petal, a cross-weave across it
  for (let k = 0; k < 26; k++) {
    const u = (k + 0.5) / 26;
    const x0 = cx + (u - 0.5) * wid * 0.86;
    g.beginPath();
    g.moveTo(x0, baseY - len * 0.02);
    g.quadraticCurveTo(x0 + (u - 0.5) * wid * 0.30, baseY - len * 0.55, x0 + (u - 0.5) * wid * 0.46, top + len * 0.12);
    g.strokeStyle = k % 2 ? 'rgba(52,38,20,0.16)' : 'rgba(255,252,240,0.18)';
    g.lineWidth = 1.5 + (k % 3) * 1.1;
    g.stroke();
  }
  for (let k = 0; k < 16; k++) {
    const v = (k + 0.5) / 16;
    const y0 = baseY - len * (0.04 + v * 0.88);
    g.beginPath();
    g.moveTo(cx - wid * 0.44, y0 + 4);
    g.quadraticCurveTo(cx, y0 - 5, cx + wid * 0.44, y0 + 2);
    g.strokeStyle = k % 2 ? 'rgba(48,34,16,0.055)' : 'rgba(255,252,242,0.065)';
    g.lineWidth = 1.6;
    g.stroke();
  }

  // crease where the petal leaves the eye
  const base = g.createRadialGradient(cx, baseY, 2, cx, baseY, len * 0.30);
  base.addColorStop(0, 'rgba(38,26,10,0.55)');
  base.addColorStop(1, 'rgba(38,26,10,0)');
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);

  // the notch catches a shadow
  const nt = g.createLinearGradient(cx, top, cx, top + len * 0.22);
  nt.addColorStop(0, 'rgba(30,20,8,0.30)');
  nt.addColorStop(1, 'rgba(30,20,8,0)');
  g.fillStyle = nt;
  g.fillRect(0, top, W, len * 0.22);
  g.restore();

  g.strokeStyle = warm ? 'rgba(96,58,16,0.30)' : 'rgba(84,70,48,0.26)';
  g.lineWidth = 2.2;
  g.stroke();
  return c;
}

/* the eye of the daisy: deep amber, speckled, darker at the rim */
function centreSprite() {
  const S = 256, R = S / 2;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(R * 0.84, R * 0.76, R * 0.05, R, R, R);
  grd.addColorStop(0.00, '#d09a44');
  grd.addColorStop(0.30, '#b06a24');
  grd.addColorStop(0.62, '#7a4014');
  grd.addColorStop(0.86, '#4e260a');
  grd.addColorStop(1.00, '#2c1404');
  g.beginPath();
  g.arc(R, R, R - 2, 0, TAU);
  g.fillStyle = grd;
  g.fill();

  const rnd = mulberry32(4711);
  for (let i = 0; i < 260; i++) {
    const a = rnd() * TAU, rr = Math.sqrt(rnd()) * (R - 6);
    const x = R + Math.cos(a) * rr, y = R + Math.sin(a) * rr;
    const rad = 1.4 + rnd() * 3.4;
    g.beginPath();
    g.arc(x, y, rad, 0, TAU);
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,214,142,0.42)' : 'rgba(58,28,6,0.40)';
    g.fill();
  }
  const rim = g.createRadialGradient(R, R, R * 0.62, R, R, R);
  rim.addColorStop(0, 'rgba(44,22,4,0)');
  rim.addColorStop(1, 'rgba(30,14,2,0.66)');
  g.beginPath();
  g.arc(R, R, R - 1, 0, TAU);
  g.fillStyle = rim;
  g.fill();
  return c;
}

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

function grainTile(seed) {
  const S = 170;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const rnd = mulberry32(seed);
  for (let i = 0; i < S * S; i++) {
    const v = 118 + Math.round((rnd() - 0.5) * 160);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* a single loose petal, softened so it still reads as a petal when small */
function loosePetalSprite(warm) {
  const W = 150, H = 230;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if ('filter' in g) g.filter = 'blur(0.9px)';
  const cx = W / 2;
  g.beginPath();
  g.moveTo(cx - W * 0.09, H - 4);
  g.bezierCurveTo(cx - W * 0.30, H * 0.62, cx - W * 0.28, H * 0.20, cx - W * 0.13, H * 0.05);
  g.lineTo(cx, H * 0.13);
  g.lineTo(cx + W * 0.13, H * 0.05);
  g.bezierCurveTo(cx + W * 0.28, H * 0.20, cx + W * 0.30, H * 0.62, cx + W * 0.09, H - 4);
  g.closePath();
  const grd = g.createLinearGradient(0, H, 0, 0);
  if (warm) {
    grd.addColorStop(0, 'rgba(140,88,28,0.95)');
    grd.addColorStop(0.4, 'rgba(200,142,60,0.98)');
    grd.addColorStop(1, 'rgba(226,178,96,1)');
  } else {
    grd.addColorStop(0, 'rgba(150,138,116,0.95)');
    grd.addColorStop(0.4, 'rgba(214,206,190,0.98)');
    grd.addColorStop(1, 'rgba(236,230,218,1)');
  }
  g.fillStyle = grd;
  g.fill();
  return c;
}

const PETAL_COOL = petalSprite(false);
const PETAL_WARM = petalSprite(true);
const PETAL_DARK = petalSprite(true, true);
const CENTRE = centreSprite();
const LOOSE = loosePetalSprite(false);
const LOOSE_WARM = loosePetalSprite(true);
const GLOW = softSprite('rgba(255,250,240,0.55)', 'rgba(255,236,204,0.20)');
const MOTE = softSprite('rgba(255,236,206,0.40)', 'rgba(255,206,150,0.12)');
const GRAIN = [grainTile(11), grainTile(29), grainTile(57)];

/* ---------- stems, bundle, leaves ---------- */
function qpoint(s, p) {
  const m = 1 - p;
  return {
    x: m * m * BASE.x + 2 * m * p * s.cx + p * p * s.f.x,
    y: m * m * BASE.y + 2 * m * p * s.cy + p * p * s.f.y
  };
}

/* stems: each one a separate stalk - its own thickness, its own green, a dark
   edge that parts it from the next, and a lit core down the side facing the light */
function drawStem(s, p) {
  if (p <= 0.001) return;
  const steps = 22;
  const trace = dx => {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const q = qpoint(s, (i / steps) * p);
      if (i) ctx.lineTo(q.x + dx, q.y); else ctx.moveTo(q.x + dx, q.y);
    }
  };
  ctx.lineCap = 'round';
  trace(0);
  ctx.strokeStyle = 'rgba(5,14,7,0.95)';
  ctx.lineWidth = s.w + 2.4;
  ctx.stroke();
  trace(0);
  ctx.strokeStyle = s.tone;
  ctx.lineWidth = s.w;
  ctx.stroke();
  trace(s.w * 0.30);
  ctx.strokeStyle = 'rgba(9,24,10,0.55)';
  ctx.lineWidth = s.w * 0.44;
  ctx.stroke();
  trace(-s.w * 0.26);
  ctx.strokeStyle = 'rgba(200,228,152,0.26)';
  ctx.lineWidth = s.w * 0.28;
  ctx.stroke();
  trace(-s.w * 0.40);
  ctx.strokeStyle = 'rgba(232,246,190,0.13)';
  ctx.lineWidth = s.w * 0.12;
  ctx.stroke();
}

/* the gathered handle: every stalk a separate strand with its own thickness,
   its own green, a lit side and a shadow side, and its own cut end */
function drawBundle(t, amount) {
  if (amount <= 0.01) return;
  const top = 676, bottom = BASE.y + 6;
  ctx.save();
  ctx.globalAlpha *= amount;
  const rnd = mulberry32(31337);
  const strands = [];
  for (let i = 0; i < 38; i++) {
    const u = (i + 0.5) / 38;
    strands.push({
      x0: BASE.x + (u - 0.5) * 56 + (rnd() - 0.5) * 6,
      x1: BASE.x + (u - 0.5) * 134 + (rnd() - 0.5) * 18,
      bend: (rnd() - 0.5) * 26,
      w: 3.4 + rnd() * 3.6,
      endY: bottom - rnd() * 58,
      tone: rnd()
    });
  }
  strands.sort((a, b) => a.endY - b.endY);

  const greens = ['#1f471c', '#285423', '#336329', '#3f7230', '#4d8238', '#5f9443'];
  for (const s of strands) {
    const midY = (top + s.endY) / 2;
    const cx = (s.x0 + s.x1) / 2 + s.bend;
    const trace = dx => {
      ctx.beginPath();
      ctx.moveTo(s.x0 + dx, top);
      ctx.quadraticCurveTo(cx + dx, midY, s.x1 + dx, s.endY);
    };
    ctx.lineCap = 'round';
    // the dark between strands, so each one reads on its own
    trace(0);
    ctx.strokeStyle = 'rgba(3,10,5,0.92)';
    ctx.lineWidth = s.w + 2.6;
    ctx.stroke();
    const gi = Math.min(greens.length - 1, Math.floor(s.tone * greens.length));
    trace(0);
    ctx.strokeStyle = greens[gi];
    ctx.lineWidth = s.w;
    ctx.stroke();
    trace(s.w * 0.34);
    ctx.strokeStyle = 'rgba(8,22,9,0.52)';
    ctx.lineWidth = s.w * 0.40;
    ctx.stroke();
    trace(-s.w * 0.28);
    ctx.strokeStyle = 'rgba(198,226,150,' + (0.18 + 0.18 * s.tone).toFixed(3) + ')';
    ctx.lineWidth = s.w * 0.26;
    ctx.stroke();
    // the cut end: a pale straw face with a darker rim
    ctx.save();
    ctx.translate(s.x1, s.endY);
    ctx.rotate((s.tone - 0.5) * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, s.w * 0.74, s.w * 0.58, 0, 0, TAU);
    const cg = ctx.createLinearGradient(-s.w * 0.6, -s.w * 0.4, s.w * 0.6, s.w * 0.4);
    cg.addColorStop(0, '#cba867');
    cg.addColorStop(0.55, '#a37c3c');
    cg.addColorStop(1, '#6a4c1e');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(34,22,6,0.7)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawLeaf(x, y, ang, size, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(size * 0.50, -size * 0.44, size * 0.84, -size * 0.12, size, 0);
  ctx.bezierCurveTo(size * 0.84, size * 0.30, size * 0.50, size * 0.36, 0, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -size * 0.3, size, size * 0.3);
  g.addColorStop(0, '#1f4a26');
  g.addColorStop(0.55, '#2f6634');
  g.addColorStop(1, '#17401f');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.06, 0);
  ctx.lineTo(size * 0.92, 0);
  ctx.strokeStyle = 'rgba(150,198,138,0.26)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ---------- satin ribbon ----------
   Real cloth: a fine satin ribbing that runs across each piece's length, a
   lit crest and a rolled edge across its width, a fold crease where the
   ribbon turns over, and a specular that travels as the bow sways. */
const SILK = ['#2a1606', '#5e3413', '#9c6636', '#c9894e', '#f0c79a'];

const SATIN_TILE = (function () {
  const S = 6;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, S);
  grd.addColorStop(0.00, 'rgba(255,255,255,0.00)');
  grd.addColorStop(0.18, 'rgba(255,250,240,0.46)');
  grd.addColorStop(0.40, 'rgba(255,255,255,0.00)');
  grd.addColorStop(0.62, 'rgba(0,0,0,0.22)');
  grd.addColorStop(0.82, 'rgba(255,255,255,0.00)');
  grd.addColorStop(1.00, 'rgba(0,0,0,0.08)');
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  return c;
})();

/* the ribbing, laid so the ribs run across the piece's length */
function satinRibs(angle, alpha) {
  let pat = null;
  try { pat = ctx.createPattern(SATIN_TILE, 'repeat'); } catch (e) { pat = null; }
  if (pat && pat.setTransform && typeof DOMMatrix === 'function') {
    const cs = Math.cos(angle), sn = Math.sin(angle);
    pat.setTransform(new DOMMatrix([cs, sn, -sn, cs, 0, 0]));
  }
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = pat || 'rgba(255,255,255,0.05)';
  ctx.fill();
  ctx.restore();
}

function samplePts(fn, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(fn(i / (n - 1)));
  return out;
}

function bandGeom(pts, widths) {
  const n = pts.length, Ls = [], Rs = [], Ts = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x, ty = b.y - a.y;
    const d = Math.hypot(tx, ty) || 1;
    tx /= d; ty /= d;
    Ts.push({ x: tx, y: ty });
    const nx = -ty, ny = tx;
    Ls.push({ x: pts[i].x + nx * widths[i], y: pts[i].y + ny * widths[i] });
    Rs.push({ x: pts[i].x - nx * widths[i], y: pts[i].y - ny * widths[i] });
  }
  return { Ls, Rs, Ts };
}

function bandOutline(pts, widths, endCap) {
  const g = bandGeom(pts, widths);
  const n = pts.length;
  ctx.beginPath();
  ctx.moveTo(g.Ls[0].x, g.Ls[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(g.Ls[i].x, g.Ls[i].y);
  if (endCap === 'v') {
    const t = g.Ts[n - 1];
    ctx.lineTo(pts[n - 1].x - t.x * widths[n - 1] * 0.80, pts[n - 1].y - t.y * widths[n - 1] * 0.80);
  } else {
    ctx.lineTo(g.Rs[n - 1].x, g.Rs[n - 1].y);
  }
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(g.Rs[i].x, g.Rs[i].y);
  ctx.closePath();
  return g;
}

/* one piece of satin cut to a closed shape: the lit crest and rolled edge
   across its width, the ribbing across its length, fold creases, a specular,
   and a lit edge on the light side with a shadowed edge on the other */
function satinBlob(pathFn, o) {
  o = o || {};
  const ramp = o.ramp || SILK;
  const mid = o.mid, cd = o.crossDir, ad = o.axisDir, span = o.span;
  pathFn();

  const cg = ctx.createLinearGradient(mid.x + cd.x * span, mid.y + cd.y * span,
                                      mid.x - cd.x * span, mid.y - cd.y * span);
  cg.addColorStop(0.00, ramp[1]);
  cg.addColorStop(0.07, ramp[4]);
  cg.addColorStop(0.17, '#f9e2c4');
  cg.addColorStop(0.34, ramp[3]);
  cg.addColorStop(0.68, ramp[2]);
  cg.addColorStop(0.92, ramp[1]);
  cg.addColorStop(1.00, ramp[0]);
  ctx.fillStyle = cg;
  ctx.fill();

  ctx.save();
  ctx.clip();

  satinRibs(Math.atan2(ad.y, ad.x), o.ribs === undefined ? 1 : o.ribs);

  // tone along the length: brighter where the cloth faces the light,
  // deeper where it rolls away at the tip and into the knot
  if (o.tone) {
    const lg = ctx.createLinearGradient(o.toneFrom.x, o.toneFrom.y, o.toneTo.x, o.toneTo.y);
    for (const st of o.tone) {
      const v = st[1];
      lg.addColorStop(clamp(st[0], 0, 1), v >= 0
        ? 'rgba(255,246,226,' + v.toFixed(3) + ')'
        : 'rgba(22,11,2,' + (-v).toFixed(3) + ')');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.restore();
  }

  // a fold: a crease with the cloth turning away on one side of it
  if (o.folds) {
    for (const f of o.folds) {
      ctx.beginPath();
      ctx.moveTo(f.x0, f.y0);
      ctx.quadraticCurveTo(f.cx, f.cy, f.x1, f.y1);
      ctx.strokeStyle = 'rgba(22,11,2,' + (f.dark || 0.34) + ')';
      ctx.lineWidth = f.w || 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      const off = (f.off === undefined ? 7 : f.off);
      ctx.beginPath();
      ctx.moveTo(f.x0 + cd.x * off, f.y0 + cd.y * off);
      ctx.quadraticCurveTo(f.cx + cd.x * off, f.cy + cd.y * off, f.x1 + cd.x * off, f.y1 + cd.y * off);
      ctx.strokeStyle = 'rgba(255,248,232,' + (f.light || 0.16) + ')';
      ctx.lineWidth = (f.w || 3.2) * 0.85;
      ctx.stroke();
    }
  }

  // the shadow the knot throws into the piece's root
  if (o.root) {
    const rg = ctx.createRadialGradient(o.root.x, o.root.y, 2, o.root.x, o.root.y, o.root.r);
    rg.addColorStop(0, 'rgba(16,8,1,0.58)');
    rg.addColorStop(0.6, 'rgba(16,8,1,0.20)');
    rg.addColorStop(1, 'rgba(16,8,1,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(-420, -340, 840, 800);
  }

  // the specular: a long sheen down the lit face, not a round blob
  if (o.spec) {
    const sp = o.spec;
    const rad = ctx.createRadialGradient(sp.x, sp.y, 1, sp.x, sp.y, sp.r);
    rad.addColorStop(0, 'rgba(255,252,244,' + (sp.a || 0.5).toFixed(3) + ')');
    rad.addColorStop(0.45, 'rgba(255,240,210,' + ((sp.a || 0.5) * 0.28).toFixed(3) + ')');
    rad.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(sp.x, sp.y);
    ctx.rotate(Math.atan2(ad.y, ad.x));
    ctx.scale(1, sp.flat || 0.3);
    ctx.translate(-sp.x, -sp.y);
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  pathFn();
  ctx.strokeStyle = 'rgba(255,250,238,' + (o.edge === undefined ? 0.20 : o.edge) + ')';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  pathFn();
  ctx.strokeStyle = 'rgba(26,14,3,0.42)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/* one piece of satin drawn as a band: used for the knot wrap */
function satinPiece(pts, widths, o) {
  o = o || {};
  const n = pts.length;
  const g = bandOutline(pts, widths, o.endCap);
  const mi = Math.floor(n * 0.5);
  const ramp = o.ramp || SILK;
  const nx = -g.Ts[mi].y, ny = g.Ts[mi].x;
  const toLight = (nx * Math.cos(LIGHT_A) + ny * Math.sin(LIGHT_A)) >= 0 ? 1 : -1;
  const wm = widths[mi] * 1.25;
  const cxm = pts[mi].x, cym = pts[mi].y;

  const cg = ctx.createLinearGradient(cxm + nx * wm * toLight, cym + ny * wm * toLight,
                                      cxm - nx * wm * toLight, cym - ny * wm * toLight);
  cg.addColorStop(0.00, ramp[1]);
  cg.addColorStop(0.08, ramp[4]);
  cg.addColorStop(0.18, '#f9e2c4');
  cg.addColorStop(0.36, ramp[3]);
  cg.addColorStop(0.68, ramp[2]);
  cg.addColorStop(0.92, ramp[1]);
  cg.addColorStop(1.00, ramp[0]);
  ctx.fillStyle = cg;
  ctx.fill();

  ctx.save();
  ctx.clip();
  satinRibs(Math.atan2(g.Ts[mi].y, g.Ts[mi].x), o.ribs === undefined ? 1 : o.ribs);
  if (o.tone) {
    const lg = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[n - 1].x, pts[n - 1].y);
    for (const st of o.tone) {
      const v = st[1];
      lg.addColorStop(clamp(st[0], 0, 1), v >= 0
        ? 'rgba(255,246,226,' + v.toFixed(3) + ')'
        : 'rgba(22,11,2,' + (-v).toFixed(3) + ')');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.restore();
  }
  if (o.spec) {
    const sp = o.spec;
    const i = clamp(Math.round(sp.u * (n - 1)), 0, n - 1);
    const px = pts[i].x + nx * widths[i] * (sp.off || 0) * toLight;
    const py = pts[i].y + ny * widths[i] * (sp.off || 0) * toLight;
    const rad = ctx.createRadialGradient(px, py, 1, px, py, sp.r || 60);
    rad.addColorStop(0, 'rgba(255,252,244,' + (sp.a || 0.5).toFixed(3) + ')');
    rad.addColorStop(0.45, 'rgba(255,240,210,' + ((sp.a || 0.5) * 0.28).toFixed(3) + ')');
    rad.addColorStop(1, 'rgba(255,232,190,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(g.Ts[i].y, g.Ts[i].x));
    ctx.scale(1, sp.flat || 0.4);
    ctx.translate(-px, -py);
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(px, py, sp.r || 60, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  if (o.hot) {
    const h = o.hot;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const w2 = widths[i] * h.off;
      const x = pts[i].x + nx * w2 * toLight, y = pts[i].y + ny * w2 * toLight;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,252,242,' + h.a.toFixed(3) + ')';
    ctx.lineWidth = h.w || 12;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  bandOutline(pts, widths, o.endCap);
  ctx.strokeStyle = 'rgba(255,250,238,' + (o.edge === undefined ? 0.20 : o.edge) + ')';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  bandOutline(pts, widths, o.endCap);
  ctx.strokeStyle = 'rgba(26,14,3,0.40)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

function drawRibbon(t, open, gold) {
  if (open <= 0.01) return;
  const sway = Math.sin(t * 0.74) * 0.020 + Math.sin(t * 1.61 + 0.7) * 0.007;
  const lift = Math.sin(t * 0.58 + 0.4) * 4.0;
  const sheen = clamp(0.5 + 0.5 * Math.sin(t * 0.72 - 0.6), 0, 1);
  const s = lerp(0.34, 1.0, open) * 1.10;
  const bright = 0.80 + 0.34 * gold;

  ctx.save();
  ctx.translate(BASE.x, 776 + lift);
  ctx.rotate(sway);
  ctx.scale(s, s);
  ctx.globalAlpha *= Math.min(1, open * 1.4);

  // the bow sits into the stems with a soft shadow
  ctx.save();
  ctx.globalAlpha *= 0.6;
  const rs = ctx.createRadialGradient(0, 60, 20, 0, 60, 210);
  rs.addColorStop(0, 'rgba(0,0,0,0.55)');
  rs.addColorStop(0.7, 'rgba(0,0,0,0.22)');
  rs.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.beginPath();
  ctx.ellipse(0, 60, 200, 96, 0, 0, TAU);
  ctx.fillStyle = rs;
  ctx.fill();
  ctx.restore();

  tail(1);
  tail(-1);
  loop(-1);
  loop(1);
  knot();
  ctx.restore();

  /* a hanging strap: wide satin, a lengthwise fold, a notch cut in the end */
  function tail(dir) {
    const wob = Math.sin(t * 0.9 + dir * 1.1) * 2.5;
    const run = dir > 0 ? 262 : 276;
    const pts = samplePts(u => ({
      x: dir * (14 + 34 * u + 5 * u * u) + wob * u * u,
      y: 4 + run * u
    }), 18);
    const widths = pts.map((p, i) => {
      const u = i / (pts.length - 1);
      return 25 + 8 * Math.sin(u * Math.PI * 0.8) - 2 * u;
    });
    satinPiece(pts, widths, {
      endCap: 'v',
      tone: [[0, -0.50], [0.10, -0.30], [0.24, -0.08], [0.42, 0.05], [0.64, 0.10], [0.84, 0.02], [1, -0.12]],
      root: 1,
      fold: { off: dir * 0.34, dark: 0.34, light: 0.16 + 0.08 * sheen, w: 3.4, lw: 8, lw2: 2.6 },
      spec: { u: 0.34, off: 0.40, r: 96, a: (0.26 + 0.30 * sheen) * bright, flat: 0.16 },
      hot: { off: 0.62, w: 13, a: (0.06 + 0.09 * sheen) * bright },
      creases: [
        { u: 0.34, w: 3.0, dark: 0.22, light: 0.6, lightA: 0.10, bend: 5 },
        { u: 0.70, w: 2.4, dark: 0.16, light: 0.5, lightA: 0.07, bend: -4 }
      ]
    });
  }

  /* one loop of the bow: a shell of satin that leaves the knot, bellies out
     and turns over at the outer tip */
  function loop(dir) {
    const tip = Math.sin(t * 1.02 + dir * 1.3) * 0.030;
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(tip);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(dir * 2, -12);
      ctx.bezierCurveTo(dir * 56, -78, dir * 136, -94, dir * 172, -46);
      ctx.bezierCurveTo(dir * 194, -14, dir * 182, 26, dir * 154, 42);
      ctx.bezierCurveTo(dir * 106, 62, dir * 42, 50, dir * 2, 24);
      ctx.closePath();
    };
    satinBlob(path, {
      mid: { x: dir * 92, y: -18 },
      crossDir: { x: 0, y: -1 },
      axisDir: { x: dir, y: 0.06 },
      span: 74,
      toneFrom: { x: dir * 4, y: -6 },
      toneTo: { x: dir * 176, y: -20 },
      tone: [[0, -0.50], [0.14, -0.10], [0.34, 0.05], [0.56, 0.12], [0.74, 0.03], [0.88, -0.16], [1, -0.36]],
      root: { x: dir * 6, y: 6, r: 74 },
      folds: [
        { x0: dir * 12, y0: -18, cx: dir * 92, cy: -46, x1: dir * 158, y1: -30,
          dark: 0.30, light: 0.14, w: 3.0, off: 7 },
        { x0: dir * 150, y0: -40, cx: dir * 176, cy: -8, x1: dir * 150, y1: 34,
          dark: 0.34, light: 0.18, w: 2.8, off: 5 }
      ],
      spec: { x: dir * 92, y: -58, r: 82, a: (0.40 + 0.34 * sheen) * bright, flat: 0.15 },
      hot: { x0: dir * 40, y0: -54, cx: dir * 104, cy: -76, x1: dir * 158, y1: -40,
             w: 15, a: (0.12 + 0.14 * sheen) * bright }
    });
    ctx.restore();
  }

  /* the knot: a bulged wrap of the same satin over the middle, pinched
     where it disappears behind the loops and where the tails leave it */
  function knot() {
    const pinch = (y0, h, a) => {
      const pg = ctx.createRadialGradient(0, y0, 2, 0, y0, 46);
      pg.addColorStop(0, 'rgba(14,7,1,' + a + ')');
      pg.addColorStop(1, 'rgba(14,7,1,0)');
      ctx.save();
      ctx.translate(0, y0);
      ctx.scale(1.6, h);
      ctx.translate(0, -y0);
      ctx.fillStyle = pg;
      ctx.fillRect(-90, y0 - 50, 180, 100);
      ctx.restore();
    };
    pinch(-20, 0.9, 0.60);
    pinch(24, 0.75, 0.52);

    const pts = samplePts(u => ({ x: -36 + 72 * u, y: 1 - Math.sin(u * Math.PI) * 3 }), 18);
    const widths = pts.map((p, i) => 13 + 9 * Math.sin((i / (pts.length - 1)) * Math.PI));
    satinPiece(pts, widths, {
      tone: [[0, -0.58], [0.14, -0.20], [0.40, 0.12], [0.58, 0.16], [0.82, -0.28], [1, -0.60]],
      spec: { u: 0.36, off: 0.22, r: 42, a: (0.18 + 0.22 * sheen) * bright, flat: 0.62 },
      edge: 0.24
    });
    // the shadow the wrap throws onto the tails below it
    const sg = ctx.createRadialGradient(0, 22, 4, 0, 22, 54);
    sg.addColorStop(0, 'rgba(12,6,1,0.50)');
    sg.addColorStop(1, 'rgba(12,6,1,0)');
    ctx.save();
    ctx.translate(0, 22);
    ctx.scale(1.7, 0.7);
    ctx.translate(0, -22);
    ctx.fillStyle = sg;
    ctx.fillRect(-70, -10, 140, 70);
    ctx.restore();
    // the little vertical fold where the wrap turns over itself
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.quadraticCurveTo(2, 2, -3, 18);
    ctx.strokeStyle = 'rgba(22,11,2,0.34)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, -13);
    ctx.quadraticCurveTo(-2, 2, -7, 17);
    ctx.strokeStyle = 'rgba(255,248,232,0.15)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

/* ---------- flowers ---------- */
function drawFlower(f, t, open, warmMix, bud, occ) {
  occ = occ || 0;
  if (open <= 0.004 && bud <= 0.01) return;
  const sway = Math.sin(t * 1.05 + f.phase) * 5 + Math.sin(t * 2.31 + f.phase * 1.7) * 2;
  const bob = Math.cos(t * 1.38 + f.phase) * 4;
  const cx = f.x + sway * (0.5 + f.r / 240);
  const cy = f.y + bob;
  const dim = 1 - f.depth * 0.52;

  // unfurl: a tight bud that spirals open, then a slow droop in the gold pass
  const o = open * open * (3 - 2 * open);
  const droop = warmMix * 0.55;
  const scale = lerp(0.66, 1, o);
  const petalLen = f.r * 1.12 * lerp(0.46, 1.0, o) * (1 - 0.10 * droop);
  const petalWid = petalLen * lerp(1.30, 0.46, o);
  const tuck = (1 - o) * 0.52;
  const vis = Math.max(o, bud * 0.98);

  ctx.save();
  ctx.globalAlpha *= dim * vis * (1 - 0.10 * warmMix);
  ctx.translate(cx, cy);
  ctx.rotate(f.spin * 0.22 + Math.sin(f.phase) * 0.10);
  ctx.scale(scale * (1 + 0.04 * Math.cos(f.phase)), scale * (0.90 + 0.06 * Math.sin(f.phase)));

  // shadow the head throws on what sits behind it
  if (f.depth < 0.5) {
    const sg = ctx.createRadialGradient(6, f.r * 0.55, f.r * 0.12, 6, f.r * 0.55, f.r * 1.05);
    sg.addColorStop(0, 'rgba(0,0,0,0.42)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(6, f.r * 0.5, f.r * 1.02, 0, TAU);
    ctx.fillStyle = sg;
    ctx.fill();
  }

  // the mass behind the petals, so no black shows between them
  if (o > 0.16) {
    const rr = petalLen * 0.78;
    const mg = ctx.createRadialGradient(0, 0, rr * 0.26, 0, 0, rr);
    const m1 = warmMix > 0.5 ? 'rgba(94,50,10,0.74)' : 'rgba(150,142,124,0.62)';
    const m2 = warmMix > 0.5 ? 'rgba(58,28,4,0.44)' : 'rgba(112,104,88,0.34)';
    mg.addColorStop(0, m1);
    mg.addColorStop(0.70, m2);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
    ctx.fillStyle = mg;
    ctx.fill();
  }

  const N = f.n;
  // buds read warm, the open daisy reads bone white
  const warm = Math.max(warmMix, (1 - o) * 0.62);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      const swirl = tuck * ((i % 2 ? 1 : -1) * (0.55 + 0.45 * Math.sin(i * 2.3 + f.phase)));
      const a = f.spin + (i / N) * TAU + Math.sin(t * 1.85 + i * 0.7 + f.phase) * 0.010 + swirl;
      const back = Math.sin(a) < 0;
      if ((pass === 0) !== back) continue;
      const jitter = 0.72 + 0.44 * (0.5 + 0.5 * Math.sin(i * 12.9898 + f.phase * 3.1)) + 0.09 * Math.sin(i * 4.7);
      const sag = droop * Math.max(0, Math.sin(a)) * 0.10;
      const h = petalLen * jitter * (1 + sag);
      // per-petal light: petals turned away from the key light sink into shadow,
      // which is what keeps each head's form through the amber pass
      const lit = 0.5 + 0.5 * Math.cos(a - LIGHT_A + (back ? 0.35 : 0));
      ctx.save();
      ctx.rotate(a + Math.PI / 2);
      const baseA = ctx.globalAlpha * (back ? 0.86 : 1);
      ctx.globalAlpha = baseA;
      ctx.drawImage(PETAL_COOL, -petalWid / 2, -h, petalWid, h);
      if (warm > 0.02) {
        ctx.globalAlpha = baseA * warm * (0.48 + 0.86 * lit);
        ctx.drawImage(PETAL_WARM, -petalWid / 2, -h, petalWid, h);
        if (warmMix > 0.02) {
          ctx.globalAlpha = baseA * warmMix * 0.62 * Math.pow(1 - lit, 1.3) * (back ? 1.15 : 0.9);
          ctx.drawImage(PETAL_DARK, -petalWid / 2, -h, petalWid, h);
          // a thin bright rim where the light catches the petal edge
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = baseA * warmMix * 0.34 * Math.pow(lit, 2.2);
          ctx.drawImage(PETAL_WARM, -petalWid * 0.46, -h * 0.98, petalWid * 0.92, h * 0.98);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.restore();
    }
  }

  // green calyx: the bud still holds its head shut
  if (o < 0.6) {
    ctx.save();
    ctx.globalAlpha *= (1 - o / 0.6) * 0.9;
    const rr = f.r * lerp(0.30, 0.44, o);
    const cg = ctx.createRadialGradient(0, rr * 0.1, 2, 0, rr * 0.1, rr * 1.5);
    cg.addColorStop(0, 'rgba(74,120,66,0.55)');
    cg.addColorStop(0.5, 'rgba(44,84,44,0.45)');
    cg.addColorStop(1, 'rgba(18,42,22,0)');
    ctx.beginPath();
    ctx.ellipse(0, rr * 0.25, rr * 1.1, rr * 0.9, 0, 0, TAU);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  const cr = f.r * 0.34 * lerp(0.30, 1, o) * (1 - 0.42 * occ);
  ctx.globalAlpha = dim * vis * (1 - 0.5 * occ);
  ctx.drawImage(CENTRE, -cr, -cr, cr * 2, cr * 2);
  ctx.beginPath();
  ctx.arc(-cr * 0.26, -cr * 0.28, cr * 0.46, 0, TAU);
  ctx.fillStyle = 'rgba(255,214,150,' + (0.10 + 0.16 * warmMix) + ')';
  ctx.fill();
  ctx.restore();
}

/* ---------- loose petals, dust and sparkle ---------- */
const prnd = mulberry32(90210);

/* a petal spray at the moment each head opens */
const BURST = [];
FLOWERS.forEach((f, i) => {
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + f.phase * 0.7;
    BURST.push({
      f: i, a,
      at: f.openAt + 0.02 + k * 0.045,
      life: 1.05 + prnd() * 0.55,
      dist: 52 + prnd() * 118,
      fall: 34 + prnd() * 96,
      spin: (prnd() - 0.5) * 3.4,
      size: 12 + prnd() * 12
    });
  }
});

/* small petals drifting up past the bouquet */
const DRIFT = [];
for (let i = 0; i < 7; i++) {
  DRIFT.push({
    x: 170 + prnd() * 740, y0: 640 + prnd() * 480,
    rise: 620 + prnd() * 320, size: 10 + prnd() * 10,
    ph: prnd() * TAU, rot: prnd() * TAU, vr: (prnd() - 0.5) * 0.9,
    off: prnd() * 9, sway: 18 + prnd() * 26
  });
}

/* fine dust: the small bright specks that hang in the black */
const DUST = [];
for (let i = 0; i < 46; i++) {
  DUST.push({
    x: 90 + prnd() * 900, y0: 120 + prnd() * 1000,
    rise: 260 + prnd() * 520, size: 1.6 + prnd() * 2.6,
    ph: prnd() * TAU, sp: 0.10 + prnd() * 0.22, a: 0.20 + prnd() * 0.45
  });
}

/* four-point sparkles */
const SPARK = [];
for (let i = 0; i < 22; i++) {
  SPARK.push({
    x: 120 + prnd() * 840, y: 180 + prnd() * 900,
    ph: prnd() * TAU, sz: 2.4 + prnd() * 3.6, sp: 0.9 + prnd() * 1.4
  });
}

/* petals that come loose once the gold light has passed */
const FALL = [
  { f: 1, at: 9.10, dx: -40, spin: 0.9, sway: 56, size: 34 },
  { f: 4, at: 9.55, dx: 44, spin: -1.2, sway: 48, size: 30 },
  { f: 8, at: 10.05, dx: -20, spin: 1.5, sway: 62, size: 36 },
  { f: 12, at: 10.50, dx: 34, spin: -0.8, sway: 42, size: 28 },
  { f: 7, at: 10.95, dx: -28, spin: 1.1, sway: 52, size: 32 },
  { f: 3, at: 11.40, dx: 26, spin: -1.4, sway: 46, size: 30 }
];

function drawBurst(t, amount, warmMix) {
  if (amount <= 0.01) return;
  for (const p of BURST) {
    const u = (t - p.at) / p.life;
    if (u <= 0 || u >= 1) continue;
    const f = FLOWERS[p.f];
    const e = 1 - Math.pow(1 - u, 2.2);
    const x = f.x + Math.cos(p.a) * (f.r * 0.7 + p.dist * e);
    const y = f.y + Math.sin(p.a) * (f.r * 0.7 + p.dist * e) + p.fall * e * e;
    const a = Math.sin(u * Math.PI) * 0.9 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.a + p.spin * u * 2.2);
    ctx.globalAlpha = a;
    ctx.drawImage(LOOSE, -p.size * 0.5, -p.size * 0.8, p.size, p.size * 1.6);
    if (warmMix > 0.02) {
      ctx.globalAlpha = a * warmMix;
      ctx.drawImage(LOOSE_WARM, -p.size * 0.5, -p.size * 0.8, p.size, p.size * 1.6);
    }
    ctx.restore();
  }
}

function drawDrift(t, amount) {
  if (amount <= 0.01) return;
  for (const p of DRIFT) {
    const life = 10;
    const u = ((((t + p.off) % life) + life) % life) / life;
    const y = p.y0 - p.rise * u;
    const x = p.x + Math.sin(t * 0.5 + p.ph) * p.sway;
    const a = Math.sin(u * Math.PI) * 0.55 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.rot + t * p.vr);
    ctx.globalAlpha = a;
    ctx.drawImage(LOOSE, -p.size * 0.5, -p.size * 0.8, p.size, p.size * 1.6);
    ctx.restore();
  }
}

function drawDust(t, amount) {
  if (amount <= 0.01) return;
  ctx.save();
  for (const d of DUST) {
    const u = ((t * d.sp + d.ph) % TAU) / TAU;
    const y = d.y0 - d.rise * u;
    const x = d.x + Math.sin(t * 0.4 + d.ph) * 14;
    const a = Math.sin(u * Math.PI) * d.a * amount;
    if (a <= 0.01) continue;
    ctx.globalAlpha = a * 0.55;
    const sz = d.size * 3.4;
    ctx.drawImage(MOTE, x - sz, y - sz, sz * 2, sz * 2);
  }
  ctx.restore();
}

function drawSparkles(t, amount) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of SPARK) {
    const tw = Math.pow(Math.max(0, Math.sin(t * s.sp + s.ph)), 6) * amount;
    if (tw < 0.03) continue;
    const x = s.x + Math.sin(t * 0.5 + s.ph) * 10;
    const y = s.y + Math.cos(t * 0.44 + s.ph * 1.3) * 8;
    const r = s.sz * (0.55 + 0.7 * tw);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
    g.addColorStop(0, 'rgba(255,250,232,' + (0.52 * tw) + ')');
    g.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,252,240,' + (0.60 * tw) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFalling(t, amount, warmMix) {
  for (const p of FALL) {
    const u = (t - p.at) / 2.4;
    if (u <= 0 || u >= 1) continue;
    const f = FLOWERS[p.f];
    const x0 = f.x + p.dx;
    const y0 = f.y + f.r * 0.5;
    const fall = 640 * u * u + 40 * u;
    const x = x0 + p.sway * Math.sin(u * 5.0) * u;
    const y = y0 + fall;
    const a = Math.sin(clamp(u, 0, 1) * Math.PI) * 0.9 * amount;
    if (a <= 0.01) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.spin * u * 3.2 + 0.4);
    ctx.globalAlpha = a;
    ctx.drawImage(LOOSE_WARM, -p.size * 0.5, -p.size * 0.8, p.size, p.size * 1.6);
    if (warmMix < 0.5) {
      ctx.globalAlpha = a * (1 - warmMix * 1.4);
      ctx.drawImage(LOOSE, -p.size * 0.5, -p.size * 0.8, p.size, p.size * 1.6);
    }
    ctx.restore();
  }
}

/* ---------- code panel ---------- */
const CODE_SRC = `import numpy as np
from petal_cup import smoothstep, grain

# PETAL_CUP: how far a petal curls toward the light
PETAL_CUP = 0.34
PETALS    = 20
RADIUS    = 86.0
NOTCH     = 0.085         # the split at the tip of every petal

def petal(u, phase):
    """sinusoidal petal edge, softened by a cup profile"""
    sway = 0.62 + 0.18 * np.sin(u * np.pi * 3.0 + phase)
    cup  = smoothstep(0.0, 1.0, u) ** 0.7
    tip  = 1.0 - NOTCH * np.exp(-((u - 1.0) / 0.06) ** 2)
    return RADIUS * u * sway * (1.0 - PETAL_CUP * cup) * tip

def unfurl(head, t, at):
    """stems first, then one head at a time"""
    o = smoothstep(at, at + 1.05, t)
    head.length = 0.26 + 0.74 * o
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

def bouquet(heads=14):
    flowers = []
    for k, (x, y) in enumerate(HEAD_POSITIONS):
        depth = smoothstep(0.0, 1.0, k / heads)
        flowers.append(daisy(seed=k) + [x, y])
        flowers[-1] *= 1.0 - 0.42 * depth
    return flowers

def silk(bow, t, sheen=0.72):
    """folds that follow the drape, highlight riding the sway"""
    bow.crease(3, depth=0.26)
    bow.specular(u=0.5 + 0.36 * np.sin(t * sheen))
    return bow

# warm gold pass, then the loose petals fall
light = smoothstep(7.4, 9.0, t) * (1 - smoothstep(10.8, 12.5, t))
render(bouquet(), light=light, cup=PETAL_CUP, grain=grain(0.06))
`;

const CODE_FONT = '24px ui-monospace, SFMono-Regular, Menlo, monospace';
const LH = 29.5;
const GUTTER_X = 99;
const CODE_X = 150;
const CONT_X = 216;
const WRAP_R = DW - 46;

const CODE = [];
(function tokenize() {
  const KW = /\b(import|from|as|def|return|for|in|if|else|with|lambda|None|True|False|class|and|or|not)\b/;
  CODE_SRC.split('\n').forEach((line) => {
    const out = [];
    let rest = line, guard = 0;
    while (rest.length && guard++ < 90) {
      const ci = rest.indexOf('#');
      if (ci === 0) { out.push([rest, '#5a6472']); rest = ''; break; }
      let m = rest.match(/^(\s+)/);
      if (m) { out.push([m[1], '#b9c0ca']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
      if (m) { out.push([m[1], '#a6e3a1']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^(\d+\.?\d*)/);
      if (m) { out.push([m[1], '#e5c07b']); rest = rest.slice(m[1].length); continue; }
      m = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
      if (m) {
        const w = m[1];
        out.push([w, KW.test(w) ? '#d9697a' : '#b9c0ca']);
        rest = rest.slice(w.length);
        continue;
      }
      out.push([rest[0], '#b9c0ca']); rest = rest.slice(1);
    }
    CODE.push(out);
  });
})();

/* wrap the source into display rows, the way a terminal would */
let ROWS = null;
function layoutCode() {
  ctx.font = CODE_FONT;
  const rows = [];
  CODE.forEach((segs, li) => {
    let cur = [], w = 0, first = true;
    const push = () => { rows.push({ num: first ? li + 1 : null, first, segs: cur }); cur = []; w = 0; first = false; };
    for (const [s, col] of segs) {
      let piece = '';
      for (const ch of s) {
        const test = piece + ch;
        const tw = ctx.measureText(test).width;
        const limit = (first ? CODE_X : CONT_X) - CODE_X + (WRAP_R - CODE_X);
        if (w + tw > limit && piece) {
          cur.push([piece, col]);
          push();
          piece = ch;
        } else {
          piece = test;
        }
      }
      if (piece) { cur.push([piece, col]); w += ctx.measureText(piece).width; }
    }
    push();
  });
  ROWS = rows;
}
let CODE_H = 0;

function drawPanel(t) {
  if (!ROWS) { layoutCode(); CODE_H = ROWS.length * LH; }

  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(BOUNDS.x, PANEL_Y, BOUNDS.w, BOUNDS.y + BOUNDS.h - PANEL_Y);
  ctx.fillStyle = 'rgba(255,255,255,0.030)';
  ctx.fillRect(0, PANEL_Y, DW, 1.5);

  ctx.font = '500 30px ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,244,246,0.95)';
  ctx.fillText('petal_cup.py', 57, PANEL_Y + 47);

  const top = PANEL_Y + 104;
  const scroll = ((t * 72) % CODE_H + CODE_H) % CODE_H;
  const first = Math.floor(scroll / LH);
  const frac = scroll % LH;
  const visible = Math.ceil((DH - top) / LH) + 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top - 6, DW, DH - top + 6);
  ctx.clip();
  ctx.font = CODE_FONT;
  for (let i = 0; i < visible; i++) {
    const row = ROWS[(first + i) % ROWS.length];
    const y = top + i * LH - frac + LH * 0.72;
    if (row.num) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(104,120,142,0.72)';
      ctx.fillText(String(row.num), GUTTER_X, y);
      ctx.textAlign = 'left';
    }
    let x = row.first ? CODE_X : CONT_X;
    for (const [s, col] of row.segs) {
      ctx.fillStyle = col;
      ctx.fillText(s, x, y);
      x += ctx.measureText(s).width;
    }
  }
  const fade = ctx.createLinearGradient(0, top, 0, top + 46);
  fade.addColorStop(0, 'rgba(3,3,3,0.98)');
  fade.addColorStop(1, 'rgba(3,3,3,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, top - 6, DW, 52);
  ctx.restore();
  ctx.textAlign = 'left';
}

/* ---------- scene ---------- */
function drawBouquet(t, warmMix) {
  for (const s of STEMS) {
    const p = smoothstep(s.growAt, s.growAt + 1.15, t);
    drawStem(s, p);
  }
  drawBundle(t, smoothstep(0.45, 1.7, t));

  // a few leaves tucked in at the knot
  const la = smoothstep(1.7, 2.7, t);
  if (la > 0.01) {
    const L = [
      [-62, 806, -2.55, 92], [64, 800, -0.62, 88], [-96, 856, -2.95, 74],
      [100, 852, -0.32, 70], [-30, 846, -2.10, 62], [34, 872, -1.10, 56]
    ];
    for (const [x, y, a, sz] of L) drawLeaf(BASE.x + x, y, a, sz, la * 0.85);
    // foliage up among the heads, so green shows in the gaps near the bow
    const L2 = [
      [-208, 646, -2.30, 104], [176, 660, -0.78, 96], [-150, 706, -2.62, 88],
      [150, 720, -0.50, 84], [-84, 690, -1.85, 78], [96, 700, -1.30, 74],
      [-250, 596, -2.85, 74], [212, 610, -0.24, 70]
    ];
    for (const [x, y, a, sz] of L2) drawLeaf(BASE.x + x, y, a, sz, la * 0.62);
  }

  const key = i => FLOWERS[i].y + FLOWERS[i].depth * 90;
  const order = FLOWERS.map((f, i) => i).sort((a, b) => key(a) - key(b));
  const rank = {};
  order.forEach((i, k) => { rank[i] = k; });
  // a head drawn in front buries the centre of the one behind it
  const occ = {};
  FLOWERS.forEach((f, i) => {
    let o = 0;
    FLOWERS.forEach((g, j) => {
      if (rank[j] <= rank[i]) return;
      const d = Math.hypot(g.x - f.x, g.y - f.y);
      const reach = g.r * 1.12;
      if (d < reach) o += smoothstep(1.0, 0.45, d / reach) * (1 - g.depth * 0.5);
    });
    occ[i] = Math.min(0.95, o);
  });
  for (const i of order) {
    const f = FLOWERS[i];
    const st = STEMS[i];
    drawFlower(f, t, smoothstep(f.openAt, f.openAt + 1.05, t), warmMix,
      smoothstep(st.growAt + 0.42, st.growAt + 0.92, t), occ[i]);
  }

  drawRibbon(t, smoothstep(2.35, 3.55, t), warmMix);

  // one light for the whole bouquet: raking from the upper left, falling
  // away toward the lower right, so the dome reads as a solid mass
  ctx.save();
  const sh = ctx.createLinearGradient(300, 40, 860, 760);
  sh.addColorStop(0.00, 'rgba(0,0,0,0)');
  sh.addColorStop(0.45, 'rgba(0,0,0,0.06)');
  sh.addColorStop(1.00, 'rgba(0,0,0,0.40)');
  ctx.fillStyle = sh;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, 900 - BOUNDS.y);
  const lift = ctx.createRadialGradient(430, 150, 40, 430, 150, 620);
  lift.addColorStop(0, 'rgba(255,246,228,0.10)');
  lift.addColorStop(1, 'rgba(255,246,228,0)');
  ctx.fillStyle = lift;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, 900 - BOUNDS.y);
  ctx.restore();
}

/* a fine cross-weave laid over the bouquet, so petals and silk read as
   cloth instead of flat vector fills. Overlay leaves pure black untouched. */
let WEAVE = null;
function weaveTile() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const rnd = mulberry32(5150);
  g.fillStyle = 'rgba(128,128,128,1)';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) {
    g.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)';
    g.fillRect(0, y, S, 1);
  }
  for (let x = 0; x < S; x += 2) {
    g.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    g.fillRect(x, 0, 1, S);
  }
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() * S) | 0, y = (rnd() * S) | 0;
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    g.fillRect(x, y, 1, 1);
  }
  return c;
}

function drawWeave(t, gold) {
  if (!WEAVE) WEAVE = weaveTile();
  const pat = ctx.createPattern(WEAVE, 'repeat');
  if (!pat) return;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.16 * (1 - 0.55 * (gold || 0));
  ctx.translate(0, (t * 3) % 128);
  ctx.fillStyle = pat;
  ctx.fillRect(BOUNDS.x, BOUNDS.y - 128, BOUNDS.w, PANEL_Y - BOUNDS.y + 128);
  ctx.restore();
}

function drawFinish(gold) {
  // the frame is black already; only the faintest lift at the corners
  const v = ctx.createRadialGradient(DW * 0.5, 620, 320, DW * 0.5, 620, 1020);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.62, 'rgba(0,0,0,0.16)');
  v.addColorStop(1, 'rgba(0,0,0,0.60)');
  ctx.fillStyle = v;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);
}

function render(t) {
  const gold = smoothstep(7.4, 9.0, t) * (1 - smoothstep(10.8, 12.5, t));
  const zoom = 1 + 0.055 * smoothstep(0, 12.6, t);
  const loopFade = smoothstep(14.62, 14.99, t);

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = BG;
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
  ctx.fillStyle = BG;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, BOUNDS.h);

  drawBouquet(t, gold);
  drawBurst(t, smoothstep(1.75, 1.95, t) * (1 - smoothstep(3.4, 4.4, t)), gold);
  drawFalling(t, smoothstep(9.0, 9.4, t), gold);
  drawSparkles(t, smoothstep(1.4, 3.0, t));
  drawDrift(t, smoothstep(1.8, 3.6, t));
  drawDust(t, smoothstep(1.2, 3.0, t));
  // the amber pass also multiplies the bouquet down, so the gold reads deep
  if (gold > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.55 * gold;
    ctx.fillStyle = 'rgb(255,196,132)';
    ctx.fillRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, PANEL_Y - BOUNDS.y);
    ctx.restore();
  }

  drawFinish(gold);
  drawWeave(t, gold);
  drawPanel(t);
  ctx.restore();

  if (loopFade > 0.001) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,' + loopFade + ')';
    ctx.fillRect(0, 0, view.w, view.h);
  }
}

const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const QS = new URLSearchParams(location.search);
const frozen = parseFloat(QS.get('t'));
const t0 = performance.now();

function nowT() {
  const d = (performance.now() - t0) / 1000;
  return ((d % DUR) + DUR) % DUR;
}

function frame() {
  requestAnimationFrame(frame);
  try { render(nowT()); } catch (e) { /* never let one frame stop the loop */ }
}

/* film grain: a static noise layer above the canvas, blended by the
   compositor, so the frame loop never pays for it */
(function installGrain() {
  if (typeof CSS === 'undefined' || !CSS.supports || !CSS.supports('mix-blend-mode', 'overlay')) return;
  const d = document.createElement('div');
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0.22;' +
    'mix-blend-mode:overlay;background-image:url(' + GRAIN[0].toDataURL('image/png') + ');' +
    'background-repeat:repeat;will-change:background-position';
  document.body.appendChild(d);
  setInterval(function () {
    d.style.backgroundPosition = ((Math.random() * 170) | 0) + 'px ' + ((Math.random() * 170) | 0) + 'px';
  }, 70);
})();

if (isFinite(frozen)) {
  render(frozen);
} else if (reduce) {
  render(7.0);
} else {
  render(0);
  requestAnimationFrame(frame);
}
