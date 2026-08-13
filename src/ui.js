// Menus, briefings and the save file. Screens are plain DOM stacked over the
// canvas so they stay crisp and keyboard-accessible at any resolution.

import { LEVELS } from './levels.js';

const KEY = 'zee.shadow-protocol.v1';

const DEFAULTS = {
  unlocked: 1,
  best: {},            // levelId -> { time, rank, intel, spotted }
  music: 0.6,
  sfx: 0.8,
  muted: false,
  quality: 'high',
  objective: true,
  seenIntro: false,
};

export class Save {
  constructor() {
    this.data = { ...DEFAULTS };
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...DEFAULTS, ...JSON.parse(raw) };
    } catch { /* private mode, or corrupt - fall back to defaults */ }
  }

  write() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
  }

  get(k) { return this.data[k]; }

  set(k, v) { this.data[k] = v; this.write(); }

  isUnlocked(index) { return index < this.data.unlocked; }

  unlockThrough(index) {
    if (index + 1 > this.data.unlocked) {
      this.data.unlocked = Math.min(LEVELS.length, index + 1);
      this.write();
    }
  }

  record(levelId, result) {
    const cur = this.data.best[levelId];
    const better = !cur ||
      RANK_ORDER[result.rank] > RANK_ORDER[cur.rank] ||
      (result.rank === cur.rank && result.time < cur.time);
    if (better) {
      this.data.best[levelId] = result;
      this.write();
    }
    return better;
  }

  reset() {
    this.data = { ...DEFAULTS, music: this.data.music, sfx: this.data.sfx, muted: this.data.muted };
    this.write();
  }
}

const RANK_ORDER = { C: 1, B: 2, A: 3, S: 4 };

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

// ------------------------------------------------------------------ screens

const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(kid));
  }
  return el;
};

export class Screens {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.current = null;
  }

  clear() {
    this.root.replaceChildren();
    this.current = null;
  }

  _show(name, node) {
    this.root.replaceChildren(node);
    this.current = name;
    const first = node.querySelector('button:not([disabled])');
    if (first) first.focus({ preventScroll: true });
    return node;
  }

  _btn(label, onClick, cls = 'btn', sub = null) {
    return h('button', {
      class: cls,
      onclick: () => { this.audio.ui(); onClick(); },
    }, label, sub ? h('small', {}, sub) : null);
  }

  // ------------------------------------------------------------------ title

  title({ onPlay, onSelect, onSettings, onCredits, hasProgress }) {
    return this._show('title', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, 'A remake of a 2019 pair-programming project'),
      h('h1', { class: 'title' }, 'ZEE ', h('span', { class: 'thin' }, '// Shadow Protocol')),
      h('p', { class: 'subtitle' },
        'Top-down infiltration. Read the light cones, stay out of them, and close the distance ',
        'before anyone finishes shouting. Seven sectors. No second chances.'),
      h('hr', { class: 'rule' }),
      h('div', { class: 'menu' },
        this._btn(hasProgress ? 'Continue' : 'Begin Infiltration', onPlay, 'btn primary'),
        this._btn('Select Sector', onSelect),
        this._btn('Settings', onSettings),
        this._btn('About', onCredits, 'btn ghost'),
      ),
      h('div', { class: 'keyline' },
        h('span', {}, h('kbd', {}, 'WASD'), 'move'),
        h('span', {}, h('kbd', {}, 'Shift'), 'sneak'),
        h('span', {}, h('kbd', {}, 'E'), 'takedown'),
        h('span', {}, h('kbd', {}, 'R'), 'restart'),
        h('span', {}, h('kbd', {}, 'Esc'), 'pause'),
      ),
    ));
  }

  // ----------------------------------------------------------- level select

  levelSelect({ save, onPick, onBack }) {
    const cards = LEVELS.map((lvl, i) => {
      const locked = !save.isUnlocked(i);
      const best = save.get('best')[lvl.id];
      return h('button', {
        class: 'card',
        disabled: locked,
        onclick: () => { if (!locked) { this.audio.ui(); onPick(i); } },
      },
        h('span', { class: 'c-no' }, lvl.codename.split(' / ')[0]),
        h('span', { class: 'c-name' }, locked ? 'CLASSIFIED' : lvl.name),
        h('span', { class: 'c-meta' },
          locked ? 'Locked' : best ? formatTime(best.time) : 'Not cleared',
          best ? h('span', { class: `rank ${best.rank}` }, best.rank) : null,
        ),
      );
    });

    return this._show('select', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, 'Mission Log'),
      h('h2', { class: 'title', style: 'font-size:clamp(22px,3.6vw,44px)' }, 'Select Sector'),
      h('div', { class: 'grid' }, cards),
      h('div', { class: 'menu' }, this._btn('Back', onBack, 'btn ghost')),
    ));
  }

  // --------------------------------------------------------------- briefing

  briefing({ level, index, onStart, onBack }) {
    return this._show('briefing', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, level.codename),
      h('h2', { class: 'title', style: 'font-size:clamp(26px,4.6vw,58px)' }, level.name),
      h('div', { class: 'brief' },
        level.brief.map((line) => h('p', {}, line)),
        (level.tips || []).map((tip) => h('p', { class: 'tip' }, tip)),
      ),
      h('div', { class: 'menu' },
        this._btn('Move In', onStart, 'btn primary'),
        this._btn('Back', onBack, 'btn ghost'),
      ),
    ));
  }

  // ------------------------------------------------------------------ pause

  pause({ onResume, onRestart, onSettings, onQuit }) {
    return this._show('pause', h('div', { class: 'screen clear' },
      h('p', { class: 'eyebrow' }, 'Holding position'),
      h('h2', { class: 'title', style: 'font-size:clamp(24px,4vw,52px)' }, 'Paused'),
      h('div', { class: 'menu' },
        this._btn('Resume', onResume, 'btn primary'),
        this._btn('Restart Sector', onRestart),
        this._btn('Settings', onSettings),
        this._btn('Abort to Menu', onQuit, 'btn ghost'),
      ),
    ));
  }

  // ----------------------------------------------------------------- failed

  failed({ reason, onRetry, onQuit, tip }) {
    return this._show('failed', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow', style: 'color:var(--danger)' }, reason),
      h('h2', { class: 'title', style: 'font-size:clamp(28px,5.2vw,64px)' }, 'Mission Failed'),
      tip ? h('p', { class: 'subtitle' }, tip) : null,
      h('div', { class: 'menu' },
        this._btn('Retry', onRetry, 'btn primary'),
        this._btn('Abort to Menu', onQuit, 'btn ghost'),
      ),
      h('div', { class: 'keyline' }, h('span', {}, h('kbd', {}, 'R'), 'quick retry')),
    ));
  }

  // ---------------------------------------------------------------- cleared

  cleared({ level, time, intel, intelTotal, takedowns, rank, isBest, onNext, onReplay, onQuit, isLast }) {
    return this._show('cleared', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, `${level.codename} - clear`),
      h('div', { class: `big-rank rank ${rank}` }, rank),
      isBest ? h('p', { class: 'eyebrow' }, 'New personal best') : null,
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Time'), h('div', { class: 's-v' }, formatTime(time))),
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Intel'), h('div', { class: 's-v' }, `${intel}/${intelTotal}`)),
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Takedowns'), h('div', { class: 's-v' }, String(takedowns))),
      ),
      h('div', { class: 'menu' },
        isLast ? null : this._btn('Next Sector', onNext, 'btn primary'),
        this._btn('Replay', onReplay, isLast ? 'btn primary' : 'btn'),
        this._btn('Mission Log', onQuit, 'btn ghost'),
      ),
    ));
  }

  // ----------------------------------------------------------------- ending

  ending({ totalTime, ranks, onMenu }) {
    return this._show('ending', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, 'Target neutralised'),
      h('h2', { class: 'title', style: 'font-size:clamp(26px,5vw,62px)' }, 'Exfiltrate'),
      h('p', { class: 'subtitle' },
        'Ameer is down and the compound never woke up. ',
        h('strong', {}, 'Zee walks out the way he came in'), ' - through the dark.'),
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Total time'), h('div', { class: 's-v' }, formatTime(totalTime))),
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Sectors'), h('div', { class: 's-v' }, `${ranks.length}/${LEVELS.length}`)),
        h('div', { class: 'stat' }, h('div', { class: 's-k' }, 'Best ranks'), h('div', { class: 's-v' }, ranks.filter((r) => r === 'S').length + ' S')),
      ),
      h('p', { class: 'credits' },
        'Original ', h('em', {}, 'ZeeTheGame'), ' built in Greenfoot, 2019.'),
      h('div', { class: 'menu' }, this._btn('Return to Menu', onMenu, 'btn primary')),
    ));
  }

  // --------------------------------------------------------------- settings

  settings({ save, audio, onBack, onReset }) {
    const row = (label, control) => h('div', { class: 'row' }, h('span', {}, label), control);

    const slider = (value, onInput) => h('input', {
      type: 'range', min: '0', max: '1', step: '0.05', value: String(value),
      oninput: (e) => onInput(parseFloat(e.target.value)),
    });

    const toggle = (on, labels, onToggle) => {
      const btn = h('button', { class: 'switch', 'aria-pressed': String(on) }, on ? labels[0] : labels[1]);
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(next));
        btn.textContent = next ? labels[0] : labels[1];
        this.audio.ui();
        onToggle(next);
      });
      return btn;
    };

    return this._show('settings', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, 'Configuration'),
      h('h2', { class: 'title', style: 'font-size:clamp(22px,3.6vw,44px)' }, 'Settings'),
      h('div', { class: 'settings' },
        row('Music', slider(save.get('music'), (v) => { save.set('music', v); audio.setMusicVolume(v); })),
        row('Effects', slider(save.get('sfx'), (v) => { save.set('sfx', v); audio.setSfxVolume(v); })),
        row('Audio', toggle(!save.get('muted'), ['ON', 'MUTED'], (v) => { save.set('muted', !v); audio.setMuted(!v); })),
        row('Shadow detail', toggle(save.get('quality') === 'high', ['HIGH', 'FAST'],
          (v) => save.set('quality', v ? 'high' : 'fast'))),
        row('Objective marker', toggle(save.get('objective'), ['ON', 'OFF'], (v) => save.set('objective', v))),
      ),
      h('div', { class: 'menu' },
        this._btn('Back', onBack, 'btn primary'),
        this._btn('Erase Progress', () => {
          if (confirm('Erase all mission progress and best ranks?')) onReset();
        }, 'btn ghost'),
      ),
    ));
  }

  // ---------------------------------------------------------------- credits

  credits({ onBack }) {
    return this._show('credits', h('div', { class: 'screen' },
      h('p', { class: 'eyebrow' }, 'About'),
      h('h2', { class: 'title', style: 'font-size:clamp(22px,3.6vw,44px)' }, 'Provenance'),
      h('p', { class: 'subtitle' },
        'In 2019 two students built ', h('strong', {}, 'ZeeTheGame'), ' in Greenfoot as a pair-programming ',
        'project: seven hand-placed levels, patrolling guards and a knife. ',
        'This is a ground-up rebuild of that game for the browser - same levels, same story beats, ',
        'new engine, and artwork drawn entirely in code.'),
      h('p', { class: 'subtitle' },
        'The original Java source is preserved unmodified in the repository under ',
        h('strong', {}, 'original/'), '. Not one line of it was edited.'),
      h('p', { class: 'credits' },
        'Built with vanilla JavaScript, Canvas 2D and the Web Audio API. No engine, no dependencies, no asset files.'),
      h('div', { class: 'menu' }, this._btn('Back', onBack, 'btn primary')),
    ));
  }
}
