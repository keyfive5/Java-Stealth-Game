# ZEE // Shadow Protocol

A top-down stealth game that runs in the browser. **[Play it here.](https://keyfive5.github.io/Java-Stealth-Game/)**

[![tests](https://github.com/keyfive5/Java-Stealth-Game/actions/workflows/ci.yml/badge.svg)](https://github.com/keyfive5/Java-Stealth-Game/actions/workflows/ci.yml)

Seven sectors. Guards with real cones of vision that get cut short by cover.
Get seen and you have about a second to close the distance before the whole
compound knows you are there.

![The final sector: five patrol cones, the target's cone in red, a laser gate and the keycard that kills it](docs/hero.png)

<sub>Move `WASD` / arrows &nbsp;·&nbsp; sneak `Shift` &nbsp;·&nbsp; takedown `E` / `Space` &nbsp;·&nbsp; restart `R` &nbsp;·&nbsp; pause `Esc` &nbsp;·&nbsp; gamepad and touch supported</sub>

Every pixel above is drawn at runtime from code — there are no sprite sheets,
no textures and no audio files anywhere in this repository.

---

## Where this came from

In 2019 two students built **ZeeTheGame** in Greenfoot as a pair-programming
project: seven hand-placed levels, patrolling guards, a knife, and a final
office with a target in it. That project is preserved here, byte for byte, in
[`original/`](original/). Nothing in that folder has been edited.

This repository is a second thing built beside it: a ground-up remake for the
browser that keeps the levels and the story and replaces everything else.

|  | Original (2019) | Remake |
| --- | --- | --- |
| Platform | Greenfoot / Java desktop | Any browser, no install |
| Detection | Hard-coded rectangles per guard class — `zeex > 480 && zeex < 600` | Raycast vision cones, occluded by geometry |
| Getting caught | Instant world reset | Detection meter fills; guards freeze and stare first |
| Guard states | Alive or dead | Patrol → suspicious → alert → search → patrol |
| Lighting | None | Real-time visibility polygons, light pools, shadow |
| Art | Third-party sprites | Drawn procedurally in code — no image files |
| Audio | MP3s | Synthesised with the Web Audio API — no audio files |
| Guard classes | 17 near-identical `.java` files | One `Guard` with three behaviours |
| Levels | Hand-placed in the editor | The same layouts, extracted from that source |

## The levels are the originals

The level data is not hand-copied. Greenfoot's world editor records every nudge
of the mouse, so each `prepare()` method is a long redundant script — objects
are constructed, added somewhere, then moved, sometimes hundreds of times over.
One `Granite` block in the tutorial is told to go to `(1165, 553)` two hundred
times in a row.

[`tools/extract-levels.py`](tools/extract-levels.py) reads those files and
replays them as a tiny interpreter — `addObject` places, `setLocation` moves,
`removeObject` deletes — so the final resting position of every crate, coin and
guard matches the original exactly. It then rasterises the overlapping 90×90
crates and greedily merges them into maximal rectangles, which is what makes
the raycasting cheap enough to run at 60fps:

```
Tutorial  solids  30 ->   5 rects   guards 1   intel 0
Level1    solids  68 ->  21 rects   guards 1   intel 5
Level2    solids  68 ->  22 rects   guards 2   intel 5
Level3    solids  68 ->  23 rects   guards 3   intel 9
Level4    solids  70 ->  23 rects   guards 2   intel 8
Level5    solids  47 ->  28 rects   guards 2   intel 6
Final     solids  73 ->  19 rects   guards 6   intel 4
```

Guard behaviour was read the same way: whether a class walks (`move(speed)`),
pivots on a timer (`turnTimer`), or stands still, and which way it faces when
constructed. Seventeen enemy classes collapse into three behaviours.

Regenerate [`src/levels.js`](src/levels.js) at any time:

```bash
python tools/extract-levels.py
```

## How seeing works

Every guard casts a real visibility polygon each frame rather than testing a
rectangle. Rays are aimed just to either side of every wall corner in range —
that is what produces the hard shadow edges — plus a coarse fan so the outer
arc stays round. Segments are culled to the cone's bounding box first, so a
guard tests against a handful of edges instead of all of them.

The player gets the same treatment at 360°, and that polygon is erased out of
the darkness layer. You light what you can actually see; a crate casts a real
shadow you can hide in.

Being spotted is no longer instant. The meter fills over roughly a second,
faster up close and slower while sneaking — which is the original's "you have
about a second to take him out", made visible and reactable. Guards freeze and
stare while it fills, exactly like the original set `speed = 0` on sighting.
Break the line and it decays; the guard drops to searching and comes to look.

## Everything is drawn in code

The game loads no image and no audio file — the only picture in the repository
is the screenshot at the top of this README.

[`src/art.js`](src/art.js) bakes every sprite into an offscreen canvas at boot:
the operatives are built from paths, the concrete and brick are value-noise
textures, the shipping containers are corrugated gradients with rust bloom.
[`src/audio.js`](src/audio.js) synthesises the score — a filtered sub drone, a
noise pad on a slow LFO, and a look-ahead sequencer whose pulse and arpeggio
open up as the tension rises — plus every effect from oscillators and a shared
noise buffer.

This is also why the original's `images/` and `sounds/` folders are absent:
they came from third-party sources that are not ours to redistribute. See
[`original/README.md`](original/README.md).

## Running it

It is static files. Any web server will do:

```bash
python -m http.server 5533
```

Then open <http://localhost:5533>. There is no build step and no dependency.

## Tests

The simulation layer never touches the DOM, so the whole game can be stepped
from Node:

```bash
node tools/simtest.mjs
```

147 assertions covering movement and collision, patrol and turret behaviour,
detection timing, line-of-sight occlusion, objectives and ranking — plus two
checks the original never had:

- a flood fill per level proving the keycard, the exit, every guard and every
  piece of intel are actually reachable on foot;
- a bot that BFSes a route through each sector's objectives and **plays it**
  with real stick input through the real collision code, asserting every level
  can be finished by walking. All seven clear in 6–18 seconds.

## Layout

```
index.html            markup and the HUD
styles.css            interface chrome
src/
  main.js             game loop and scene stack
  world.js            simulation - player, guards, detection, objectives
  render.js           draw pipeline, lighting, vision cones
  art.js              procedural sprites and textures
  audio.js            synthesised score and effects
  input.js            keyboard, gamepad, touch
  ui.js               menus, briefings, save file
  math.js             raycasting and visibility polygons
  levels.js           generated - do not hand-edit
tools/
  extract-levels.py   rebuilds levels.js from original/
  simtest.mjs         headless simulation tests
  shotserver.mjs      dev server that can save frames back to disk
original/
  ZeeTheGame/         the 2019 Greenfoot project, untouched
```

## Deployment

The site is served by GitHub Pages from the `gh-pages` branch, which is just a
mirror of `main` — there is no build output to publish:

```bash
git push origin main:gh-pages
```

## Credits

Original *ZeeTheGame* (2019) by Hasan Zafar and a co-author, built in Greenfoot
as a pair-programming project. Remake by Hasan Zafar.

MIT licensed — see [LICENSE](LICENSE).
