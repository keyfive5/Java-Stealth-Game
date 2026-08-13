// Draw pipeline.
//
// Order matters: ground, wall bodies, props, guard cones, actors, the darkness
// pass (which is punched through by the player's own line of sight), then the
// beam and particles on top so they stay readable inside shadow.

import { ART } from './art.js';
import { TAU, clamp, visibilityPolygon } from './math.js';
import { GuardState, CONE_FOV, PLAYER_R } from './world.js';
import { WORLD_W, WORLD_H } from './levels.js';

const PLAYER_LIGHT = 300;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dark = document.createElement('canvas');
    this.dark.width = WORLD_W;
    this.dark.height = WORLD_H;
    this.darkCtx = this.dark.getContext('2d');
    this.concrete = null;
    this.ground = null;
    this.quality = 'high';
  }

  _patterns() {
    if (!this.concrete) {
      this.concrete = this.ctx.createPattern(ART.concrete, 'repeat');
      this.ground = this.ctx.createPattern(ART.ground, 'repeat');
    }
  }

  draw(world, t, opts = {}) {
    const ctx = this.ctx;
    this._patterns();

    ctx.save();
    if (world.shake > 0.002) {
      const s = world.shake * 9;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    // Environment first, then the darkness pass, then everything the player
    // has to read to survive - cones, guards, the beam - painted on top of it.
    this._ground(world);
    this._decor(world);
    this._lamps(world, t);
    this._props(world, t);
    this._walls(world);
    this._darkness(world, t);
    this._cones(world, t);
    this._actors(world, t);
    this._beam(world, t);
    this._particles(world);
    this._markers(world, t, opts);

    ctx.restore();

    if (world.status === 'failed') this._failWash(world);
  }

  // ---------------------------------------------------------------- layers

  _ground(world) {
    const ctx = this.ctx;
    ctx.fillStyle = world.level.outdoor ? this.ground : this.concrete;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Vignette so the arena edges fall away.
    const g = ctx.createRadialGradient(
      WORLD_W / 2, WORLD_H / 2, WORLD_H * 0.35,
      WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  _decor(world) {
    const ctx = this.ctx;
    for (const [x, y] of world.level.decor) {
      ctx.drawImage(ART.rock, x - 160, y - 160);
    }
  }

  /**
   * Overhead lamps. Placed deterministically wherever there is open floor, so
   * the arena reads as a lit space instead of a flat field, and so shadow is
   * somewhere you can deliberately move through.
   */
  _lampsFor(world) {
    if (this._lampLevel === world.level.id) return this._lampCache;
    const lamps = [];
    const STEP = 224;
    for (let y = STEP * 0.55; y < WORLD_H; y += STEP) {
      for (let x = STEP * 0.55; x < WORLD_W; x += STEP) {
        // Anywhere there is open floor beneath the fixture.
        const clear = !world.walls.some(([rx, ry, rw, rh]) =>
          x > rx - 16 && x < rx + rw + 16 && y > ry - 16 && y < ry + rh + 16);
        if (clear) lamps.push({ x, y, r: 178, seed: (x * 31 + y * 17) % 100 });
      }
    }
    this._lampLevel = world.level.id;
    this._lampCache = lamps;
    return lamps;
  }

  _lamps(world, t) {
    const ctx = this.ctx;
    // Outside it is a handful of sodium floodlights, not a strip-lit interior.
    const out = world.level.outdoor;
    const warm = out ? '255,186,104' : '255,240,214';
    const peak = out ? 0.22 : 0.42;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this._lampsFor(world)) {
      // A couple of the fixtures are on their way out.
      const f = l.seed % 17 === 0 ? 0.7 + Math.sin(t * 19 + l.seed) * 0.18 : 1;
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(${warm},${peak * f})`);
      g.addColorStop(0.28, `rgba(${warm},${peak * 0.6 * f})`);
      g.addColorStop(0.65, `rgba(${warm},${peak * 0.24 * f})`);
      g.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);

      // The fixture itself, so every pool has a visible source.
      const c = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 15);
      c.addColorStop(0, `rgba(255,255,248,${(out ? 0.55 : 0.85) * f})`);
      c.addColorStop(1, `rgba(${warm},0)`);
      ctx.fillStyle = c;
      ctx.fillRect(l.x - 15, l.y - 15, 30, 30);
    }
    ctx.restore();
  }

  _walls(world) {
    const ctx = this.ctx;
    const tex = world.level.outdoor ? ART.brick : ART.container;
    for (const [x, y, w, h] of world.walls) {
      // Drop shadow first, offset toward the arena centre for fake height.
      const ox = (x + w / 2 - WORLD_W / 2) * 0.016;
      const oy = (y + h / 2 - WORLD_H / 2) * 0.016;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(x + ox - 2, y + oy - 2, w + 4, h + 4);

      // Body: the texture is stretched per-rect but kept roughly square by
      // drawing it in ~90px chunks, which is the original crate footprint.
      const step = 90;
      for (let sy = 0; sy < h; sy += step) {
        for (let sx = 0; sx < w; sx += step) {
          const cw = Math.min(step, w - sx), ch = Math.min(step, h - sy);
          ctx.drawImage(tex, 0, 0, (cw / step) * 128, (ch / step) * 128,
            x + sx, y + sy, cw, ch);
        }
      }

      // Top bevel + base line give the block volume and, more importantly,
      // keep wall edges legible once the darkness pass lands on top.
      ctx.fillStyle = 'rgba(255,255,255,.20)';
      ctx.fillRect(x, y, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      ctx.fillRect(x, y, 3, h);
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(x, y + h - 5, w, 5);
      ctx.strokeStyle = 'rgba(8,11,16,.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    }
  }

  _props(world, t) {
    const ctx = this.ctx;

    if (world.goal) {
      const open = world.goalOpen;
      ctx.save();
      ctx.globalAlpha = open ? 0.85 + Math.sin(t * 3) * 0.12 : 0.3;
      const img = world.goalKind === 'ladder' ? ART.ladder : ART.stairs;
      ctx.drawImage(img, world.goal.x - 60, world.goal.y - 60);
      ctx.restore();
      if (open) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.25 + Math.sin(t * 3) * 0.1;
        ctx.drawImage(ART.glowCyan, world.goal.x - 110, world.goal.y - 110, 220, 220);
        ctx.restore();
      }
    }

    for (const c of world.intel) {
      if (c.taken) continue;
      const bob = Math.sin(t * 2.4 + c.bob) * 3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.4;
      ctx.drawImage(ART.glowCyan, c.x - 44, c.y - 44 + bob, 88, 88);
      ctx.restore();
      ctx.drawImage(ART.intel, c.x - 20, c.y - 20 + bob);
    }

    const k = world.keycard;
    if (k && !k.taken) {
      const bob = Math.sin(t * 2 + 1) * 3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.45;
      ctx.drawImage(ART.glowAmber, k.x - 56, k.y - 56 + bob, 112, 112);
      ctx.restore();
      ctx.drawImage(ART.keycard, k.x - 24, k.y - 24 + bob);
    }
  }

  /**
   * Guard cones are drawn as real visibility polygons, so they wrap around
   * corners and get cut short by cover.
   */
  _cones(world, t) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const g of world.guards) {
      if (!g.alive) continue;
      const range = g.range;
      const segs = world.cullSegmentsNear(g.x, g.y, range);
      const poly = visibilityPolygon(
        g.x, g.y, range, g.facing - CONE_FOV / 2, g.facing + CONE_FOV / 2,
        segs, this.quality === 'high' ? 14 : 7);
      g.cone = poly;

      const hot = g.detect;
      const grad = ctx.createRadialGradient(g.x, g.y, 6, g.x, g.y, range);
      const base = hot > 0.02
        ? [255, 90 + (1 - hot) * 80 | 0, 70]
        : [255, 179, 64];
      const a0 = 0.3 + hot * 0.34;
      grad.addColorStop(0, `rgba(${base[0]},${base[1]},${base[2]},${a0})`);
      grad.addColorStop(0.55, `rgba(${base[0]},${base[1]},${base[2]},${a0 * 0.45})`);
      grad.addColorStop(1, `rgba(${base[0]},${base[1]},${base[2]},0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ctx.lineTo(poly[i], poly[i + 1]);
      ctx.closePath();
      ctx.fill();

      // A brighter rim traces the edge of what the guard can actually see.
      ctx.strokeStyle = `rgba(${base[0]},${base[1]},${base[2]},${0.2 + hot * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  _actors(world, t) {
    const ctx = this.ctx;

    // Downed bodies sit underneath everyone still standing.
    for (const g of world.guards) {
      if (g.alive) continue;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.facing);
      ctx.globalAlpha = 0.92;
      ctx.drawImage(g.boss ? ART.bossDown : ART.guardDown, -36, -36);
      ctx.restore();
    }

    for (const g of world.guards) {
      if (!g.alive) continue;
      const frames = g.boss ? ART.boss : ART.guard;
      const f = frames[Math.floor(g.bob * 0.8) % frames.length];
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.facing);
      ctx.drawImage(f, -36, -36);
      ctx.restore();

      // Status pip above the head.
      if (g.state === GuardState.SUSPICIOUS || g.state === GuardState.ALERT) {
        this._pip(g.x, g.y - 30, g.detect >= 1 ? '#ff4d5e' : '#ffb340', '!', t);
      } else if (g.state === GuardState.SEARCH) {
        this._pip(g.x, g.y - 30, '#9ad4ff', '?', t);
      }
    }

    const p = world.player;
    if (p.alive || world.status === 'cleared') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.facing);
      const img = p.stabTimer > 0
        ? ART.zeeStab
        : ART.zee[Math.floor(p.walkPhase) % ART.zee.length];
      ctx.drawImage(img, -36, -36);
      ctx.restore();

      if (p.stabTimer > 0) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.facing);
        ctx.strokeStyle = `rgba(234,244,255,${p.stabTimer * 3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 34, -0.8, 0.8);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  _pip(x, y, color, glyph, t) {
    const ctx = this.ctx;
    const s = 1 + Math.sin(t * 12) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(6,9,14,.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 15px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 0, 1);
    ctx.restore();
  }

  /**
   * Darkness pass. Everything is dimmed, then the player's own visibility
   * polygon is erased out of the dim layer so you light what you can see.
   */
  _darkness(world, t) {
    const d = this.darkCtx;
    const p = world.player;
    d.globalCompositeOperation = 'source-over';
    d.fillStyle = world.level.outdoor ? 'rgba(4,7,12,.42)' : 'rgba(4,7,12,.48)';
    d.clearRect(0, 0, WORLD_W, WORLD_H);
    d.fillRect(0, 0, WORLD_W, WORLD_H);

    // Lamps burn part of the gloom away underneath them.
    d.globalCompositeOperation = 'destination-out';
    const punch = world.level.outdoor ? 0.5 : 0.86;
    for (const l of this._lampsFor(world)) {
      const lg = d.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      lg.addColorStop(0, `rgba(0,0,0,${punch})`);
      lg.addColorStop(0.5, `rgba(0,0,0,${punch * 0.58})`);
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = lg;
      d.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    d.globalCompositeOperation = 'source-over';

    const segs = world.cullSegmentsNear(p.x, p.y, PLAYER_LIGHT);
    const poly = visibilityPolygon(p.x, p.y, PLAYER_LIGHT, 0, TAU, segs,
      this.quality === 'high' ? 44 : 22);

    d.save();
    d.beginPath();
    d.moveTo(poly[0], poly[1]);
    for (let i = 2; i < poly.length; i += 2) d.lineTo(poly[i], poly[i + 1]);
    d.closePath();
    d.clip();
    d.globalCompositeOperation = 'destination-out';
    const g = d.createRadialGradient(p.x, p.y, 12, p.x, p.y, PLAYER_LIGHT);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,.82)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.fillRect(p.x - PLAYER_LIGHT, p.y - PLAYER_LIGHT, PLAYER_LIGHT * 2, PLAYER_LIGHT * 2);
    d.restore();

    this.ctx.drawImage(this.dark, 0, 0);

    // A soft cyan bloom on the player reads through the dim layer.
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';
    this.ctx.globalAlpha = 0.2 + (p.sneaking ? 0 : 0.05);
    this.ctx.drawImage(ART.glowCyan, p.x - 130, p.y - 130, 260, 260);
    this.ctx.restore();
  }

  _beam(world, t) {
    const L = world.laser;
    if (!L) return;
    const ctx = this.ctx;

    ctx.drawImage(ART.emitter, L.x - 16, L.y1 - 10);
    ctx.save();
    ctx.translate(L.x, L.y2 + 10);
    ctx.rotate(Math.PI);
    ctx.drawImage(ART.emitter, -16, -22);
    ctx.restore();

    if (!L.on) return;
    const flicker = 0.78 + Math.sin(t * 22) * 0.1 + Math.sin(t * 61) * 0.05;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,60,80,${0.2 * flicker})`;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(L.x, L.y1); ctx.lineTo(L.x, L.y2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,120,140,${0.85 * flicker})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(L.x, L.y1); ctx.lineTo(L.x, L.y2);
    ctx.stroke();
    ctx.restore();
  }

  _particles(world) {
    const ctx = this.ctx;
    for (const p of world.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  /** Off-screen chevrons pointing at the current objective. */
  _markers(world, t, opts) {
    if (!opts.showObjective) return;
    const targets = [];
    if (world.keycard && !world.keycard.taken) targets.push([world.keycard, '#ffb340']);
    else if (world.goal && world.goalOpen) targets.push([world.goal, '#54e6c8']);
    if (!targets.length) return;

    const ctx = this.ctx;
    const p = world.player;
    for (const [tgt, color] of targets) {
      const dx = tgt.x - p.x, dy = tgt.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 220) continue;
      const a = Math.atan2(dy, dx);
      const r = 74;
      const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.globalAlpha = 0.35 + Math.sin(t * 4) * 0.15;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _failWash(world) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(80,10,18,.3)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.restore();
  }
}
