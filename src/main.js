// Entry point: boots the art, owns the game loop, and drives the scene stack.

import { LEVELS, WORLD_W, WORLD_H } from './levels.js';
import { ART, buildArt } from './art.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { World, GuardState } from './world.js';
import { Renderer } from './render.js';
import { Save, Screens, formatTime } from './ui.js';

const $ = (id) => document.getElementById(id);

const canvas = $('game');
const stage = $('stage');
const hud = $('hud');
const touch = $('touch');
const el = {
  level: $('hud-level'),
  state: $('hud-state'),
  stateSlab: $('hud-state-slab'),
  time: $('hud-time'),
  intel: $('hud-intel'),
  card: $('hud-card'),
  down: $('hud-down'),
  chipCard: $('chip-card'),
  chipIntel: $('chip-intel'),
  ring: $('detect-ring'),
  ringFg: document.querySelector('.dr-fg'),
  toast: $('toast'),
  hint: $('hud-hint'),
};

const save = new Save();
const audio = new Audio();
const input = new Input();
const screens = new Screens($('screens'), audio);
const renderer = new Renderer(canvas);

buildArt();

audio.setMusicVolume(save.get('music'));
audio.setSfxVolume(save.get('sfx'));
audio.setMuted(save.get('muted'));
renderer.quality = save.get('quality');

let scene = 'title';        // title | select | briefing | play | pause | failed | cleared | settings | credits | ending
let returnTo = 'title';     // where Settings goes back to
let world = null;
let levelIndex = 0;
let everSpotted = false;
let runTotal = 0;
let runRanks = [];
let holdTimer = 0;          // short delay between the last frame and a result screen
let toastTimer = 0;

// ------------------------------------------------------------------ layout

function fit() {
  const pad = 0;
  const vw = innerWidth - pad;
  const vh = innerHeight - pad;
  const ratio = WORLD_W / WORLD_H;
  let w = vw, hgt = vw / ratio;
  if (hgt > vh) { hgt = vh; w = vh * ratio; }
  stage.style.width = `${Math.floor(w)}px`;
  stage.style.height = `${Math.floor(hgt)}px`;
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 120));
fit();

const isTouchDevice = matchMedia('(hover: none) and (pointer: coarse)').matches ||
  navigator.maxTouchPoints > 0;
input.bindTouch($('stick'), {
  action: $('btn-stab'),
  sneak: $('btn-sneak'),
});
$('btn-pause').addEventListener('click', () => { if (scene === 'play') pause(); });

// Audio needs a gesture. Any of these will do.
const unlock = () => audio.unlock();
addEventListener('pointerdown', unlock, { once: false });
addEventListener('keydown', unlock, { once: false });

// ------------------------------------------------------------------ scenes

function setScene(next) {
  scene = next;
  const playing = next === 'play';
  hud.hidden = !playing;
  touch.hidden = !(playing && isTouchDevice);
  if (playing) screens.clear();
}

function goTitle() {
  setScene('title');
  screens.title({
    hasProgress: save.get('unlocked') > 1,
    onPlay: () => {
      const i = Math.min(save.get('unlocked') - 1, LEVELS.length - 1);
      runTotal = 0;
      runRanks = [];
      openBriefing(i);
    },
    onSelect: goSelect,
    onSettings: () => goSettings('title'),
    onCredits: () => { setScene('credits'); screens.credits({ onBack: goTitle }); },
  });
}

function goSelect() {
  setScene('select');
  screens.levelSelect({
    save,
    onPick: (i) => { runTotal = 0; runRanks = []; openBriefing(i); },
    onBack: goTitle,
  });
}

function goSettings(from) {
  returnTo = from;
  setScene('settings');
  screens.settings({
    save, audio,
    onBack: () => {
      renderer.quality = save.get('quality');
      if (returnTo === 'pause') pause();
      else if (returnTo === 'title') goTitle();
      else goSelect();
    },
    onReset: () => { save.reset(); goTitle(); },
  });
}

function openBriefing(i) {
  levelIndex = i;
  setScene('briefing');
  screens.briefing({
    level: LEVELS[i],
    index: i,
    onStart: () => startLevel(i),
    onBack: goSelect,
  });
}

function startLevel(i) {
  levelIndex = i;
  world = new World(LEVELS[i], audio);
  everSpotted = false;
  holdTimer = 0;
  el.level.textContent = LEVELS[i].codename;
  el.hint.textContent = isTouchDevice ? 'Left stick to move' : 'SHIFT sneak · E takedown';
  // The Enter/Space that dismissed the briefing must not also swing the knife.
  input.pressed.clear();
  setScene('play');
  showToast(LEVELS[i].brief[0], false, 3.4);
  audio.unlock();
}

function pause() {
  setScene('pause');
  screens.pause({
    onResume: () => setScene('play'),
    onRestart: () => startLevel(levelIndex),
    onSettings: () => goSettings('pause'),
    onQuit: goSelect,
  });
}

const FAIL_TIPS = {
  'SPOTTED': 'Guards freeze the moment they see you - that is your window. Charge and press E.',
  'BEAM TRIPPED': 'The beam dies when you pick up the keycard. Find it first.',
};

function showFailed(reason) {
  setScene('failed');
  screens.failed({
    reason,
    tip: FAIL_TIPS[reason] || null,
    onRetry: () => startLevel(levelIndex),
    onQuit: goSelect,
  });
}

function showCleared() {
  const lvl = LEVELS[levelIndex];
  const rank = world.rank(everSpotted);
  const result = {
    time: world.time,
    rank,
    intel: world.intelTaken,
    spotted: everSpotted,
  };
  const isBest = save.record(lvl.id, result);
  save.unlockThrough(levelIndex + 1);
  runTotal += world.time;
  runRanks.push(rank);

  const isLast = levelIndex >= LEVELS.length - 1;
  if (isLast) {
    audio.victory();
    setScene('ending');
    screens.ending({ totalTime: runTotal, ranks: runRanks, onMenu: goTitle });
    return;
  }

  audio.levelClear();
  setScene('cleared');
  screens.cleared({
    level: lvl,
    time: world.time,
    intel: world.intelTaken,
    intelTotal: world.intel.length,
    takedowns: world.takedowns,
    rank, isBest, isLast,
    onNext: () => openBriefing(levelIndex + 1),
    onReplay: () => startLevel(levelIndex),
    onQuit: goSelect,
  });
}

// -------------------------------------------------------------------- HUD

function showToast(text, warn, seconds = 2.6) {
  el.toast.textContent = text;
  el.toast.className = warn ? 'toast warn' : 'toast';
  el.toast.hidden = false;
  toastTimer = seconds;
}

function updateHud(dt) {
  el.time.textContent = formatTime(world.time);
  el.intel.textContent = `${world.intelTaken}/${world.intel.length}`;
  el.down.textContent = String(world.takedowns);
  el.chipIntel.classList.toggle('lit', world.intel.length > 0 && world.intelTaken === world.intel.length);

  if (!world.keycard) {
    el.card.textContent = 'N/A';
    el.chipCard.classList.remove('lit');
  } else {
    el.card.textContent = world.keycard.taken ? 'ACQUIRED' : 'LOCKED';
    el.chipCard.classList.toggle('lit', world.keycard.taken);
  }

  const alarm = world.alarm;
  const hunted = world.guards.some((g) => g.alive && g.state === GuardState.SEARCH);
  if (alarm > 0.02) {
    el.state.textContent = alarm >= 0.999 ? 'COMPROMISED' : 'SPOTTED';
    el.state.className = `hud-value ${alarm >= 0.999 ? 'state-alert' : 'state-seen'}`;
  } else if (hunted) {
    el.state.textContent = 'SEARCHING';
    el.state.className = 'hud-value state-seen';
  } else {
    el.state.textContent = 'UNDETECTED';
    el.state.className = 'hud-value state-clear';
  }
  el.stateSlab.classList.toggle('alarmed', alarm > 0.45);

  if (alarm > 0.02) {
    el.ring.hidden = false;
    el.ring.classList.toggle('hot', alarm > 0.6);
    el.ringFg.style.strokeDashoffset = String(119.4 * (1 - alarm));
  } else {
    el.ring.hidden = true;
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) el.toast.hidden = true;
  }
}

// -------------------------------------------------------------- world events

function drainEvents() {
  for (const ev of world.events) {
    switch (ev.type) {
      case 'footstep': audio.footstep(ev.sneaking); break;
      case 'intel':
        audio.intel();
        if (world.intelTaken === world.intel.length) showToast('All intel recovered', false, 2);
        break;
      case 'keycard':
        audio.keycard();
        showToast(world.laser ? 'Keycard acquired — beam offline' : 'Keycard acquired', false, 2.6);
        break;
      case 'takedown':
        audio.takedown();
        if (!ev.boss) showToast('Target down', false, 1.4);
        break;
      case 'bossDown': showToast('Yousif Ameer is down', false, 3); break;
      case 'swing': audio.swing(); break;
      case 'spotted':
        everSpotted = true;      // costs you the stealth points on rank
        audio.alert();
        break;
      case 'suspicious': audio.suspicious(); break;
      case 'alarm': break;
      case 'laser': audio.laserZap(); break;
      case 'fail': audio.fail(); break;
      case 'exit': break;
    }
  }
  world.events.length = 0;
}

// -------------------------------------------------------------------- loop

let last = performance.now();
let acc = 0;
const STEP = 1 / 120;   // fixed simulation step

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;    // tab was backgrounded

  input.update();

  if (scene === 'play') {
    if (input.hit('pause')) { pause(); input.endFrame(); return; }
    if (input.hit('restart')) { startLevel(levelIndex); input.endFrame(); return; }
    if (input.hit('mute')) { save.set('muted', !save.get('muted')); audio.setMuted(save.get('muted')); }

    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard++ < 8) {
      world.update(STEP, input);
      acc -= STEP;
    }
    drainEvents();
    updateHud(dt);

    audio.setTension(Math.max(world.alarm,
      world.guards.some((g) => g.alive && g.state === GuardState.SEARCH) ? 0.3 : 0));

    if (world.status !== 'playing') {
      holdTimer += dt;
      const wait = world.status === 'failed' ? 0.85 : 0.7;
      if (holdTimer > wait) {
        if (world.status === 'failed') showFailed(world.failReason);
        else showCleared();
      }
    }
  } else if (scene === 'pause' || scene === 'failed' || scene === 'cleared') {
    if (scene === 'failed' && input.hit('restart')) { startLevel(levelIndex); input.endFrame(); return; }
    if (scene === 'pause' && input.hit('pause')) { setScene('play'); input.endFrame(); return; }
    // Cosmetics only - the sim must not read input while a menu owns the keys.
    if (world) world.tickVisuals(dt);
  }

  if (world && scene !== 'title' && scene !== 'select' && scene !== 'settings' &&
      scene !== 'credits' && scene !== 'briefing' && scene !== 'ending') {
    renderer.draw(world, now / 1000, { showObjective: save.get('objective') });
  } else if (!world) {
    paintIdleBackdrop(now / 1000);
  }

  input.endFrame();
}

/** A slow drifting field behind the menus before any level has been loaded. */
function paintIdleBackdrop(t) {
  const ctx = renderer.ctx;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.09;
  for (let i = 0; i < 5; i++) {
    const a = t * 0.08 + i * 1.3;
    const x = WORLD_W / 2 + Math.cos(a) * (260 + i * 70);
    const y = WORLD_H / 2 + Math.sin(a * 0.7) * (150 + i * 40);
    ctx.drawImage(i % 2 ? ART.glowAmber : ART.glowCyan, x - 300, y - 300, 600, 600);
  }
  ctx.restore();
}

goTitle();
requestAnimationFrame(frame);
