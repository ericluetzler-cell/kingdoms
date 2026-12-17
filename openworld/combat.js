/* Kingdoms Open World – Kampfsystem.
   Waffen mit eigenem Gefühl (Kurzschwert schnell, Zweihänder langsam und wuchtig, Speer mit Reichweite, Axt durchschlägt
   Rüstung, Bogen mit Spannen, Armbrust mit hohem Einzelschaden und Nachladen), Blocken mit Schild, Parieren im richtigen
   Moment, Ausweichrolle mit kurzer Unverwundbarkeit, aufgeladene Schläge, die Deckungen brechen, Trefferreaktionen,
   Schadenszahlen, Beute. Spieler, Verbündete und Gegner sind alle „Kämpfer“ und benutzen dieselben Regeln. */
(function (OW) {
  'use strict';
  const TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };

  // ---------- Waffen ----------
  // time = Dauer eines leichten Hiebs, reach = Reichweite, arc = Breite des Hiebs (Bogenmaß), charge = Faktor voll aufgeladen
  const WEAPONS = {
    shortsword: { name: 'Kurzschwert', icon: '🗡️', kind: 'melee', dmg: 12, time: 0.36, reach: 2.1, arc: 2.0, charge: 2.2, stam: 8, knock: 2.5, poise: 10, shield: true, hint: 'schnell, wendig' },
    longsword: { name: 'Langschwert', icon: '⚔️', kind: 'melee', dmg: 19, time: 0.5, reach: 2.5, arc: 2.1, charge: 2.3, stam: 11, knock: 3.5, poise: 16, shield: true, hint: 'ausgewogen' },
    greatsword: { name: 'Zweihänder', icon: '🗡️', kind: 'melee', dmg: 34, time: 0.88, reach: 2.9, arc: 2.6, charge: 2.0, stam: 20, knock: 7, poise: 30, shield: false, move: 0.86, multi: true, hint: 'langsam, trifft mehrere, kein Schild' },
    axe: { name: 'Streitaxt', icon: '🪓', kind: 'melee', dmg: 23, time: 0.62, reach: 2.2, arc: 1.6, charge: 2.3, stam: 13, knock: 4, poise: 20, shield: true, pierce: 0.6, hint: 'durchschlägt Rüstung' },
    spear: { name: 'Speer', icon: '🔱', kind: 'melee', dmg: 17, time: 0.55, reach: 3.5, arc: 0.75, charge: 2.1, stam: 10, knock: 3, poise: 14, shield: true, thrust: true, hint: 'große Reichweite, schmal' },
    bow: { name: 'Jagdbogen', icon: '🏹', kind: 'bow', dmg: 12, maxDmg: 30, draw: 0.8, speed: 44, grav: 11, ammo: 'arrows', hint: 'spannen = mehr Schaden' },
    xbow: { name: 'Armbrust', icon: '🎯', kind: 'xbow', dmg: 55, speed: 72, grav: 5, reload: 1.6, ammo: 'bolts', hint: 'sehr stark, langsames Nachladen' },
    // nur für Gegner
    dagger: { name: 'Dolch', kind: 'melee', dmg: 7, time: 0.4, reach: 1.8, arc: 1.6, stam: 0, knock: 1.5, poise: 6 },
    club: { name: 'Keule', kind: 'melee', multi: true, dmg: 30, time: 1.15, reach: 3.8, arc: 2.4, stam: 0, knock: 9, poise: 40, breaks: true },
    bite: { name: 'Biss', kind: 'melee', dmg: 8, time: 0.55, reach: 1.8, arc: 1.3, stam: 0, knock: 1.5, poise: 6 },
  };
  const ARMOR = {
    none: { name: 'Keine Rüstung', icon: '👕', def: 0 },
    leather: { name: 'Lederwams', icon: '🦺', def: 0.15 },
    chain: { name: 'Kettenhemd', icon: '⛓️', def: 0.3, speed: 0.97 },
    plate: { name: 'Plattenrüstung', icon: '🛡️', def: 0.45, speed: 0.92 },
  };
  const SHIELDS = { shield: { name: 'Holzschild', icon: '🛡️', block: 0.75 }, ironshield: { name: 'Eisenschild', icon: '🛡️', block: 0.9 } };

  // Gegenstände im Inventar, die man ausrüsten kann
  const GEAR = {
    w_shortsword: ['melee', 'shortsword'], w_longsword: ['melee', 'longsword'], w_greatsword: ['melee', 'greatsword'], w_axe: ['melee', 'axe'], w_spear: ['melee', 'spear'],
    w_bow: ['bow', 'bow'], w_xbow: ['xbow', 'xbow'], a_leather: ['armor', 'leather'], a_chain: ['armor', 'chain'], a_plate: ['armor', 'plate'],
    s_shield: ['shield', 'shield'], s_ironshield: ['shield', 'ironshield'],
  };
  for (const [id, [slot, k]] of Object.entries(GEAR)) {
    const d = slot === 'armor' ? ARMOR[k] : slot === 'shield' ? SHIELDS[k] : WEAPONS[k];
    OW.ITEMS[id] = { name: d.name, icon: d.icon, gear: slot, key: k, hint: d.hint || (d.def ? `schützt ${Math.round(d.def * 100)} %` : d.block ? `blockt ${Math.round(d.block * 100)} %` : '') };
  }
  OW.ITEMS.arrows = { name: 'Pfeile', icon: '➶' };
  OW.ITEMS.bolts = { name: 'Bolzen', icon: '➹' };
  OW.ITEMS.sword.gear = 'melee'; OW.ITEMS.sword.key = 'longsword'; OW.ITEMS.sword.hint = 'ausgewogen';

  class Fighter {
    constructor(o) {
      Object.assign(this, { hp: 100, max: 100, team: 'player', radius: 0.4, height: 1.8, def: 0, block: 0, poise: 12, alive: true, stun: 0, iframe: 0, blocking: false, blockT: 0, yaw: 0, kb: null, name: '' }, o);
      this.kb = new THREE.Vector3();
    }
  }

  class Combat {
    constructor(game, saved) {
      this.g = game; this.scene = game.scene; this.W = game.world;
      const s = saved || {};
      this.load = Object.assign({ slot: 1 }, s.load);
      this.pf = new Fighter({ team: 'player', pos: game.player.pos, hp: s.hp || 100, max: 100, height: 1.75, radius: 0.35, isPlayer: true, name: 'Ihr' });
      this.fighters = [this.pf];
      this.stamina = 100; this.stamT = 0;
      this.projs = []; this.drops = []; this.flashes = [];
      this.st = { phase: null, t: 0, hit: false, combo: 0, press: 0, charge: 0, queued: false, draw: 0 };
      this.xLoaded = s.xLoaded !== false;
      this.aimK = 0; this.engaged = 0; this.regenT = 0; this.shake = 0; this.hitstop = 0;
      this.prevMb = [false, false, false];
      // Startausrüstung (einmalig)
      if (!s.started) {
        const I = game.inv;
        for (const id of ['w_shortsword', 'w_bow', 'w_xbow', 'a_leather', 's_shield']) if (!I.has(id)) I.add(id, 1);
        I.items.arrows = (I.items.arrows || 0) + 30; I.items.bolts = (I.items.bolts || 0) + 12;
      }
      // altes Schwert aus der Schmiede-Aufgabe
      if (game.saved && game.saved.sword && !game.inv.has('w_longsword')) game.inv.add('sword', 1);
      this.resolveLoad();
      this.buildHud();
      this.applyGear();
    }

    // ---------- Ausrüstung ----------
    // load: je Platz die Kennung des angelegten Stücks (ältere Stände: Grundart wie 'shortsword')
    resolveLoad() {
      const L = this.load, I = this.g.inv, IT = OW.Items;
      const OLD = { armor: 'chest' };
      for (const [o, n] of Object.entries(OLD)) if (L[o] != null && L[n] == null) { const b = L[o] === 'none' ? null : n + '_' + L[o]; L[n] = b; delete L[o]; }
      for (const slot of IT.SLOTS) {
        const v = L[slot];
        if (v && I.getGear(v)) continue;
        const best = list => list.sort((a, b) => IT.score(b) - IT.score(a))[0];
        // alter Stand: Grundart statt Kennung
        if (typeof v === 'string') { const it = best(I.gear.filter(x => x.b === v)) || best(I.gear.filter(x => IT.slotOf(x) === slot)); L[slot] = it ? it.u : null; continue; }
        // noch nie belegt: Waffen, Schild und Brust selbst anlegen
        if (v === undefined && ['melee', 'bow', 'xbow', 'shield', 'chest'].includes(slot)) { const it = best(I.gear.filter(x => IT.slotOf(x) === slot)); L[slot] = it ? it.u : null; continue; }
        L[slot] = null;
      }
    }
    item(slot) { return this.load[slot] ? this.g.inv.getGear(this.load[slot]) : null; }
    weaponKind() { return this.load.slot === 2 ? 'bow' : this.load.slot === 3 ? 'xbow' : 'melee'; }
    weapon() { const k = this.weaponKind(); return (this.eff && this.eff[k]) || WEAPONS[k === 'melee' ? 'shortsword' : k]; }
    // alle Werte aus der Ausrüstung neu berechnen
    calc() {
      const IT = OW.Items, eq = {};
      for (const slot of IT.SLOTS) eq[slot] = this.item(slot);
      for (const it of this.g.inv.gear) it.eq = false;
      for (const it of Object.values(eq)) if (it) it.eq = true;
      const t = this.tot = IT.totals(eq);
      this.eff = {
        melee: IT.weapon(eq.melee, t) || Object.assign({}, WEAPONS.shortsword, { dmg: 6, item: null, crit: 0, life: 0, fire: 0, frost: 0 }),
        bow: IT.weapon(eq.bow, t) || null, xbow: IT.weapon(eq.xbow, t) || null,
      };
      if (!this.eff.melee.item) Object.assign(this.eff.melee, { name: 'Fäuste', icon: '✊', reach: 1.6, time: 0.4 });
      this.eq = eq;
      return t;
    }
    applyGear() {
      const fig = this.g.player.fig, L = this.load, IT = OW.Items;
      const t = this.calc(), eq = this.eq;
      if (L.slot === 2 && !eq.bow) L.slot = 1;
      if (L.slot === 3 && !eq.xbow) L.slot = 1;
      const melee = this.eff.melee;
      const sh = eq.shield && melee.shield !== false && melee.item ? eq.shield : null;
      if (L.slot === 1) fig.equip(melee.item ? IT.BASES[melee.item.b].key : null, sh ? IT.BASES[sh.b].key : null, this.g.cfg.realmColor);
      else if (L.slot === 2) fig.equip('bow', 'bow');
      else fig.equip('xbow', null);
      fig.chargeFull = 0.8;
      this.pf.def = t.def;
      const blk = sh ? IT.main(sh).v : 0.5;
      this.pf.block = Math.min(0.95, (L.slot === 1 ? blk : 0.5) + t.block);
      const max = Math.round(100 + t.hp);
      if (max !== this.pf.max) { const k = this.pf.hp / this.pf.max; this.pf.max = max; this.pf.hp = Math.max(1, Math.min(max, Math.round(max * k))); }
      this.armorSpeed = t.speed * (1 + t.move);
      this.renderHud();
    }
    setSlot(n) {
      if (n === this.load.slot || this.st.phase === 'roll') return;
      if ((n === 2 && !this.eq.bow) || (n === 3 && !this.eq.xbow)) { this.g.ui.toast(n === 2 ? '🏹 Ihr habt keinen Bogen.' : '🎯 Ihr habt keine Armbrust.', 'warn'); return; }
      this.load.slot = n; this.cancel();
      this.applyGear();
      this.g.sound.play('equip');
      this.g.changed();
    }
    // Stück anlegen (Kennung) – ältere Aufrufe geben eine Gegenstandsart wie 'w_longsword'
    equipItem(id) {
      const IT = OW.Items, I = this.g.inv;
      let it = I.getGear(id);
      if (!it && IT.LEGACY[id]) it = I.gear.filter(x => x.b === IT.LEGACY[id]).sort((a, b) => IT.score(b) - IT.score(a))[0];
      if (!it) return;
      const slot = IT.slotOf(it), L = this.load;
      L[slot] = it.u;
      if (slot === 'melee') L.slot = 1; else if (slot === 'bow') L.slot = 2; else if (slot === 'xbow') L.slot = 3;
      this.applyGear();
      if (IT.ARMOR_SLOTS.includes(slot)) this.g.refreshLook && this.g.refreshLook();
      this.g.sound.play('equip');
      this.g.ui.toast(`${IT.icon(it)} <b style="color:${IT.color(it)}">${IT.name(it)}</b> angelegt`);
      this.g.changed();
    }
    unequip(slot) {
      if (!this.load[slot] || slot === 'melee') return;
      this.load[slot] = null;
      if ((slot === 'bow' && this.load.slot === 2) || (slot === 'xbow' && this.load.slot === 3)) this.load.slot = 1;
      this.applyGear();
      if (OW.Items.ARMOR_SLOTS.includes(slot)) this.g.refreshLook && this.g.refreshLook();
      this.g.sound.play('equip');
      this.g.changed();
    }
    isEquipped(id) {
      const it = this.g.inv.getGear(id);
      if (it) return Object.values(this.load).includes(it.u);
      const b = OW.Items.LEGACY[id];
      return !!b && OW.Items.SLOTS.some(s => { const x = this.item(s); return x && x.b === b; });
    }
    toJSON() { return { load: Object.assign({}, this.load), hp: Math.max(1, Math.round(this.pf.hp)), xLoaded: this.xLoaded, started: true }; }

    // ---------- Oberfläche ----------
    buildHud() {
      const root = this.g.ui.hud;
      const el = this.hud = document.createElement('div');
      el.className = 'ow-cbt';
      el.innerHTML = `<div class="ow-bars"><div class="ow-hp"><i></i><b></b></div><div class="ow-st"><i></i></div></div>
        <div class="ow-slots">${[1, 2, 3].map(n => `<div class="ow-slot2" data-n="${n}"><kbd>${n}</kbd><span></span><small></small></div>`).join('')}</div>
        <div class="ow-boss" hidden><b></b><div><i></i></div></div>
        <div class="ow-ebars"></div><div class="ow-nums"></div><div class="ow-vig"></div>
        <div class="ow-dead" hidden><div><h2>Ihr seid gefallen</h2><p>Die Dorfbewohner haben Euch gefunden und gesund gepflegt.</p><button class="ow-btn primary" data-cbt="respawn">Im Dorf erwachen</button></div></div>`;
      root.appendChild(el);
      this.hpEl = el.querySelector('.ow-hp i'); this.hpTxt = el.querySelector('.ow-hp b'); this.stEl = el.querySelector('.ow-st i');
      this.bossEl = el.querySelector('.ow-boss'); this.ebarEl = el.querySelector('.ow-ebars'); this.numEl = el.querySelector('.ow-nums'); this.vig = el.querySelector('.ow-vig');
      this.deadEl = el.querySelector('.ow-dead');
      this.deadEl.querySelector('button').addEventListener('click', e => { e.stopPropagation(); this.respawn(); });
      el.querySelectorAll('.ow-slot2').forEach(s => s.addEventListener('click', e => { e.stopPropagation(); this.setSlot(+s.dataset.n); }));
      this.ebars = new Map(); this.numPool = [];
    }
    renderHud() {
      if (!this.hud) return;
      const L = this.load, I = this.g.inv;
      const E = this.eq || {}, IT = OW.Items;
      const info = [[E.melee, this.eff && this.eff.melee.icon || '✊', ''], [E.bow, '🏹', I.count('arrows')], [E.xbow, '🎯', I.count('bolts') + (this.xLoaded ? '' : ' ↻')]];
      this.hud.querySelectorAll('.ow-slot2').forEach((s, i) => {
        const [it, ic, n] = info[i];
        s.classList.toggle('on', L.slot === i + 1);
        s.classList.toggle('none', !it && i > 0);
        s.style.setProperty('--rc', it ? IT.color(it) : 'transparent');
        s.querySelector('span').textContent = it ? IT.icon(it) : ic;
        s.querySelector('small').textContent = n;
      });
    }
    updateBars() {
      const f = this.pf;
      this.hpEl.style.width = Math.max(0, f.hp / f.max * 100) + '%';
      this.hpTxt.textContent = Math.ceil(Math.max(0, f.hp));
      this.stEl.style.width = this.stamina + '%';
      this.hud.classList.toggle('low', f.hp < f.max * 0.3);
    }
    // Schadenszahl über dem Ziel
    num(pos, text, kind) {
      const e = this.numPool.pop() || document.createElement('span');
      e.className = 'ow-num ' + (kind || '');
      e.textContent = text;
      this.numEl.appendChild(e);
      this.flashes.push({ e, p: new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.5, pos.y, pos.z + (Math.random() - 0.5) * 0.5), t: 0 });
    }

    // ---------- Eingabe des Spielers (vor der Bewegung) ----------
    control(dt, I, blockedInput) {
      const P = this.g.player, S = this.st, f = this.pf, fig = P.fig;
      const W = this.weapon(), kind = this.weaponKind();
      if (!f.alive) { P.frozen = true; return; }
      if (!W) { this.load.slot = 1; return; }
      const mbDown = !blockedInput && I.mb[0], rbDown = !blockedInput && I.mb[2];
      const pressed = mbDown && !this.prevMb[0];
      const released = !mbDown && this.prevMb[0];
      this.prevMb[0] = mbDown; this.prevMb[2] = rbDown;
      if (!blockedInput) {
        if (I.hit('Digit1')) this.setSlot(1);
        if (I.hit('Digit2')) this.setSlot(2);
        if (I.hit('Digit3')) this.setSlot(3);
      }
      S.t += dt;
      f.iframe = Math.max(0, f.iframe - dt); f.stun = Math.max(0, f.stun - dt);
      // Ausdauer
      this.stamT -= dt;
      if (this.stamT <= 0 && !f.blocking) this.stamina = Math.min(100, this.stamina + dt * 26 * (1 + (this.tot ? this.tot.stam : 0)));
      if (P.sprint && P.speed > 1) { this.stamina = Math.max(0, this.stamina - dt * 6); this.stamT = Math.max(this.stamT, 0.3); }
      let moveMul = this.armorSpeed * (W.move || 1), yawLock = null;
      f.blocking = false;

      // Ausweichen (Q)
      if (!blockedInput && I.hit('KeyQ') && S.phase !== 'roll' && f.stun <= 0 && !(S.phase === 'atk' && S.t > W.time * 0.3 && S.t < W.time * 0.6) && this.spend(18)) {
        let dx = P.vel.x, dz = P.vel.z; const l = Math.hypot(dx, dz);
        if (l < 0.5) { dx = -Math.sin(P.yaw); dz = -Math.cos(P.yaw); } else { dx /= l; dz /= l; }
        this.cancel();
        S.phase = 'roll'; S.t = 0; S.dir = [dx, dz];
        f.iframe = 0.34;
        fig.play('roll', 0.44);
        P.yaw = Math.atan2(dx, dz);
        this.g.sound.play('dodge');
      }
      if (S.phase === 'roll') {
        const sp = S.t < 0.36 ? 9.5 : 3;
        P.dash = { x: S.dir[0] * sp, z: S.dir[1] * sp };
        yawLock = Math.atan2(S.dir[0], S.dir[1]);
        if (S.t > 0.44) { S.phase = null; P.dash = null; }
      } else P.dash = null;

      if (f.stun > 0 && S.phase !== 'roll') { this.cancel(); moveMul *= 0.3; if (fig.action !== 'stun') fig.play('stun', 0); }
      else if (fig.action === 'stun') fig.setAction('idle');

      if (S.phase !== 'roll' && f.stun <= 0) {
        if (kind === 'melee') {
          // Blocken (rechte Maustaste)
          if (rbDown && (S.phase === null || S.phase === 'block' || (S.phase === 'atk' && S.t > W.time * 0.6))) {
            if (S.phase !== 'block') { S.phase = 'block'; S.t = 0; f.blockT = 0; fig.play('block', 0); }
            f.blocking = true; f.blockT += dt; moveMul *= 0.45;
            this.stamT = 0.4;
          } else if (S.phase === 'block') { S.phase = null; fig.setAction('idle'); }
          // Angreifen
          if (pressed && S.phase === 'atk' && S.t > W.time * 0.45) S.queued = true;
          if (mbDown && (S.phase === null || S.phase === 'press')) {
            if (S.phase === null) { S.phase = 'press'; S.t = 0; }
            if (S.t > 0.2 && this.stamina > 5) { S.phase = 'windup'; S.t = 0; fig.play('windup', 0); this.g.sound.play('charge'); }
          }
          if (S.phase === 'windup') {
            moveMul *= 0.55;
            yawLock = this.faceTarget(W.reach + 4);
            if (!mbDown) {
              const c = Math.min(1, S.t / 0.8);
              if (c < 0.3) this.light(W);
              else this.heavy(W, 1 + (W.charge - 1) * c, c >= 0.98);
            }
          } else if (S.phase === 'press' && released) this.light(W);
          if (S.phase === 'atk') {
            const dur = S.heavy ? W.time * 1.45 : W.time;
            moveMul *= S.heavy ? 0.25 : 0.55;
            if (S.t < dur * 0.5) { const y = this.faceTarget(W.reach + 3); if (y != null) yawLock = y; else yawLock = P.yaw; }
            // vorwärts in den Schlag
            if (S.t > dur * 0.3 && S.t < dur * 0.5) P.dash = { x: Math.sin(P.yaw) * (S.heavy ? 3 : 2.2), z: Math.cos(P.yaw) * (S.heavy ? 3 : 2.2) };
            if (!S.hit && S.t >= dur * (S.heavy ? 0.55 : 0.45)) { S.hit = true; this.melee(f, W, S.mult, S.heavy, P.yaw); }
            if (S.t >= dur) {
              S.phase = null;
              if (S.queued && this.stamina > 3) { S.queued = false; this.light(W); }
            }
          }
        } else if (kind === 'bow') {
          const aiming = rbDown;
          if (aiming) yawLock = this.camYaw();
          if (mbDown && S.phase !== 'draw' && this.g.inv.count('arrows') > 0 && (pressed || S.phase === null)) { S.phase = 'draw'; S.t = 0; this.g.sound.play('draw'); }
          if (mbDown && pressed && this.g.inv.count('arrows') <= 0) this.g.ui.toast('➶ Keine Pfeile mehr. Händler und Schmied verkaufen welche – oder sammle sie von Gegnern.');
          if (S.phase === 'draw') {
            S.draw = Math.min(1, S.t / W.draw); fig.draw = S.draw;
            moveMul *= 0.5;
            if (!aiming) { const y = this.faceTarget(36, 0.7); yawLock = y != null ? y : P.yaw; }
            if (fig.action !== 'aim') fig.play('aim', 0);
            if (!mbDown) { this.shootArrow(W, S.draw, aiming); S.phase = 'cool'; S.t = 0; fig.play('shoot', 0.3); }
          } else if (S.phase === 'cool') { if (S.t > 0.28) S.phase = null; }
          else if (aiming) { if (fig.action !== 'aim') fig.play('aim', 0); fig.draw = 0; moveMul *= 0.6; }
          else if (fig.action === 'aim') fig.setAction('idle');
          this.aiming = aiming;
        } else {
          const aiming = rbDown && S.phase !== 'reload';
          if (aiming) yawLock = this.camYaw();
          if ((!blockedInput && I.hit('KeyR') || (pressed && !this.xLoaded)) && !this.xLoaded && S.phase !== 'reload') {
            if (this.g.inv.count('bolts') > 0) { S.phase = 'reload'; S.t = 0; fig.play('reload', W.reload); this.g.sound.play('reload'); }
            else this.g.ui.toast('➹ Keine Bolzen mehr.');
          } else if (pressed && this.xLoaded && S.phase === null) {
            if (!aiming) { const y = this.faceTarget(45, 0.6); if (y != null) { P.yaw = y; P.fig.yaw = y; } }
            this.shootBolt(W, aiming);
            S.phase = 'cool'; S.t = 0; fig.play('shoot', 0.35);
          }
          if (S.phase === 'reload') { moveMul *= 0.4; if (S.t >= W.reload) { S.phase = null; this.xLoaded = true; this.g.inv.take('bolts', 1); this.renderHud(); this.g.sound.play('loaded'); } }
          else if (S.phase === 'cool') { if (S.t > 0.35) S.phase = null; }
          else if (aiming) { if (fig.action !== 'aim') fig.play('aim', 0); moveMul *= 0.6; }
          else if (fig.action === 'aim') fig.setAction('idle');
          this.aiming = aiming;
        }
      }
      if (kind === 'melee') this.aiming = false;
      // Zielhilfe: Blick der Figur
      fig.aimPitch = this.aiming ? Math.max(-0.5, Math.min(0.6, this.g.camRig.aimPitch || 0)) : 0;
      this.g.camRig.aiming = !!this.aiming;
      P.noSprint = this.stamina < 2 || S.phase === 'block' || this.aiming;
      P.moveMul = moveMul; P.yawLock = yawLock;
      P.stance = this.engaged > 0 || S.phase != null || this.aiming;
      I.clicked = false;
    }
    spend(n) { if (this.stamina < n * 0.5) { this.g.sound.play('tired'); return false; } this.stamina = Math.max(0, this.stamina - n); this.stamT = 0.7; return true; }
    cancel() { const S = this.st; if (S.phase && S.phase !== 'roll') { S.phase = null; const a = this.g.player.fig.action; if (a !== 'roll' && a !== 'die') this.g.player.fig.setAction('idle'); } S.queued = false; this.pf.blocking = false; }
    light(W) {
      const S = this.st, fig = this.g.player.fig;
      if (!this.spend(W.stam)) { S.phase = null; return; }
      S.phase = 'atk'; S.t = 0; S.hit = false; S.heavy = false; S.mult = 1; S.queued = false;
      S.combo = (S.combo + 1) % 2;
      fig.fromWindup = false;
      fig.play(W.thrust ? 'atk3' : S.combo ? 'atk1' : 'atk2', W.time);
      this.g.sound.play('swing');
    }
    heavy(W, mult, full) {
      const S = this.st, fig = this.g.player.fig;
      this.spend(W.stam * 1.6);
      S.phase = 'atk'; S.t = 0; S.hit = false; S.heavy = true; S.mult = mult; S.full = full;
      fig.fromWindup = true;
      fig.play('heavy', W.time * 1.45);
      this.g.sound.play('swingHeavy');
    }
    camYaw() { return this.g.camRig.yaw + Math.PI; }
    // Ziel in Reichweite suchen und Blickrichtung dorthin (auch beim Laufen gegen den Feind)
    faceTarget(range, cone = 1.1) {
      const P = this.g.player, t = this.nearestFoe(this.pf, range, P.yaw, cone);
      if (!t) return null;
      return Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
    }
    nearestFoe(me, range, yaw, cone) {
      let best = null, bd = 1e9;
      for (const f of this.fighters) {
        if (!f.alive || f.team === me.team || f.hidden || f.passive || (me.isPlayer && f.friendly)) continue;
        const dx = f.pos.x - me.pos.x, dz = f.pos.z - me.pos.z, d = Math.hypot(dx, dz) - f.radius;
        if (d > range || Math.abs(f.pos.y - me.pos.y) > 6) continue;
        const ad = Math.abs(angDiff(yaw, Math.atan2(dx, dz)));
        if (ad > cone * 1.6 && d > 2.2) continue;
        const score = d + ad * 3;
        if (score < bd) { bd = score; best = f; }
      }
      return best;
    }

    // ---------- Nahkampf ----------
    melee(att, W, mult = 1, heavy = false, yaw = att.yaw) {
      let n = 0;
      const reach = W.reach * (att.reachMul || 1) * (heavy ? 1.1 : 1);
      const foesNear = att.isPlayer && this.fighters.some(f => f.alive && !f.friendly && f.team !== 'player' && Math.hypot(f.pos.x - att.pos.x, f.pos.z - att.pos.z) < 8);
      for (const f of this.fighters) {
        if (!f.alive || f === att || f.team === att.team || f.passive) continue;
        if ((att.friendly && f.team === 'player') || (f.friendly && att.team === 'player' && (!att.isPlayer || foesNear))) continue;
        const dx = f.pos.x - att.pos.x, dz = f.pos.z - att.pos.z, d = Math.hypot(dx, dz) - f.radius;
        if (d > reach || f.pos.y > att.pos.y + (att.height || 1.8) + 0.5 || f.pos.y + f.height < att.pos.y - 0.6) continue;
        const ad = Math.abs(angDiff(yaw, Math.atan2(dx, dz)));
        if (ad > (W.arc * (heavy ? 1.15 : 1)) / 2 && d > 0.5) continue;
        this.damage(f, att, W.dmg * mult * (att.dmgMul || 1), { W, melee: true, breakBlock: (heavy && mult > 1.6) || (heavy && W.breaks), knock: W.knock * (heavy ? 1.6 : 1), pierce: W.pierce || 0, poise: (W.poise || 10) * (heavy ? 2 : 1) * mult });
        n++;
        if (!W.multi && !heavy && n >= 2) break;
      }
      if (att.isPlayer && n === 0) this.g.sound.play('whiff');
      return n;
    }
    // Schaden verteilen – gilt für alle Kämpfer
    damage(f, src, amount, o = {}) {
      if (!f.alive) return 0;
      if (f.friendly && src && src.isPlayer && f.onProvoke && f.onProvoke(src) === false) return 0;
      const pos = new THREE.Vector3(f.pos.x, f.pos.y + f.height * 0.75, f.pos.z);
      if (f.iframe > 0) { this.num(pos, 'Ausgewichen', 'miss'); return 0; }
      let dmg = amount;
      const dirToSrc = src ? Math.atan2(src.pos.x - f.pos.x, src.pos.z - f.pos.z) : f.yaw;
      const front = Math.abs(angDiff(f.yaw, dirToSrc)) < 1.4;
      if (f.blocking && front && !o.unblockable) {
        if (o.breakBlock) {
          f.stun = 1.1; dmg *= 0.35; f.blocking = false;
          this.num(pos, 'Deckung gebrochen!', 'crit');
          this.g.sound.play('guardbreak');
          if (f.isPlayer) this.cancel(); else f.onStagger && f.onStagger(1.1);
        } else if (o.melee && f.blockT < 0.22 && src && src.alive) {
          // Parade im richtigen Moment: Angreifer taumelt
          src.stun = 1.3; src.onStagger && src.onStagger(1.3);
          this.num(pos, 'Parade!', 'crit');
          this.g.sound.play('parry');
          this.g.spawnBits(pos.x, pos.y, pos.z, '#ffe2a0', 14);
          this.hitstop = 0.09;
          return 0;
        } else {
          dmg *= 1 - (f.block || 0.5);
          if (f.isPlayer) { this.stamina = Math.max(0, this.stamina - amount * 0.9); this.stamT = 0.8; if (this.stamina <= 0) { f.stun = 0.9; this.num(pos, 'Erschöpft', 'miss'); } }
          this.g.sound.play('block');
          this.g.spawnBits(pos.x, pos.y, pos.z, '#ffd36a', 8);
          if (o.projectile) { this.num(pos, 'Geblockt', 'miss'); return 0; }
        }
      }
      dmg *= 1 - (f.def || 0) * (1 - (o.pierce || 0));
      // Werte der Spielerwaffe: kritische Treffer, Boss-Schaden
      const PW = src === this.pf && o.W ? o.W : null;
      if (PW) {
        if (PW.crit && Math.random() < PW.crit) { dmg *= 1.75; o.head = true; o.crit = true; }
        if (PW.boss && f.boss) dmg *= 1 + PW.boss;
      }
      // wer taumelt, steckt mehr ein
      if (f.stun > 0.3 && !f.isPlayer && src && src.isPlayer) { dmg *= 1.5; o.head = true; }
      dmg = Math.max(1, Math.round(dmg));
      f.hp -= dmg;
      f.lastHit = this.g.t; f.lastSrc = src;
      this.num(pos, dmg, (o.head ? 'crit ' : '') + (f.isPlayer ? 'me' : f.team === 'player' ? 'ally' : ''));
      // Rückstoß und Taumeln
      if (src && o.knock) {
        const k = o.knock / Math.max(1, (f.mass || 1));
        f.kb.x += Math.sin(Math.atan2(f.pos.x - src.pos.x, f.pos.z - src.pos.z)) * k;
        f.kb.z += Math.cos(Math.atan2(f.pos.x - src.pos.x, f.pos.z - src.pos.z)) * k;
      }
      const stagger = (o.poise || dmg) >= (f.poise || 10);
      this.g.sound.play(f.def > 0.25 ? 'hitArmor' : f.isPlayer ? 'hurt' : 'hit');
      this.g.spawnBits(pos.x, pos.y, pos.z, f.blood || (f.def > 0.25 ? '#e8e2d0' : '#b03a2a'), 6);
      this.flash(f);
      if (src === this.pf || (src && src.isPlayer)) { this.hitstop = Math.max(this.hitstop, o.melee ? (dmg > 25 ? 0.075 : 0.045) : 0.02); this.shake = Math.max(this.shake, dmg > 25 ? 0.35 : 0.15); this.engaged = 6; }
      if (f.isPlayer) {
        this.engaged = 6; this.shake = Math.max(this.shake, 0.3 + dmg / 60);
        this.vig.classList.remove('hit'); void this.vig.offsetWidth; this.vig.classList.add('hit');
        if (stagger && this.st.phase !== 'roll') { this.cancel(); this.g.player.fig.play('hurt', 0.3); }
        this.regenT = 0;
      } else if (stagger) f.onStagger && f.onStagger(0.45);
      if (PW && f.alive) {
        if (PW.fire) { f.burn = { dps: PW.fire, t: 3, tick: 0.5, src }; }
        if (PW.frost) { f.slowT = 2.2; f.slowK = 1 - PW.frost; }
        if (PW.life) { const h = Math.round(dmg * PW.life * 10) / 10; if (h > 0) this.pf.hp = Math.min(this.pf.max, this.pf.hp + h); }
      }
      f.onHurt && f.onHurt(src, dmg);
      if (f.hp <= 0) this.kill(f, src);
      return dmg;
    }
    flash(f) {
      const fig = f.fig; if (!fig) return;
      if (!this.flashMat) this.flashMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.65 });
      if (fig.mesh.material !== this.flashMat) { fig.baseMat = fig.mesh.material; fig.mesh.material = this.flashMat; }
      fig.flashT = 0.09;
    }
    kill(f, src) {
      f.alive = false; f.hp = 0; f.blocking = false;
      if (f.isPlayer) { this.die(); return; }
      if (f.fig) f.fig.play('die', 0);
      this.g.sound.play(f.deathSound || 'die');
      f.onDeath && f.onDeath(src);
    }

    // ---------- Fernkampf ----------
    // Zielpunkt: Bildmitte (beim Zielen) oder nächster Gegner vor der Figur
    aimPoint(maxD = 120) {
      const cam = this.g.camera, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      const p = cam.position.clone();
      // erst Kämpfer entlang des Strahls, dann Welt
      let best = null, bt = maxD;
      for (const f of this.fighters) {
        if (!f.alive || f.team === 'player' || f.hidden) continue;
        const c = new THREE.Vector3(f.pos.x, f.pos.y + f.height * 0.6, f.pos.z).sub(p);
        const t = c.dot(dir); if (t < 2 || t > bt) continue;
        const off = c.clone().sub(dir.clone().multiplyScalar(t)).length();
        if (off < f.radius + 0.35 + t * 0.012) { bt = t; best = p.clone().addScaledVector(dir, t); }
      }
      for (let t = 2; t < bt; t += 0.5) {
        const x = p.x + dir.x * t, y = p.y + dir.y * t, z = p.z + dir.z * t;
        if (OW.BL.SOLID[this.W.get(Math.floor(x), Math.floor(y), Math.floor(z))]) return new THREE.Vector3(x, y, z);
      }
      return best || p.addScaledVector(dir, maxD);
    }
    autoAim(range, speed, grav) {
      const P = this.g.player, t = this.nearestFoe(this.pf, range, P.yaw, 0.8);
      if (!t) return null;
      const from = this.muzzle();
      const aim = new THREE.Vector3(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);
      const d = aim.distanceTo(from), ft = d / speed;
      if (t.vel) aim.addScaledVector(t.vel, ft * 0.8);
      aim.y += 0.5 * grav * ft * ft;
      return aim;
    }
    muzzle() { const P = this.g.player; return new THREE.Vector3(P.pos.x + Math.sin(P.yaw) * 0.5, P.pos.y + 1.45, P.pos.z + Math.cos(P.yaw) * 0.5); }
    shootArrow(W, draw, aimed) {
      const I = this.g.inv;
      if (I.count('arrows') <= 0) return;
      I.take('arrows', 1);
      const speed = W.speed * (0.55 + 0.45 * draw), grav = W.grav;
      const from = this.muzzle();
      let to = aimed ? this.aimPoint() : this.autoAim(40, speed, grav);
      if (aimed && to) { const d = to.distanceTo(from), ft = d / speed; to.y += 0.5 * grav * ft * ft * 0.9; }
      if (!to) { const P = this.g.player; to = from.clone().add(new THREE.Vector3(Math.sin(P.yaw) * 30, 1.2, Math.cos(P.yaw) * 30)); }
      this.fire('arrow', from, to, speed, grav, this.pf, Math.round(W.dmg + (W.maxDmg - W.dmg) * draw), { W });
      this.g.sound.play('bow');
      this.renderHud();
    }
    shootBolt(W, aimed) {
      const from = this.muzzle();
      let to = aimed ? this.aimPoint() : this.autoAim(55, W.speed, W.grav);
      if (aimed && to) { const d = to.distanceTo(from), ft = d / W.speed; to.y += 0.5 * W.grav * ft * ft * 0.9; }
      if (!to) { const P = this.g.player; to = from.clone().add(new THREE.Vector3(Math.sin(P.yaw) * 40, 0.4, Math.cos(P.yaw) * 40)); }
      this.fire('bolt', from, to, W.speed, W.grav, this.pf, W.dmg, { pierce: 0.5, knock: 4, W });
      this.xLoaded = false;
      this.g.sound.play('xbow');
      this.shake = Math.max(this.shake, 0.12);
      this.renderHud();
    }
    // Geschoss abfeuern (auch von Gegnern benutzt)
    fire(kind, from, to, speed, grav, owner, dmg, o = {}) {
      const dir = to.clone().sub(from).normalize();
      const m = OW.Character.weaponMesh(kind === 'boulder' ? 'boulder' : kind);
      m.position.copy(from);
      this.scene.add(m);
      const p = { kind, m, pos: from.clone(), vel: dir.multiplyScalar(speed), grav, owner, team: owner.team, dmg, o, life: 6, stuck: 0 };
      this.projs.push(p);
      return p;
    }
    updateProjs(dt) {
      const W = this.W, look = new THREE.Vector3();
      for (let i = this.projs.length - 1; i >= 0; i--) {
        const p = this.projs[i];
        if (p.stuck) { p.stuck -= dt; if (p.stuck <= 0) { this.scene.remove(p.m); this.projs.splice(i, 1); } continue; }
        p.life -= dt;
        const steps = Math.max(1, Math.ceil(p.vel.length() * dt / 0.35));
        const sdt = dt / steps;
        let done = false;
        for (let s = 0; s < steps && !done; s++) {
          p.vel.y -= p.grav * sdt;
          p.pos.addScaledVector(p.vel, sdt);
          // Treffer an Kämpfern
          for (const f of this.fighters) {
            if (!f.alive || f.team === p.team || f.passive) continue;
            if ((p.owner && p.owner.friendly && f.team === 'player') || (f.friendly && p.team === 'player' && p.owner !== this.pf)) continue;
            const dx = p.pos.x - f.pos.x, dz = p.pos.z - f.pos.z, hr = f.radius + (p.kind === 'boulder' ? 0.6 : 0.12);
            if (dx * dx + dz * dz > hr * hr || p.pos.y < f.pos.y - 0.1 || p.pos.y > f.pos.y + f.height + 0.1) continue;
            const head = p.kind !== 'boulder' && p.pos.y > f.pos.y + f.height * 0.8;
            this.damage(f, p.owner, p.dmg * (head ? 1.6 : 1), { W: p.o.W, projectile: true, head, knock: p.o.knock || 1.5, pierce: p.o.pierce || 0, poise: p.dmg });
            if (head && p.owner === this.pf) this.num(new THREE.Vector3(f.pos.x, f.pos.y + f.height + 0.6, f.pos.z), 'Kopftreffer!', 'crit');
            done = true; this.scene.remove(p.m); this.projs.splice(i, 1);
            break;
          }
          if (done) break;
          // Welt
          const id = W.get(Math.floor(p.pos.x), Math.floor(p.pos.y), Math.floor(p.pos.z));
          if ((id && OW.BL.SOLID[id] && !OW.BL.PLANT[id]) || p.pos.y < 0) {
            if (p.kind === 'boulder') { this.impact(p); this.scene.remove(p.m); this.projs.splice(i, 1); }
            else { p.stuck = 8; p.pos.addScaledVector(p.vel, -sdt * 0.4); if (p.owner === this.pf && Math.random() < 0.5) p.pickup = true; this.g.sound.play('thunk', null, p.pos); }
            done = true;
          }
        }
        if (!this.projs.includes(p)) continue;
        p.m.position.copy(p.pos);
        if (!p.stuck) { look.copy(p.pos).add(p.vel); p.m.lookAt(look); if (p.kind === 'boulder') p.m.rotation.x += dt * 5; }
        if (p.life <= 0) { this.scene.remove(p.m); this.projs.splice(i, 1); }
      }
    }
    // Felsbrocken (Katapult, Troll): Flächenschaden
    impact(p) {
      const r = p.o.radius || 2.5;
      for (const f of this.fighters) {
        if (!f.alive || f.team === p.team) continue;
        const d = Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z);
        if (d < r + f.radius && Math.abs(f.pos.y - p.pos.y) < 3) this.damage(f, p.owner, p.dmg * (1 - d / (r + 1) * 0.5), { knock: 6, unblockable: true, poise: 50 });
      }
      this.g.spawnBits(p.pos.x, p.pos.y + 0.3, p.pos.z, '#8e8a82', 18);
      this.g.sound.play('slam');
      if (Math.hypot(p.pos.x - this.pf.pos.x, p.pos.z - this.pf.pos.z) < 18) this.shake = Math.max(this.shake, 0.5);
      p.o.onImpact && p.o.onImpact(p.pos);
    }

    // ---------- Beute ----------
    drop(x, y, z, kind, id, n, gear) {
      if (!this.dropGeo) {
        this.dropGeo = { coin: new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), bag: new THREE.BoxGeometry(0.34, 0.34, 0.34) };
        this.dropMat = { coin: new THREE.MeshLambertMaterial({ color: '#f2c14e', emissive: '#6a4a08' }), bag: new THREE.MeshLambertMaterial({ color: '#b08a50', emissive: '#3a2a0a' }) };
      }
      let m;
      const it = OW.ITEMS[id];
      const IT = OW.Items, B = gear && IT.BASES[gear.b];
      if (kind === 'gold') { m = new THREE.Mesh(this.dropGeo.coin, this.dropMat.coin); m.rotation.x = Math.PI / 2; }
      else if (B && IT.isWeapon(B)) { m = OW.Character.weaponMesh(B.key); m.scale.setScalar(0.9); }
      else if (B && B.slot === 'shield') { m = OW.Character.weaponMesh(B.key); m.scale.setScalar(0.9); }
      else if (gear) { m = new THREE.Mesh(this.dropGeo.bag, new THREE.MeshLambertMaterial({ color: gear.s ? IT.SETS[gear.s].col : '#9aa0a8', emissive: IT.color(gear), emissiveIntensity: 0.35 })); }
      else m = new THREE.Mesh(this.dropGeo.bag, this.dropMat.bag);
      const g = new THREE.Group(); g.add(m);
      // Lichtsäule in der Farbe der Seltenheit (ab „Selten“)
      if (gear && gear.r >= 2) {
        if (!this.beamGeo) this.beamGeo = new THREE.CylinderGeometry(0.07, 0.16, 3.4, 8, 1, true).translate(0, 1.5, 0);
        const bm = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: IT.color(gear), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        bm.position.y = -0.45; g.add(bm);
      }
      const gy = this.W.ground(x, z, y + 2);
      g.position.set(x, gy + 0.45, z);
      this.scene.add(g);
      this.drops.push({ g, m, kind, id, n, gear, t: 0, x, z, y: gy, vy: 3 + Math.random() * 2, vx: (Math.random() - 0.5) * 3, vz: (Math.random() - 0.5) * 3, h: y - gy });
    }
    loot(f, table, o = {}) {
      const x = f.pos.x, y = f.pos.y + 1, z = f.pos.z, IT = OW.Items;
      const lvl = Math.max(1, f.lvl || (this.g.gen.lvl || 1)), region = this.g.R ? this.g.R.id : '';
      if (table.gold) { const g = Math.round((table.gold[0] + Math.floor(Math.random() * (table.gold[1] - table.gold[0] + 1))) * (1 + 0.15 * (lvl - 1)) * (1 + (this.tot ? this.tot.gold : 0))); const coins = Math.min(6, Math.ceil(g / 4)); for (let i = 0; i < coins; i++) this.drop(x, y, z, 'gold', 'gold', Math.ceil(g / coins)); }
      // feste Ausrüstung aus der Tabelle wird zu einem Stück mit Seltenheit und Stufe
      for (const [id, chance, n] of table.items || []) {
        if (!(Math.random() < chance)) continue;
        if (IT.LEGACY[id]) { const it = IT.make({ b: IT.LEGACY[id], r: IT.rollRarity(lvl, f.boss ? 2 : 1), l: lvl }); this.drop(x, y, z, 'gear', null, 1, it); }
        else if (OW.ITEMS[id]) this.drop(x, y, z, 'item', id, n || 1);
      }
      // zufällige Ausrüstung
      const elite = !f.boss && (f.T && (f.T.elite || /chief|captain|knight/.test(f.type || '')));
      for (const it of IT.dropFor(f.type, lvl, region, { boss: f.boss || o.boss, elite })) this.drop(x, y, z, 'gear', null, 1, it);
      if (o.unique) { const it = IT.make({ unique: o.unique, l: lvl }); if (it) this.drop(x, y, z, 'gear', null, 1, it); }
    }
    updateDrops(dt) {
      const P = this.g.player;
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        d.t += dt;
        // kleiner Sprung beim Fallen, dann schweben und drehen
        if (d.h > -0.2 || d.vy > 0) { d.vy -= 14 * dt; d.h += d.vy * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.vx *= 0.96; d.vz *= 0.96; if (d.h < 0 && d.vy < 0) { d.h = 0; d.vy = 0; d.vx = d.vz = 0; d.y = this.W.ground(d.x, d.z, d.y + 2); } }
        const dx = P.pos.x - d.x, dz = P.pos.z - d.z, dist = Math.hypot(dx, dz);
        // Münzen fliegen zum Spieler
        if (d.t > 0.6 && dist < (d.kind === 'gold' ? 3.2 : 1.6) && Math.abs(P.pos.y - d.y) < 2.5) {
          const k = Math.min(1, dt * (d.kind === 'gold' ? 9 : 6)); d.x += dx * k; d.z += dz * k;
          if (dist < 0.6) {
            if (d.kind === 'gear' && this.g.inv.full()) { if (!d.warned) { d.warned = true; this.collect(d); } }
            else { this.collect(d); this.scene.remove(d.g); this.drops.splice(i, 1); continue; }
          }
        }
        d.g.position.set(d.x, d.y + Math.max(0, d.h) + 0.35 + Math.sin(d.t * 3) * 0.07, d.z);
        d.m.rotation.y = d.kind === 'gold' ? 0 : d.t * 1.6;
        if (d.kind === 'gold') d.m.rotation.z = d.t * 4;
        if (d.t > (d.kind === 'gear' ? 600 : 180)) { this.scene.remove(d.g); this.drops.splice(i, 1); }
        if (d.warned && dist > 2) d.warned = false;
      }
      // steckengebliebene eigene Pfeile aufsammeln
      for (const p of this.projs) if (p.pickup && p.stuck && Math.hypot(P.pos.x - p.pos.x, P.pos.z - p.pos.z) < 1.2 && Math.abs(P.pos.y + 0.5 - p.pos.y) < 2) { p.pickup = false; p.stuck = 0.01; this.g.inv.add('arrows', 1); this.renderHud(); }
    }
    collect(d) {
      const I = this.g.inv, it = OW.ITEMS[d.id];
      if (d.kind === 'gold') { I.add('gold', d.n); this.g.sound.play('coin'); return; }
      if (d.kind === 'gear') return this.collectGear(d.gear);
      I.add(d.id, d.n);
      this.g.sound.play('pick');
      this.g.ui.toast(`+${d.n > 1 ? d.n + ' ' : ''}${it.icon} <b>${it.name}</b>${it.gear && !this.isEquipped(d.id) ? ' – im Inventar (Tab) ausrüsten' : ''}`, 'item');
      this.renderHud();
    }

    collectGear(it) {
      const IT = OW.Items, I = this.g.inv;
      if (!I.addGear(it)) { this.g.ui.toast(`🎒 Eure Taschen sind voll (${I.cap} Ausrüstungsteile). Zerlegt oder verkauft etwas.`, 'warn'); return false; }
      this.g.sound.play(it.r >= 3 ? 'chest' : 'pick');
      const better = this.isUpgrade(it);
      this.g.ui.toast(`${IT.icon(it)} <b style="color:${IT.color(it)}">${IT.name(it)}</b> <small>${IT.RAR[it.r].name} · Stufe ${it.l}</small>${better ? ' <em>▲ besser</em>' : ''}`, 'item');
      this.g.changed();
      return true;
    }
    // besser als das Angelegte?
    isUpgrade(it) {
      const IT = OW.Items, slot = IT.slotOf(it), cur = this.item(slot);
      return !cur || IT.main(it).v * (1 + (it.a || []).length * 0.1) > IT.main(cur).v * (1 + (cur.a || []).length * 0.1) * 1.02;
    }

    // ---------- Tod und Erholung ----------
    die() {
      const P = this.g.player;
      this.cancel();
      P.fig.play('die', 0);
      this.g.sound.play('fall');
      this.deadEl.hidden = false;
      if (document.pointerLockElement) { this.g.unlockIntent = true; this.g.input.unlock(); }
      const lose = Math.floor(this.g.inv.gold * 0.1);
      if (lose) { this.g.inv.take('gold', lose); this.deadEl.querySelector('p').textContent = `Die Dorfbewohner haben Euch gefunden und gesund gepflegt. Ein paar Münzen (${lose} 🪙) sind dabei verloren gegangen.`; }
    }
    respawn() {
      const g = this.g, P = g.player, f = this.pf;
      this.deadEl.hidden = true;
      f.alive = true; f.hp = f.max; this.stamina = 100; f.stun = 0;
      const sp = g.gen.spawn;
      P.pos.set(sp.x, sp.y, sp.z); P.vel.set(0, 0, 0); P.frozen = false;
      P.fig.setAction('idle');
      g.camRig.target = null;
      g.enemies && g.enemies.calm(P.pos, 40);
      g.fadeTo(() => {});
      g.resume();
    }
    heal(n) { const f = this.pf; f.hp = Math.min(f.max, f.hp + n); this.num(new THREE.Vector3(f.pos.x, f.pos.y + 2, f.pos.z), '+' + n, 'heal'); }

    // ---------- jedes Bild (nach der Bewegung) ----------
    update(dt) {
      const f = this.pf, P = this.g.player, S = this.st;
      f.yaw = P.yaw; f.vel = P.vel;
      this.engaged = Math.max(0, this.engaged - dt);
      // langsame Heilung außerhalb des Kampfes
      this.regenT += dt;
      if (f.alive && this.regenT > 7 && this.engaged <= 0 && f.hp < f.max) f.hp = Math.min(f.max, f.hp + dt * 3);
      // Rückstoß abbauen (Spieler)
      if (f.kb.lengthSq() > 0.01) { P.vel.x += f.kb.x; P.vel.z += f.kb.z; f.kb.multiplyScalar(0); }
      this.updateProjs(dt);
      this.updateDrops(dt);
      // Brennen und Frost
      for (const x of this.fighters) {
        if (x.slowT > 0) x.slowT -= dt;
        const b = x.burn; if (!b || !x.alive) continue;
        b.t -= dt; b.tick -= dt;
        if (b.tick <= 0) {
          b.tick = 0.5;
          const d = Math.max(1, Math.round(b.dps * 0.5));
          x.hp -= d;
          this.num(new THREE.Vector3(x.pos.x, x.pos.y + x.height * 0.8, x.pos.z), d, 'burn');
          if (x.fig && Math.random() < 0.6) this.g.spawnBits(x.pos.x, x.pos.y + x.height * 0.5, x.pos.z, '#ff8a2a', 3);
          if (x.hp <= 0) { this.kill(x, b.src); x.burn = null; continue; }
        }
        if (b.t <= 0) x.burn = null;
      }
      // weißes Aufblitzen zurücksetzen
      for (const x of this.fighters) {
        const fig = x.fig; if (!fig || !(fig.flashT > 0)) continue;
        fig.flashT -= dt; if (fig.flashT <= 0 && fig.baseMat) fig.mesh.material = fig.baseMat;
      }
      if (P.fig.flashT > 0) { P.fig.flashT -= dt; if (P.fig.flashT <= 0 && P.fig.baseMat) P.fig.mesh.material = P.fig.baseMat; }
      this.pf.fig = P.fig;
      // Zielen: Kamera über die Schulter
      this.aimK += ((this.aiming ? 1 : 0) - this.aimK) * (1 - Math.exp(-dt * 10));
      this.hud.classList.toggle('aim', this.aimK > 0.5);
      this.shake = Math.max(0, this.shake - dt * 1.8);
      this.g.camRig.shake = this.shake;
      this.updateBars();
    }
    // Zahlen und Lebensbalken über den Köpfen (nach dem Kamera-Update)
    overlay(dt) {
      const cam = this.g.camera, w = window.innerWidth, h = window.innerHeight, v = new THREE.Vector3();
      for (let i = this.flashes.length - 1; i >= 0; i--) {
        const n = this.flashes[i];
        n.t += dt;
        if (n.t > 0.9) { n.e.remove(); this.numPool.push(n.e); this.flashes.splice(i, 1); continue; }
        v.copy(n.p); v.y += n.t * 1.2; v.project(cam);
        if (v.z > 1) { n.e.style.opacity = 0; continue; }
        n.e.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -50%) scale(${n.t < 0.12 ? 0.6 + n.t * 4 : 1})`;
        n.e.style.opacity = n.t > 0.6 ? (0.9 - n.t) / 0.3 : 1;
      }
      // Lebensbalken für verletzte oder kämpfende Gegner in der Nähe
      const seen = new Set();
      let boss = null;
      for (const f of this.fighters) {
        if (f.isPlayer || !f.alive || f.hidden) continue;
        if (f.boss && f.aggro && !f.friendly && f.team !== 'player' && f.dist < (f.big > 3 ? 70 : 45)) { if (!boss || f.dist < boss.dist) boss = f; continue; }
        if (!(f.hp < f.max || f.aggro) || f.dist > 26) continue;
        v.set(f.pos.x, f.pos.y + f.height + 0.35, f.pos.z).project(cam);
        if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
        let e = this.ebars.get(f);
        if (!e) { e = document.createElement('div'); e.className = 'ow-ebar' + (f.team === 'player' ? ' ally' : ''); e.innerHTML = '<i></i>'; this.ebarEl.appendChild(e); this.ebars.set(f, e); }
        e.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%, -50%)`;
        e.firstChild.style.width = Math.max(0, f.hp / f.max * 100) + '%';
        seen.add(f);
      }
      for (const [f, e] of this.ebars) if (!seen.has(f)) { e.remove(); this.ebars.delete(f); }
      if (boss !== this.bossShown) { this.bossShown = boss; this.bossEl.hidden = !boss; if (boss) { this.bossEl.querySelector('b').textContent = boss.name; this.g.camRig.big = boss.big || 1.6; } else this.g.camRig.big = 0; }
      if (boss) this.bossEl.querySelector('i').style.width = Math.max(0, boss.hp / boss.max * 100) + '%';
    }
    dispose() {
      for (const p of this.projs) this.scene.remove(p.m);
      for (const d of this.drops) this.scene.remove(d.g);
      this.hud && this.hud.remove();
    }
  }

  OW.Combat = Combat; OW.Fighter = Fighter; OW.WEAPONS = WEAPONS; OW.ARMOR = ARMOR; OW.SHIELDS = SHIELDS; OW.angDiff = angDiff;
})(window.OW = window.OW || {});
