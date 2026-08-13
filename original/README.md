# Original source — `ZeeTheGame` (2019)

Everything in `ZeeTheGame/` is the original Greenfoot project, **unmodified**.
Not a line was edited, reformatted or renamed. It is here as the historical
record and as the source of truth for the remake's level data.

## What it is

A Greenfoot (Java) project built as a pair-programming exercise. Seven worlds —
a tutorial, five levels and a final office — each laid out by hand in the
Greenfoot world editor, which is why every `prepare()` method is a long list of
`addObject` / `setLocation` calls, some of them repeated hundreds of times as
the editor recorded every nudge of the mouse.

| Class | Role |
| --- | --- |
| `Zee` | The player. WASD/arrows to move, `E` or `Shift` to stab. |
| `Level` | Base world: 1280×800, score counter, looping background music. |
| `Tutorial`, `Level1`–`Level5`, `Final` | The seven hand-placed worlds. |
| `enemy1` … `enemyf5`, `enemyT` | Guards. Each is its own class with its own hard-coded detection rectangle. |
| `Yousif` | The target. Pivots 180° every 120 frames. |
| `Wall`, `Brick`, `Granite` | Scenery and collision. |
| `Key`, `Laser`, `Coins`, `Endgame*` | Objectives — the key removes the laser, the `Endgame` tile loads the next world. |
| `READ_THIS_HASAN` | A to-do list one author left for the other, in the form of an empty `World` subclass. |

## Running it

Open the `ZeeTheGame` folder as a project in [Greenfoot](https://www.greenfoot.org/),
then instantiate `Tutorial` and press Run.

It will run without artwork or sound — see below.

## Why the images and sounds are missing

The original project shipped with an `images/` and `sounds/` folder whose
contents came from third-party sources (one of the sprite sheets is from a
commercial top-down shooter asset pack, and the background track is a music
file). Those files are not ours to redistribute, so they are not in this
repository.

Nothing is lost from the remake: every asset in the browser version is drawn
procedurally in code and every sound is synthesised at runtime. See
[`src/art.js`](../src/art.js) and [`src/audio.js`](../src/audio.js).

## How the remake uses this code

The level geometry in the browser version is not hand-copied — it is derived
from these files. `prepare()` is parsed and replayed as a tiny interpreter
(`addObject` places, `setLocation` moves, `removeObject` deletes), so the final
resting position of every crate, coin and guard matches the original exactly.
The result is checked in as [`src/levels.js`](../src/levels.js).

Guard behaviour was read out of these classes the same way: whether a guard
walks (`move(speed)`), pivots on a timer (`turnTimer`), or stands still, and
which way it faces at construction (`turn(...)`).
