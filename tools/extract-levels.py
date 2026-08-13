#!/usr/bin/env python3
"""Rebuild src/levels.js from the untouched Greenfoot source in original/.

Greenfoot's world editor records every mouse nudge, so a level's prepare()
method is a long, redundant script: objects are constructed, added at one
position, then moved - sometimes hundreds of times - to where the author
actually wanted them. Reading the file top to bottom and replaying those
statements gives the exact final layout.

    python tools/extract-levels.py

Nothing in original/ is read for anything but its text, and nothing there is
ever written to.
"""

import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "original", "ZeeTheGame")
DEST = os.path.join(ROOT, "src", "levels.js")

ORDER = ["Tutorial", "Level1", "Level2", "Level3", "Level4", "Level5", "Final"]

# ---------------------------------------------------------------- interpreter

DECL = re.compile(r"^\s*(\w+)\s+(\w+)\s*=\s*new\s+(\w+)\s*\((.*?)\)\s*;")
ADD = re.compile(r"^\s*addObject\(\s*(\w+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*\)\s*;")
SET = re.compile(r"^\s*(\w+)\.setLocation\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)\s*;")
REMOVE = re.compile(r"^\s*removeObject\(\s*(\w+)\s*\)\s*;")


def replay(path):
    """Return the objects a world's constructor leaves on the stage."""
    types, objs, order = {}, {}, []
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            m = DECL.match(line)
            if m:
                types[m.group(2)] = m.group(3)
                continue
            m = ADD.match(line)
            if m:
                var = m.group(1)
                objs[var] = {"type": types.get(var, var),
                             "x": int(m.group(2)), "y": int(m.group(3))}
                if var not in order:
                    order.append(var)
                continue
            m = SET.match(line)
            if m and m.group(1) in objs:
                objs[m.group(1)]["x"] = int(m.group(2))
                objs[m.group(1)]["y"] = int(m.group(3))
                continue
            m = REMOVE.match(line)
            if m:
                objs.pop(m.group(1), None)
                if m.group(1) in order:
                    order.remove(m.group(1))
    return [objs[v] for v in order]


# ------------------------------------------------------------------ constants

# Footprints after each class' constructor calls image.scale(...).
SIZE = {"Wall": (90, 90), "Brick": (107, 107)}
SOLID = set(SIZE)
GOAL = {"Endgame", "Endgame2", "Endgame3", "Endgame4", "Endgame5"}

# Behaviour read out of each enemy class:
#   patrol - walks forward, reverses on contact (move(speed) + turn(180))
#   turret - holds position, pivots 180 on a timer (turnTimer)
#   static - holds position and facing
# Facing uses Greenfoot degrees: 0 right, 90 down, 180 left, 270 up.
ENEMY = {
    "enemyT":  ("static", 0),
    "enemy1":  ("patrol", 270),
    "enemy21": ("patrol", 180),
    "enemy22": ("patrol", 270),
    "enemy31": ("turret", 0),
    "enemy32": ("static", 90),
    "enemy33": ("patrol", 90),
    "enemy41": ("patrol", 90),
    "enemy42": ("turret", 0),
    "enemy43": ("patrol", 90),
    "enemy51": ("static", 90),
    "enemy52": ("static", 0),
    "enemyf1": ("patrol", 180),
    "enemyf2": ("turret", 180),
    "enemyf3": ("static", 270),
    "enemyf4": ("static", 90),
    "enemyf5": ("patrol", 180),
    "Yousif":  ("turret", 180),
}

W, H, CELL = 1280, 800, 10
GW, GH = W // CELL, H // CELL


def merge_solids(boxes):
    """Rasterise the overlapping crates, then greedily merge into rectangles.

    Roughly 70 hand-placed 90x90 blocks collapse into about 20 rectangles,
    which keeps both the renderer and the raycaster cheap.
    """
    grid = [[False] * GW for _ in range(GH)]
    for x, y, w, h in boxes:
        for gy in range(max(0, round((y - h / 2) / CELL)),
                        min(GH, round((y + h / 2) / CELL))):
            for gx in range(max(0, round((x - w / 2) / CELL)),
                            min(GW, round((x + w / 2) / CELL))):
                grid[gy][gx] = True

    rects, used = [], [[False] * GW for _ in range(GH)]
    for gy in range(GH):
        for gx in range(GW):
            if not grid[gy][gx] or used[gy][gx]:
                continue
            x2 = gx
            while x2 + 1 < GW and grid[gy][x2 + 1] and not used[gy][x2 + 1]:
                x2 += 1
            y2 = gy
            while y2 + 1 < GH and all(grid[y2 + 1][i] and not used[y2 + 1][i]
                                      for i in range(gx, x2 + 1)):
                y2 += 1
            for yy in range(gy, y2 + 1):
                for xx in range(gx, x2 + 1):
                    used[yy][xx] = True
            rects.append([gx * CELL, gy * CELL,
                          (x2 - gx + 1) * CELL, (y2 - gy + 1) * CELL])
    return rects


# --------------------------------------------------------------------- script

# Mission framing for the remake. The original's on-screen text is preserved
# verbatim in original/ZeeTheGame/Tutorial.java and Final.java.
STORY = {
    "Tutorial": dict(
        name="Approach", codename="00 / APPROACH", par=28,
        brief=["Wire check, Zee. The Ameer syndicate moves hardware through this compound tonight.",
               "Get to the ladder. Anything in a uniform between you and it is your problem."],
        tips=["WASD or the arrow keys to move.",
              "E or SPACE for a takedown once you are close.",
              "Hold SHIFT to sneak — slower, but quieter.",
              "Stay out of the light cones. Get seen and you have about a second to close the distance."]),
    "Level1": dict(
        name="Loading Yard", codename="01 / LOADING YARD", par=55,
        brief=["You are inside the perimeter. One patrol, one keycard, one laser gate.",
               "The keycard kills the beam. Take the west stairwell down."]),
    "Level2": dict(
        name="Container Row", codename="02 / CONTAINER ROW", par=78,
        brief=["Two patrols on crossing routes.",
               "Let them pass each other, then move through the gap they leave."]),
    "Level3": dict(
        name="Service Level", codename="03 / SERVICE LEVEL", par=82,
        brief=["The men down here pivot on a timer instead of walking a route.",
               "Learn the rhythm. Do not rush a corner you have not watched."]),
    "Level4": dict(
        name="Cold Storage", codename="04 / COLD STORAGE", par=88,
        brief=["Long sightlines and very little cover.",
               "The keycard is deep in the room. Plan the way out before you go in."]),
    "Level5": dict(
        name="Upper Wing", codename="05 / UPPER WING", par=68,
        brief=["Two fixed posts covering the only two ways through.",
               "Ameer is one floor up. Quiet from here."]),
    "Final": dict(
        name="Ameer's Office", codename="06 / AMEER'S OFFICE", par=105,
        brief=["Five men and the target.",
               "Yousif Ameer does not walk. He turns. Learn the rhythm, then end it."]),
}


def main():
    if not os.path.isdir(SRC):
        sys.exit(f"cannot find original source at {SRC}")

    out = []
    for lvl in ORDER:
        items = replay(os.path.join(SRC, lvl + ".java"))
        solids, decor, coins, enemies = [], [], [], []
        spawn = keycard = goal = laser = hole = None

        for it in items:
            t, x, y = it["type"], it["x"], it["y"]
            if t in SOLID:
                w, h = SIZE[t]
                solids.append((x, y, w, h))
            elif t == "Granite":
                decor.append([x, y, 300, 300])
            elif t == "Coins":
                coins.append([x, y])
            elif t == "Key":
                keycard = [x, y]
            elif t == "Laser":
                laser = [x, y]
            elif t == "Zee":
                spawn = [x, y]
            elif t in GOAL:
                goal = [x, y]
            elif t == "Hole":
                hole = [x, y]
            elif t in ENEMY:
                mode, facing = ENEMY[t]
                e = dict(id=t, mode=mode, facing=facing, x=x, y=y,
                         speed=2 if mode == "patrol" else 0)
                if t == "Yousif":
                    e["boss"] = True
                enemies.append(e)

        story = STORY[lvl]
        level = dict(
            id=lvl,
            name=story["name"],
            codename=story["codename"],
            brief=story["brief"],
            par=story["par"],
            outdoor=(lvl == "Tutorial"),
            spawn=spawn,
            goal=goal or hole,
            goalKind="ladder" if lvl == "Tutorial" else "stairs",
            keycard=keycard,
            laser=laser,
            coins=coins,
            decor=decor,
            enemies=enemies,
            walls=merge_solids(solids),
        )
        if "tips" in story:
            level["tips"] = story["tips"]
        out.append(level)

        print(f"{lvl:9s} solids {len(solids):3d} -> {len(level['walls']):3d} rects   "
              f"guards {len(enemies)}   intel {len(coins)}")

    with open(DEST, "w", encoding="utf-8") as fh:
        fh.write("// Generated by tools/extract-levels.py from the untouched\n")
        fh.write("// Greenfoot source in original/ZeeTheGame. Do not hand-edit.\n")
        fh.write("export const WORLD_W = 1280;\nexport const WORLD_H = 800;\n\n")
        fh.write("export const LEVELS = ")
        json.dump(out, fh, indent=1)
        fh.write(";\n")
    print("wrote", os.path.relpath(DEST, ROOT))


if __name__ == "__main__":
    main()
