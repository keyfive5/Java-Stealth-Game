// Headless checks for the simulation layer. `world.js` never touches the DOM,
// so the whole game can be stepped from Node.
//
//   node tools/simtest.mjs

import { World, PLAYER_R, GuardState, CONE_FOV, CONE_RANGE } from '../src/world.js';
import { LEVELS, WORLD_W, WORLD_H } from '../src/levels.js';
import { circleRect, dist, inCone } from '../src/math.js';

let pass = 0, fail = 0;
const ok = (cond, label) => {
  if (cond) { pass++; console.log(`  ok   ${label}`); }
  else { fail++; console.log(`  FAIL ${label}`); }
};

/** A stand-in for the Input class. */
function stubInput(axis = { x: 0, y: 0 }, held = new Set(), hits = new Set()) {
  return {
    axis,
    held: (a) => held.has(a),
    hit: (a) => hits.has(a),
  };
}

const STEP = 1 / 120;
const run = (w, seconds, input) => {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    w.update(STEP, input);
    w.events.length = 0;
  }
};

console.log('\n== level data ==');
for (const lvl of LEVELS) {
  const w = new World(lvl, null);
  const inside = (p) => p[0] > 0 && p[0] < WORLD_W && p[1] > 0 && p[1] < WORLD_H;

  ok(inside(lvl.spawn), `${lvl.id}: spawn inside the arena`);
  ok(!w.collideRects.some((r) => circleRect(lvl.spawn[0], lvl.spawn[1], PLAYER_R, r)),
    `${lvl.id}: spawn is not buried in a wall`);
  ok(lvl.enemies.length > 0, `${lvl.id}: has at least one guard`);

  const buriedGuards = w.guards.filter((g) =>
    w.walls.some((r) => circleRect(g.x, g.y, 6, r)));
  ok(buriedGuards.length === 0, `${lvl.id}: no guard spawns inside a wall`);

  if (lvl.goal) {
    ok(inside(lvl.goal), `${lvl.id}: exit inside the arena`);
    ok(dist(lvl.spawn[0], lvl.spawn[1], lvl.goal[0], lvl.goal[1]) > 120,
      `${lvl.id}: exit is not on top of the spawn`);
  } else {
    ok(lvl.enemies.some((e) => e.boss), `${lvl.id}: no exit, so it must hold the boss`);
  }

  const watched = w.guards.filter((g) =>
    inCone(lvl.spawn[0], lvl.spawn[1], g.x, g.y, g.facing, CONE_FOV / 2, CONE_RANGE, w.segments));
  ok(watched.length === 0, `${lvl.id}: nobody is looking at the insertion point`);

  const startFail = new World(lvl, null);
  for (let i = 0; i < 60; i++) startFail.update(1 / 120, stubInput());
  ok(startFail.alarm === 0, `${lvl.id}: standing still at the spawn is safe`);

  const looseIntel = w.intel.filter((c) =>
    w.walls.some((r) => circleRect(c.x, c.y, 4, r)));
  ok(looseIntel.length === 0, `${lvl.id}: no intel sealed inside a wall`);

  if (w.keycard) {
    ok(!w.walls.some((r) => circleRect(w.keycard.x, w.keycard.y, 4, r)),
      `${lvl.id}: keycard is reachable`);
  }
  if (w.laser) {
    ok(w.laser.y2 > w.laser.y1, `${lvl.id}: laser spans a real gap`);
  }
}

console.log('\n== movement ==');
{
  const w = new World(LEVELS[0], null);
  const x0 = w.player.x;
  run(w, 0.5, stubInput({ x: 1, y: 0 }));
  ok(w.player.x > x0 + 40, 'walking right actually moves the player');
  ok(Math.abs(w.player.facing) < 0.01, 'facing follows the input');

  const w2 = new World(LEVELS[0], null);
  run(w2, 0.5, stubInput({ x: 1, y: 0 }, new Set(['sneak'])));
  ok(w2.player.x - x0 < w.player.x - x0, 'sneaking is slower than walking');
}

console.log('\n== collision ==');
{
  // Push hard into every wall of every level and confirm we never end up inside one.
  let breaches = 0;
  for (const lvl of LEVELS) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) {
      const w = new World(lvl, null);
      run(w, 6, stubInput({ x: dx, y: dy }));
      const inWall = w.collideRects.some((r) => circleRect(w.player.x, w.player.y, PLAYER_R - 1.5, r));
      if (inWall) breaches++;
      if (w.player.x < -1 || w.player.x > WORLD_W + 1 || w.player.y < -1 || w.player.y > WORLD_H + 1) breaches++;
    }
  }
  ok(breaches === 0, `player never clips through geometry (${breaches} breaches)`);
}

console.log('\n== guards ==');
{
  const lvl = LEVELS.find((l) => l.enemies.some((e) => e.mode === 'patrol'));
  const w = new World(lvl, null);
  const g = w.guards.find((x) => x.mode === 'patrol');
  const start = { x: g.x, y: g.y };
  run(w, 3, stubInput());
  ok(dist(start.x, start.y, g.x, g.y) > 20, 'a patrolling guard covers ground');
  ok(!w.walls.some((r) => circleRect(g.x, g.y, 6, r)), 'a patrolling guard stays out of walls');

  // Turret guards should pivot rather than walk.
  const tl = LEVELS.find((l) => l.enemies.some((e) => e.mode === 'turret'));
  if (tl) {
    const w3 = new World(tl, null);
    const t = w3.guards.find((x) => x.mode === 'turret');
    const f0 = t.facing, p0 = { x: t.x, y: t.y };
    run(w3, 3.5, stubInput());
    ok(Math.abs(t.facing - f0) > 0.2, 'a turret guard pivots');
    ok(dist(p0.x, p0.y, t.x, t.y) < 1, 'a turret guard holds its post');
  }
}

console.log('\n== detection ==');
{
  // Drop the player right in front of a static guard and let the meter fill.
  const lvl = LEVELS.find((l) => l.enemies.some((e) => e.mode === 'static'));
  const w = new World(lvl, null);
  const g = w.guards.find((x) => x.mode === 'static');
  w.player.x = g.x + Math.cos(g.facing) * 90;
  w.player.y = g.y + Math.sin(g.facing) * 90;
  run(w, 0.4, stubInput());
  ok(g.detect > 0, 'standing in a cone fills the detection meter');
  const mid = g.detect;
  run(w, 2.0, stubInput());
  ok(w.status === 'failed' && w.failReason === 'SPOTTED', 'a full meter fails the mission');
  ok(mid < 1, 'the meter takes time to fill - there is a window to react');

  // ...and that window is long enough to actually cross the gap.
  const w2 = new World(lvl, null);
  const g2 = w2.guards.find((x) => x.mode === 'static');
  w2.player.x = g2.x + Math.cos(g2.facing) * 90;
  w2.player.y = g2.y + Math.sin(g2.facing) * 90;
  const toward = { x: Math.cos(g2.facing + Math.PI), y: Math.sin(g2.facing + Math.PI) };
  run(w2, 0.45, stubInput(toward));
  w2.update(STEP, stubInput({ x: 0, y: 0 }, new Set(), new Set(['action'])));
  ok(!g2.alive, 'you can close the distance and take the guard down in time');
  ok(w2.status !== 'failed', 'reacting in time saves the run');
}

console.log('\n== line of sight ==');
{
  // A guard must not see through a solid wall.
  const lvl = LEVELS[1];
  const w = new World(lvl, null);
  const g = w.guards[0];
  const wall = w.walls
    .map((r) => ({ r, d: dist(g.x, g.y, r[0] + r[2] / 2, r[1] + r[3] / 2) }))
    .sort((a, b) => a.d - b.d)[0].r;
  // Stand directly behind the nearest wall's centre, along the guard's ray.
  const cx = wall[0] + wall[2] / 2, cy = wall[1] + wall[3] / 2;
  const a = Math.atan2(cy - g.y, cx - g.x);
  g.facing = a;
  const behind = dist(g.x, g.y, cx, cy) + Math.max(wall[2], wall[3]) / 2 + 30;
  w.player.x = g.x + Math.cos(a) * behind;
  w.player.y = g.y + Math.sin(a) * behind;
  run(w, 1.5, stubInput());
  ok(g.detect === 0, 'walls block sight');
}

console.log('\n== objectives ==');
{
  const lvl = LEVELS[1];
  const w = new World(lvl, null);
  ok(w.laser && w.laser.on, 'the beam starts live');
  w.player.x = w.keycard.x;
  w.player.y = w.keycard.y;
  w.update(STEP, stubInput());
  ok(w.keycard.taken, 'walking onto the keycard picks it up');
  ok(!w.laser.on, 'the keycard kills the beam');

  w.player.x = w.goal.x;
  w.player.y = w.goal.y;
  w.update(STEP, stubInput());
  ok(w.status === 'cleared', 'reaching the exit with the keycard clears the sector');

  // Without the keycard the exit should stay shut.
  const w2 = new World(lvl, null);
  w2.player.x = w2.goal.x;
  w2.player.y = w2.goal.y;
  run(w2, 0.3, stubInput());
  ok(w2.status === 'playing', 'the exit is closed until the keycard is taken');

  // And the beam should still be lethal.
  const w3 = new World(lvl, null);
  w3.player.x = w3.laser.x;
  w3.player.y = (w3.laser.y1 + w3.laser.y2) / 2;
  w3.update(STEP, stubInput());
  ok(w3.status === 'failed' && w3.failReason === 'BEAM TRIPPED', 'walking into a live beam fails');
}

console.log('\n== boss ==');
{
  const lvl = LEVELS[LEVELS.length - 1];
  const w = new World(lvl, null);
  const boss = w.guards.find((g) => g.boss);
  ok(!!boss, 'the final sector has a boss');
  w.player.x = boss.x;
  w.player.y = boss.y;
  w.update(STEP, stubInput({ x: 0, y: 0 }, new Set(), new Set(['action'])));
  ok(!boss.alive, 'the boss can be taken down');
  ok(w.status === 'cleared', 'killing the boss ends the mission');
}

console.log('\n== reachability ==');
{
  // Flood fill the walkable space at the player's radius and confirm every
  // objective can actually be reached. The original had no such guarantee.
  const CELL = 6;
  const GW = Math.ceil(WORLD_W / CELL), GH = Math.ceil(WORLD_H / CELL);

  const floodFrom = (w, sx, sy) => {
    const free = (gx, gy) => {
      const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
      if (x < PLAYER_R || y < PLAYER_R || x > WORLD_W - PLAYER_R || y > WORLD_H - PLAYER_R) return false;
      return !w.walls.some((r) => circleRect(x, y, PLAYER_R, r));
    };
    const seen = new Uint8Array(GW * GH);
    // Start from the nearest free cell, since spawns sit a few px off-grid.
    let start = null;
    const sgx = Math.floor(sx / CELL), sgy = Math.floor(sy / CELL);
    outer:
    for (let r = 0; r < 12 && !start; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const gx = sgx + dx, gy = sgy + dy;
          if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
          if (free(gx, gy)) { start = [gx, gy]; break outer; }
        }
      }
    }
    if (!start) return { seen, free, reach: () => false };
    const q = [start[1] * GW + start[0]];
    seen[q[0]] = 1;
    while (q.length) {
      const i = q.pop();
      const gx = i % GW, gy = (i / GW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = gx + dx, ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        if (seen[ni] || !free(nx, ny)) continue;
        seen[ni] = 1;
        q.push(ni);
      }
    }
    // A point counts as reached if any free cell within ~24px was visited.
    const reach = (px, py) => {
      const pgx = Math.floor(px / CELL), pgy = Math.floor(py / CELL);
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const gx = pgx + dx, gy = pgy + dy;
          if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
          if (seen[gy * GW + gx]) return true;
        }
      }
      return false;
    };
    return { seen, free, reach };
  };

  for (const lvl of LEVELS) {
    const w = new World(lvl, null);
    const f = floodFrom(w, w.player.x, w.player.y);

    if (w.keycard) ok(f.reach(w.keycard.x, w.keycard.y), `${lvl.id}: keycard is reachable on foot`);
    if (w.goal) ok(f.reach(w.goal.x, w.goal.y), `${lvl.id}: exit is reachable on foot`);
    const boss = w.guards.find((g) => g.boss);
    if (boss) ok(f.reach(boss.x, boss.y), `${lvl.id}: the boss is reachable on foot`);

    const unreachable = w.intel.filter((c) => !f.reach(c.x, c.y));
    ok(unreachable.length === 0,
      `${lvl.id}: every intel pickup is reachable (${unreachable.length} stranded)`);

    // Every guard has to be reachable too, or you could never take them down.
    const stranded = w.guards.filter((g) => !f.reach(g.x, g.y));
    ok(stranded.length === 0, `${lvl.id}: every guard is reachable (${stranded.length} stranded)`);
  }
}

console.log('\n== walkthrough ==');
{
  // Actually play each level: BFS a route through the walkable space, then
  // follow it with real stick input through the real collision code. Guards
  // are taken off the board so this only exercises movement and objectives.
  const CELL = 10;
  const GW = Math.ceil(WORLD_W / CELL), GH = Math.ceil(WORLD_H / CELL);

  const buildFree = (w) => {
    const free = new Uint8Array(GW * GH);
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
        const okEdge = x > PLAYER_R && y > PLAYER_R &&
          x < WORLD_W - PLAYER_R && y < WORLD_H - PLAYER_R;
        free[gy * GW + gx] = okEdge && !w.collideRects.some((r) => circleRect(x, y, PLAYER_R + 1, r)) ? 1 : 0;
      }
    }
    return free;
  };

  const nearestFree = (free, x, y) => {
    const gx0 = Math.floor(x / CELL), gy0 = Math.floor(y / CELL);
    for (let r = 0; r < 20; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const gx = gx0 + dx, gy = gy0 + dy;
          if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) continue;
          if (free[gy * GW + gx]) return [gx, gy];
        }
      }
    }
    return null;
  };

  const route = (free, from, to) => {
    const a = nearestFree(free, from[0], from[1]);
    const b = nearestFree(free, to[0], to[1]);
    if (!a || !b) return null;
    const prev = new Int32Array(GW * GH).fill(-1);
    const start = a[1] * GW + a[0], goal = b[1] * GW + b[0];
    prev[start] = start;
    const q = [start];
    for (let head = 0; head < q.length; head++) {
      const i = q[head];
      if (i === goal) break;
      const gx = i % GW, gy = (i / GW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = gx + dx, ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        if (prev[ni] !== -1 || !free[ni]) continue;
        prev[ni] = i;
        q.push(ni);
      }
    }
    if (prev[goal] === -1) return null;
    const path = [];
    for (let i = goal; i !== start; i = prev[i]) {
      path.push([(i % GW) * CELL + CELL / 2, ((i / GW) | 0) * CELL + CELL / 2]);
    }
    return path.reverse();
  };

  /** Drive the player along `path`, returns seconds spent. */
  const follow = (w, path, budget = 90) => {
    let t = 0, idx = 0;
    while (idx < path.length && t < budget && w.status === 'playing') {
      const [tx, ty] = path[idx];
      const dx = tx - w.player.x, dy = ty - w.player.y;
      const d = Math.hypot(dx, dy);
      if (d < 8) { idx++; continue; }
      const input = stubInput({ x: dx / d, y: dy / d });
      w.update(STEP, input);
      w.events.length = 0;
      t += STEP;
    }
    return t;
  };

  for (const lvl of LEVELS) {
    const w = new World(lvl, null);
    for (const g of w.guards) { g.state = GuardState.DOWN; g.detect = 0; }
    const free = buildFree(w);

    const legs = [];
    let at = [w.player.x, w.player.y];
    if (w.keycard) { legs.push([at, [w.keycard.x, w.keycard.y]]); at = [w.keycard.x, w.keycard.y]; }
    const boss = w.guards.find((g) => g.boss);
    const end = w.goal ? [w.goal.x, w.goal.y] : [boss.x, boss.y];
    legs.push([at, end]);

    let routed = true, secs = 0;
    for (const [from, to] of legs) {
      const p = route(free, from, to);
      if (!p) { routed = false; break; }
      secs += follow(w, p);
    }
    ok(routed, `${lvl.id}: a walkable route exists through every objective`);

    if (w.goal) {
      ok(w.status === 'cleared',
        `${lvl.id}: cleared by walking it (${secs.toFixed(1)}s, status ${w.status})`);
    } else {
      // The final sector ends on a takedown rather than a doorway, and the
      // takedown itself is covered by the boss block above - here we only
      // need the walk to put us in reach.
      const reach = dist(w.player.x, w.player.y, boss.x, boss.y);
      ok(reach < 48,
        `${lvl.id}: walked into takedown range of the boss (${reach.toFixed(0)}px in ${secs.toFixed(1)}s)`);
    }
    ok(secs < 80, `${lvl.id}: route is a sane length (${secs.toFixed(1)}s)`);
  }
}

console.log('\n== ranking ==');
{
  const w = new World(LEVELS[1], null);
  w.time = 10;
  for (const c of w.intel) c.taken = true;
  ok(w.rank(false) === 'S', 'fast + full intel + unseen = S');
  w.time = 500;
  ok(['B', 'C'].includes(w.rank(true)), 'slow + spotted drops the rank');
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
