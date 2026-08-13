// Simulation. Nothing in here touches the DOM or the canvas.
//
// The original game checked "is Zee inside this hard-coded rectangle?" to
// decide whether a guard had seen him. This version gives every guard a real
// cone of vision that is occluded by geometry, plus a detection meter, so
// being spotted is something you can watch coming and react to.

import {
  TAU, clamp, dist, dist2, angleDelta, angleTowards, rand,
  rectsToSegments, cullSegments, moveWithCollision, lineOfSight, inCone,
} from './math.js';
import { WORLD_W, WORLD_H } from './levels.js';

export const PLAYER_R = 14;
export const GUARD_R = 15;

const WALK_SPEED = 172;      // px/s  (original: move(3) per act)
const SNEAK_SPEED = 96;
const GUARD_SPEED = 104;     // px/s  (original: move(2) per act)
const CHASE_SPEED = 150;

const CONE_FOV = 1.12;       // radians, full angle
const CONE_RANGE = 316;
const CONE_RANGE_ALERT = 380;
const TAKEDOWN_RANGE = 46;

// The original gave you "about a second" to reach a guard who had seen you.
const DETECT_FILL = 1.0;     // seconds from first sighting to full alarm
const DETECT_DECAY = 0.55;   // per second, once you break the line

export const GuardState = {
  PATROL: 'patrol',
  SUSPICIOUS: 'suspicious',
  ALERT: 'alert',
  SEARCH: 'search',
  DOWN: 'down',
};

const DEG = Math.PI / 180;

class Guard {
  constructor(def) {
    this.x = def.x;
    this.y = def.y;
    this.spawnX = def.x;
    this.spawnY = def.y;
    this.mode = def.mode;              // patrol | turret | static
    this.boss = !!def.boss;
    this.facing = def.facing * DEG;    // Greenfoot degrees: 0 right, 90 down
    this.baseFacing = this.facing;
    this.speed = def.speed ? GUARD_SPEED : 0;
    this.state = GuardState.PATROL;
    this.detect = 0;                   // 0..1 detection meter
    this.turnTimer = 2.0;              // turrets pivot on a 2s cadence
    this.searchTimer = 0;
    this.lastSeenX = 0;
    this.lastSeenY = 0;
    this.bob = Math.random() * TAU;
    this.cone = null;                  // visibility polygon, filled by render
    this.stuck = 0;
  }

  get range() {
    return this.state === GuardState.ALERT ? CONE_RANGE_ALERT : CONE_RANGE;
  }

  get alive() {
    return this.state !== GuardState.DOWN;
  }
}

export class World {
  constructor(level, audio) {
    this.level = level;
    this.audio = audio;
    this.w = WORLD_W;
    this.h = WORLD_H;

    this.walls = level.walls.map((r) => r.slice());
    // Keep the player inside the arena even where the original had no wall.
    this.bounds = [
      [-40, -40, WORLD_W + 80, 40],
      [-40, WORLD_H, WORLD_W + 80, 40],
      [-40, -40, 40, WORLD_H + 80],
      [WORLD_W, -40, 40, WORLD_H + 80],
    ];
    this.collideRects = this.walls.concat(this.bounds);
    this.segments = rectsToSegments(this.walls.concat([
      [0, -8, WORLD_W, 8], [0, WORLD_H, WORLD_W, 8],
      [-8, 0, 8, WORLD_H], [WORLD_W, 0, 8, WORLD_H],
    ]));

    this.player = {
      x: level.spawn[0], y: level.spawn[1],
      vx: 0, vy: 0,
      facing: 0,
      sneaking: false,
      stabTimer: 0,
      stepPhase: 0,
      walkPhase: 0,
      alive: true,
    };

    this.guards = level.enemies.map((e) => new Guard(e));
    // The original checked hard-coded rectangles, so a spawn could sit safely
    // inside what is now a real cone. Turn anyone facing the insertion point
    // around, so no level opens with a free kill.
    for (const g of this.guards) {
      if (!inCone(level.spawn[0], level.spawn[1], g.x, g.y, g.facing,
                  CONE_FOV / 2, CONE_RANGE, this.segments)) continue;
      g.facing += Math.PI;
      g.baseFacing = g.facing;
    }
    this.intel = level.coins.map(([x, y]) => ({ x, y, taken: false, bob: Math.random() * TAU }));
    this.keycard = level.keycard ? { x: level.keycard[0], y: level.keycard[1], taken: false } : null;
    this.laser = level.laser ? this._buildLaser(level.laser) : null;
    this.goal = level.goal ? { x: level.goal[0], y: level.goal[1] } : null;
    this.goalKind = level.goalKind || 'stairs';

    this.particles = [];
    this.time = 0;
    this.takedowns = 0;
    this.status = 'playing';       // playing | cleared | failed
    this.failReason = '';
    this.alarm = 0;                // 0..1, highest detection across guards
    this.shake = 0;
    this.events = [];              // drained by the scene each frame
    this.goalOpen = false;
  }

  /**
   * The original laser was a 1x135 sliver of a door sprite. Here it becomes a
   * beam spanning the gap between the two nearest solids, which is what the
   * level author clearly meant it to be.
   */
  _buildLaser([x, y]) {
    let top = 0, bottom = WORLD_H;
    for (const [rx, ry, rw, rh] of this.walls) {
      if (x < rx - 4 || x > rx + rw + 4) continue;
      if (ry + rh <= y && ry + rh > top) top = ry + rh;
      if (ry >= y && ry < bottom) bottom = ry;
    }
    // Fall back to the original 135px sliver if the column is wide open.
    if (bottom - top > 420) { top = y - 68; bottom = y + 68; }
    return { x, y1: top, y2: bottom, on: true, phase: 0 };
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  // ------------------------------------------------------------------ step

  /** Advance only the cosmetic bits - used while a menu is up. */
  tickVisuals(dt) {
    this._updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 3.4);
  }

  update(dt, input) {
    if (this.status !== 'playing') {
      this.tickVisuals(dt);
      return;
    }
    this.time += dt;
    this._updatePlayer(dt, input);
    this._updateGuards(dt);
    this._updatePickups();
    this._updateLaser(dt);
    this._updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 3.4);
  }

  _updatePlayer(dt, input) {
    const p = this.player;
    p.sneaking = input.held('sneak');
    const speed = p.sneaking ? SNEAK_SPEED : WALK_SPEED;

    let ax = input.axis.x, ay = input.axis.y;
    const mag = Math.hypot(ax, ay);
    if (mag > 0.001) {
      p.facing = Math.atan2(ay, ax);
      const s = speed * Math.min(1, mag);
      const [nx, ny] = moveWithCollision(p.x, p.y, PLAYER_R, ax * s * dt, ay * s * dt, this.collideRects);
      const moved = dist(p.x, p.y, nx, ny);
      p.x = nx; p.y = ny;
      p.walkPhase += moved * (p.sneaking ? 0.06 : 0.1);
      p.stepPhase += moved;
      const stride = p.sneaking ? 62 : 44;
      if (p.stepPhase > stride) {
        p.stepPhase = 0;
        this.emit('footstep', { sneaking: p.sneaking });
        // Loud steps carry: nearby guards will come and look.
        if (!p.sneaking) this._makeNoise(p.x, p.y, 210);
      }
    }

    if (p.stabTimer > 0) p.stabTimer -= dt;
    if (input.hit('action')) this._attemptTakedown();
  }

  _attemptTakedown() {
    const p = this.player;
    p.stabTimer = 0.22;
    let best = null, bestD = TAKEDOWN_RANGE * TAKEDOWN_RANGE;
    for (const g of this.guards) {
      if (!g.alive) continue;
      const d2 = dist2(p.x, p.y, g.x, g.y);
      if (d2 < bestD) { bestD = d2; best = g; }
    }
    if (!best) {
      this.emit('swing', {});
      return;
    }
    best.state = GuardState.DOWN;
    best.detect = 0;
    best.cone = null;
    this.takedowns++;
    this.shake = Math.min(1, this.shake + 0.5);
    this._blood(best.x, best.y);
    this.emit('takedown', { boss: best.boss, x: best.x, y: best.y });

    if (best.boss) {
      this.status = 'cleared';
      this.emit('bossDown', {});
    } else if (this._allGuardsDown() && !this.level.goal) {
      this.status = 'cleared';
    }
  }

  _allGuardsDown() {
    return this.guards.every((g) => !g.alive);
  }

  /** Nudge nearby guards toward a sound. */
  _makeNoise(x, y, radius) {
    for (const g of this.guards) {
      if (!g.alive || g.state === GuardState.ALERT) continue;
      if (dist2(g.x, g.y, x, y) > radius * radius) continue;
      if (!lineOfSight(g.x, g.y, x, y, this.segments)) continue;
      g.lastSeenX = x;
      g.lastSeenY = y;
      if (g.state === GuardState.PATROL) {
        g.state = GuardState.SEARCH;
        g.searchTimer = 2.2;
        this.emit('suspicious', {});
      }
    }
  }

  _updateGuards(dt) {
    const p = this.player;
    let alarm = 0;

    for (const g of this.guards) {
      if (!g.alive) continue;

      const sees = inCone(p.x, p.y, g.x, g.y, g.facing, CONE_FOV / 2, g.range, this.segments);

      if (sees) {
        // Closer and less careful means a faster fill.
        const d = dist(g.x, g.y, p.x, p.y);
        const prox = clamp(1.35 - d / g.range, 0.35, 1.35);
        const stealth = p.sneaking ? 0.62 : 1;
        g.detect = clamp(g.detect + (dt / DETECT_FILL) * prox * stealth, 0, 1);
        g.lastSeenX = p.x;
        g.lastSeenY = p.y;
        if (g.state === GuardState.PATROL || g.state === GuardState.SEARCH) {
          g.state = GuardState.SUSPICIOUS;
          this.emit('spotted', {});
        }
      } else {
        g.detect = clamp(g.detect - dt * DETECT_DECAY, 0, 1);
        if (g.state === GuardState.SUSPICIOUS && g.detect <= 0) {
          g.state = GuardState.SEARCH;
          g.searchTimer = 2.6;
        }
      }

      if (g.detect >= 1 && g.state !== GuardState.ALERT) {
        g.state = GuardState.ALERT;
        this.emit('alarm', {});
        this.fail('SPOTTED');
      }

      alarm = Math.max(alarm, g.detect);
      this._moveGuard(g, dt, sees);
    }

    this.alarm = alarm;
  }

  _moveGuard(g, dt, sees) {
    g.bob += dt * (g.speed ? 6 : 1.4);

    if (g.state === GuardState.SUSPICIOUS || g.state === GuardState.ALERT) {
      // Freeze and stare, exactly like the original (speed = 0 on sighting).
      const want = Math.atan2(g.lastSeenY - g.y, g.lastSeenX - g.x);
      g.facing = angleTowards(g.facing, want, 3.6 * dt);
      return;
    }

    if (g.state === GuardState.SEARCH) {
      g.searchTimer -= dt;
      const want = Math.atan2(g.lastSeenY - g.y, g.lastSeenX - g.x);
      g.facing = angleTowards(g.facing, want, 2.4 * dt);
      if (g.mode === 'patrol' && dist(g.x, g.y, g.lastSeenX, g.lastSeenY) > 30) {
        this._step(g, g.facing, GUARD_SPEED * 0.9 * dt);
      }
      if (g.searchTimer <= 0) {
        g.state = GuardState.PATROL;
        if (g.mode !== 'patrol') g.facing = g.baseFacing;
      }
      return;
    }

    // --- PATROL -------------------------------------------------------
    if (g.mode === 'turret') {
      g.turnTimer -= dt;
      if (g.turnTimer <= 0) {
        g.turnTimer = 2.0;
        g.targetFacing = g.facing + Math.PI;
      }
      if (g.targetFacing !== undefined) {
        g.facing = angleTowards(g.facing, g.targetFacing, 2.2 * dt);
        if (Math.abs(angleDelta(g.facing, g.targetFacing)) < 0.01) g.targetFacing = undefined;
      }
      return;
    }

    if (g.mode === 'static') {
      // A slow idle sweep so a static guard still feels awake.
      g.facing = g.baseFacing + Math.sin(g.bob * 0.5) * 0.16;
      return;
    }

    // Walk forward; reverse on contact, like the original's turn(180).
    const before = { x: g.x, y: g.y };
    this._step(g, g.facing, g.speed * dt);
    if (dist2(before.x, before.y, g.x, g.y) < (g.speed * dt * 0.4) ** 2) {
      g.stuck += dt;
      if (g.stuck > 0.08) {
        g.facing += Math.PI;
        g.baseFacing = g.facing;
        g.stuck = 0;
      }
    } else {
      g.stuck = 0;
    }
  }

  _step(g, angle, amount) {
    const [nx, ny] = moveWithCollision(
      g.x, g.y, GUARD_R, Math.cos(angle) * amount, Math.sin(angle) * amount, this.collideRects);
    g.x = nx;
    g.y = ny;
  }

  _updatePickups() {
    const p = this.player;
    for (const c of this.intel) {
      if (c.taken || dist2(p.x, p.y, c.x, c.y) > 30 * 30) continue;
      c.taken = true;
      this.emit('intel', {});
      this._spark(c.x, c.y, '#54e6c8', 12);
    }
    if (this.keycard && !this.keycard.taken && dist2(p.x, p.y, this.keycard.x, this.keycard.y) < 34 * 34) {
      this.keycard.taken = true;
      if (this.laser) this.laser.on = false;
      this.emit('keycard', {});
      this._spark(this.keycard.x, this.keycard.y, '#ffb340', 18);
    }

    // The exit only opens once every beam is down and the keycard is in hand.
    this.goalOpen = !this.keycard || this.keycard.taken;
    if (this.goal && this.goalOpen && dist2(p.x, p.y, this.goal.x, this.goal.y) < 40 * 40) {
      this.status = 'cleared';
      this.emit('exit', {});
    }
  }

  _updateLaser(dt) {
    const L = this.laser;
    if (!L || !L.on) return;
    L.phase += dt;
    const p = this.player;
    if (Math.abs(p.x - L.x) < PLAYER_R + 3 && p.y > L.y1 - 4 && p.y < L.y2 + 4) {
      this.emit('laser', {});
      this.fail('BEAM TRIPPED');
    }
  }

  fail(reason) {
    if (this.status !== 'playing') return;
    this.status = 'failed';
    this.failReason = reason;
    this.shake = 1;
    this.player.alive = false;
    this.emit('fail', { reason });
  }

  // ------------------------------------------------------------- particles

  _spark(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(40, 190);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.3, 0.75), max: 0.75, color, size: rand(1.4, 3.2),
      });
    }
  }

  _blood(x, y) {
    for (let i = 0; i < 22; i++) {
      const a = rand(0, TAU), s = rand(20, 150);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.4, 1.1), max: 1.1, color: '#8e1b28', size: rand(1.6, 4),
      });
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.9;
      p.vy *= 0.9;
    }
  }

  // ----------------------------------------------------------------- stats

  get intelTaken() {
    return this.intel.filter((c) => c.taken).length;
  }

  /** S/A/B/C from time, collection and whether you were ever noticed. */
  rank(everSpotted) {
    const par = this.level.par || 60;
    let pts = 0;
    if (this.time <= par) pts += 2;
    else if (this.time <= par * 1.6) pts += 1;
    if (this.intel.length === 0 || this.intelTaken === this.intel.length) pts += 2;
    else if (this.intelTaken >= this.intel.length / 2) pts += 1;
    if (!everSpotted) pts += 2;
    return pts >= 6 ? 'S' : pts >= 4 ? 'A' : pts >= 2 ? 'B' : 'C';
  }

  cullSegmentsNear(x, y, r) {
    return cullSegments(this.segments, x, y, r);
  }
}

export { CONE_FOV, CONE_RANGE, TAKEDOWN_RANGE };
