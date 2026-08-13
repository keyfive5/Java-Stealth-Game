// Keyboard, gamepad and touch collapsed into one poll-able state object.

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  KeyE: 'action', Space: 'action', KeyJ: 'action', Enter: 'action',
  ShiftLeft: 'sneak', ShiftRight: 'sneak', KeyC: 'sneak', ControlLeft: 'sneak',
  Escape: 'pause', KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();      // cleared every frame after being read
    this.axis = { x: 0, y: 0 };    // analogue stick, -1..1
    this.touchActive = false;
    this._touchAxis = { x: 0, y: 0 };
    this._touchBtn = { action: false, sneak: false };
    this._listeners = [];
    this._bindKeyboard();
  }

  _bindKeyboard() {
    const onDown = (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      // Space/arrows scroll the page otherwise.
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.down.add(a);
      this.pressed.add(a);
      this.touchActive = false;
    };
    const onUp = (e) => {
      const a = KEYMAP[e.code];
      if (a) this.down.delete(a);
    };
    addEventListener('keydown', onDown, { passive: false });
    addEventListener('keyup', onUp);
    addEventListener('blur', () => this.down.clear());
    this._listeners.push(() => {
      removeEventListener('keydown', onDown);
      removeEventListener('keyup', onUp);
    });
  }

  /** Wire the on-screen stick and buttons. Called once at boot. */
  bindTouch(stickEl, buttons) {
    const nub = stickEl.querySelector('.stick-nub');
    let id = null, cx = 0, cy = 0, radius = 1;

    const start = (e) => {
      const t = e.changedTouches ? e.changedTouches[0] : e;
      const r = stickEl.getBoundingClientRect();
      id = t.identifier ?? 'mouse';
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      radius = r.width * 0.42;
      this.touchActive = true;
      move(e);
    };
    const move = (e) => {
      if (id === null) return;
      const list = e.changedTouches ? Array.from(e.changedTouches) : [e];
      const t = list.find((p) => (p.identifier ?? 'mouse') === id);
      if (!t) return;
      e.preventDefault();
      let dx = (t.clientX - cx) / radius;
      let dy = (t.clientY - cy) / radius;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      this._touchAxis.x = dx;
      this._touchAxis.y = dy;
      nub.style.transform = `translate(${dx * 42}%, ${dy * 42}%)`;
    };
    const end = () => {
      id = null;
      this._touchAxis.x = this._touchAxis.y = 0;
      nub.style.transform = '';
    };

    stickEl.addEventListener('touchstart', start, { passive: false });
    stickEl.addEventListener('touchmove', move, { passive: false });
    stickEl.addEventListener('touchend', end);
    stickEl.addEventListener('touchcancel', end);
    stickEl.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') start(e); });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') move(e); });
    addEventListener('pointerup', end);

    for (const [action, el] of Object.entries(buttons)) {
      if (!el) continue;
      const press = (e) => {
        e.preventDefault();
        this.touchActive = true;
        this._touchBtn[action] = true;
        this.down.add(action);
        this.pressed.add(action);
      };
      const release = () => {
        this._touchBtn[action] = false;
        this.down.delete(action);
      };
      el.addEventListener('touchstart', press, { passive: false });
      el.addEventListener('touchend', release);
      el.addEventListener('touchcancel', release);
      el.addEventListener('mousedown', press);
      addEventListener('mouseup', release);
    }
  }

  /** Poll gamepads and fold the result into the shared state. */
  _pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const dz = 0.22;
      const ax = Math.abs(p.axes[0]) > dz ? p.axes[0] : 0;
      const ay = Math.abs(p.axes[1]) > dz ? p.axes[1] : 0;
      if (ax || ay) { this.axis.x = ax; this.axis.y = ay; this.touchActive = false; }
      const btn = (i) => p.buttons[i] && p.buttons[i].pressed;
      if (btn(12)) this.axis.y = -1;
      if (btn(13)) this.axis.y = 1;
      if (btn(14)) this.axis.x = -1;
      if (btn(15)) this.axis.x = 1;
      this._padEdge = this._padEdge || {};
      const edge = (i, action) => {
        const now = btn(i);
        if (now && !this._padEdge[i]) { this.pressed.add(action); this.down.add(action); }
        if (!now && this._padEdge[i]) this.down.delete(action);
        this._padEdge[i] = now;
      };
      edge(0, 'action'); edge(2, 'action');
      edge(1, 'sneak'); edge(10, 'sneak');
      edge(9, 'pause');
      break;
    }
  }

  /** Call once per frame, before reading. */
  update() {
    this.axis.x = 0;
    this.axis.y = 0;
    if (this.down.has('left')) this.axis.x -= 1;
    if (this.down.has('right')) this.axis.x += 1;
    if (this.down.has('up')) this.axis.y -= 1;
    if (this.down.has('down')) this.axis.y += 1;
    this._pollPad();
    if (this._touchAxis.x || this._touchAxis.y) {
      this.axis.x = this._touchAxis.x;
      this.axis.y = this._touchAxis.y;
    }
    const len = Math.hypot(this.axis.x, this.axis.y);
    if (len > 1) { this.axis.x /= len; this.axis.y /= len; }
  }

  held(a) { return this.down.has(a); }
  hit(a) { return this.pressed.has(a); }
  endFrame() { this.pressed.clear(); }
}
