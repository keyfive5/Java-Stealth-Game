// All artwork is generated at boot into offscreen canvases. Nothing is loaded
// from disk, so the whole game ships as text and still looks hand-drawn.
//
// Convention: every character sprite is drawn facing +X (to the right) and
// rotated at blit time.

import { hash2, TAU } from './math.js';

function surface(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  return { canvas: c, ctx, w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// --------------------------------------------------------------- characters

/**
 * A top-down operative. `palette` swaps the faction colours, `pose` bends the
 * arms, and `carry` picks the silhouette of what they are holding.
 */
function drawOperative(ctx, cx, cy, s, palette, pose = 0, carry = 'knife') {
  const P = palette;
  const swing = Math.sin(pose) * 0.32;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  // Contact shadow
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath();
  ctx.ellipse(1.5, 2.5, 15, 13, 0, 0, TAU);
  ctx.fill();

  // Legs read as two dark wedges behind the torso.
  ctx.fillStyle = P.legs;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.18 + swing * side * 0.5));
    roundRect(ctx, -9, side * 3.4 - 3.2, 15, 6.4, 3);
    ctx.fill();
    ctx.restore();
  }

  // Torso
  const torso = ctx.createLinearGradient(-10, -11, 8, 11);
  torso.addColorStop(0, P.torsoLight);
  torso.addColorStop(1, P.torso);
  ctx.fillStyle = torso;
  roundRect(ctx, -11, -11, 22, 22, 8);
  ctx.fill();
  ctx.strokeStyle = P.outline;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Chest rig / harness straps
  ctx.strokeStyle = P.rig;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, -9.5); ctx.lineTo(2.5, 0); ctx.lineTo(-2, 9.5);
  ctx.stroke();
  ctx.fillStyle = P.rig;
  roundRect(ctx, -8.5, -4.5, 5, 9, 1.6);
  ctx.fill();

  // Arms, forward and slightly apart, swinging with the walk cycle.
  ctx.fillStyle = P.arm;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side * (0.42 - swing * side * 0.28));
    roundRect(ctx, 2, side * 6 - 3, 13, 6, 3);
    ctx.fill();
    ctx.restore();
  }

  // Weapon
  ctx.save();
  ctx.rotate(0.42 - swing * 0.28);
  if (carry === 'knife') {
    ctx.fillStyle = '#20262e';
    roundRect(ctx, 12, 3.4, 5, 3.2, 1.2);
    ctx.fill();
    const blade = ctx.createLinearGradient(16, 0, 27, 0);
    blade.addColorStop(0, '#8fa3b4');
    blade.addColorStop(0.5, '#eaf4ff');
    blade.addColorStop(1, '#b9cbdb');
    ctx.fillStyle = blade;
    ctx.beginPath();
    ctx.moveTo(16.5, 3.4);
    ctx.lineTo(27.5, 4.4);
    ctx.lineTo(16.5, 6.6);
    ctx.closePath();
    ctx.fill();
  } else if (carry === 'rifle') {
    ctx.fillStyle = '#161b22';
    roundRect(ctx, 6, 3.2, 22, 3.6, 1.4);
    ctx.fill();
    ctx.fillStyle = '#2a323d';
    roundRect(ctx, 9, 6, 6, 4, 1.4);
    ctx.fill();
    ctx.fillStyle = '#0e1218';
    roundRect(ctx, 26, 3.8, 4, 2.4, 1);
    ctx.fill();
  } else if (carry === 'pistol') {
    ctx.fillStyle = '#1b2129';
    roundRect(ctx, 11, 3.2, 11, 3.4, 1.2);
    ctx.fill();
    roundRect(ctx, 12, 5.6, 3.4, 5, 1.2);
    ctx.fill();
  }
  ctx.restore();

  // Head / helmet
  const head = ctx.createRadialGradient(-2, -2, 1, 0, 0, 10);
  head.addColorStop(0, P.headLight);
  head.addColorStop(1, P.head);
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(0, 0, 9.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = P.outline;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Visor slit, always on the facing edge - this is what sells the direction.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 9.2, -0.95, 0.95);
  ctx.lineTo(0, 0);
  ctx.clip();
  ctx.fillStyle = P.visor;
  ctx.fillRect(4.2, -9, 6, 18);
  ctx.restore();
  ctx.strokeStyle = P.visorGlow;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, 8.6, -0.8, 0.8);
  ctx.stroke();

  ctx.restore();
}

const PAL = {
  zee: {
    torso: '#141d29', torsoLight: '#28394d', legs: '#0d141d', arm: '#1b2635',
    rig: '#0a0f16', head: '#16202c', headLight: '#33475e', outline: '#050810',
    visor: '#54e6c8', visorGlow: 'rgba(84,230,200,.75)',
  },
  guard: {
    torso: '#3a3527', torsoLight: '#5d5540', legs: '#241f16', arm: '#453e2d',
    rig: '#1a170f', head: '#3f3a2a', headLight: '#645b42', outline: '#0d0b06',
    visor: '#ffb340', visorGlow: 'rgba(255,179,64,.7)',
  },
  boss: {
    torso: '#2b1520', torsoLight: '#54263a', legs: '#1a0d13', arm: '#3a1c2a',
    rig: '#12070c', head: '#331824', headLight: '#5e2c42', outline: '#0a0407',
    visor: '#ff4d5e', visorGlow: 'rgba(255,77,94,.8)',
  },
};

function bakeCharacter(palette, carry, pose, scale) {
  const s = surface(72, 72);
  drawOperative(s.ctx, 36, 36, scale, palette, pose, carry);
  return s.canvas;
}

function bakeDowned(palette) {
  const s = surface(72, 72);
  const ctx = s.ctx;
  ctx.save();
  ctx.translate(36, 36);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 12, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = palette.torso;
  roundRect(ctx, -18, -7, 34, 14, 7);
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = palette.head;
  ctx.beginPath();
  ctx.arc(-19, 0, 8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.legs;
  roundRect(ctx, 12, -8, 12, 5.5, 2.6);
  ctx.fill();
  roundRect(ctx, 12, 2.5, 12, 5.5, 2.6);
  ctx.fill();
  ctx.restore();
  return s.canvas;
}

// ------------------------------------------------------------------ tiles

/** Poured-concrete interior floor with grime, joints and a faint grid. */
function bakeConcrete() {
  const S = 256;
  const s = surface(S, S);
  const ctx = s.ctx;
  ctx.fillStyle = '#3d4a5b';
  ctx.fillRect(0, 0, S, S);

  // Value noise speckle
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = hash2(x, y) * 0.5 + hash2(x >> 2, y >> 2) * 0.5;
      const v = (n - 0.5) * 26;
      const i = (y * S + x) * 4;
      d[i] += v; d[i + 1] += v; d[i + 2] += v;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Broad stains
  for (let i = 0; i < 14; i++) {
    const x = hash2(i, 91) * S, y = hash2(i, 17) * S, r = 14 + hash2(i, 5) * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(10,14,19,${0.1 + hash2(i, 3) * 0.16})`);
    g.addColorStop(1, 'rgba(10,14,19,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Slab joints
  ctx.strokeStyle = 'rgba(0,0,0,.34)';
  ctx.lineWidth = 2;
  for (const p of [0, 128]) {
    ctx.beginPath();
    ctx.moveTo(p + 0.5, 0); ctx.lineTo(p + 0.5, S);
    ctx.moveTo(0, p + 0.5); ctx.lineTo(S, p + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.035)';
  ctx.lineWidth = 1;
  for (const p of [1, 129]) {
    ctx.beginPath();
    ctx.moveTo(p + 1.5, 0); ctx.lineTo(p + 1.5, S);
    ctx.moveTo(0, p + 1.5); ctx.lineTo(S, p + 1.5);
    ctx.stroke();
  }
  return s.canvas;
}

/** Outdoor dirt-and-scrub ground for the approach. */
function bakeGround() {
  const S = 256;
  const s = surface(S, S);
  const ctx = s.ctx;
  ctx.fillStyle = '#1a2119';
  ctx.fillRect(0, 0, S, S);

  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = hash2(x >> 1, y >> 1) * 0.6 + hash2(x, y) * 0.4;
      const i = (y * S + x) * 4;
      d[i] += (n - 0.5) * 20;
      d[i + 1] += (n - 0.5) * 30;
      d[i + 2] += (n - 0.5) * 16;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Tufts of scrub
  for (let i = 0; i < 220; i++) {
    const x = hash2(i, 41) * S, y = hash2(i, 77) * S;
    const h = 3 + hash2(i, 12) * 5;
    ctx.strokeStyle = `rgba(${60 + hash2(i, 2) * 40 | 0},${86 + hash2(i, 9) * 46 | 0},52,.5)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash2(i, 6) - 0.5) * 4, y - h);
    ctx.stroke();
  }
  return s.canvas;
}

/**
 * A shipping-container face. Drawn once at a fixed size and stretched per
 * wall rectangle, with corrugation frequency chosen from the rect's width.
 */
function bakeContainer(tint) {
  const W = 128, H = 128;
  const s = surface(W, H);
  const ctx = s.ctx;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, tint.top);
  g.addColorStop(0.55, tint.mid);
  g.addColorStop(1, tint.bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Corrugated ribs
  for (let x = 6; x < W; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,.055)';
    ctx.fillRect(x, 0, 3, H);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(x + 3, 0, 3, H);
  }
  // Rust bloom
  for (let i = 0; i < 10; i++) {
    const x = hash2(i, 33) * W, y = hash2(i, 71) * H, r = 5 + hash2(i, 8) * 16;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(122,68,36,${0.14 + hash2(i, 4) * 0.16})`);
    rg.addColorStop(1, 'rgba(122,68,36,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return s.canvas;
}

/** Weathered brick, used for the approach's perimeter wall. */
function bakeBrick() {
  const W = 128, H = 128;
  const s = surface(W, H);
  const ctx = s.ctx;
  ctx.fillStyle = '#2a2622';
  ctx.fillRect(0, 0, W, H);
  const bw = 32, bh = 16;
  for (let row = 0, y = 0; y < H; y += bh, row++) {
    for (let x = (row % 2 ? -bw / 2 : 0); x < W; x += bw) {
      const n = hash2(x, y);
      ctx.fillStyle = `rgb(${58 + n * 26 | 0},${44 + n * 18 | 0},${38 + n * 14 | 0})`;
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fillRect(x + 1.5, y + 1.5, bw - 3, 1.5);
    }
  }
  return s.canvas;
}

// ------------------------------------------------------------------ props

function bakeIntel() {
  const s = surface(40, 40);
  const ctx = s.ctx;
  ctx.translate(20, 20);
  ctx.fillStyle = 'rgba(84,230,200,.16)';
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#0f2b28';
  roundRect(ctx, -8, -10, 16, 20, 2.5);
  ctx.fill();
  ctx.strokeStyle = '#54e6c8';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#54e6c8';
  for (let i = 0; i < 3; i++) ctx.fillRect(-5, -6 + i * 5, 10, 2);
  ctx.fillStyle = 'rgba(84,230,200,.55)';
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) ctx.fillRect(sx * 8, -6 + i * 5, 3, 1.6);
  return s.canvas;
}

function bakeKeycard() {
  const s = surface(48, 48);
  const ctx = s.ctx;
  ctx.translate(24, 24);
  ctx.fillStyle = 'rgba(255,179,64,.16)';
  ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
  ctx.save();
  ctx.rotate(-0.22);
  const g = ctx.createLinearGradient(-13, -9, 13, 9);
  g.addColorStop(0, '#c98a24');
  g.addColorStop(1, '#ffd486');
  ctx.fillStyle = g;
  roundRect(ctx, -13, -9, 26, 18, 3);
  ctx.fill();
  ctx.strokeStyle = '#6b4610';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,18,4,.75)';
  ctx.fillRect(-13, -4.5, 26, 4);
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  ctx.fillRect(-9, 2, 11, 2);
  ctx.fillRect(-9, 5.5, 7, 2);
  ctx.restore();
  return s.canvas;
}

function bakeHatch(kind) {
  const s = surface(120, 120);
  const ctx = s.ctx;
  ctx.translate(60, 60);

  ctx.fillStyle = 'rgba(84,230,200,.10)';
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();

  ctx.fillStyle = '#070a0e';
  roundRect(ctx, -34, -34, 68, 68, 6);
  ctx.fill();
  ctx.strokeStyle = '#54e6c8';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(84,230,200,.85)';
  ctx.lineWidth = 3;
  if (kind === 'ladder') {
    ctx.beginPath();
    ctx.moveTo(-14, -26); ctx.lineTo(-14, 26);
    ctx.moveTo(14, -26); ctx.lineTo(14, 26);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    for (let y = -19; y <= 20; y += 13) {
      ctx.beginPath(); ctx.moveTo(-14, y); ctx.lineTo(14, y); ctx.stroke();
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const o = -22 + i * 13;
      ctx.beginPath();
      ctx.moveTo(-24 + i * 5, o + 13);
      ctx.lineTo(-24 + i * 5, o);
      ctx.lineTo(24, o);
      ctx.stroke();
      ctx.globalAlpha = 0.55;
    }
    ctx.globalAlpha = 1;
  }
  // Corner ticks
  ctx.strokeStyle = 'rgba(84,230,200,.55)';
  ctx.lineWidth = 2;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(sx * 44, sy * 30); ctx.lineTo(sx * 44, sy * 44); ctx.lineTo(sx * 30, sy * 44);
    ctx.stroke();
  }
  return s.canvas;
}

function bakeEmitter() {
  const s = surface(32, 32);
  const ctx = s.ctx;
  ctx.translate(16, 16);
  ctx.fillStyle = '#1b1116';
  roundRect(ctx, -7, -9, 14, 18, 3);
  ctx.fill();
  ctx.strokeStyle = '#54202c';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ff4d5e';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,77,94,.35)';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
  return s.canvas;
}

function bakeRock() {
  const s = surface(320, 320);
  const ctx = s.ctx;
  ctx.translate(160, 160);
  const pts = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const r = 108 + hash2(i, 23) * 40;
    pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]);
  }
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + 6, y + 10) : ctx.moveTo(x + 6, y + 10)));
  ctx.closePath();
  ctx.fill();

  const g = ctx.createLinearGradient(-90, -90, 90, 110);
  g.addColorStop(0, '#2c3138');
  g.addColorStop(0.5, '#1e232a');
  g.addColorStop(1, '#14181d');
  ctx.fillStyle = g;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Facets
  ctx.strokeStyle = 'rgba(255,255,255,.07)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = pts[i * 2 % n], b = pts[(i * 2 + 4) % n];
    ctx.beginPath();
    ctx.moveTo(a[0] * 0.9, a[1] * 0.9);
    ctx.lineTo(b[0] * 0.35, b[1] * 0.35);
    ctx.stroke();
  }
  return s.canvas;
}

/** Soft radial falloff used for every light in the game. */
function bakeGlow(color) {
  const S = 256;
  const s = surface(S, S);
  const g = s.ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, color.replace('ALPHA', '0.95'));
  g.addColorStop(0.35, color.replace('ALPHA', '0.42'));
  g.addColorStop(0.72, color.replace('ALPHA', '0.12'));
  g.addColorStop(1, color.replace('ALPHA', '0'));
  s.ctx.fillStyle = g;
  s.ctx.fillRect(0, 0, S, S);
  return s.canvas;
}

// ------------------------------------------------------------------ export

export const ART = {};

export function buildArt() {
  ART.zee = [0, 1, 2, 3].map((i) => bakeCharacter(PAL.zee, 'knife', (i / 4) * TAU, 1));
  ART.zeeStab = bakeCharacter(PAL.zee, 'knife', 0, 1.08);
  ART.guard = [0, 1, 2, 3].map((i) => bakeCharacter(PAL.guard, 'rifle', (i / 4) * TAU, 1));
  ART.boss = [0, 1, 2, 3].map((i) => bakeCharacter(PAL.boss, 'pistol', (i / 4) * TAU, 1.16));
  ART.guardDown = bakeDowned(PAL.guard);
  ART.bossDown = bakeDowned(PAL.boss);

  ART.concrete = bakeConcrete();
  ART.ground = bakeGround();
  ART.container = bakeContainer({ top: '#77879c', mid: '#5a6775', bot: '#3b4550' });
  ART.containerWarm = bakeContainer({ top: '#7d7057', mid: '#5f5341', bot: '#3f3629' });
  ART.brick = bakeBrick();

  ART.intel = bakeIntel();
  ART.keycard = bakeKeycard();
  ART.ladder = bakeHatch('ladder');
  ART.stairs = bakeHatch('stairs');
  ART.emitter = bakeEmitter();
  ART.rock = bakeRock();

  ART.glowCyan = bakeGlow('rgba(84,230,200,ALPHA)');
  ART.glowAmber = bakeGlow('rgba(255,179,64,ALPHA)');
  ART.glowRed = bakeGlow('rgba(255,77,94,ALPHA)');
  ART.glowWhite = bakeGlow('rgba(255,244,214,ALPHA)');
  return ART;
}
