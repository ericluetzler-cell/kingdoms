/* Kingdoms Open World – Oberfläche.
   Schlank wie gewünscht: Minikarte mit Uhrzeit, Ortsname, Quest-Liste, Interaktionshinweis.
   Dazu Gesprächsfenster, Inventar (Tab/I), Weltkarte (M) und Pausenmenü (Esc) im Kingdoms-Stil. */
(function (OW) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  class UI {
    constructor(root, game) {
      this.root = root; this.g = game;
      root.innerHTML = `
        <div class="ow-hud" hidden>
          <div class="ow-tl"><div class="ow-gold"><span>🪙</span><b>0</b></div><div class="ow-keys">Tab Inventar · M Karte · Esc Menü</div></div>
          <div class="ow-tr">
            <div class="ow-mini"><canvas width="176" height="176"></canvas><div class="ow-mini-n">N</div><div class="ow-clock"><i></i><span>08:00</span></div></div>
            <div class="ow-loc"></div>
            <div class="ow-quests"></div>
          </div>
          <div class="ow-prompt" hidden><kbd>E</kbd><span></span></div>
          <div class="ow-toasts"></div>
          <div class="ow-banner"><small></small><b></b></div>
          <div class="ow-marks"></div>
          <div class="ow-cross"></div>
        </div>
        <div class="ow-dialog" hidden><div class="ow-dlg-name"><b></b><small></small></div><p></p><div class="ow-dlg-opts"></div><div class="ow-dlg-more">E ▸</div></div>
        <div class="ow-panel ow-inv" hidden></div>
        <div class="ow-panel ow-map" hidden><div class="ow-map-head"><b></b><small>M oder Esc zum Schließen</small><button class="ow-x" data-ow="close">✕</button></div><div class="ow-map-wrap"><canvas width="640" height="640"></canvas></div><div class="ow-map-legend"></div></div>
        <div class="ow-panel ow-menu" hidden></div>
        <div class="ow-start" hidden></div>
        <div class="ow-load"><div class="ow-load-box"><div class="ow-load-crest">🌍</div><h1>Open World</h1><h2></h2><div class="ow-bar"><i></i></div><p class="ow-load-t">Lade…</p><p class="ow-tip"></p></div></div>
        <div class="ow-fade"></div>`;
      const $ = s => root.querySelector(s);
      this.$ = $;
      this.hud = $('.ow-hud'); this.mini = $('.ow-mini canvas'); this.mctx = this.mini.getContext('2d');
      this.locEl = $('.ow-loc'); this.questEl = $('.ow-quests'); this.promptEl = $('.ow-prompt'); this.toastEl = $('.ow-toasts');
      this.bannerEl = $('.ow-banner'); this.marksEl = $('.ow-marks'); this.dlg = $('.ow-dialog'); this.inv = $('.ow-inv'); this.map = $('.ow-map');
      this.menu = $('.ow-menu'); this.start = $('.ow-start'); this.load = $('.ow-load'); this.goldEl = $('.ow-gold b');
      this.marks = new Map(); this.bubbles = [];
      this.miniT = 0; this.questDirty = true;
      const tips = ['Shift gedrückt halten zum Sprinten.', 'Mondkraut leuchtet nachts blau.', 'Häuser kann man betreten – Türen öffnen sich von selbst.', 'Mit dem Mausrad zoomst du die Kamera.', 'Die Leute im Dorf kennen Gerüchte über verborgene Orte.', 'Schwimmen ist erlaubt. Und gesund.'];
      $('.ow-tip').textContent = '💡 ' + tips[Math.floor(Math.random() * tips.length)];
      root.addEventListener('click', e => this.onClick(e));
    }

    // ---------- Laden und Start ----------
    loading(p, text, title) {
      if (title) this.$('.ow-load h2').textContent = title;
      this.$('.ow-bar i').style.width = Math.round(p * 100) + '%';
      if (text) this.$('.ow-load-t').textContent = text;
    }
    loadError(msg) {
      this.$('.ow-load-t').innerHTML = '⚠️ ' + esc(msg);
      this.$('.ow-tip').innerHTML = '<button class="ow-btn" data-ow="quit">Zurück</button>';
    }
    ready() {
      this.load.classList.add('gone');
      setTimeout(() => { this.load.hidden = true; }, 700);
      this.hud.hidden = false;
    }
    showStart(first) {
      this.start.hidden = false;
      this.start.innerHTML = `<div class="ow-start-box">
        <h1>${esc(this.g.gen.names.village)}</h1><p>${esc(this.g.subtitle)}</p>
        ${this.g.touch && this.g.touch.active ? `<div class="ow-ctrls">
          <div><kbd>🕹️</kbd><span>Linke Seite: Daumen aufsetzen und laufen (weit ziehen = rennen)</span></div>
          <div><kbd>👆</kbd><span>Rechte Seite: wischen dreht die Kamera</span></div>
          <div><kbd>🤏</kbd><span>Zwei Finger: zoomen</span></div>
          <div><kbd>✋</kbd><span>Sprechen, nehmen, öffnen</span></div>
          <div><kbd>⚔️</kbd><span>Angreifen (halten = aufgeladener Schlag)</span></div>
          <div><kbd>🛡️</kbd><span>Blocken – beim Bogen: Zielen</span></div>
          <div><kbd>💨</kbd><span>Ausweichrolle</span></div>
          <div><kbd>⤒</kbd><span>Springen</span></div>
          <div><kbd>☰</kbd><span>Menü – dort kannst du die Tasten verschieben</span></div>
        </div>` : `<div class="ow-ctrls">
          <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span>Laufen</span></div>
          <div><kbd>Maus</kbd><span>Kamera drehen</span></div>
          <div><kbd>Shift</kbd><span>Sprinten</span></div>
          <div><kbd>Leertaste</kbd><span>Springen</span></div>
          <div><kbd>E</kbd><span>Sprechen, nehmen, öffnen</span></div>
          <div><kbd>Linke Maus</kbd><span>Angreifen · halten = aufgeladen</span></div>
          <div><kbd>Rechte Maus</kbd><span>Blocken · mit Bogen: Zielen</span></div>
          <div><kbd>Q</kbd><span>Ausweichrolle</span></div>
          <div><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><span>Schwert · Bogen · Armbrust</span></div>
          <div><kbd>R</kbd><span>Armbrust nachladen</span></div>
          <div><kbd>Rad</kbd><span>Zoomen</span></div>
          <div><kbd>Tab</kbd><span>Inventar</span></div>
          <div><kbd>M</kbd><span>Karte</span></div>
        </div>`}
        <button class="ow-btn primary" data-ow="play">${first ? 'Losspielen' : 'Weiterspielen'}</button>
        <small>${this.g.touch && this.g.touch.active ? 'Am besten im Querformat spielen.' : 'Klicke, um die Maus zu fangen. Esc gibt sie wieder frei.'}</small></div>`;
    }
    hideStart() { this.start.hidden = true; }

    // ---------- Klicks ----------
    onClick(e) {
      const b = e.target.closest('[data-ow]');
      if (!b) { if (e.target.closest('.ow-dialog')) { this.dlgNext(); return; } if (e.target === this.g.canvas && !this.anyOpen()) this.g.resume(); return; }
      const a = b.dataset.ow;
      e.stopPropagation();
      this.g.sound.play('click');
      if (a === 'play' || a === 'resume') { this.closeMenu(); this.g.resume(); }
      else if (a === 'quit') this.g.quit();
      else if (a === 'opt') { this.dlgChoose(+b.dataset.i); }
      else if (a === 'q') { this.g.setQuality(b.dataset.v); this.renderMenu(); }
      else if (a === 'sfx') { this.g.sound.toggle(); this.renderMenu(); }
      else if (a === 'music') { if (window.Sound) Sound.toggleMusic(); this.renderMenu(); }
      else if (a === 'sens') { this.g.input.sens = +b.dataset.v; this.g.prefs.sens = this.g.input.sens; this.g.savePrefs(); this.renderMenu(); }
      else if (a === 'inv') { this.g.togglePanel('inv'); }
      else if (a === 'map') { this.g.togglePanel('map'); }
      else if (a === 'use') { this.g.useItem(b.dataset.id); this.renderInventory(); }
      else if (a === 'close') { this.g.closePanels(); }
      else if (a === 'tedit') { this.g.touch.edit(true); }
      else if (a === 'reset') { if (confirm('Fortschritt in dieser Welt löschen und neu beginnen?')) this.g.resetSave(); }
    }
    anyOpen() { return !this.dlg.hidden || !this.inv.hidden || !this.map.hidden || !this.menu.hidden || !this.start.hidden; }

    // ---------- Meldungen ----------
    toast(html, kind = '') {
      const t = h('div', 'ow-toast ' + kind, html);
      this.toastEl.appendChild(t);
      while (this.toastEl.children.length > 5) this.toastEl.firstChild.remove();
      setTimeout(() => t.classList.add('out'), 4200);
      setTimeout(() => t.remove(), 4800);
    }
    banner(name, sub) {
      const b = this.bannerEl;
      b.querySelector('b').textContent = name; b.querySelector('small').textContent = sub || '';
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    }
    setLocation(name) { if (this.locEl.textContent !== name) this.locEl.textContent = name; }
    setGold(n) { this.goldEl.textContent = n; }
    prompt(text, sp) {
      const p = this.promptEl;
      if (!text) { p.hidden = true; return; }
      p.hidden = false;
      p.querySelector('span').textContent = text;
      if (sp) { p.style.left = sp.x + 'px'; p.style.top = sp.y + 'px'; p.classList.add('at'); } else p.classList.remove('at');
    }

    // ---------- Quest-Liste ----------
    renderQuests() {
      const S = this.g.story;
      const act = S.active();
      this.questEl.innerHTML = act.length ? act.map(a => `<div class="ow-q${a.id === this.g.tracked ? ' on' : ''}"><b>${esc(a.def.title)}</b><span>${esc(a.step.text)}${S.progress(a.step)}</span></div>`).join('')
        : '<div class="ow-q idle"><span>Keine Aufgaben. Sprich mit den Leuten im Dorf.</span></div>';
    }

    // ---------- Zeichen über Köpfen und Sprechblasen ----------
    updateMarks(cam, list) {
      const seen = new Set();
      const W = window.innerWidth, H = window.innerHeight;
      const v = new THREE.Vector3();
      for (const m of list) {
        v.set(m.x, m.y, m.z).project(cam);
        if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) continue;
        let el = this.marks.get(m.key);
        if (!el) { el = h('div', 'ow-mark'); this.marksEl.appendChild(el); this.marks.set(m.key, el); }
        const html = (m.sym ? `<i class="${m.sym === '?' ? 'q' : 'x'}">${m.sym}</i>` : '') + (m.name ? `<span>${esc(m.name)}</span>` : '') + (m.say ? `<em>${esc(m.say)}</em>` : '');
        if (el._h !== html) { el.innerHTML = html; el._h = html; }
        el.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - v.y) / 2 * H).toFixed(1)}px)`;
        el.style.opacity = m.alpha != null ? m.alpha : 1;
        seen.add(m.key);
      }
      for (const [k, el] of this.marks) if (!seen.has(k)) { el.remove(); this.marks.delete(k); }
    }

    // ---------- Gespräch ----------
    dialogue(npc, d, onClose) {
      this.dlgState = { npc, d, page: 0, onClose, typed: 0, full: '' };
      this.dlg.hidden = false;
      this.dlg.querySelector('.ow-dlg-name b').textContent = npc.name;
      this.dlg.querySelector('.ow-dlg-name small').textContent = npc.title || '';
      this.showPage();
    }
    showPage() {
      const s = this.dlgState, d = s.d;
      s.full = d.pages[s.page]; s.typed = 0; s.done = false;
      this.dlg.querySelector('p').textContent = '';
      this.dlg.querySelector('.ow-dlg-opts').innerHTML = '';
      this.dlg.querySelector('.ow-dlg-more').hidden = true;
    }
    tickDialogue(dt) {
      const s = this.dlgState;
      if (!s || s.done) return;
      s.typed = Math.min(s.full.length, s.typed + dt * 60);
      this.dlg.querySelector('p').textContent = s.full.slice(0, Math.floor(s.typed));
      if (s.typed >= s.full.length) this.finishPage();
    }
    finishPage() {
      const s = this.dlgState; s.done = true; s.typed = s.full.length;
      this.dlg.querySelector('p').textContent = s.full;
      const last = s.page >= s.d.pages.length - 1;
      const opts = last ? (s.d.options || []) : [];
      this.dlg.querySelector('.ow-dlg-opts').innerHTML = opts.map((o, i) => `<button class="ow-btn${i ? '' : ' primary'}" data-ow="opt" data-i="${i}"><kbd>${i + 1}</kbd> ${esc(o.label)}</button>`).join('');
      const more = this.dlg.querySelector('.ow-dlg-more');
      more.hidden = !!opts.length; const tch = this.g.touch && this.g.touch.active; more.textContent = (tch ? 'Tippen: ' : 'E  ') + (last ? 'Schließen' : 'Weiter ▸');
    }
    dlgNext() {
      const s = this.dlgState;
      if (!s) return;
      if (!s.done) { this.finishPage(); return; }
      if (s.page < s.d.pages.length - 1) { s.page++; this.showPage(); this.g.sound.play('blip'); return; }
      if (s.d.options && s.d.options.length) { this.dlgChoose(0); return; }
      this.closeDialogue();
    }
    dlgChoose(i) {
      const s = this.dlgState;
      if (!s || !s.done || s.page < s.d.pages.length - 1) return;
      const o = s.d.options && s.d.options[i];
      if (!o) return;
      this.closeDialogue();
      o.fn();
    }
    closeDialogue() {
      const s = this.dlgState;
      this.dlg.hidden = true; this.dlgState = null;
      if (s) { if (s.d.after) s.d.after(); if (s.onClose) s.onClose(); }
    }

    // ---------- Inventar ----------
    renderInventory() {
      const g = this.g, I = g.inv, S = g.story;
      const items = Object.entries(I.items).filter(([, n]) => n > 0);
      const found = g.gen.ent.pois.filter(p => S.found.has(p.id));
      const done = Object.keys(S.defs).filter(id => S.status(id) === 'done');
      this.inv.innerHTML = `<div class="ow-p-head"><b>Inventar</b><button class="ow-x" data-ow="close">✕</button></div>
        <div class="ow-inv-body">
          <div class="ow-inv-grid">${items.length ? items.sort((a, b) => (OW.ITEMS[b[0]] && OW.ITEMS[b[0]].gear ? 1 : 0) - (OW.ITEMS[a[0]] && OW.ITEMS[a[0]].gear ? 1 : 0)).map(([id, n]) => { const it = OW.ITEMS[id] || { name: id, icon: '❔' }; const use = ['potion', 'bread', 'berry', 'mushroom', 'fish', 'egg'].includes(id); const gear = it.gear && g.combat; const on = gear && g.combat.isEquipped(id); return `<div class="ow-slot${gear ? ' gear' : ''}${on ? ' on' : ''}" title="${esc(it.name + (it.hint ? ' – ' + it.hint : ''))}"><span>${it.icon}</span>${gear ? '' : `<b>${n}</b>`}<small>${esc(it.name)}</small>${gear ? (on ? '<em>✓ angelegt</em>' : `<button class="ow-btn mini" data-ow="use" data-id="${id}">Ausrüsten</button>`) : use ? `<button class="ow-btn mini" data-ow="use" data-id="${id}">${id === 'potion' ? 'Trinken' : 'Essen'}</button>` : ''}</div>`; }).join('') : '<p class="ow-empty">Noch leer. Sammle Holz, Kräuter, Beeren und Erz.</p>'}</div>
          <div class="ow-inv-side">
            <div class="ow-stat"><span>🪙</span><b>${I.gold}</b><small>Gold</small></div>
            <div class="ow-stat"><span>🧭</span><b>${found.length}/${g.gen.ent.pois.length}</b><small>Orte entdeckt</small></div>
            ${g.combat ? `<div class="ow-stat"><span>❤️</span><b>${Math.ceil(g.combat.pf.hp)}/${g.combat.pf.max}</b><small>Leben</small></div><div class="ow-stat"><span>⚔️</span><b>${g.enemies ? g.enemies.kills : 0}</b><small>Gegner besiegt</small></div>` : ''}
            <div class="ow-stat"><span>📜</span><b>${done.length}/${Object.keys(S.defs).length}</b><small>Aufgaben erledigt</small></div>
            <h4>Aufgaben</h4>
            ${Object.entries(S.defs).filter(([id]) => S.status(id) !== 'new').map(([id, d]) => `<div class="ow-qlog ${S.status(id)}"><b>${S.status(id) === 'done' ? '✓ ' : ''}${esc(d.title)}</b>${S.status(id) === 'active' ? `<span>${esc(S.step(id).text)}${S.progress(S.step(id))}</span>` : ''}</div>`).join('') || '<p class="ow-empty">Noch keine.</p>'}
          </div>
        </div>`;
    }

    // ---------- Karte ----------
    buildMapImage() {
      const g = this.g, W = g.world, SX = W.SX, SZ = W.SZ, SY = W.SY, D = W.data, BL = OW.BLOCKS;
      const c = document.createElement('canvas'); c.width = SX; c.height = SZ;
      const ctx = c.getContext('2d'), img = ctx.createImageData(SX, SZ), px = img.data;
      const col = BL.map(b => b.map ? [parseInt(b.map.slice(1, 3), 16), parseInt(b.map.slice(3, 5), 16), parseInt(b.map.slice(5, 7), 16)] : null);
      const top = new Int16Array(SX * SZ);
      for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
        let y = SY - 1, id = 0;
        for (; y > 0; y--) { id = D[(y * SZ + z) * SX + x]; if (id && col[id] && !OW.BL.PLANT[id]) break; }
        top[z * SX + x] = y;
        const k = (z * SX + x) * 4;
        let [r, gg, b] = col[id] || [0, 0, 0];
        if (id === OW.B.WATER) { let d = 0; while (d < 8 && D[((y - d - 1) * SZ + z) * SX + x] === OW.B.WATER) d++; const f = 1 - d * 0.07; r = 70 * f; gg = 140 * f; b = 190 * f; }
        if (BL[id].tint === 'grass' || BL[id].leaves) { const t = W.tint; const tk = (z * SX + x) * 3; r *= t[tk]; gg *= t[tk + 1]; b *= t[tk + 2]; }
        px[k] = r; px[k + 1] = gg; px[k + 2] = b; px[k + 3] = 255;
      }
      // Relief: Licht von Nordwesten
      for (let z = 1; z < SZ; z++) for (let x = 1; x < SX; x++) {
        const k = (z * SX + x) * 4, dh = top[z * SX + x] - top[(z - 1) * SX + x - 1];
        const f = 1 + Math.max(-0.3, Math.min(0.3, dh * 0.09));
        px[k] *= f; px[k + 1] *= f; px[k + 2] *= f;
      }
      ctx.putImageData(img, 0, 0);
      this.mapImg = c;
    }
    drawMinimap(player, camYaw, targets) {
      const ctx = this.mctx, S = 176, R = S / 2, scale = 2.2;
      ctx.save();
      ctx.clearRect(0, 0, S, S);
      ctx.beginPath(); ctx.arc(R, R, R - 2, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#1b2433'; ctx.fillRect(0, 0, S, S);
      ctx.imageSmoothingEnabled = false;
      ctx.translate(R, R); ctx.rotate(camYaw); ctx.scale(scale, scale);
      ctx.drawImage(this.mapImg, -player.pos.x, -player.pos.z);
      // Punkte
      const dot = (x, z, color, r = 2.4) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x - player.pos.x, z - player.pos.z, r / scale * 2, 0, Math.PI * 2); ctx.fill(); };
      for (const n of this.g.pop.npcs) if (!n.hidden && Math.abs(n.pos.x - player.pos.x) < 50 && Math.abs(n.pos.z - player.pos.z) < 50) dot(n.pos.x, n.pos.z, this.g.story.markFor(n) ? '#ffd36a' : '#f1ebdd', 1.6);
      // Gegner: rot, wenn sie angreifen
      const E = this.g.enemies;
      if (E) {
        for (const e of E.active) if (e.alive && Math.abs(e.pos.x - player.pos.x) < 50 && Math.abs(e.pos.z - player.pos.z) < 50)
          dot(e.pos.x, e.pos.z, e.team === 'player' ? '#7fe08a' : e.friendly ? '#9cc4ff' : e.target ? '#ff3b2e' : '#b8604a', e.boss ? 3.6 : 2.2);
        if (E.dragon && E.dragon.alive) dot(E.dragon.pos.x, E.dragon.pos.z, '#ff3b2e', 4.5);
      }
      ctx.restore();
      // Ziele am Rand
      for (const t of targets) {
        const dx = t.x - player.pos.x, dz = t.z - player.pos.z;
        const c = Math.cos(camYaw), s = Math.sin(camYaw);
        let sx = (dx * c - dz * s) * scale, sz = (dx * s + dz * c) * scale;
        const d = Math.hypot(sx, sz), max = R - 12;
        if (d > max) { sx *= max / d; sz *= max / d; }
        ctx.fillStyle = '#ffd36a'; ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(R + sx, R + sz, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3a2a10'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.sym || '!', R + sx, R + sz + 0.5);
      }
      // Spielerpfeil (zeigt Blickrichtung der Figur relativ zur Kamera)
      ctx.save(); ctx.translate(R, R); ctx.rotate(camYaw - player.yaw + Math.PI);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      // Nordrichtung
      const n = this.root.querySelector('.ow-mini-n');
      n.style.transform = `translate(${Math.sin(-camYaw) * -(R - 10)}px, ${Math.cos(-camYaw) * -(R - 10)}px)`;
    }
    setClock(text, night) {
      const c = this.root.querySelector('.ow-clock span');
      if (c.textContent !== text) c.textContent = text;
      this.root.querySelector('.ow-clock i').textContent = night ? '🌙' : '☀️';
    }
    renderMap() {
      const g = this.g, c = this.map.querySelector('canvas'), ctx = c.getContext('2d'), S = c.width, k = S / g.world.SX;
      this.map.querySelector('.ow-map-head b').textContent = g.gen.names.village + ' und Umgebung';
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.mapImg, 0, 0, S, S);
      // Nebel über Unentdecktem
      const fog = g.fog, FN = g.fogN, cell = S / FN;
      ctx.fillStyle = 'rgba(22,27,37,.88)';
      for (let z = 0; z < FN; z++) for (let x = 0; x < FN; x++) if (!fog[z * FN + x]) ctx.fillRect(Math.floor(x * cell), Math.floor(z * cell), Math.ceil(cell) + 1, Math.ceil(cell) + 1);
      const seen = (x, z) => fog[Math.min(FN - 1, Math.floor(z / g.world.SZ * FN)) * FN + Math.min(FN - 1, Math.floor(x / g.world.SX * FN))];
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // Regionen
      ctx.font = '600 13px Cinzel, serif';
      for (const r of g.gen.ent.regions) if (seen(r.x, r.z) && r.kind !== 'poi') { ctx.fillStyle = 'rgba(255,240,210,.9)'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeText(r.name, r.x * k, r.z * k); ctx.fillText(r.name, r.x * k, r.z * k); }
      ctx.font = '700 15px Cinzel, serif';
      { const v = g.gen.village; ctx.strokeText(g.gen.names.village, v.x * k, v.z * k - 22); ctx.fillStyle = '#ffe2a0'; ctx.fillText(g.gen.names.village, v.x * k, v.z * k - 22); }
      // entdeckte Orte
      ctx.font = '16px sans-serif';
      for (const p of g.gen.ent.pois) if (g.story.found.has(p.id)) ctx.fillText(p.landmark ? '🏰' : '⭐', p.x * k, p.z * k);
      // Lager und Reviere der Gegner (nur, wo man schon war)
      if (g.enemies) { ctx.font = '15px sans-serif'; const IC = { camp: '⛺', camp_boss: '⛺', goblin: '👺', wolf: '🐺', wolf_boss: '🐺', troll: '🪨', trollking: '👑', skeleton: '💀', merc: '⚔️', dragon: '🐉' }; for (const m of g.enemies.markers()) if (seen(m.x, m.z) || m.kind === 'dragon') { ctx.fillText(IC[m.kind] || '⚔️', m.x * k, m.z * k); if (m.boss) { ctx.strokeStyle = '#ff5a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x * k, m.z * k, 12, 0, 7); ctx.stroke(); } } }
      // Königreiche (die Nachbarn kennt man): Wappenkreis in ihrer Farbe, rot umrandet bei Krieg
      if (g.kingdoms) for (const m of g.kingdoms.markers()) {
        ctx.fillStyle = m.color; ctx.strokeStyle = m.state === 'war' ? '#ff3b2e' : '#f1ebdd'; ctx.lineWidth = 3;
        const my = m.z * k - 22;   // über dem Namen
        ctx.beginPath(); ctx.arc(m.x * k, my, 12, 0, 7); ctx.fill(); ctx.stroke();
        ctx.font = '14px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(m.state === 'conquered' ? '👑' : m.state === 'war' ? '⚔️' : '🏰', m.x * k, my + 1);
      }
      // Ziele
      for (const t of g.questTargets()) { ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(t.x * k, t.z * k, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#3a2a10'; ctx.font = 'bold 11px sans-serif'; ctx.fillText(t.sym || '!', t.x * k, t.z * k + 1); }
      // Spieler
      const p = g.player;
      ctx.save(); ctx.translate(p.pos.x * k, p.pos.z * k); ctx.rotate(-p.yaw + Math.PI);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      this.map.querySelector('.ow-map-legend').innerHTML = `<span>➤ Du</span><span><i class="dot"></i> Aufgabe</span><span>⭐ Verborgener Ort</span><span>🏰 Wahrzeichen</span><span>⛺ Lager · 🐉 Boss</span><span>🏰 Königreich · ⚔️ Krieg · 👑 erobert</span><span>${g.story.found.size}/${g.gen.ent.pois.length} entdeckt</span>`;
    }

    // ---------- Pausenmenü ----------
    renderMenu() {
      const g = this.g, q = g.prefs.quality, sens = g.input.sens;
      this.menu.innerHTML = `<div class="ow-p-head"><b>Pause</b><button class="ow-x" data-ow="resume">✕</button></div>
        <div class="ow-menu-body">
          <button class="ow-btn primary" data-ow="resume">Weiterspielen</button>
          <button class="ow-btn" data-ow="inv">Inventar & Aufgaben</button>
          <button class="ow-btn" data-ow="map">Karte</button>
          <h4>Grafik</h4>
          <div class="ow-seg">${[['low', 'Niedrig'], ['mid', 'Mittel'], ['high', 'Hoch']].map(([v, l]) => `<button class="${q === v ? 'on' : ''}" data-ow="q" data-v="${v}">${l}</button>`).join('')}</div>
          ${g.touch && g.touch.active ? '<button class="ow-btn" data-ow="tedit">📱 Touch-Tasten verschieben</button>' : ''}
          <h4>${g.touch && g.touch.active ? 'Kamera' : 'Maus'}</h4>
          <div class="ow-seg">${[[0.6, 'Langsam'], [1, 'Normal'], [1.5, 'Schnell']].map(([v, l]) => `<button class="${Math.abs(sens - v) < 0.01 ? 'on' : ''}" data-ow="sens" data-v="${v}">${l}</button>`).join('')}</div>
          <h4>Ton</h4>
          <div class="ow-seg"><button class="${g.sound.on ? 'on' : ''}" data-ow="sfx">${g.sound.on ? '🔊 Geräusche an' : '🔈 Geräusche aus'}</button><button class="${window.Sound && Sound.music ? 'on' : ''}" data-ow="music">${window.Sound && Sound.music ? '🎵 Musik an' : '🎵 Musik aus'}</button></div>
          <p class="ow-save-note">Dein Fortschritt wird automatisch gespeichert.</p>
          <button class="ow-btn" data-ow="quit">⟵ Zurück zu Kingdoms</button>
          <button class="ow-btn ghost" data-ow="reset">Welt neu beginnen</button>
        </div>`;
    }
    openMenu() { this.renderMenu(); this.menu.hidden = false; }
    closeMenu() { this.menu.hidden = true; }
  }

  OW.UI = UI;
})(window.OW = window.OW || {});
