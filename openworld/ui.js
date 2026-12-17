/* Kingdoms Open World – Oberfläche.
   Schlank wie gewünscht: Minikarte mit Uhrzeit, Ortsname, Quest-Liste, Interaktionshinweis.
   Dazu Gesprächsfenster, Inventar (Tab/I), Weltkarte (M) und Pausenmenü (Esc) im Kingdoms-Stil. */
(function (OW) {
  'use strict';
 // Ware beim Händler: [Ding, Preis, Menge]; Ankauf von Waren: Preis je Stück
  const SHOP = [['potion', 25, 1], ['bread', 6, 1], ['arrows', 10, 15], ['bolts', 12, 8], ['wood', 4, 2], ['iron', 9, 1], ['pelt', 8, 1]];
  const SELL = { pelt: 4, trophy: 30, relic: 45, scale: 40, mushroom: 1, berry: 1, herb: 2, fish: 3, egg: 1, wheat: 1, stone: 1, crystal: 20, essence: 12 };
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
        <div class="ow-panel ow-inv ow-shop" hidden></div>
        <div class="ow-panel ow-map" hidden><div class="ow-map-head"><div class="ow-seg ow-maptabs"><button data-ow="maptab" data-v="region" class="on">Region</button><button data-ow="maptab" data-v="world">🗺️ Kontinent</button></div><b></b><small>M oder Esc zum Schließen</small><button class="ow-x" data-ow="close">✕</button></div><div class="ow-map-wrap"><canvas width="640" height="640"></canvas></div><div class="ow-world" hidden></div><div class="ow-map-legend"></div></div>
        <div class="ow-panel ow-menu" hidden></div>
        <div class="ow-start" hidden></div>
        <div class="ow-load"><div class="ow-load-box"><div class="ow-load-crest">🌍</div><h1>Open World</h1><h2></h2><div class="ow-bar"><i></i></div><p class="ow-load-t">Lade…</p><p class="ow-tip"></p></div></div>
        <div class="ow-fade"></div>`;
      const $ = s => root.querySelector(s);
      this.$ = $;
      this.hud = $('.ow-hud'); this.mini = $('.ow-mini canvas'); this.mctx = this.mini.getContext('2d');
      this.locEl = $('.ow-loc'); this.questEl = $('.ow-quests'); this.promptEl = $('.ow-prompt'); this.toastEl = $('.ow-toasts');
      this.bannerEl = $('.ow-banner'); this.marksEl = $('.ow-marks'); this.dlg = $('.ow-dialog'); this.inv = $('.ow-inv:not(.ow-shop)'); this.shop = $('.ow-shop'); this.map = $('.ow-map');
      this.menu = $('.ow-menu'); this.start = $('.ow-start'); this.load = $('.ow-load'); this.goldEl = $('.ow-gold b');
      this.marks = new Map(); this.bubbles = [];
      this.miniT = 0; this.questDirty = true;
      const tips = ['An den Grenzsteinen am Rand einer Region reist Ihr in die Nachbarregion.', 'Je höher die Gefahrenstufe einer Region, desto stärker die Gegner – und desto reicher die Beute.', 'Über die Weltkarte (M → Kontinent) reist Ihr schnell in Regionen, die Ihr schon kennt.', 'Bei Gewitter lieber unter ein Dach!', 'Shift gedrückt halten zum Sprinten.', 'Mondkraut leuchtet nachts blau.', 'Häuser kann man betreten – Türen öffnen sich von selbst.', 'Mit dem Mausrad zoomst du die Kamera.', 'Die Leute im Dorf kennen Gerüchte über verborgene Orte.', 'Schwimmen ist erlaubt. Und gesund.'];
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
    showStart(first, arrived, fresh) {
      this.start.hidden = false;
      const R = this.g.R;
      if (arrived && R) {
        this.start.innerHTML = `<div class="ow-start-box ow-arrive">
          <div class="ow-arr-ico">${R.icon}</div><h1>${esc(R.name)}</h1>
          <p><b>Gefahrenstufe ${R.lvl}</b> · ${esc(this.g.gen.names.village)}${this.g.sky && this.g.sky.wxName ? ' · ' + esc(this.g.sky.wxName()) : ''}</p>
          <p class="ow-arr-desc">${esc(R.desc || '')}</p>
          <button class="ow-btn primary" data-ow="play">Weiter</button>
          <small>${this.g.touch && this.g.touch.active ? 'Tippe zum Weiterspielen.' : 'Klicke, um weiterzuspielen.'}</small></div>`;
        return;
      }
      this.start.innerHTML = `<div class="ow-start-box">
        <h1>${esc(R ? R.name : this.g.gen.names.village)}</h1><p>${esc(R ? this.g.gen.names.village + ' · Gefahrenstufe ' + R.lvl : this.g.subtitle)}</p>
        ${first && R ? `<p class="ow-arr-desc">Ein ganzer Kontinent mit zwölf Regionen wartet: Wälder, Gebirge, Sümpfe, Schnee, Wüste, Küste und fremde Königreiche. Ihr beginnt im Dorf ${esc(this.g.gen.names.village)} (Region ${esc(R.name)}). An den Grenzsteinen am Rand reist Ihr weiter.</p>` : fresh && R ? `<p class="ow-arr-desc">${esc(R.desc || '')}</p>` : ''}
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
      else if (this.gearClick(a, b)) { /* Ausrüstung, Schmiede, Handel */ }
      else if (a === 'close') { this.g.closePanels(); }
      else if (a === 'tedit') { this.g.touch.edit(true); }
      else if (a === 'reset') { if (confirm('Den gesamten Fortschritt auf dem Kontinent löschen und ganz neu beginnen?')) this.g.resetSave(); }
      else if (a === 'maptab') { this.mapTab = b.dataset.v; this.renderMap(); }
      else if (a === 'fast') { this.g.fastTravel(b.dataset.id); }
    }
    anyOpen() { return !this.dlg.hidden || !this.inv.hidden || !this.shop.hidden || !this.map.hidden || !this.menu.hidden || !this.start.hidden; }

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
    // drei Reiter: Ausrüstung (Plätze, Werte, Taschen, Details), Vorräte (Rohstoffe, Essen), Aufgaben
    renderInventory() {
      const g = this.g, I = g.inv;
      const tab = this.invTab || 'gear';
      const tabs = [['gear', '⚔️ Ausrüstung'], ['items', '🎒 Vorräte'], ['quests', '📜 Aufgaben']];
      this.inv.innerHTML = `<div class="ow-p-head"><b>Inventar</b><div class="ow-seg ow-maptabs">${tabs.map(([v, n]) => `<button data-ow="invtab" data-v="${v}" class="${tab === v ? 'on' : ''}">${n}</button>`).join('')}</div><span class="ow-goldtag">🪙 ${I.gold}</span><button class="ow-x" data-ow="close">✕</button></div>
        ${tab === 'gear' ? this.gearView('inv') : tab === 'items' ? this.itemsView() : this.questView()}`;
    }
    itemsView() {
      const g = this.g, I = g.inv;
      const items = Object.entries(I.items).filter(([, n]) => n > 0);
      const eat = ['potion', 'bread', 'berry', 'mushroom', 'fish', 'egg'];
      return `<div class="ow-inv-grid wide">${items.length ? items.sort((a, b) => (eat.includes(b[0]) ? 1 : 0) - (eat.includes(a[0]) ? 1 : 0)).map(([id, n]) => { const it = OW.ITEMS[id] || { name: id, icon: '❔' }; const use = eat.includes(id); return `<div class="ow-slot" title="${esc(it.name)}"><span>${it.icon}</span><b>${n}</b><small>${esc(it.name)}</small>${use ? `<button class="ow-btn mini" data-ow="use" data-id="${id}">${id === 'potion' ? 'Trinken' : 'Essen'}</button>` : ''}</div>`; }).join('') : '<p class="ow-empty">Noch leer. Sammle Holz, Kräuter, Beeren und Erz.</p>'}</div>
        <p class="ow-hint">Holz, Erz, Felle, Kristalle und Essenzen braucht die Schmiede zum Verbessern und Herstellen. Sprecht mit dem Schmied im Dorf.</p>`;
    }
    questView() {
      const g = this.g, I = g.inv, S = g.story;
      const found = g.gen.ent.pois.filter(p => S.found.has(p.id));
      const done = Object.keys(S.defs).filter(id => S.status(id) === 'done');
      return `<div class="ow-inv-body"><div>
          <h4>Aufgaben</h4>
          ${Object.entries(S.defs).filter(([id]) => S.status(id) !== 'new').map(([id, d]) => `<div class="ow-qlog ${S.status(id)}"><b>${S.status(id) === 'done' ? '✓ ' : ''}${esc(d.title)}</b>${S.status(id) === 'active' ? `<span>${esc(S.step(id).text)}${S.progress(S.step(id))}</span>` : ''}</div>`).join('') || '<p class="ow-empty">Noch keine.</p>'}
        </div><div class="ow-inv-side">
          <div class="ow-stat"><span>🪙</span><b>${I.gold}</b><small>Gold</small></div>
          <div class="ow-stat"><span>🧭</span><b>${found.length}/${g.gen.ent.pois.length}</b><small>Orte in ${esc(g.R ? g.R.name : 'der Region')}</small></div>
          <div class="ow-stat"><span>🗺️</span><b>${Math.max(1, g.visited ? g.visited.size : 1)}/12</b><small>Regionen besucht</small></div>
          ${g.combat ? `<div class="ow-stat"><span>❤️</span><b>${Math.ceil(g.combat.pf.hp)}/${g.combat.pf.max}</b><small>Leben</small></div><div class="ow-stat"><span>⚔️</span><b>${g.enemies ? g.enemies.kills : 0}</b><small>Gegner besiegt</small></div>` : ''}
          <div class="ow-stat"><span>📜</span><b>${done.length}/${Object.keys(S.defs).length}</b><small>Aufgaben erledigt</small></div>
        </div></div>`;
    }
    // Ausrüstung: Plätze links, Taschen in der Mitte, Details rechts. mode: inv | smith | merchant
    gearView(mode) {
      const g = this.g, C = g.combat, I = g.inv, IT = OW.Items;
      const sel = I.getGear(this.sel) || null;
      const flt = this.flt || 'all';
      const FL = [['all', 'Alle'], ['weapon', 'Waffen'], ['armor', 'Rüstung'], ['shield', 'Schilde']];
      const okF = it => { const B = IT.BASES[it.b]; return flt === 'all' || (flt === 'weapon' ? IT.isWeapon(B) : flt === 'armor' ? !!B.armor : B.slot === 'shield'); };
      const list = I.gear.filter(okF).sort((a, b) => (b.eq - a.eq) || (b.r - a.r) || (b.l - a.l) || (IT.score(b) - IT.score(a)));
      const tile = it => `<button class="ow-gi${it.u === this.sel ? ' sel' : ''}${it.eq ? ' eq' : ''}" data-ow="isel" data-u="${it.u}" style="--rc:${IT.color(it)}" title="${esc(IT.name(it))}"><span>${IT.icon(it)}</span>${it.up ? `<i>+${it.up}</i>` : ''}${it.eq ? '<em>E</em>' : C.isUpgrade(it) ? '<u>▲</u>' : ''}<small>St. ${it.l}</small></button>`;
      const doll = IT.SLOTS.map(slot => { const it = C.item(slot); return `<button class="ow-eslot${it && it.u === this.sel ? ' sel' : ''}" ${it ? `data-ow="isel" data-u="${it.u}"` : ''} style="--rc:${it ? IT.color(it) : 'rgba(255,255,255,.12)'}"><span>${it ? IT.icon(it) : '·'}</span><small>${IT.SLOT_NAME[slot]}</small>${it && it.up ? `<i>+${it.up}</i>` : ''}</button>`; }).join('');
      const t = C.tot || {}, E = C.eff || {};
      const pct = v => IT.num((v || 0) * 100) + ' %';
      const stats = [
        ['⚔️', 'Nahkampf', Math.round(E.melee ? E.melee.dmg : 0)], ['🏹', 'Bogen', E.bow ? Math.round(E.bow.maxDmg) : '–'], ['🎯', 'Armbrust', E.xbow ? Math.round(E.xbow.dmg) : '–'],
        ['🛡️', 'Schutz', pct(t.def)], ['❤️', 'Leben', C.pf.max], ['🧱', 'Blocken', pct(C.pf.block)],
      ].concat([['💥', 'Krit', t.crit + (E.melee ? E.melee.crit - t.crit : 0)], ['🩸', 'Lebensraub', E.melee && E.melee.life], ['🔥', 'Feuer/s', E.melee && E.melee.fire, 1], ['❄️', 'Frost', E.melee && E.melee.frost], ['👟', 'Laufen', t.move], ['💰', 'Goldfund', t.gold]]
        .filter(([, , v]) => v > 0).map(([i, n, v, abs]) => [i, n, abs ? Math.round(v) : '+' + pct(v)]));
      const sets = (t.sets || []).map(S => `<div class="ow-setline"><b>${esc(S.name)}</b> <small>${S.n}/5</small>${S.all.map(([n, , txt]) => `<span class="${S.n >= n ? 'on' : ''}">(${n}) ${esc(txt)}</span>`).join('')}</div>`).join('');
      return `<div class="ow-gear ${mode}">
        <div class="ow-doll"><h4>Angelegt</h4><div class="ow-eslots">${doll}</div>
          <div class="ow-stats">${stats.map(([i, n, v]) => `<div><span>${i}</span>${esc(n)}<b>${v}</b></div>`).join('')}</div>${sets}</div>
        <div class="ow-bag"><div class="ow-bag-head"><div class="ow-chips">${FL.map(([v, n]) => `<button data-ow="iflt" data-v="${v}" class="${flt === v ? 'on' : ''}">${n}</button>`).join('')}</div><small class="${I.full() ? 'full' : ''}">${I.gear.length}/${I.cap}</small></div>
          <div class="ow-gis">${list.map(tile).join('') || '<p class="ow-empty">Keine Ausrüstung in dieser Auswahl.</p>'}</div>
          ${mode === 'smith' ? `<button class="ow-btn mini" data-ow="sellcommon">Alle gewöhnlichen (grauen) Teile verkaufen</button>` : ''}</div>
        <div class="ow-card">${sel ? this.itemCard(sel, mode) : `<p class="ow-empty">${mode === 'smith' ? 'Wählt ein Teil zum Verbessern, Verkaufen oder Zerlegen.' : 'Wählt ein Teil, um seine Werte zu sehen.'}</p><p class="ow-hint">Seltenheit: ${IT.RAR.map(R => `<b style="color:${R.col}">${R.name}</b>`).join(' · ')}</p>`}</div>
      </div>`;
    }
    // Karte eines Stücks mit Vergleich zum Angelegten
    itemCard(it, mode) {
      const g = this.g, C = g.combat, IT = OW.Items, I = g.inv, B = IT.BASES[it.b], slot = B.slot;
      const m = IT.main(it), cur = C.item(slot);
      let cmp = '';
      if (cur && cur.u !== it.u) {
        const d = m.v - IT.main(cur).v, big = IT.isWeapon(B) ? Math.round(d) : B.slot === 'shield' ? Math.round(d * 1000) / 10 : Math.round(d * 100);
        if (big) cmp = `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ '}${IT.num(big)}${B.slot === 'shield' ? ' %' : ''}</span>`;
      }
      const S = it.s && IT.SETS[it.s];
      const have = S ? IT.ARMOR_SLOTS.filter(s => { const x = C.item(s); return x && x.s === it.s; }).length : 0;
      const U = it.q && IT.UNIQUES[it.q];
      const costTxt = c => Object.entries(c).map(([k, v]) => { const ok = (k === 'gold' ? I.gold : I.count(k)) >= v; return `<span class="${ok ? '' : 'miss'}">${v} ${k === 'gold' ? '🪙' : (OW.ITEMS[k] ? OW.ITEMS[k].icon : k)}</span>`; }).join(' ');
      const sal = IT.salvage(it), up = IT.upgradeCost(it);
      let btns = '';
      if (mode === 'inv') btns = it.eq ? (slot !== 'melee' ? `<button class="ow-btn" data-ow="uneq" data-slot="${slot}">Ablegen</button>` : '<em class="ow-hint">angelegt</em>') : `<button class="ow-btn primary" data-ow="equip" data-u="${it.u}">Anlegen</button><button class="ow-btn ghost" data-ow="salvage" data-u="${it.u}" title="Zerlegen in Rohstoffe">Zerlegen</button>`;
      if (mode === 'smith') btns = (up ? `<button class="ow-btn primary" data-ow="upgrade" data-u="${it.u}">⚒️ Verbessern auf +${(it.up || 0) + 1}</button><div class="ow-cost">${costTxt(up)}</div>` : '<em class="ow-hint">Höchste Stufe erreicht (+5)</em>')
        + (it.eq ? '<p class="ow-hint">Angelegte Teile kann man nicht verkaufen oder zerlegen.</p>' : `<button class="ow-btn" data-ow="sell" data-u="${it.u}">Verkaufen – ${IT.value(it)} 🪙</button><button class="ow-btn ghost" data-ow="salvage" data-u="${it.u}">Zerlegen</button>`);
      if (mode === 'merchant') btns = it.eq ? '<p class="ow-hint">Angelegt – nicht verkäuflich.</p>' : `<button class="ow-btn primary" data-ow="sell" data-u="${it.u}">Verkaufen – ${IT.value(it)} 🪙</button>`;
      return `<div class="ow-ic" style="--rc:${IT.color(it)}">
        <div class="ow-ic-head"><span>${IT.icon(it)}</span><div><b>${esc(IT.name(it))}${it.up ? ` +${it.up}` : ''}</b><small>${IT.RAR[it.r].name} · ${IT.SLOT_NAME[slot]} · Stufe ${it.l}</small></div></div>
        <div class="ow-ic-main">${esc(m.text)} ${cmp}</div>
        ${(it.a || []).length ? `<ul>${it.a.map(a => `<li>${esc(IT.fmtAff(a))}</li>`).join('')}</ul>` : ''}
        ${S ? `<div class="ow-ic-set"><b>Set: ${esc(S.name)}</b> <small>(${have}/5 angelegt)</small>${S.b.map(([n, , txt]) => `<span class="${have >= n ? 'on' : ''}">(${n}) ${esc(txt)}</span>`).join('')}</div>` : ''}
        ${U ? `<p class="ow-lore">„${esc(U.lore)}“</p>` : ''}
        ${mode !== 'merchant' && !it.eq ? `<p class="ow-hint">Zerlegen ergibt: ${costTxt(sal).replace(/class="miss"/g, '')}</p>` : ''}
        <div class="ow-ic-btns">${btns}</div></div>`;
    }

    // ---------- Schmiede und Handel ----------
    renderShop() {
      const g = this.g, I = g.inv, ctx = g.shopCtx || { mode: 'smith' }, smith = ctx.mode === 'smith';
      const tabs = smith ? [['up', '⚒️ Verbessern & Verkaufen'], ['craft', '🔨 Herstellen']] : [['buy', '🛒 Kaufen'], ['sell', '💰 Verkaufen']];
      const tab = tabs.some(([v]) => v === this.shopTab) ? this.shopTab : tabs[0][0];
      const who = ctx.npc ? ctx.npc.name : '';
      let body = '';
      if (tab === 'up') body = this.gearView('smith');
      else if (tab === 'sell') body = this.gearView('merchant') + this.matSell();
      else if (tab === 'craft') body = this.craftView();
      else body = this.buyView();
      this.shop.innerHTML = `<div class="ow-p-head"><b>${smith ? 'Schmiede' : 'Händler'}${who ? ' – ' + esc(who) : ''}</b><div class="ow-seg ow-maptabs">${tabs.map(([v, n]) => `<button data-ow="shoptab" data-v="${v}" class="${tab === v ? 'on' : ''}">${n}</button>`).join('')}</div><span class="ow-goldtag">🪙 ${I.gold}</span><button class="ow-x" data-ow="close">✕</button></div>${body}`;
    }
    craftView() {
      const g = this.g, I = g.inv, IT = OW.Items, l = g.gen.lvl || 1;
      const costTxt = c => Object.entries(c).map(([k, v]) => { const ok = (k === 'gold' ? I.gold : I.count(k)) >= v; return `<span class="${ok ? '' : 'miss'}">${v} ${k === 'gold' ? '🪙' : (OW.ITEMS[k] ? OW.ITEMS[k].icon + ' ' + OW.ITEMS[k].name : k)}</span>`; }).join(' · ');
      return `<p class="ow-hint">Hergestellte Teile haben die Stufe dieser Region (${l}) und sind mindestens <b style="color:${IT.RAR[1].col}">ungewöhnlich</b> – mit etwas Glück selten oder episch.</p>
        <div class="ow-recipes">${IT.RECIPES.map(R => `<div class="ow-rec${I.afford(R.cost) ? '' : ' no'}"><b>${esc(IT.recipeName(R))}</b><div class="ow-cost">${costTxt(R.cost)}</div><button class="ow-btn mini${I.afford(R.cost) ? ' primary' : ''}" data-ow="craft" data-id="${R.id}">Herstellen</button></div>`).join('')}</div>
        <div class="ow-mats">${['wood', 'iron', 'pelt', 'crystal', 'essence', 'scale'].map(k => `<span>${OW.ITEMS[k].icon} ${esc(OW.ITEMS[k].name)} <b>${I.count(k)}</b></span>`).join('')}</div>`;
    }
    buyView() {
      const I = this.g.inv;
      return `<div class="ow-recipes">${SHOP.map(([id, p, n]) => { const it = OW.ITEMS[id]; return `<div class="ow-rec${I.gold >= p ? '' : ' no'}"><b>${it.icon} ${esc(it.name)}${n > 1 ? ' ×' + n : ''}</b><div class="ow-cost"><span class="${I.gold >= p ? '' : 'miss'}">${p} 🪙</span> · Ihr habt ${I.count(id)}</div><button class="ow-btn mini${I.gold >= p ? ' primary' : ''}" data-ow="buy" data-id="${id}">Kaufen</button></div>`; }).join('')}</div>`;
    }
    matSell() {
      const I = this.g.inv;
      const list = Object.entries(SELL).filter(([id]) => I.count(id) > 0);
      return list.length ? `<h4 class="ow-subh">Waren verkaufen</h4><div class="ow-recipes">${list.map(([id, p]) => { const it = OW.ITEMS[id]; return `<div class="ow-rec"><b>${it.icon} ${esc(it.name)} <small>×${I.count(id)}</small></b><div class="ow-cost">${p} 🪙 je Stück</div><button class="ow-btn mini" data-ow="sellmat" data-id="${id}">1 verkaufen</button><button class="ow-btn mini ghost" data-ow="sellmat" data-id="${id}" data-all="1">Alle</button></div>`; }).join('')}</div>` : '';
    }
    // Klicks für Ausrüstung, Schmiede und Handel
    gearClick(a, b) {
      const g = this.g, I = g.inv, IT = OW.Items, C = g.combat;
      const redraw = () => { if (!this.shop.hidden) this.renderShop(); else this.renderInventory(); };
      if (a === 'invtab') { this.invTab = b.dataset.v; this.renderInventory(); }
      else if (a === 'shoptab') { this.shopTab = b.dataset.v; this.renderShop(); }
      else if (a === 'iflt') { this.flt = b.dataset.v; redraw(); }
      else if (a === 'isel') {
        this.sel = this.sel === b.dataset.u ? null : b.dataset.u; redraw();
        // auf kleinen Bildschirmen steht die Karte unten: hinscrollen
        if (this.sel && window.innerWidth < 1000) { const c = (this.shop.hidden ? this.inv : this.shop).querySelector('.ow-card'); c && c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      }
      else if (a === 'equip') { C.equipItem(b.dataset.u); redraw(); }
      else if (a === 'uneq') { C.unequip(b.dataset.slot); redraw(); }
      else if (a === 'salvage') {
        const it = I.getGear(b.dataset.u); if (!it || it.eq) return true;
        if (it.r >= 3 && !confirm(`${IT.name(it)} (${IT.RAR[it.r].name}) wirklich zerlegen?`)) return true;
        I.removeGear(it.u); const out = IT.salvage(it);
        for (const [k, v] of Object.entries(out)) I.add(k, v);
        g.sound.play('ore'); this.toast(`🔨 Zerlegt: ${Object.entries(out).map(([k, v]) => `${v} ${OW.ITEMS[k].icon}`).join(' ')}`, 'item');
        this.sel = null; g.changed(); redraw();
      }
      else if (a === 'sell') {
        const it = I.getGear(b.dataset.u); if (!it || it.eq) return true;
        if (it.r >= 3 && !confirm(`${IT.name(it)} (${IT.RAR[it.r].name}) wirklich verkaufen?`)) return true;
        I.removeGear(it.u); I.add('gold', IT.value(it)); g.sound.play('coin');
        this.sel = null; g.changed(); redraw();
      }
      else if (a === 'sellcommon') {
        const list = I.gear.filter(it => it.r === 0 && !it.eq); let sum = 0;
        for (const it of list) { I.removeGear(it.u); sum += IT.value(it); }
        if (sum) { I.add('gold', sum); g.sound.play('coin'); this.toast(`💰 ${list.length} Teile für ${sum} 🪙 verkauft`, 'loot'); g.changed(); }
        else this.toast('Keine gewöhnlichen Teile zum Verkaufen.');
        redraw();
      }
      else if (a === 'upgrade') {
        const it = I.getGear(b.dataset.u), c = it && IT.upgradeCost(it); if (!c) return true;
        if (!I.afford(c)) { this.toast('⚒️ Dafür fehlen noch Rohstoffe oder Gold.', 'warn'); return true; }
        I.pay(c); it.up = (it.up || 0) + 1;
        g.sound.play('anvil'); this.toast(`⚒️ <b style="color:${IT.color(it)}">${esc(IT.name(it))}</b> ist jetzt +${it.up}`, 'loot');
        C.applyGear(); g.changed(); redraw();
      }
      else if (a === 'craft') {
        const R = IT.RECIPES.find(x => x.id === b.dataset.id); if (!R) return true;
        if (!I.afford(R.cost)) { this.toast('🔨 Dafür fehlen noch Rohstoffe oder Gold.', 'warn'); return true; }
        if (!R.item && I.full()) { this.toast('🎒 Eure Taschen sind voll.', 'warn'); return true; }
        I.pay(R.cost); g.sound.play('anvil');
        if (R.item) { I.add(R.item, R.n); this.toast(`🔨 ${OW.ITEMS[R.item].icon} ${OW.ITEMS[R.item].name} ×${R.n} hergestellt`, 'item'); C.renderHud(); }
        else { const it = IT.craft(R, g.gen.lvl || 1); I.addGear(it); this.sel = it.u; this.toast(`🔨 Hergestellt: <b style="color:${IT.color(it)}">${esc(IT.name(it))}</b> (${IT.RAR[it.r].name})`, 'loot'); }
        g.changed(); this.renderShop();
      }
      else if (a === 'buy') {
        const row = SHOP.find(x => x[0] === b.dataset.id); if (!row) return true;
        const [id, p, n] = row;
        if (I.gold < p) { this.toast(`🪙 Dafür fehlen Euch ${p - I.gold} Gold.`, 'warn'); return true; }
        I.take('gold', p); I.add(id, n); g.sound.play('coin'); C.renderHud(); g.changed(); this.renderShop();
      }
      else if (a === 'sellmat') {
        const id = b.dataset.id, p = SELL[id], n = b.dataset.all ? I.count(id) : 1; if (!p || !n) return true;
        I.take(id, n); I.add('gold', p * n); g.sound.play('coin'); g.changed(); this.renderShop();
      }
      else return false;
      return true;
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
    setClock(text, night, icon) {
      const c = this.root.querySelector('.ow-clock span');
      if (c.textContent !== text) c.textContent = text;
      const ic = icon || (night ? '🌙' : '☀️'), i = this.root.querySelector('.ow-clock i');
      if (i.textContent !== ic) { i.textContent = ic; i.title = this.g.sky && this.g.sky.wxName ? this.g.sky.wxName() : ''; }
    }
    // Kontinent: alle zwölf Regionen; bekannte kann man per Schnellreise besuchen
    renderWorld() {
      const g = this.g, RG = OW.Regions, cur = g.R && g.R.id, fight = g.inFight && g.inFight();
      const W = this.map.querySelector('.ow-world');
      let html = `<div class="ow-wgrid" style="grid-template-columns:repeat(${RG.COLS},1fr)">`;
      for (let r = 0; r < RG.ROWS; r++) for (let c = 0; c < RG.COLS; c++) {
        const R = RG.at(c, r); if (!R) { html += '<div></div>'; continue; }
        const known = g.visited.has(R.id) || R.id === cur, here = R.id === cur;
        const nb = g.R && Math.abs(g.R.col - c) + Math.abs(g.R.row - r) === 1;
        html += `<div class="ow-wcell${here ? ' here' : ''}${known ? '' : ' unknown'}" style="--rc:${R.color}">
          <span class="ow-wico">${known || nb ? R.icon : '❔'}</span><b>${known || nb ? esc(R.name) : 'Unbekannt'}</b>
          <small>${known || nb ? 'Gefahrenstufe ' + R.lvl : '&nbsp;'}</small>
          ${here ? '<em>➤ Ihr seid hier</em>' : known ? `<button class="ow-btn mini" data-ow="fast" data-id="${R.id}"${fight ? ' disabled' : ''}>Reisen</button>` : nb ? '<em>Grenzweg folgen</em>' : ''}
          ${here ? `<button class="ow-btn mini" data-ow="fast" data-id="${R.id}"${fight ? ' disabled' : ''}>Zum Dorf</button>` : ''}</div>`;
      }
      W.innerHTML = html + '</div>';
      this.map.querySelector('.ow-map-legend').innerHTML = `<span>${g.visited.size || 1}/12 Regionen besucht</span><span>Neue Regionen erreicht Ihr über die Grenzwege am Rand · bekannte per Schnellreise</span>${fight ? '<span>⚔️ Im Kampf kein Reisen</span>' : ''}`;
    }
    renderMap() {
      const g = this.g, c = this.map.querySelector('canvas'), ctx = c.getContext('2d'), S = c.width, k = S / g.world.SX;
      const world = this.mapTab === 'world';
      this.map.querySelectorAll('.ow-maptabs button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'world') === world));
      this.map.querySelector('.ow-map-wrap').hidden = world; this.map.querySelector('.ow-world').hidden = !world;
      this.map.querySelector('.ow-map-head b').textContent = world ? 'Der Kontinent' : (g.R ? g.R.name + ' – ' : '') + g.gen.names.village + ' und Umgebung';
      if (world) { this.renderWorld(); return; }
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
      // Grenzübergänge
      ctx.font = '600 12px Cinzel, serif';
      for (const e of g.gen.exits || []) { const [x, z] = [Math.min(g.world.SX - 18, Math.max(18, e.x)), Math.min(g.world.SZ - 10, Math.max(10, e.z))]; ctx.fillStyle = '#ffe2a0'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; const t = { N: '▲ ', S: '▼ ', W: '◀ ', E: '▶ ' }[e.side] + e.name; ctx.strokeText(t, x * k, z * k); ctx.fillText(t, x * k, z * k); }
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
          <p class="ow-save-note">${g.R ? `${g.R.icon} ${esc(g.R.name)} · Gefahrenstufe ${g.R.lvl} · ${g.sky && g.sky.wxName ? esc(g.sky.wxName()) : ''}<br>` : ''}Dein Fortschritt auf dem Kontinent wird automatisch gespeichert.</p>
          <button class="ow-btn" data-ow="quit">⟵ Zurück zu Kingdoms</button>
          <button class="ow-btn ghost" data-ow="reset">Kontinent neu beginnen</button>
        </div>`;
    }
    openMenu() { this.renderMenu(); this.menu.hidden = false; }
    closeMenu() { this.menu.hidden = true; }
  }

  OW.UI = UI;
})(window.OW = window.OW || {});
