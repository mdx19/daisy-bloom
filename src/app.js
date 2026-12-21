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

/* traced from the reel's own frames. Points are bow-local design px
   (1080x1920), relative to the knot centre at (548,762). Each part is a
   closed polygon of 44 traced points, at three timestamps, so the tie and
   the sway come from the shapes themselves. */
const BOW_TRACE = [
  { t: 3.0,
    T: [[-57.0,18.0],[-62.3,23.8],[-67.8,29.0],[-74.1,32.5],[-79.3,38.4],[-84.6,44.2],[-90.0,48.2],[-94.0,54.5],[-98.0,60.8],[-93.7,66.0],[-86.6,69.3],[-79.5,72.6],[-72.4,75.9],[-65.2,79.2],[-58.1,82.5],[-50.9,81.5],[-50.1,73.7],[-45.8,68.9],[-43.3,62.7],[-38.0,63.0],[-40.3,69.7],[-42.0,76.7],[-44.9,83.3],[-42.3,90.3],[-43.7,94.7],[-47.2,95.8],[-41.5,101.0],[-40.0,99.5],[-40.5,94.2],[-34.6,91.6],[-32.9,84.9],[-29.9,79.2],[-29.0,72.4],[-29.0,64.5],[-26.1,57.9],[-26.4,51.4],[-28.0,44.0],[-27.3,36.5],[-25.9,30.9],[-24.4,25.4],[-24.9,18.4],[-32.4,18.0],[-40.3,18.0],[-48.1,18.0]],
    R: [[138.0,-103.0],[124.1,-100.5],[110.6,-97.0],[96.0,-95.2],[82.9,-91.0],[70.6,-85.0],[58.0,-79.0],[46.7,-70.5],[42.2,-73.0],[33.1,-62.9],[20.7,-56.7],[12.2,-48.4],[1.4,-38.3],[0.0,-24.2],[0.0,-9.5],[0.3,4.9],[14.3,0.9],[29.0,0.6],[43.7,0.3],[57.9,1.9],[63.2,9.0],[75.9,11.3],[89.4,15.0],[99.6,10.1],[114.4,10.9],[127.3,5.9],[141.6,4.4],[151.0,-1.4],[140.7,-3.0],[133.7,4.2],[120.3,8.0],[113.1,8.6],[106.5,4.5],[114.0,-3.0],[125.6,-9.9],[134.7,-12.7],[148.1,-17.3],[159.8,-24.8],[169.3,-36.0],[174.4,-49.5],[173.6,-64.0],[167.4,-77.0],[160.6,-89.8],[153.4,-102.4]],
    L: [[-82.0,-125.0],[-95.5,-118.3],[-109.0,-111.5],[-124.1,-107.6],[-132.1,-93.9],[-142.2,-82.7],[-151.2,-70.0],[-156.5,-56.9],[-159.0,-41.3],[-155.0,-31.9],[-143.9,-39.1],[-130.5,-35.5],[-133.8,-21.4],[-147.2,-14.0],[-144.3,-4.6],[-129.7,3.1],[-113.7,6.0],[-97.2,6.0],[-80.7,6.0],[-64.2,6.0],[-48.7,8.3],[-58.5,20.1],[-70.0,29.0],[-81.1,40.7],[-71.9,44.0],[-55.4,44.0],[-38.9,44.0],[-28.0,38.5],[-24.5,26.5],[-27.2,12.8],[-16.3,6.8],[-1.0,3.9],[-1.0,-12.5],[-1.0,-29.0],[-3.7,-28.9],[-17.9,-22.4],[-32.1,-27.0],[-32.2,-43.3],[-29.9,-59.2],[-31.2,-72.5],[-36.6,-86.9],[-43.0,-100.0],[-51.4,-113.5],[-65.8,-119.9]],
    K: [[-48.0,10.0],[-50.2,12.2],[-52.5,14.5],[-54.7,16.7],[-56.9,18.9],[-59.2,21.2],[-61.4,23.4],[-63.7,25.7],[-65.9,27.9],[-68.6,29.3],[-71.7,29.9],[-72.0,32.8],[-72.0,36.0],[-70.8,38.0],[-67.7,38.0],[-64.5,38.0],[-61.4,38.0],[-58.2,38.0],[-55.0,38.0],[-51.9,38.0],[-48.7,38.0],[-45.5,38.0],[-42.4,38.0],[-39.2,38.0],[-36.0,38.0],[-32.9,38.0],[-29.7,38.0],[-27.0,37.0],[-24.7,34.7],[-25.2,32.2],[-24.8,29.8],[-23.4,27.6],[-24.3,25.3],[-23.9,23.1],[-25.0,20.4],[-25.0,17.2],[-25.7,14.4],[-28.3,12.5],[-28.0,10.0],[-31.2,10.0],[-34.3,10.0],[-37.5,10.0],[-40.7,10.0],[-43.8,10.0]],
  },
  { t: 3.8,
    T: [[-57.0,18.0],[-70.0,31.2],[-84.6,44.1],[-95.9,58.1],[-108.3,70.4],[-118.2,87.0],[-125.5,101.8],[-133.9,117.7],[-142.6,135.0],[-151.4,150.9],[-160.8,167.2],[-170.0,182.8],[-179.8,199.5],[-189.1,214.1],[-189.9,228.0],[-172.0,223.0],[-168.1,206.1],[-155.5,190.9],[-153.8,202.8],[-153.6,217.8],[-140.0,231.2],[-134.0,249.9],[-131.0,269.3],[-127.4,288.7],[-124.0,307.9],[-116.5,325.0],[-111.7,307.5],[-107.3,289.0],[-103.0,270.0],[-95.7,251.9],[-90.5,233.4],[-84.8,216.6],[-76.8,199.2],[-72.0,181.6],[-64.4,164.3],[-52.7,148.5],[-43.9,130.8],[-41.6,112.4],[-34.1,98.4],[-29.7,80.2],[-28.0,61.0],[-26.2,42.7],[-24.1,24.8],[-36.2,18.0]],
    R: [[143.0,-103.0],[132.6,-99.2],[122.4,-100.0],[111.6,-96.8],[99.6,-95.4],[89.5,-90.5],[77.7,-88.6],[67.9,-84.9],[58.0,-79.0],[49.1,-71.1],[38.4,-70.1],[33.4,-60.7],[23.6,-58.4],[16.4,-48.8],[7.3,-40.8],[0.2,-31.3],[0.0,-19.3],[0.0,-7.2],[0.9,3.7],[12.6,0.9],[24.7,0.3],[36.8,-0.3],[48.9,-0.9],[57.4,7.2],[68.6,10.0],[80.2,12.2],[87.0,10.0],[92.1,11.9],[97.1,8.0],[89.0,2.2],[98.4,-3.8],[106.8,-7.9],[117.7,-10.8],[127.7,-15.8],[139.3,-18.6],[150.2,-22.6],[160.3,-28.4],[168.4,-35.9],[173.0,-46.7],[173.0,-58.8],[169.3,-69.6],[164.6,-79.5],[158.4,-89.3],[152.7,-99.1]],
    L: [[-84.0,-121.0],[-98.1,-115.0],[-112.0,-108.7],[-126.3,-103.0],[-135.3,-91.6],[-140.9,-79.6],[-151.1,-66.8],[-156.3,-53.7],[-157.0,-41.0],[-153.2,-25.7],[-146.9,-38.1],[-131.9,-38.9],[-131.9,-23.4],[-145.3,-14.1],[-142.4,-4.3],[-127.1,1.6],[-111.3,5.0],[-94.9,5.0],[-78.5,5.0],[-62.1,5.0],[-45.7,5.0],[-49.7,12.0],[-59.6,22.1],[-72.4,32.4],[-83.0,43.8],[-66.8,44.0],[-50.4,44.0],[-34.0,44.0],[-25.7,35.7],[-22.7,20.8],[-24.0,8.0],[-8.5,3.7],[-1.0,-4.7],[-1.0,-21.1],[-4.4,-27.7],[-18.6,-21.6],[-32.1,-27.7],[-32.9,-44.1],[-29.9,-59.1],[-30.1,-73.1],[-35.7,-87.4],[-42.6,-100.8],[-52.3,-113.8],[-66.7,-119.7]],
    K: [[-43.0,10.0],[-46.1,10.5],[-49.1,11.1],[-50.8,13.7],[-52.5,16.3],[-55.3,17.0],[-57.6,18.2],[-59.0,21.0],[-60.9,23.0],[-63.5,23.8],[-65.3,26.4],[-67.0,29.0],[-69.9,30.2],[-72.0,31.8],[-72.0,34.9],[-71.9,38.0],[-68.8,38.0],[-65.7,38.0],[-62.6,38.0],[-59.5,38.0],[-56.4,38.0],[-53.3,38.0],[-50.2,38.0],[-47.1,38.0],[-44.0,38.0],[-40.8,38.0],[-37.7,38.0],[-34.6,38.0],[-31.5,38.0],[-28.4,38.0],[-26.1,36.1],[-25.0,33.4],[-25.0,30.3],[-25.0,27.2],[-23.9,24.5],[-22.0,22.0],[-23.2,19.1],[-24.4,16.2],[-25.6,13.4],[-26.8,10.5],[-29.6,10.0],[-32.7,10.0],[-35.8,10.0],[-38.9,10.0]],
  },
  { t: 5.6,
    T: [[-57.0,18.0],[-78.7,40.3],[-101.3,61.7],[-117.1,87.6],[-131.9,112.9],[-140.4,135.5],[-156.5,163.4],[-169.7,187.0],[-182.0,215.9],[-176.3,229.3],[-158.9,202.3],[-154.8,215.8],[-155.8,221.2],[-134.9,242.6],[-128.0,274.2],[-120.6,305.9],[-109.3,319.7],[-101.2,287.2],[-92.2,256.2],[-84.7,225.9],[-72.2,196.2],[-62.9,170.9],[-49.8,155.2],[-42.0,133.5],[-38.1,106.9],[-27.5,83.0],[-15.8,105.5],[-1.2,135.7],[14.5,164.6],[32.3,190.7],[51.4,218.2],[76.8,240.2],[95.6,266.3],[103.0,272.5],[96.6,239.5],[94.1,205.8],[92.0,173.3],[90.7,142.3],[84.5,109.9],[68.4,81.6],[48.1,55.1],[28.9,34.0],[4.3,18.0],[-23.3,20.2]],
    R: [[146.0,-102.0],[135.0,-99.6],[126.6,-97.6],[115.5,-96.0],[103.7,-96.0],[93.7,-91.0],[82.7,-89.5],[73.1,-85.0],[63.8,-81.6],[55.3,-74.3],[45.4,-74.5],[37.1,-66.4],[30.0,-65.5],[21.9,-59.3],[14.0,-52.7],[8.0,-42.7],[0.0,-35.8],[0.0,-24.1],[0.0,-12.3],[0.0,-0.6],[7.0,2.8],[18.6,0.8],[30.3,0.3],[42.0,0.7],[53.6,2.0],[63.2,8.2],[73.0,12.6],[83.4,15.0],[95.2,14.9],[105.9,10.8],[117.6,10.3],[128.8,7.4],[140.2,5.1],[151.3,3.2],[155.5,-7.8],[160.5,-18.1],[166.3,-27.6],[173.0,-37.2],[175.1,-48.7],[176.4,-60.1],[173.0,-71.1],[170.0,-79.6],[163.0,-88.5],[157.4,-98.6]],
    L: [[-76.0,-125.0],[-91.4,-117.1],[-107.4,-111.1],[-123.0,-104.7],[-132.0,-92.9],[-139.3,-82.6],[-148.0,-69.2],[-153.3,-55.0],[-155.8,-38.7],[-151.0,-26.4],[-140.6,-39.2],[-125.0,-37.0],[-128.0,-21.6],[-143.8,-14.0],[-139.0,-4.0],[-122.6,4.0],[-104.4,4.2],[-86.2,4.5],[-68.0,4.7],[-49.9,4.9],[-51.5,13.5],[-64.0,23.9],[-75.3,36.8],[-78.6,44.0],[-60.4,44.0],[-42.2,44.0],[-24.0,44.0],[-5.8,44.0],[-1.0,30.6],[-10.1,24.8],[-24.5,17.2],[-16.6,6.7],[-1.0,1.7],[-1.0,-16.5],[-1.0,-34.7],[-11.3,-25.9],[-20.4,-23.0],[-32.0,-31.4],[-28.7,-48.3],[-28.2,-66.5],[-32.1,-82.1],[-39.7,-96.8],[-45.4,-107.3],[-59.1,-118.1]],
    K: [[-45.0,10.0],[-50.5,11.5],[-54.9,15.2],[-58.4,19.8],[-62.2,23.0],[-64.8,26.5],[-69.7,29.6],[-72.0,34.1],[-70.1,38.0],[-64.3,38.0],[-58.5,38.0],[-52.7,38.0],[-46.9,38.0],[-41.1,38.0],[-35.3,38.0],[-29.5,38.0],[-24.6,36.1],[-21.1,36.5],[-16.1,38.0],[-10.3,38.0],[-4.5,38.0],[1.3,38.0],[7.1,38.0],[12.9,38.0],[18.7,38.0],[24.5,38.0],[29.9,37.1],[27.5,33.6],[23.8,29.4],[21.5,24.1],[16.4,23.0],[13.0,18.8],[9.7,18.9],[4.2,17.1],[1.5,22.0],[-3.7,23.0],[-8.9,25.3],[-13.2,23.0],[-19.0,23.0],[-23.0,19.7],[-26.0,14.7],[-26.6,10.0],[-32.4,10.0],[-38.2,10.0]],
  },
];

/* the bow's inside, sampled straight off the reel frame: a 130 x 162 grid of
   3px cells in bow-local space, 56-colour palette. This is the frame's own
   creases, highlights and stipple, not a model of them. */
const BOWTEX = { x: -200, y: -140, step: 3, w: 130, h: 162, n: 56, data: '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' };

/* ---------- satin ribbon, traced and sampled from the reel ----------
   The silhouette is a polygon traced off the reel's own frames (BOW_TRACE,
   44 points per part, three timestamps). The inside is the reel's own pixels:
   a grid sampled straight off the frame in bow-local space (BOWTEX), so the
   creases, the crests, the hard edges and the stipple are the frame's, not a
   model of them. Motion still comes from the traced shapes: the parts morph
   between the traced keyframes and the texture stays registered to the bow,
   so the folds travel with the cloth. */

const BOWX = 548, BOWY = 762;   // knot centre in the reel, design px

/* the sampled frame, decoded once into an offscreen canvas */
const BOWIMG = (function () {
  const T = BOWTEX;
  const raw = atob(T.data);
  const n = T.n * 3;
  const pal = new Uint8Array(n);
  for (let i = 0; i < n; i++) pal[i] = raw.charCodeAt(i);
  const px = new Uint8ClampedArray(T.w * T.h * 4);
  for (let i = 0; i < T.w * T.h; i++) {
    const k = raw.charCodeAt(n + i) * 3;
    px[i * 4] = pal[k];
    px[i * 4 + 1] = pal[k + 1];
    px[i * 4 + 2] = pal[k + 2];
    px[i * 4 + 3] = 255;
  }
  const c = document.createElement('canvas');
  c.width = T.w;
  c.height = T.h;
  c.getContext('2d').putImageData(new ImageData(px, T.w, T.h), 0, 0);
  return c;
})();

/* the sampled grid, drawn in bow-local coordinates */
function bowTex() {
  const T = BOWTEX;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(BOWIMG, T.x, T.y, T.w * T.step, T.h * T.step);
}

/* one reusable buffer per part: 44 points is 88 floats */
const BOWBUF = { T: new Float32Array(88), L: new Float32Array(88), R: new Float32Array(88), K: new Float32Array(88) };

/* interpolate the traced shape for this part at time t */
function bowShape(part, t) {
  const A = BOW_TRACE, n = A.length, buf = BOWBUF[part];
  let i = 0;
  while (i < n - 2 && t > A[i + 1].t) i++;
  if (t <= A[0].t || t >= A[n - 1].t) {
    const src = t <= A[0].t ? A[0][part] : A[n - 1][part];
    for (let j = 0; j < src.length; j++) { buf[j * 2] = src[j][0]; buf[j * 2 + 1] = src[j][1]; }
    return buf;
  }
  const a = A[i], b = A[i + 1];
  const f = (t - a.t) / (b.t - a.t);
  const p = a[part], q = b[part];
  for (let j = 0; j < p.length; j++) {
    buf[j * 2] = p[j][0] + (q[j][0] - p[j][0]) * f;
    buf[j * 2 + 1] = p[j][1] + (q[j][1] - p[j][1]) * f;
  }
  return buf;
}

/* closed smooth path through the traced points: the points are the control
   points and the path passes through their midpoints, which takes the
   sampling facets off a 44-point trace without moving the silhouette */
function bowPath(buf, sx, sy) {
  const n = buf.length;
  let px = (buf[n - 2] + buf[0]) * 0.5, py = (buf[n - 1] + buf[1]) * 0.5;
  ctx.beginPath();
  ctx.moveTo(px * sx, py * sy);
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    ctx.quadraticCurveTo(buf[i] * sx, buf[i + 1] * sy,
      (buf[i] + buf[j]) * 0.5 * sx, (buf[i + 1] + buf[j + 1]) * 0.5 * sy);
  }
  ctx.closePath();
}

/* the sampled texture already carries the frame's own dark edge, so no rim
   stroke is drawn: a stroke here would put a hard line where the frame has a
   dithered one */
function bowRim() {}

function drawBow(t, appear, gold) {
  const sway = Math.sin(t * 0.62) * 0.008 + Math.sin(t * 1.31 + 1.1) * 0.004;
  const lift = Math.sin(t * 0.83 + 0.4) * 1.6;

  ctx.save();
  /* everything below is in bow-local coordinates: the knot is the origin */
  ctx.translate(BOWX, BOWY + lift);
  ctx.rotate(sway);

  /* the shadow the knot and the tails throw on the stems */
  ctx.save();
  const sh = ctx.createRadialGradient(0, 34, 6, 0, 34, 96);
  sh.addColorStop(0, 'rgba(0,0,0,0.34)');
  sh.addColorStop(0.6, 'rgba(0,0,0,0.13)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(-120, -40, 240, 200);
  ctx.restore();

  /* ---- tails, behind everything ---- */
  /* the reel's tails are still stubs at 3.0 and only reach their full
     length by 3.8: the ramp follows those two frames */
  const grow = smoothstep(2.85, 3.75, t);
  if (grow > 0.001) {
    ctx.save();
    ctx.translate(0, 20);
    ctx.scale(0.72 + 0.28 * grow, 0.06 + 0.94 * grow);
    ctx.translate(0, -20);
    bowPath(bowShape('T', 5.6), 1, 1);
    ctx.save();
    ctx.clip();
    bowTex();
    ctx.restore();
    bowRim();
    ctx.restore();
  }

  /* ---- the two loops ---- */
  const openL = smoothstep(2.26, 2.78, t);
  if (openL > 0.001) {
    ctx.save();
    ctx.translate(0, -26);
    ctx.scale(0.72 + 0.28 * openL, 0.72 + 0.28 * openL);
    ctx.translate(0, 26);
    /* the two loops abut at the knot: fill the 1-2px gap between their inner
       edges with the same sampled texture, in the same coordinates, so the
       join carries the frame's own centre crease instead of a hairline */
    ctx.save();
    ctx.beginPath();
    ctx.rect(-7, -52, 14, 74);
    ctx.clip();
    bowTex();
    ctx.restore();
    for (const side of [0, 1]) {
      bowPath(bowShape(side ? 'R' : 'L', t), 1, 1);
      ctx.save();
      ctx.clip();
      bowTex();
      ctx.restore();
      bowRim();
    }
    ctx.restore();
  }

  /* ---- the knot: a small dark wrap the loops close over ---- */
  ctx.save();
  /* the knot is traced at its 5.6 size: it must reach 1.0 by then, or the
     loops' bright inner ends show through the junction as a seam */
  const kg = smoothstep(2.9, 4.2, t);
  ctx.translate(0, 14);
  ctx.scale(0.84 + 0.16 * kg, 0.72 + 0.28 * kg);
  ctx.translate(0, -14);
  bowPath(bowShape('K', t), 1, 1);
  ctx.save();
  ctx.clip();
  bowTex();
  ctx.restore();
  bowRim();
  ctx.restore();

  ctx.restore();
}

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

  drawBow(t, smoothstep(2.30, 2.80, t), warmMix);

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
