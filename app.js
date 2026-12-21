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

/* ---------- champagne satin ribbon ----------
   Bands of cloth, swept along curves. A loop is a closed band with a real
   hole, its far side drawn before its near side so the loop has depth. The
   knot is three wraps of the same band crossing each other. The tails are
   bands falling from the knot to a V-cut end. Shading follows each surface:
   a lit crest along the outer face, a rolled edge, a dark side, and one
   highlight that runs with the curve. No stripes anywhere. */

const SATIN = {
  edge:  [54, 31, 8],
  deep:  [156, 100, 34],
  mid:   [220, 172, 92],
  light: [251, 233, 186],
  crest: [255, 251, 234]
};

function mixc(a, b, t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
                  Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
                  Math.round(a[2] + (b[2] - a[2]) * t) + ')';
}

/* the key light: upper left, slightly in front of the bow */
const KEYX = -0.62, KEYY = -0.78;

/* fine, even fabric texture. Isotropic on purpose: any directional weave at
   this size reads as wood grain, which is exactly what we are removing. */
const FABRIC = (function () {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  let seed = 20261221;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < S * S; i++) {
    const v = 126 + Math.round((rnd() - 0.5) * 40);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
})();

function fabricGrain(alpha) {
  let pat = null;
  try { pat = ctx.createPattern(FABRIC, 'repeat'); } catch (e) { pat = null; }
  if (!pat) return;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = pat;
  ctx.fill();
  ctx.restore();
}

/* a soft contact shadow, used where the bow presses into the stems and where
   the pieces of the bow overlap */
function contactShadow(x, y, rx, ry, a) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, rx);
  g.addColorStop(0, 'rgba(8,4,1,' + a + ')');
  g.addColorStop(0.6, 'rgba(8,4,1,' + (a * 0.45).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(8,4,1,0)');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/* one band of satin swept along a centreline.
   pts    : the centreline
   halfW  : half width at u (0..1)
   o      : { closed, centre, lightSide, lightFn, tint, folds, foldAmp,
              widthAmp, phase, spec, grain, edgeLit, edgeDark, zSort } */
function sweepRibbon(pts, halfW, o) {
  o = o || {};
  const n = pts.length;
  const closed = !!o.closed;
  const P = [], N = [], W = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    let tx = b.x - a.x, ty = b.y - a.y;
    const d = Math.hypot(tx, ty) || 1;
    tx /= d; ty /= d;
    const u = n > 1 ? i / (n - 1) : 0;
    let w = halfW(u);
    if (o.widthAmp) {
      w *= 1 + o.widthAmp * Math.sin(u * Math.PI * 2 * (o.folds || 3) + (o.phase || 0));
    }
    P.push(pts[i]);
    N.push({ x: -ty, y: tx });
    W.push(w);
  }

  // vertex offsets, shared between neighbouring pieces so the band is continuous
  let flipAll = false;
  if (o.centre) {
    flipAll = (N[0].x * (P[0].x - o.centre.x) + N[0].y * (P[0].y - o.centre.y)) < 0;
  } else if (o.lightSide) {
    const m = Math.floor(n / 2);
    flipAll = (N[m].x * o.lightSide.x + N[m].y * o.lightSide.y) < 0;
  }
  const A = [], B = [];
  for (let i = 0; i < n; i++) {
    const sgn = flipAll ? -1 : 1;
    A.push({ x: P[i].x + sgn * N[i].x * W[i], y: P[i].y + sgn * N[i].y * W[i] });
    B.push({ x: P[i].x - sgn * N[i].x * W[i], y: P[i].y - sgn * N[i].y * W[i] });
  }

  const segs = [];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    const u = (i + 0.5) / last;
    let lf = 0.62;
    if (o.centre) {
      const rx = P[i].x - o.centre.x, ry = P[i].y - o.centre.y;
      const rd = Math.hypot(rx, ry) || 1;
      lf = 0.66 + 0.34 * ((rx / rd) * KEYX + (ry / rd) * KEYY);
    } else if (o.lightFn) {
      lf = o.lightFn(u);
    }
    if (o.foldAmp) {
      lf *= 1 - o.foldAmp * (0.5 + 0.5 * Math.sin(u * Math.PI * 2 * (o.folds || 3) + (o.phase || 0) + 0.9));
    }
    if (o.tint !== undefined) lf *= o.tint;
    lf = lf < 0.34 ? 0.34 : lf > 1.15 ? 1.15 : lf;
    const z = o.centre ? (P[i].y - o.centre.y) : 0;
    segs.push({
      ax: A[i].x, ay: A[i].y,
      bx: A[j].x, by: A[j].y,
      cx: B[j].x, cy: B[j].y,
      dx: B[i].x, dy: B[i].y,
      lf, z, u
    });
  }
  if (o.zSort !== false) segs.sort((s1, s2) => s1.z - s2.z);

  // one base fill under the pieces: the pieces are drawn one at a time, and
  // without this their antialiased edges leave hairline seams down the band
  ctx.beginPath();
  ctx.moveTo(A[0].x, A[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(A[i].x, A[i].y);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(B[i].x, B[i].y);
  if (closed) ctx.closePath();
  ctx.fillStyle = mixc(SATIN.deep, SATIN.mid, 0.6);
  ctx.fill();

  // fill each piece with the cross-section of satin: crest, rolled edge, dark side
  for (const sg of segs) {
    const g = ctx.createLinearGradient(sg.ax, sg.ay, sg.dx, sg.dy);
    g.addColorStop(0.00, mixc(SATIN.mid, SATIN.light, 0.50 + 0.35 * sg.lf));
    g.addColorStop(0.22, mixc(SATIN.light, SATIN.crest, 0.18 + 0.68 * sg.lf));
    g.addColorStop(0.55, mixc(SATIN.mid, SATIN.light, 0.20 + 0.55 * sg.lf));
    g.addColorStop(0.82, mixc(SATIN.deep, SATIN.mid, 0.30 + 0.55 * sg.lf));
    g.addColorStop(1.00, mixc(SATIN.edge, SATIN.deep, 0.35 + 0.40 * sg.lf));
    ctx.beginPath();
    ctx.moveTo(sg.ax, sg.ay);
    ctx.lineTo(sg.bx, sg.by);
    ctx.lineTo(sg.cx, sg.cy);
    ctx.lineTo(sg.dx, sg.dy);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
  }

  // the highlight: a thin bright line that runs with the curve and only
  // appears where the cloth turns toward the key light
  if (o.spec) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        ctx.beginPath();
        ctx.moveTo(run[0].x, run[0].y);
        for (let i = 1; i < run.length; i++) ctx.lineTo(run[i].x, run[i].y);
        ctx.strokeStyle = 'rgba(255,250,238,' + o.spec.toFixed(3) + ')';
        ctx.lineWidth = 4.2;
        ctx.stroke();
      }
      run = [];
    };
    for (const sg of segs) {
      const t = 0.22;
      const k = (sg.lf - 0.72) / 0.40;
      const x = sg.ax + (sg.dx - sg.ax) * t, y = sg.ay + (sg.dy - sg.ay) * t;
      if (k > 0 && o.spec > 0) run.push({ x, y });
      else flush();
    }
    flush();
    ctx.restore();
  }

  // the fabric itself, then the edges of the cloth
  if (o.grain) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(segs[0].ax, segs[0].ay);
    for (const sg of segs) ctx.lineTo(sg.bx, sg.by);
    for (let i = segs.length - 1; i >= 0; i--) ctx.lineTo(segs[i].cx, segs[i].cy);
    ctx.closePath();
    ctx.clip();
    ctx.fillRect(-400, -400, 800, 800);
    fabricGrain(o.grain);
    ctx.restore();
  }

  if (o.edgeLit !== 0) {
    ctx.beginPath();
    ctx.moveTo(segs[0].ax, segs[0].ay);
    for (const sg of segs) ctx.lineTo(sg.bx, sg.by);
    ctx.strokeStyle = 'rgba(255,247,228,' + (o.edgeLit === undefined ? 0.22 : o.edgeLit) + ')';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  if (o.edgeDark !== 0) {
    ctx.beginPath();
    ctx.moveTo(segs[0].dx, segs[0].dy);
    for (const sg of segs) ctx.lineTo(sg.cx, sg.cy);
    ctx.strokeStyle = 'rgba(30,16,4,' + (o.edgeDark === undefined ? 0.34 : o.edgeDark) + ')';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

function drawRibbon(t, open, gold) {
  if (open <= 0.01) return;
  // the whole bow sways from the knot and breathes with the bouquet
  const sway = Math.sin(t * 0.74) * 0.020 + Math.sin(t * 1.61 + 0.7) * 0.007;
  const lift = Math.sin(t * 0.58 + 0.4) * 4.0 + Math.sin(t * 1.37 + 1.1) * 1.4;
  const sheen = clamp(0.5 + 0.5 * Math.sin(t * 0.72 - 0.6), 0, 1);
  const s = lerp(0.34, 1.0, open) * 1.30;
  const warm = 0.88 + 0.24 * gold;

  ctx.save();
  ctx.translate(BASE.x, 800 + lift);
  ctx.rotate(sway);
  ctx.scale(s, s);
  ctx.globalAlpha *= Math.min(1, open * 1.4);

  // the bow sits into the stems
  contactShadow(0, 56, 196, 94, 0.48);

  tail(1, 0.0);
  tail(-1, 1.9);
  loop(1, sheen, warm);
  loop(-1, sheen, warm);
  knot(sheen, warm);
  ctx.restore();

  /* one loop: a band of cloth going out from the knot, turning over at the
     tip and coming back, with the opening between the strands left open so
     the stems show through. The band is drawn as a ring whose cross-section
     carries the satin shading, then lit from the upper left. */
  /* one loop: a band of cloth swept round. It leaves the knot narrow, widens
     as it turns over at the outer end and comes back, so the opening between
     the strands is a modest gap with the stems behind it. The sheen runs with
     the cloth, along the band, never round its outline. */
  function loop(dir, sh, wm) {
    const big = dir > 0;
    const breathe = Math.sin(t * 1.02 + dir * 1.3) * 0.020;
    const tilt = (big ? 0.150 : -0.142) + breathe;
    const cx = dir * 58, cy = -30;
    const k = big ? 1.00 : 0.94;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dir, 1);
    ctx.rotate(tilt);
    ctx.scale(k, k);

    const rx = big ? 74 : 70, ry = big ? 58 : 55;
    const N = 72;
    const halfAt = a => 26 + 16 * (0.5 + 0.5 * Math.cos(a));
    const O = [], I = [];
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU;
      const px = rx * Math.cos(a), py = ry * Math.sin(a);
      let nx = ry * Math.cos(a), ny = rx * Math.sin(a);
      const d = Math.hypot(nx, ny) || 1;
      nx /= d; ny /= d;
      const h = halfAt(a);
      O.push({ x: px + nx * h, y: py + ny * h });
      I.push({ x: px - nx * h, y: py - ny * h });
    }
    const band = () => {
      ctx.beginPath();
      ctx.moveTo(O[0].x, O[0].y);
      for (let i = 1; i <= N; i++) ctx.lineTo(O[i].x, O[i].y);
      for (let i = N; i >= 0; i--) ctx.lineTo(I[i].x, I[i].y);
      ctx.closePath();
    };
    const spine = () => {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = i / N * TAU;
        const x = rx * Math.cos(a), y = ry * Math.sin(a);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };

    band();
    const bg = ctx.createLinearGradient(0, -ry - 40, 0, ry + 40);
    bg.addColorStop(0.00, mixc(SATIN.mid, SATIN.light, 0.55 * wm));
    bg.addColorStop(0.12, mixc(SATIN.light, SATIN.crest, 0.75 * wm));
    bg.addColorStop(0.26, mixc(SATIN.mid, SATIN.light, 0.80 * wm));
    bg.addColorStop(0.44, mixc(SATIN.mid, SATIN.light, 0.22 * wm));
    bg.addColorStop(0.62, mixc(SATIN.deep, SATIN.mid, 0.50 * wm));
    bg.addColorStop(0.82, mixc(SATIN.edge, SATIN.deep, 0.62 * wm));
    bg.addColorStop(1.00, mixc(SATIN.edge, SATIN.deep, 0.22 * wm));
    ctx.fillStyle = bg;
    ctx.fill();

    ctx.save();
    band();
    ctx.clip();

    // the sheen running along the band: stacked passes, no hard edge
    const lit = (a) => (0.55 + 0.45 * Math.sin(a + Math.PI * 1.15));
    for (let pass = 0; pass < 3; pass++) {
      const w = [26, 14, 5][pass];
      const kk = [0.07, 0.10, 0.16][pass];
      spine();
      ctx.strokeStyle = 'rgba(255,252,242,' + (kk * (0.8 + 0.5 * sh)).toFixed(3) + ')';
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // the cloth darkens where it curls under, at the knot and at the fold
    const gk = ctx.createRadialGradient(-rx * 0.92, 0, 4, -rx * 0.92, 0, 118);
    gk.addColorStop(0.00, 'rgba(22,11,2,0.52)');
    gk.addColorStop(0.42, 'rgba(22,11,2,0.20)');
    gk.addColorStop(1.00, 'rgba(22,11,2,0)');
    ctx.fillStyle = gk;
    ctx.fillRect(-rx - 60, -ry - 60, 2 * rx + 120, 2 * ry + 120);

    const gf = ctx.createRadialGradient(rx * 0.98, -ry * 0.30, 4, rx * 0.98, -ry * 0.30, 92);
    gf.addColorStop(0.00, 'rgba(255,252,240,0.26)');
    gf.addColorStop(0.50, 'rgba(255,248,226,0.10)');
    gf.addColorStop(1.00, 'rgba(255,244,214,0)');
    ctx.fillStyle = gf;
    ctx.fillRect(-rx - 60, -ry - 60, 2 * rx + 120, 2 * ry + 120);

    // the hot spot where the cloth turns into the light
    const hs = ctx.createRadialGradient(rx * 0.60, -ry * 0.88, 2, rx * 0.60, -ry * 0.88, 56);
    hs.addColorStop(0.00, 'rgba(255,255,250,' + (0.30 + 0.18 * sh).toFixed(3) + ')');
    hs.addColorStop(0.45, 'rgba(255,252,240,' + (0.11 + 0.07 * sh).toFixed(3) + ')');
    hs.addColorStop(1.00, 'rgba(255,248,226,0)');
    ctx.fillStyle = hs;
    ctx.fillRect(-rx - 60, -ry - 60, 2 * rx + 120, 2 * ry + 120);

    // the shadow the upper strand throws on the lower one
    ctx.beginPath();
    ctx.moveTo(-rx * 0.4, ry * 0.30);
    ctx.bezierCurveTo(rx * 0.1, ry * 0.62, rx * 0.7, ry * 0.62, rx * 0.98, ry * 0.20);
    ctx.strokeStyle = 'rgba(24,12,2,0.20)';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();

    // the hems: the rolled edges of the cloth
    const hem = (arr, lit) => {
      ctx.beginPath();
      ctx.moveTo(arr[0].x, arr[0].y);
      for (let i = 1; i <= N; i++) ctx.lineTo(arr[i].x, arr[i].y);
      ctx.closePath();
      ctx.strokeStyle = lit ? 'rgba(255,248,232,0.30)' : 'rgba(24,12,2,0.40)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    };
    hem(O, true);
    hem(I, false);
    // the lit inner edge of the opening, where the cloth turns away
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU;
      if (Math.sin(a) < -0.15) continue;
      const x = I[i].x, y = I[i].y;
      if (i === 0 || Math.sin((i - 1) / N * TAU) < -0.15) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,246,224,0.26)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.restore();

    // the shadow the loop drops where it gathers into the knot
    const inner = { x: cx - dir * 40, y: cy + 6 };
    const sg = ctx.createRadialGradient(inner.x, inner.y, 1, inner.x, inner.y, 46);
    sg.addColorStop(0, 'rgba(18,9,2,0.36)');
    sg.addColorStop(1, 'rgba(18,9,2,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(inner.x, inner.y, 46, 34, tilt * dir, 0, TAU);
    ctx.fill();
  }

  /* a hanging tail: a band falling from under the knot to a pointed V-cut end */
  function tail(dir, lag) {
    const n = 26;
    const run = dir > 0 ? 238 : 258;
    const swayT = Math.sin(t * 0.82 + dir * 0.9 + lag) * 3.4 + Math.sin(t * 1.9 + lag) * 1.2;
    const cross = dir > 0 ? -18 : 20;
    const centre = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      centre.push({
        x: dir * (10 + 76 * u) + cross * Math.sin(Math.PI * Math.min(1, u * 1.75))
           + dir * 58 * u * u + Math.sin(u * 2.4 + dir) * 5 + swayT * u * u,
        y: 12 + run * u
      });
    }
    const wide = dir > 0 ? 1.0 : 1.08;
    const halfW = u => (27 + 14 * Math.sin(u * Math.PI * 0.62) - 7 * u) * wide;

    // the cloth as one outline, so the V-cut end is a real edge
    const L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = centre[Math.max(0, i - 1)], b = centre[Math.min(n - 1, i + 1)];
      let tx = b.x - a.x, ty = b.y - a.y;
      const d = Math.hypot(tx, ty) || 1;
      tx /= d; ty /= d;
      const w = halfW(i / (n - 1));
      L.push({ x: centre[i].x - ty * w, y: centre[i].y + tx * w });
      R.push({ x: centre[i].x + ty * w, y: centre[i].y - tx * w });
    }
    const endT = { x: centre[n - 1].x - centre[n - 3].x, y: centre[n - 1].y - centre[n - 3].y };
    const eD = Math.hypot(endT.x, endT.y) || 1;
    endT.x /= eD; endT.y /= eD;
    const cornerL = { x: L[n - 1].x + endT.x * 30, y: L[n - 1].y + endT.y * 30 };
    const cornerR = { x: R[n - 1].x + endT.x * 30, y: R[n - 1].y + endT.y * 30 };
    // the notch of the swallowtail, cut back up between the two points
    const tip = {
      x: centre[n - 1].x + endT.x * 4,
      y: centre[n - 1].y + endT.y * 4
    };
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(L[0].x, L[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(L[i].x, L[i].y);
      ctx.lineTo(cornerL.x, cornerL.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(cornerR.x, cornerR.y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i].x, R[i].y);
      ctx.closePath();
    };

    const mid = centre[Math.floor(n * 0.42)];
    const across = { x: 1, y: 0.06 };
    const span = 46 * wide;
    path();
    const cg = ctx.createLinearGradient(mid.x - across.x * span, mid.y - across.y * span,
                                        mid.x + across.x * span, mid.y + across.y * span);
    cg.addColorStop(0.00, mixc(SATIN.edge, SATIN.deep, 0.7));
    cg.addColorStop(0.12, mixc(SATIN.mid, SATIN.light, 0.55));
    cg.addColorStop(0.26, mixc(SATIN.light, SATIN.crest, 0.55));
    cg.addColorStop(0.48, mixc(SATIN.mid, SATIN.light, 0.35));
    cg.addColorStop(0.76, mixc(SATIN.deep, SATIN.mid, 0.6));
    cg.addColorStop(1.00, mixc(SATIN.edge, SATIN.deep, 0.35));
    ctx.fillStyle = cg;
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillRect(-400, -400, 800, 800);
    fabricGrain(0.012);

    // light down the length: brighter where the cloth falls toward the key
    const lg = ctx.createLinearGradient(centre[0].x, centre[0].y, centre[n - 1].x, centre[n - 1].y);
    lg.addColorStop(0.00, 'rgba(28,14,3,0.42)');
    lg.addColorStop(0.14, 'rgba(28,14,3,0.14)');
    lg.addColorStop(0.40, 'rgba(255,246,224,0.10)');
    lg.addColorStop(0.66, 'rgba(255,246,224,0.05)');
    lg.addColorStop(0.88, 'rgba(28,14,3,0.10)');
    lg.addColorStop(1.00, 'rgba(28,14,3,0.26)');
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = lg;
    ctx.fillRect(-400, -400, 800, 800);
    ctx.restore();

    // the shadow side of the ridge, so the cloth breaks instead of glowing
    ctx.beginPath();
    for (let i = 2; i < n - 2; i++) {
      const t0 = 0.62 + 0.05 * Math.sin(i * 0.5);
      const x = L[i].x + (R[i].x - L[i].x) * t0;
      const y = L[i].y + (R[i].y - L[i].y) * t0;
      if (i === 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(30,16,4,0.14)';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.stroke();

    // one long ridge of the fold, soft and wide, the way satin breaks
    ctx.beginPath();
    for (let i = 2; i < n - 2; i++) {
      const t0 = 0.40 + 0.06 * Math.sin(i * 0.5);
      const x = L[i].x + (R[i].x - L[i].x) * t0;
      const y = L[i].y + (R[i].y - L[i].y) * t0;
      if (i === 2) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(34,19,5,0.13)';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.stroke();

    // the highlight running down the lit side of the cloth
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.beginPath();
    ctx.moveTo(L[3].x + (R[3].x - L[3].x) * 0.22, L[3].y + (R[3].y - L[3].y) * 0.22);
    for (let i = 4; i < n - 2; i++) {
      ctx.lineTo(L[i].x + (R[i].x - L[i].x) * 0.24, L[i].y + (R[i].y - L[i].y) * 0.24);
    }
    ctx.strokeStyle = 'rgba(255,250,238,' + (0.09 + 0.07 * sheen).toFixed(3) + ')';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    path();
    ctx.strokeStyle = 'rgba(255,247,228,0.20)';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    path();
    ctx.strokeStyle = 'rgba(30,16,4,0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  /* the knot: a short band of the same cloth wrapped horizontally across the
     centre, with a soft vertical crease where it turns over. No ball. */
  function knot(sh, wm) {
    contactShadow(0, -26, 78, 34, 0.40);
    contactShadow(0, 28, 74, 32, 0.36);

    const n = 18;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      pts.push({ x: -44 + 88 * u, y: 1 + Math.sin(u * Math.PI) * 2 });
    }
    sweepRibbon(pts, u => 22 * (0.86 + 0.16 * Math.sin(u * Math.PI)), {
      lightSide: { x: 0, y: -1 },
      lightFn: u => 1.02 - 0.30 * Math.abs(u - 0.5) * 2,
      tint: wm,
      folds: 2,
      foldAmp: 0.07,
      spec: 0.26 + 0.16 * sh,
      grain: 0.05,
      edgeLit: 0.26,
      edgeDark: 0.40,
      zSort: false
    });

    // the lit top edge of the wrap and the shadow it throws below
    ctx.beginPath();
    ctx.moveTo(-40, -18);
    ctx.quadraticCurveTo(0, -26, 40, -18);
    ctx.strokeStyle = 'rgba(255,250,236,' + (0.26 + 0.16 * sh).toFixed(3) + ')';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    const und = ctx.createLinearGradient(0, 12, 0, 34);
    und.addColorStop(0.00, 'rgba(20,10,2,0.34)');
    und.addColorStop(1.00, 'rgba(20,10,2,0)');
    ctx.fillStyle = und;
    ctx.fillRect(-46, 12, 92, 24);

    // the crease where the wrap turns over, and the pinch at its centre
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-2, -19);
    ctx.quadraticCurveTo(4, 0, -2, 20);
    ctx.strokeStyle = 'rgba(30,16,4,0.26)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3, -18);
    ctx.quadraticCurveTo(9, 0, 3, 19);
    ctx.strokeStyle = 'rgba(255,248,232,0.20)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    const cin = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    cin.addColorStop(0, 'rgba(26,13,3,0.26)');
    cin.addColorStop(1, 'rgba(26,13,3,0)');
    ctx.fillStyle = cin;
    ctx.fillRect(-40, -30, 80, 60);
    ctx.restore();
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
  // the shadow used to stop dead at y=900, which cut a hard line straight
  // across the satin; fade it out over the stems instead
  const shFade = ctx.createLinearGradient(0, 900, 0, 1010);
  shFade.addColorStop(0.00, 'rgba(0,0,0,0.40)');
  shFade.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = shFade;
  ctx.fillRect(BOUNDS.x, 900, BOUNDS.w, 110);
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
