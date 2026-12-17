/* Kingdoms Open World – Touch-Steuerung für Handy und Tablet.
   Linke Bildschirmhälfte: Joystick erscheint dort, wo der Daumen aufsetzt (weit auslenken = sprinten).
   Rechte Seite: Wischen dreht die Kamera, zwei Finger zoomen. Dazu große Tasten (Angriff, Blocken, Ausweichen,
   Springen, Interagieren, Waffen) – alles gleichzeitig benutzbar (Multitouch). Lage und Größe der Tasten lassen
   sich im Pausenmenü verschieben und werden gespeichert. Browser-Gesten (Zoomen, Scrollen, Lupe) sind abgeschaltet. */
(function (OW) {
  'use strict';
  const LS = 'kingdoms-ow-touch';
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* egal */ } } };

  // id, Symbol, Beschriftung, Anker (R = unten rechts, L = unten links, T = oben links), Abstand in Tastengrößen, Größe, Bedingung
  const BUTTONS = [
    ['attack', '⚔️', 'Angriff', 'R', 1.25, 1.25, 1.5, 'combat'],
    ['block', '🛡️', 'Blocken', 'R', 2.95, 0.8, 1.0, 'combat'],
    ['jump', '⤒', 'Springen', 'R', 0.8, 2.95, 1.0, ''],
    ['dodge', '💨', 'Ausweichen', 'R', 2.6, 2.3, 0.9, 'combat'],
    ['use', '✋', 'Nehmen', 'R', 2.35, 3.55, 0.95, ''],
    ['reload', '🔄', 'Laden', 'R', 4.05, 0.75, 0.75, 'xbow'],
    ['w1', '🗡️', '', 'R', 4.25, 1.85, 0.62, 'combat'],
    ['w2', '🏹', '', 'R', 5.0, 1.85, 0.62, 'combat'],
    ['w3', '🎯', '', 'R', 5.75, 1.85, 0.62, 'combat'],
    ['order', '🚩', 'Befehl', 'R', 3.6, 3.6, 0.75, 'army'],
    ['sprint', '🏃', 'Sprint', 'L', 0.8, 3.3, 0.8, ''],
    ['menu', '☰', '', 'T', 0.6, 1.45, 0.62, ''],
    ['inv', '🎒', '', 'T', 1.4, 1.45, 0.62, ''],
    ['map', '🗺️', '', 'T', 2.2, 1.45, 0.62, ''],
  ];

  class Touch {
    constructor(game, root) {
      this.g = game; this.I = game.input; this.root = root;
      this.active = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
      this.joy = null; this.cams = new Map(); this.pinch = 0; this.held = new Map(); this.sprintOn = false;
      this.state = {}; this.editing = false;
      this.cfg = Object.assign({ scale: 1, pos: {} }, JSON.parse(store.get(LS) || '{}'));
      const el = this.el = document.createElement('div');
      el.className = 'ow-touch';
      el.innerHTML = `<div class="ow-tzone"></div><div class="ow-joy" hidden><i></i></div>
        ${BUTTONS.map(([id, ic, lab]) => `<button class="ow-tb" data-tb="${id}"><span>${ic}</span>${lab ? `<small>${lab}</small>` : ''}</button>`).join('')}
        <div class="ow-tedit" hidden><b>Tasten anpassen</b><span>Ziehe die Tasten an ihren Platz.</span>
          <label>Größe <input type="range" min="0.7" max="1.5" step="0.05" value="${this.cfg.scale}"></label>
          <button class="ow-btn" data-te="reset">Zurücksetzen</button><button class="ow-btn primary" data-te="done">Fertig</button></div>
        <div class="ow-rotate" hidden><div><span>📱</span><b>Dreh dein Gerät ins Querformat</b><small>So hast du links den Joystick und rechts die Kampftasten.</small><button class="ow-btn" data-te="portrait">Hochkant weiterspielen</button></div></div>`;
      root.appendChild(el);
      this.zone = el.querySelector('.ow-tzone'); this.joyEl = el.querySelector('.ow-joy'); this.knob = this.joyEl.querySelector('i');
      this.btns = {};
      for (const b of el.querySelectorAll('.ow-tb')) this.btns[b.dataset.tb] = b;
      this.bind();
      this.layout();
      this.setActive(this.active);
    }
    setActive(on) {
      this.active = on;
      this.root.classList.toggle('ow-touchmode', on);
      this.el.hidden = !on;
      if (!on) this.releaseAll();
      // Touch an: einen eventuell gefangenen Mauszeiger freigeben, sonst kommen alle Berührungen bei (0,0) an
      if (on && document.pointerLockElement) { this.g.unlockIntent = true; try { document.exitPointerLock(); } catch (e) { /* egal */ } }
    }

    // ---------- Lage der Tasten ----------
    base() { const w = window.innerWidth, h = window.innerHeight; return Math.max(48, Math.min(84, Math.min(w, h) * 0.165)) * this.cfg.scale; }
    layout() {
      const u = this.base();
      this.u = u;
      for (const [id, , , anc, dx0, dy0, sz] of BUTTONS) {
        const b = this.btns[id], p = this.cfg.pos[id] || [anc, dx0, dy0];
        const s = Math.round(u * sz);
        b.style.width = b.style.height = s + 'px';
        b.style.fontSize = Math.round(s * 0.42) + 'px';
        const cx = p[1] * u, cy = p[2] * u;
        b.style.left = b.style.right = b.style.top = b.style.bottom = '';
        if (p[0] === 'R') { b.style.right = `calc(${Math.round(cx - s / 2)}px + env(safe-area-inset-right))`; b.style.bottom = `calc(${Math.round(cy - s / 2)}px + env(safe-area-inset-bottom))`; }
        else if (p[0] === 'L') { b.style.left = `calc(${Math.round(cx - s / 2)}px + env(safe-area-inset-left))`; b.style.bottom = `calc(${Math.round(cy - s / 2)}px + env(safe-area-inset-bottom))`; }
        else { b.style.left = `calc(${Math.round(cx - s / 2)}px + env(safe-area-inset-left))`; b.style.top = `calc(${Math.round(cy - s / 2)}px + env(safe-area-inset-top))`; }
      }
      this.rotateCheck();
    }
    rotateCheck() {
      const w = window.innerWidth, h = window.innerHeight;
      const phone = Math.min(w, h) < 560;
      this.el.querySelector('.ow-rotate').hidden = !(this.active && phone && h > w * 1.1 && !this.portraitOk && !this.g.paused);
    }
    save() { store.set(LS, JSON.stringify(this.cfg)); }

    // ---------- Ereignisse ----------
    bind() {
      const I = this.I;
      const prevent = e => { if (!e.target.closest('.ow-panel, .ow-dialog, .ow-start, .ow-menu, .ow-tedit')) e.preventDefault(); };
      this.onGesture = e => e.preventDefault();
      // Lupe, Zoomen und Scrollen des Browsers abschalten
      this.root.addEventListener('touchmove', prevent, { passive: false });
      this.root.addEventListener('touchstart', e => { if (e.target.closest('.ow-tzone, .ow-tb')) e.preventDefault(); if (!this.active) this.setActive(true); }, { passive: false });
      document.addEventListener('gesturestart', this.onGesture, { passive: false });
      document.addEventListener('gesturechange', this.onGesture, { passive: false });
      this.root.addEventListener('dblclick', e => e.preventDefault());
      this.root.addEventListener('contextmenu', e => { if (this.active) e.preventDefault(); });
      // Joystick und Kamera
      const Z = this.zone;
      Z.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && (document.pointerLockElement || e.button !== 0)) return;
        e.preventDefault();
        try { Z.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
        const w = window.innerWidth;
        if (!this.joy && e.clientX < w * 0.42) {
          this.joy = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
          const R = this.u * 0.95;
          Object.assign(this.joyEl.style, { left: e.clientX + 'px', top: e.clientY + 'px', width: R * 2 + 'px', height: R * 2 + 'px' });
          this.knob.style.transform = 'translate(-50%,-50%)';
          this.joyEl.hidden = false;
        } else {
          this.cams.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (this.cams.size === 2) this.pinch = this.pinchDist();
        }
      });
      Z.addEventListener('pointermove', e => {
        if (this.joy && e.pointerId === this.joy.id) {
          const R = this.u * 0.95;
          let dx = e.clientX - this.joy.x, dy = e.clientY - this.joy.y;
          const d = Math.hypot(dx, dy);
          // Joystick wandert mit, wenn der Daumen weit hinauszieht
          if (d > R * 1.35) { const k = (d - R * 1.35) / d; this.joy.x += dx * k; this.joy.y += dy * k; dx -= dx * k; dy -= dy * k; this.joyEl.style.left = this.joy.x + 'px'; this.joyEl.style.top = this.joy.y + 'px'; }
          const dd = Math.hypot(dx, dy), m = Math.min(1, dd / R);
          this.joy.dx = dd > 0 ? dx / dd * m : 0; this.joy.dy = dd > 0 ? dy / dd * m : 0;
          const kx = this.joy.dx * R, ky = this.joy.dy * R;
          this.knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
          this.joyEl.classList.toggle('run', m > 0.92);
          return;
        }
        const c = this.cams.get(e.pointerId);
        if (!c) return;
        if (this.cams.size >= 2) {
          c.x = e.clientX; c.y = e.clientY;
          const d = this.pinchDist();
          if (this.pinch) I.wheel -= (d - this.pinch) * 4.2;
          this.pinch = d;
          return;
        }
        I.dx += (e.clientX - c.x) * 1.25; I.dy += (e.clientY - c.y) * 1.0;
        c.x = e.clientX; c.y = e.clientY;
      });
      const up = e => {
        if (this.joy && e.pointerId === this.joy.id) { this.joy = null; this.joyEl.hidden = true; this.joyEl.classList.remove('run'); }
        if (this.cams.delete(e.pointerId)) this.pinch = this.cams.size === 2 ? this.pinchDist() : 0;
      };
      Z.addEventListener('pointerup', up); Z.addEventListener('pointercancel', up); Z.addEventListener('lostpointercapture', up);
      // Tasten
      for (const [id, b] of Object.entries(this.btns)) {
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); e.stopPropagation();
          try { b.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
          if (this.editing) { this.dragStart(id, b, e); return; }
          this.held.set(e.pointerId, id);
          b.classList.add('on');
          this.press(id, true);
        });
        const rel = e => {
          if (this.editing) { this.dragEnd(); return; }
          if (this.held.get(e.pointerId) !== id) return;
          this.held.delete(e.pointerId);
          b.classList.remove('on');
          this.press(id, false);
        };
        b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
        b.addEventListener('pointermove', e => { if (this.editing && this.drag) this.dragMove(e); });
        b.addEventListener('click', e => e.stopPropagation());
      }
      // Bearbeiten
      const ed = this.el.querySelector('.ow-tedit');
      ed.querySelector('input').addEventListener('input', e => { this.cfg.scale = +e.target.value; this.layout(); this.save(); });
      this.el.addEventListener('click', e => {
        const t = e.target.closest('[data-te]');
        if (!t) return;
        e.stopPropagation();
        if (t.dataset.te === 'reset') { this.cfg = { scale: 1, pos: {} }; ed.querySelector('input').value = 1; this.layout(); this.save(); }
        if (t.dataset.te === 'done') this.edit(false);
        if (t.dataset.te === 'portrait') { this.portraitOk = true; this.rotateCheck(); }
      });
      this.onResize = () => setTimeout(() => this.layout(), 60);
      window.addEventListener('resize', this.onResize);
      window.addEventListener('orientationchange', this.onResize);
    }
    pinchDist() { const p = [...this.cams.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }

    // Taste gedrückt / losgelassen → wie Tastatur und Maus
    press(id, down) {
      const I = this.I, key = code => { if (down) { if (!I.keys.has(code)) I.pressed.add(code); I.keys.add(code); } else I.keys.delete(code); };
      switch (id) {
        case 'attack': I.mb[0] = down; if (down) I.clicked = true; break;
        case 'block': I.mb[2] = down; break;
        case 'jump': key('Space'); break;
        case 'dodge': key('KeyQ'); break;
        case 'use': key('KeyE'); break;
        case 'reload': key('KeyR'); break;
        case 'w1': key('Digit1'); break;
        case 'w2': key('Digit2'); break;
        case 'w3': key('Digit3'); break;
        case 'order': key('KeyF'); break;
        case 'sprint': if (down) { this.sprintOn = !this.sprintOn; this.btns.sprint.classList.toggle('lit', this.sprintOn); } break;
        case 'menu': if (down) I.pressed.add('Escape'); break;
        case 'inv': if (down) I.pressed.add('KeyI'); break;
        case 'map': if (down) I.pressed.add('KeyM'); break;
      }
    }
    releaseAll() {
      for (const [pid, id] of this.held) { this.btns[id].classList.remove('on'); this.press(id, false); }
      this.held.clear(); this.joy = null; this.cams.clear(); this.pinch = 0;
      if (this.joyEl) this.joyEl.hidden = true;
      this.I.move = null;
    }

    // jedes Bild: Joystick an die Eingabe geben, Tasten passend ein-/ausblenden
    update(st) {
      if (!this.active) return;
      const I = this.I;
      if (this.joy && (this.joy.dx || this.joy.dy)) {
        const m = Math.hypot(this.joy.dx, this.joy.dy);
        I.move = { x: this.joy.dx, y: this.joy.dy, m };
        I.touchSprint = m > 0.92 || this.sprintOn;
      } else { I.move = null; I.touchSprint = false; }
      const key = [st.play, st.dialog, st.combat, st.weapon, st.target, st.army, this.editing].join('|');
      if (key === this.lastKey) return;
      this.lastKey = key;
      if (!st.play && !this.editing) this.releaseAll();
      this.el.classList.toggle('play', !!st.play || this.editing);
      this.el.classList.toggle('dlg', !!st.dialog && !this.editing);
      for (const [id, , , , , , , need] of BUTTONS) {
        const b = this.btns[id];
        let show = !need || (need === 'combat' && st.combat) || (need === 'xbow' && st.weapon === 'xbow') || (need === 'army' && st.army);
        if (this.editing) show = true;
        b.hidden = !show;
      }
      const block = this.btns.block;
      const ranged = st.weapon === 'bow' || st.weapon === 'xbow';
      block.querySelector('span').textContent = ranged ? '🎯' : '🛡️';
      block.querySelector('small').textContent = ranged ? 'Zielen' : 'Blocken';
      this.btns.attack.querySelector('small').textContent = ranged ? 'Schuss' : 'Angriff';
      this.btns.use.classList.toggle('lit', !!st.target || !!st.dialog);
      this.btns.use.querySelector('small').textContent = st.dialog ? 'Weiter' : st.tkind === 'npc' || st.tkind === 'kf' ? 'Sprechen' : st.tkind === 'chest' ? 'Öffnen' : st.tkind === 'travel' ? 'Reisen' : 'Nehmen';
      this.rotateCheck();
    }

    // ---------- Tasten verschieben ----------
    edit(on) {
      this.editing = on;
      this.el.classList.toggle('editing', on);
      this.el.querySelector('.ow-tedit').hidden = !on;
      this.lastKey = null;
      if (on) { this.releaseAll(); this.g.ui.closeMenu(); this.update({ play: true }); }
      else { this.g.ui.openMenu(); }
    }
    dragStart(id, b, e) { const r = b.getBoundingClientRect(); this.drag = { id, b, ox: e.clientX - (r.left + r.width / 2), oy: e.clientY - (r.top + r.height / 2) }; b.classList.add('on'); }
    dragMove(e) {
      const d = this.drag, w = window.innerWidth, h = window.innerHeight, u = this.u;
      const cx = Math.max(20, Math.min(w - 20, e.clientX - d.ox)), cy = Math.max(20, Math.min(h - 20, e.clientY - d.oy));
      // nächste Ecke als Anker (so bleibt die Lage auch nach dem Drehen sinnvoll)
      const anc = cy < h * 0.35 && cx < w * 0.5 ? 'T' : cx < w * 0.5 ? 'L' : 'R';
      this.cfg.pos[d.id] = anc === 'R' ? ['R', (w - cx) / u, (h - cy) / u] : anc === 'L' ? ['L', cx / u, (h - cy) / u] : ['T', cx / u, cy / u];
      this.layout();
    }
    dragEnd() { if (this.drag) { this.drag.b.classList.remove('on'); this.drag = null; this.save(); } }

    // Vollbild und Querformat (wo der Browser es erlaubt)
    fullscreen() {
      if (!this.active) return;
      const d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen;
      if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
      try {
        const p = req.call(d, { navigationUI: 'hide' });
        const lock = () => { try { const q = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (q && q.catch) q.catch(() => {}); } catch (e) { /* egal */ } };
        if (p && p.then) p.then(lock, () => {}); else lock();
      } catch (e) { /* egal */ }
    }
    dispose() {
      document.removeEventListener('gesturestart', this.onGesture);
      document.removeEventListener('gesturechange', this.onGesture);
      window.removeEventListener('resize', this.onResize);
      window.removeEventListener('orientationchange', this.onResize);
      try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen(); } catch (e) { /* egal */ }
      this.el.remove();
    }
  }

  OW.Touch = Touch;
})(window.OW = window.OW || {});
