/* Kingdoms Open World – Gegner.
   Banditen (Lager abseits der Straßen, Überfälle aufs Dorf), Goblins im Wald, Wolfsrudel, Trolle in den Bergen,
   Skelette nachts an der Ruine, Söldnertrupps des Schwarzen Banners auf den Straßen, Bosse mit eigenen Angriffen
   und ein Drache, der fliegt, Feuer speit und das Dorf angreift.
   Alle Gegner sind „Kämpfer“ des Kampfsystems (OW.Combat) und benutzen dieselben Regeln wie der Spieler. */
(function (OW) {
  'use strict';
  const R = Math.random;
  const TAU = Math.PI * 2;
  const rr = (a, b) => a + R() * (b - a);
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
  const turn = (a, b, max) => { const d = angDiff(a, b); return a + Math.max(-max, Math.min(max, d)); };

  OW.ITEMS.pelt = { name: 'Wolfsfell', icon: '🐺' };
  OW.ITEMS.trophy = { name: 'Trophäe', icon: '🏆' };
  OW.ITEMS.scale = { name: 'Drachenschuppe', icon: '🐉' };

  const MERC = '#3a2f4a';   // Farbe des Schwarzen Banners
  // speed: [gehen, rennen]; cool: Pause zwischen Angriffen; wind: Ausholen (Zeit zum Reagieren)
  const TYPES = {
    bandit: { name: 'Bandit', role: 'bandit', team: 'outlaw', hp: 46, def: 0.15, dmgMul: 0.8, w: ['shortsword', 'axe', 'dagger', 'shortsword'], speed: [1.5, 4.6], aggro: 15, wind: 0.42, cool: [1.1, 2.3], heavyP: 0.15, flee: 0.18, voice: 'shout',
      loot: { gold: [3, 10], items: [['arrows', 0.3, 5], ['potion', 0.07], ['bread', 0.2], ['w_axe', 0.04]] } },
    banditArcher: { name: 'Banditen-Schütze', role: 'bandit', team: 'outlaw', hp: 34, def: 0.1, w: ['bow'], speed: [1.5, 4.4], aggro: 22, ranged: 'arrow', keep: [9, 22], draw: 1.0, shot: [32, 10], spread: 0.05, cool: [1.4, 2.6], voice: 'shout',
      loot: { gold: [2, 8], items: [['arrows', 0.8, 6], ['w_bow', 0.03]] } },
    chief: { name: 'Räuberhauptmann', role: 'chief', team: 'outlaw', hp: 360, def: 0.3, w: ['greatsword'], speed: [1.6, 5.2], aggro: 18, wind: 0.5, cool: [0.9, 1.8], heavyP: 0.25, combo: 2, poise: 45, mass: 1.6, boss: true, voice: 'shout', abil: ['spin', 'charge', 'horn'],
      loot: { gold: [70, 100], items: [['w_greatsword', 1], ['potion', 1, 2], ['a_chain', 0.6], ['trophy', 1]] } },
    goblin: { name: 'Goblin', role: 'goblin', team: 'monster', hp: 22, w: ['dagger'], speed: [2.0, 5.5], aggro: 14, wind: 0.3, cool: [0.7, 1.6], hitRun: true, radius: 0.3, height: 1.15, flee: 0.3, voice: 'goblin', poise: 6,
      loot: { gold: [1, 5], items: [['mushroom', 0.3], ['arrows', 0.2, 3]] } },
    goblinArcher: { name: 'Goblin-Schütze', role: 'goblin', team: 'monster', hp: 16, w: ['bow'], speed: [2.0, 5.2], aggro: 20, ranged: 'arrow', keep: [7, 18], draw: 0.8, shot: [28, 7], spread: 0.08, cool: [1.2, 2.2], radius: 0.3, height: 1.15, voice: 'goblin', poise: 5,
      loot: { gold: [1, 4], items: [['arrows', 0.7, 4]] } },
    wolf: { name: 'Wolf', animal: 'wolf', team: 'beast', hp: 30, w: ['bite'], speed: [1.8, 7.0], aggro: 17, night: 1.5, wind: 0.28, cool: [1.4, 2.8], circle: true, flee: 0.22, radius: 0.45, height: 1.0, voice: 'growl', poise: 8,
      loot: { items: [['pelt', 0.7]] } },
    alpha: { name: 'Leitwolf', animal: 'wolf', team: 'beast', hp: 170, def: 0.1, w: ['bite'], speed: [1.8, 7.6], aggro: 20, wind: 0.32, cool: [0.9, 1.8], circle: true, radius: 0.6, height: 1.3, voice: 'howl', poise: 30, boss: true, dmgMul: 1.8, size: 1.45,
      loot: { gold: [20, 35], items: [['pelt', 1, 3], ['trophy', 1]] } },
    troll: { name: 'Troll', role: 'troll', team: 'monster', hp: 300, def: 0.1, w: ['club'], speed: [1.3, 3.8], aggro: 20, wind: 0.85, cool: [1.6, 2.8], slam: true, throw: true, radius: 0.9, height: 4.1, mass: 5, poise: 70, reach: 1, voice: 'roar', big: 1.9,
      loot: { gold: [18, 35], items: [['iron', 1, 3], ['potion', 0.4], ['crystal', 0.2]] }, elite: true },
    trollking: { name: 'Trollkönig', role: 'troll', team: 'monster', hp: 720, def: 0.15, w: ['club'], speed: [1.4, 4.2], aggro: 24, wind: 0.75, cool: [1.2, 2.2], slam: true, throw: true, radius: 1.1, height: 5.0, mass: 8, poise: 110, reach: 1.2, size: 1.25, boss: true, voice: 'roar', abil: ['stomp', 'enrage'], big: 2.4, dmgMul: 1.3,
      loot: { gold: [90, 140], items: [['a_plate', 1], ['iron', 1, 6], ['potion', 1, 2], ['trophy', 1]] } },
    skeleton: { name: 'Skelett', role: 'skeleton', team: 'undead', hp: 40, dmgMul: 0.85, w: ['shortsword', 'axe'], shield: 'shield', shieldP: 0.5, speed: [1.2, 3.8], aggro: 16, wind: 0.5, cool: [1.2, 2.4], blood: '#e8e2d0', death: 'bones', blockP: 0.25, voice: 'bones',
      loot: { gold: [2, 7], items: [['arrows', 0.25, 4], ['relic', 0.03]] } },
    merc_knight: { name: 'Söldnerritter', role: 'knight', team: 'enemy', color: MERC, hp: 125, def: 0.45, w: ['longsword'], shield: 'ironshield', speed: [1.5, 4.4], aggro: 18, wind: 0.48, cool: [1.0, 2.0], heavyP: 0.2, combo: 1, blockP: 0.55, parry: 0.35, poise: 30, voice: 'shout',
      loot: { gold: [12, 24], items: [['s_ironshield', 0.12], ['w_longsword', 0.1], ['a_plate', 0.04], ['potion', 0.2]] }, elite: true },
    merc_soldier: { name: 'Söldner', role: 'soldier', team: 'enemy', color: MERC, hp: 70, def: 0.3, w: ['spear'], speed: [1.5, 4.5], aggro: 17, wind: 0.42, cool: [1.0, 2.1], heavyP: 0.1, poise: 16, voice: 'shout',
      loot: { gold: [6, 14], items: [['w_spear', 0.1], ['a_chain', 0.05], ['bread', 0.25]] } },
    merc_xbow: { name: 'Armbrustschütze', role: 'xbowman', team: 'enemy', color: MERC, hp: 60, def: 0.3, w: ['xbow'], speed: [1.5, 4.2], aggro: 26, ranged: 'bolt', keep: [10, 26], draw: 0.6, shot: [60, 24], spread: 0.025, reload: 2.6, cool: [0.4, 1.0], voice: 'shout',
      loot: { gold: [6, 14], items: [['bolts', 0.8, 4], ['w_xbow', 0.05]] } },
    merc_archer: { name: 'Bogenschütze', role: 'archer', team: 'enemy', color: MERC, hp: 50, def: 0.15, w: ['bow'], speed: [1.5, 4.5], aggro: 24, ranged: 'arrow', keep: [9, 24], draw: 0.9, shot: [36, 12], spread: 0.04, cool: [1.2, 2.2], voice: 'shout',
      loot: { gold: [5, 12], items: [['arrows', 0.8, 6]] } },
  };
  OW.ITEMS.w_club = { name: 'Trollkeule', icon: '🏏' };

  // Zusammensetzung der Gruppen
  const COMPS = {
    camp_boss: ['chief', 'bandit', 'bandit', 'bandit', 'banditArcher', 'banditArcher'],
    camp: ['bandit', 'bandit', 'bandit', 'banditArcher'],
    goblin: ['goblin', 'goblin', 'goblin', 'goblinArcher', 'goblin'],
    wolf: ['wolf', 'wolf', 'wolf'],
    wolf_boss: ['alpha', 'wolf', 'wolf', 'wolf'],
    troll: ['troll'], trollking: ['trollking'],
    skeleton: ['skeleton', 'skeleton', 'skeleton', 'skeleton'],
    merc: ['merc_knight', 'merc_soldier', 'merc_soldier', 'merc_xbow', 'merc_archer'],
    raid: ['bandit', 'bandit', 'bandit', 'banditArcher'],
  };
  const GROUP_NAME = { camp_boss: 'Banditenlager', camp: 'Räuberlager', goblin: 'Goblinhort', wolf: 'Wolfsrevier', wolf_boss: 'Wolfsbau', troll: 'Trollfelsen', trollking: 'Thron des Trollkönigs', skeleton: 'Verfluchte Ruine', merc: 'Söldnertrupp', raid: 'Banditen' };

  // ====================================================================
  class Enemy extends OW.Fighter {
    constructor(sys, type, x, z, group, lvl) {
      const T = TYPES[type];
      const hp = Math.round(T.hp * (1 + 0.35 * (lvl - 1)));
      super({ team: (group && group.team) || T.team, hp, max: hp, def: T.def || 0, poise: (T.poise || 12) * (1 + 0.2 * (lvl - 1)), radius: T.radius || 0.38, height: T.height || 1.8,
        name: T.name + (lvl > 1 && !T.boss ? ' ' + '★'.repeat(lvl - 1) : ''), boss: !!T.boss, mass: T.mass || 1, blood: T.blood, deathSound: T.death, big: T.big });
      this.sys = sys; this.type = type; this.T = T; this.group = group; this.lvl = lvl;
      if (group && group.names && group.names[type]) this.name = group.names[type];
      const tint = (group && group.color) || T.color || '#8a6a4a';
      this.dmgMul = (T.dmgMul || 1) * (1 + 0.25 * (lvl - 1));
      this.vel = new THREE.Vector3();
      this.pos = new THREE.Vector3(x, 0, z);
      const G = sys.grid, n = G.nearest(x, z, 10);
      if (n) this.pos.set(n[0] + 0.5, G.at(n[0] + 0.5, n[1] + 0.5), n[1] + 0.5); else this.pos.y = sys.W.ground(x, z);
      this.home = { x: this.pos.x, z: this.pos.z };
      this.wpn = T.w[Math.floor(R() * T.w.length)];
      this.W = OW.WEAPONS[this.wpn];
      this.reachMul = T.reach || (T.size || 1);
      // Figur
      if (T.animal) this.fig = OW.Character.createAnimal(T.animal);
      else this.fig = OW.Character.createHuman(T.role, OW.Noise.rng(Math.floor(R() * 1e9)), tint, { female: T.female != null ? T.female : T.role === 'bandit' || T.role === 'archer' ? R() < 0.3 : false, crown: T.crown });
      if (T.size) { this.fig.root.scale.multiplyScalar(T.size); this.fig.height *= T.size; }
      this.shield = T.shield && (!T.shieldP || R() < T.shieldP) ? T.shield : null;
      if (!T.animal) this.fig.equip(this.wpn, this.wpn === 'bow' ? 'bow' : this.shield, tint);
      this.block = this.shield === 'ironshield' ? 0.9 : this.shield ? 0.75 : 0.45;
      this.fig.chargeFull = 99;
      sys.scene.add(this.fig.root);
      this.yaw = R() * TAU; this.state = 'idle'; this.target = null; this.think = R() * 0.3;
      this.cd = rr(0.4, 1.4); this.wait = R() * 3; this.path = null; this.repath = 0; this.atk = null; this.shot = null; this.reloadT = 0;
      this.side = R() < 0.5 ? 1 : -1; this.sideT = rr(1, 3); this.deadT = 0; this.speed = 0;
      this.onStagger = t => this.stagger(t);
      this.onHurt = (src) => { if (src && src.alive && (!this.target || src.isPlayer)) this.engage(src, !this.target); if (this.state === 'return') this.state = 'fight'; };
      this.onDeath = src => sys.died(this, src);
    }
    get P() { return this.sys.g.player; }
    // Soldaten eines Reichs, mit dem Frieden herrscht: greifen den Spieler und seine Verbündeten nicht an
    get friendly() { const k = this.group && this.group.kingdom; return !!(k && k.state === 'peace'); }
    // ---------- Bewegung ----------
    tryMove(mx, mz) {
      const G = this.sys.grid, nx = this.pos.x + mx, nz = this.pos.z + mz;
      const cy = G.at(this.pos.x, this.pos.z), ok = y => y > 0 && (cy < 0 || Math.abs(y - cy) <= 1.01);
      if (ok(G.at(nx, nz))) { this.pos.x = nx; this.pos.z = nz; return true; }
      if (Math.abs(mx) > 1e-4 && ok(G.at(nx, this.pos.z))) { this.pos.x = nx; return true; }
      if (Math.abs(mz) > 1e-4 && ok(G.at(this.pos.x, nz))) { this.pos.z = nz; return true; }
      return false;
    }
    step(tx, tz, speed, dt, stopAt = 0) {
      const S = this.sys, G = S.grid;
      let gx = tx, gz = tz;
      const d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      if (d <= stopAt + 0.05) { this.path = null; return 0; }
      this.repath -= dt;
      if (d > 2.5 && !G.line(this.pos, { x: tx, z: tz })) {
        if ((!this.path || this.repath <= 0) && S.pathBudget > 0) {
          S.pathBudget--; this.repath = 1 + R() * 0.6;
          this.path = G.path(this.pos.x, this.pos.z, tx, tz, 5000) || [];
        }
        if (this.path && this.path.length) {
          const p = this.path[0];
          if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.6) this.path.shift();
          if (this.path.length) { gx = this.path[0].x; gz = this.path[0].z; }
        }
      } else this.path = null;
      const dx = gx - this.pos.x, dz = gz - this.pos.z, l = Math.hypot(dx, dz) || 1;
      if (this.slowT > 0) speed *= this.slowK || 0.6;
      const st = Math.min(l, speed * dt, Math.max(0, d - stopAt));
      const moved = this.tryMove(dx / l * st, dz / l * st);
      this.moveYaw = Math.atan2(dx, dz);
      if (!moved) { this.stuckT = (this.stuckT || 0) + dt; if (this.stuckT > 1.2) { this.stuckT = 0; this.path = null; this.repath = 0; } return 0; }
      this.stuckT = 0;
      return st / dt;
    }
    los(t) {
      const W = this.sys.W, SOL = OW.BL.SOLID, PL = OW.BL.PLANT;
      const ax = this.pos.x, ay = this.pos.y + this.height * 0.95 + 0.2, az = this.pos.z;
      const bx = t.pos.x, by = t.pos.y + t.height * 0.85, bz = t.pos.z;
      const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(d / 0.6);
      for (let i = 2; i < n - 1; i++) {
        const f = i / n, id = W.get(Math.floor(ax + (bx - ax) * f), Math.floor(ay + (by - ay) * f), Math.floor(az + (bz - az) * f));
        if (id && SOL[id] && !PL[id]) return false;
      }
      return true;
    }
    // ---------- Wahrnehmung ----------
    findTarget() {
      const C = this.sys.C, T = this.T, night = this.sys.night;
      const range = T.aggro * (night && T.night ? T.night : 1);
      let best = null, bd = 1e9;
      for (const f of C.fighters) {
        if (!f.alive || f.team === this.team || f.passive || f.hidden) continue;
        if ((this.friendly && f.team === 'player') || (f.friendly && this.team === 'player')) continue;
        const d = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z);
        const r = f.isPlayer ? range : range * 0.8;
        if (d > r || Math.abs(f.pos.y - this.pos.y) > 7 + this.height) continue;
        if (d < bd) { bd = d; best = f; }
      }
      return best;
    }
    engage(t, shout) {
      if (!t || !t.alive) return;
      const first = !this.target;
      this.target = t; this.state = 'fight'; this.aggro = true;
      if (shout && first) {
        this.sys.g.sound.play(this.T.voice || 'shout', null, this.pos);
        this.sys.C.num(new THREE.Vector3(this.pos.x, this.pos.y + this.height + 0.4, this.pos.z), '!', 'warn');
      }
      // die Gruppe kommt mit
      if (this.group) for (const m of this.group.members || []) if (m !== this && m.alive && !m.target && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 30) { m.target = t; m.state = 'fight'; m.aggro = true; m.cd = rr(0.3, 1.2); }
    }
    lose() { this.target = null; this.aggro = false; this.atk = null; this.shot = null; this.blocking = false; this.state = 'return'; this.path = null; }
    stagger(t) {
      this.stun = Math.max(this.stun, t);
      this.atk = null; this.shot = null; this.blocking = false;
      this.fig.play(t > 0.8 ? 'stun' : 'hurt', t > 0.8 ? 0 : Math.min(0.5, t));
    }
    decide() {
      const T = this.T, hb = this.group && this.group.home ? this.group.home : this.home;
      if (this.target) {
        const t = this.target, d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z), dh = Math.hypot(this.pos.x - hb.x, this.pos.z - hb.z);
        const leash = this.group && this.group.leash || 48;
        if (!t.alive || d > T.aggro * 3 || dh > leash) { this.lose(); return; }
        // ein näherer Feind? (z. B. ein anderer Trupp)
        if (!t.isPlayer) { const n = this.findTarget(); if (n && n.isPlayer) this.target = n; }
        if (T.flee && this.hp < this.max * T.flee && !this.fled && this.state === 'fight') { this.fled = true; this.state = 'flee'; this.fleeT = rr(3, 5); this.atk = null; this.shot = null; }
      } else if (this.state !== 'return') {
        const t = this.findTarget();
        if (t) this.engage(t, true);
      } else if (Math.hypot(this.pos.x - hb.x, this.pos.z - hb.z) < 3) { this.state = 'idle'; this.hp = this.max; this.fled = false; }
      // Schild hoch, wenn der Spieler ausholt
      const C = this.sys.C;
      if (this.shield && this.target && this.target.isPlayer && !this.atk && !this.blocking) {
        const ph = C.st.phase, d = Math.hypot(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
        if ((ph === 'windup' || ph === 'press' || (ph === 'atk' && C.st.t < 0.15)) && d < 4.5 && R() < (T.blockP || 0.3)) {
          this.blocking = true; this.blockHold = rr(0.6, 1.2);
          this.blockT = T.parry && R() < T.parry ? 0 : 0.3;
          this.fig.play('block', 0);
        } else if (C.aiming && d > 6 && R() < 0.25) { this.blocking = true; this.blockHold = rr(1, 2); this.blockT = 0.3; this.fig.play('block', 0); }
      }
    }
    tokens(t) { let n = 0; for (const e of this.sys.active) if (e !== this && e.alive && e.atk && e.target === t && !e.T.ranged) n++; return n; }

    // ---------- jedes Bild ----------
    update(dt) {
      const S = this.sys, T = this.T, fig = this.fig, P = this.P;
      this.dist = Math.hypot(this.pos.x - P.pos.x, this.pos.z - P.pos.z);
      if (!this.alive) {
        this.deadT += dt;
        if (this.deadT > 6) fig.root.position.y -= dt * 0.5;
        fig.update(dt, { speed: 0, grounded: true, vy: 0, yaw: this.yaw });
        return this.deadT < 9;
      }
      // Rückstoß
      if (this.kb.lengthSq() > 0.01) { this.tryMove(this.kb.x * dt, this.kb.z * dt); this.kb.multiplyScalar(Math.exp(-dt * 7)); }
      this.think -= dt;
      if (this.think <= 0) { this.think = 0.22 + R() * 0.1; this.decide(); }
      let speed = 0, yawT = this.yaw, turnFast = false;
      if (this.stun > 0) {
        this.stun -= dt;
        if (this.stun <= 0 && (fig.action === 'stun')) fig.setAction('idle');
      } else if (this.blocking) {
        this.blockHold -= dt; this.blockT += dt;
        if (this.target) { yawT = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z); turnFast = true; speed = this.strafe(dt, 0.5); }
        if (this.blockHold <= 0) { this.blocking = false; fig.setAction('idle'); this.cd = Math.min(this.cd, 0.25); }
      } else if (this.state === 'fight' && this.target) {
        const r = T.ranged ? this.ranged(dt) : T.circle ? this.circle(dt) : this.melee(dt);
        speed = r.speed; yawT = r.yaw; turnFast = r.fast;
      } else if (this.state === 'flee' && this.target) {
        this.fleeT -= dt;
        const t = this.target, ax = this.pos.x - t.pos.x, az = this.pos.z - t.pos.z, al = Math.hypot(ax, az) || 1;
        speed = this.step(this.pos.x + ax / al * 6, this.pos.z + az / al * 6, T.speed[1] * 0.9, dt);
        yawT = this.moveYaw;
        if (this.fleeT <= 0) this.state = 'fight';
      } else {
        const r = this.idle(dt);
        speed = r.speed; yawT = r.yaw;
      }
      this.yaw = turn(this.yaw, yawT, dt * (turnFast ? 10 : 6));
      this.vel.set(Math.sin(this.yaw) * speed, 0, Math.cos(this.yaw) * speed);
      // Höhe
      const gy = S.grid.at(this.pos.x, this.pos.z);
      if (gy > 0) this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-dt * 12));
      fig.root.position.set(this.pos.x, S.W.visualY(this.pos.x, this.pos.y, this.pos.z), this.pos.z);
      fig.root.visible = this.dist < S.viewDist;
      if (fig.root.visible) fig.update(dt, { speed, grounded: true, vy: 0, yaw: this.yaw, stance: !!this.target, turnFast, lookAround: !this.target });
      return true;
    }
    strafe(dt, k = 1) {
      const t = this.target;
      this.sideT -= dt; if (this.sideT <= 0) { this.sideT = rr(1.2, 3); this.side = -this.side; }
      const ax = this.pos.x - t.pos.x, az = this.pos.z - t.pos.z, al = Math.hypot(ax, az) || 1;
      const tx = this.pos.x + (-az / al) * this.side * 2, tz = this.pos.z + (ax / al) * this.side * 2;
      const s = this.step(tx, tz, this.T.speed[0] * k, dt);
      if (!s) this.side = -this.side;
      return s;
    }
    idle(dt) {
      const T = this.T, gr = this.group, fig = this.fig;
      let speed = 0, yaw = this.yaw;
      if (this.state === 'return') {
        const h = this.post || (gr && gr.home ? gr.home : this.home);
        speed = this.step(h.x + (this.slot && !this.post ? this.slot[0] : 0), h.z + (this.slot && !this.post ? this.slot[1] : 0), T.speed[0] * 1.3, dt);
        yaw = this.moveYaw;
        if (this.hp < this.max) this.hp = Math.min(this.max, this.hp + dt * this.max * 0.05);
        if (!speed && Math.hypot(this.pos.x - h.x, this.pos.z - h.z) < (this.post ? 1.2 : 4)) { this.state = 'idle'; this.hp = this.max; }
        return { speed, yaw };
      }
      // Wachen: fester Posten (stehen, sitzen) oder Rundgang
      if (this.patrol) {
        const p = this.patrol[this.pi = (this.pi || 0) % this.patrol.length];
        if (this.pwait > 0) { this.pwait -= dt; return { speed: 0, yaw: this.yaw }; }
        speed = this.step(p.x, p.z, T.speed[0] * 0.85, dt, 0.4);
        if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1 || !speed) { this.pi++; this.pwait = rr(2, 6); speed = 0; }
        return { speed, yaw: speed ? this.moveYaw : this.yaw };
      }
      if (this.post) {
        const p = this.post, d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
        if (d > 0.7) { speed = this.step(p.x, p.z, T.speed[0], dt, 0.3); if (fig.action === 'sit') fig.setAction('idle'); return { speed, yaw: speed ? this.moveYaw : this.yaw }; }
        if (p.sit && fig.action !== 'sit') fig.setAction('sit');
        return { speed: 0, yaw: p.yaw != null ? p.yaw : this.yaw };
      }
      // Trupp: Anführer läuft die Strecke ab, die anderen in Formation dahinter
      if (gr && (gr.route || gr.march)) {
        const lead = gr.members.find(m => m.alive);
        if (lead === this) {
          const goal = gr.march || gr.route[gr.ri % gr.route.length];
          speed = this.step(goal.x, goal.z, gr.march ? T.speed[1] * 0.55 : T.speed[0] * 1.05, dt);
          yaw = this.moveYaw || yaw;
          if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 3 || (!speed && (this.waitR = (this.waitR || 0) + dt) > 3)) {
            this.waitR = 0;
            if (gr.march) { gr.home = { x: goal.x, z: goal.z }; gr.march = null; gr.wander = 14; }
            else gr.ri++;
          }
          gr.home = gr.march || gr.route ? { x: this.pos.x, z: this.pos.z } : gr.home;
        } else if (lead) {
          const s = this.slot || [0, -2], c = Math.cos(lead.yaw), sn = Math.sin(lead.yaw);
          const tx = lead.pos.x + s[0] * c + s[1] * sn, tz = lead.pos.z - s[0] * sn + s[1] * c;
          const d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
          speed = d > 0.4 ? this.step(tx, tz, d > 4 ? T.speed[1] * 0.7 : T.speed[0] * 1.1, dt) : 0;
          yaw = speed ? this.moveYaw : lead.yaw;
        }
        return { speed, yaw };
      }
      // Lager und Reviere: herumgehen, am Feuer sitzen
      if (!this.goal) {
        this.wait -= dt;
        if (this.wait <= 0) {
          const h = gr ? (gr.home || gr) : this.home, r = (gr && gr.wander) || 8, a = R() * TAU, d = R() * r;
          this.goal = { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d };
          this.goalT = 0;
        } else if (T.role === 'bandit' && gr && gr.fire && this.wait > 3 && fig.action !== 'sit' && R() < 0.01) fig.setAction('sit');
      } else {
        this.goalT += dt;
        if (fig.action === 'sit') fig.setAction('idle');
        speed = this.step(this.goal.x, this.goal.z, T.speed[0], dt, 0.3);
        yaw = this.moveYaw;
        if (!speed || this.goalT > 12) { this.goal = null; this.wait = rr(2, 8); speed = 0; }
      }
      return { speed, yaw };
    }

    // ---------- Nahkampf ----------
    melee(dt) {
      const T = this.T, t = this.target, S = this.sys, fig = this.fig;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, dc = Math.hypot(dx, dz), d = dc - t.radius - this.radius * 0.5;
      const face = Math.atan2(dx, dz);
      const reach = this.W.reach * (this.reachMul || 1);
      if (this.atk) return this.runAttack(dt, face, d);
      this.cd -= dt;
      // Fähigkeiten der Bosse
      if (T.abil && this.cd <= 0 && this.special(d, face)) return { speed: 0, yaw: face, fast: true };
      // Felsbrocken werfen (Trolle)
      if (T.throw && this.cd <= 0 && !(this.throwCd > 0) && d > 8 && d < 30 && R() < dt * 1.5 && this.los(t)) { this.startThrow(); return { speed: 0, yaw: face, fast: true }; }
      const busy = t.isPlayer && !T.boss && this.tokens(t) >= 2;
      if (this.cd <= 0 && d < reach * 0.95 && !busy) { this.startAttack(); return { speed: 0, yaw: face, fast: true }; }
      let speed;
      const want = busy ? reach + 1.8 : reach * 0.7;
      if (d > want + 0.4 || (this.cd <= 0.25 && !busy && d > reach * 0.8)) speed = this.step(t.pos.x, t.pos.z, d > 6 ? T.speed[1] : T.speed[1] * 0.75, dt, t.radius + this.radius * 0.5 + reach * 0.55);
      else if (d < Math.min(1, want * 0.6)) { speed = this.step(this.pos.x - dx / dc, this.pos.z - dz / dc, T.speed[0], dt); }
      else speed = this.strafe(dt, busy ? 0.9 : 0.6);
      return { speed, yaw: d < 7 ? face : (this.moveYaw != null ? this.moveYaw : face), fast: d < 5 };
    }
    startAttack(o = {}) {
      const T = this.T, fig = this.fig;
      const human = fig.kind === 'human';
      let heavy = !!o.heavy, anim = o.anim, mult = o.mult || 1;
      if (!anim) {
        if (!human) anim = 'bite';
        else if (T.slam) { anim = 'slam'; heavy = true; }
        else if (R() < (T.heavyP || 0.1)) { anim = 'heavy'; heavy = true; mult = 1.7; }
        else anim = this.W.thrust ? 'atk3' : R() < 0.5 ? 'atk1' : 'atk2';
      }
      const enr = this.enraged ? 0.75 : 1;
      const wind = (o.wind || T.wind || 0.4) * (heavy && !T.slam ? 1.5 : 1) * enr;
      this.atk = { t: 0, phase: 'wind', wind, heavy, mult, anim, hit: 0, dur: (o.dur || this.W.time * (heavy ? 1.45 : 1)) * enr, W: o.W || this.W, combo: o.combo != null ? o.combo : (T.combo || 0), spin: o.spin, hits: o.hits || [heavy ? 0.55 : 0.45], track: o.track != null ? o.track : 1 };
      if (human) fig.play('windup', 0); else fig.play('growl', wind);
      if (heavy || o.warn) { this.sys.C.num(new THREE.Vector3(this.pos.x, this.pos.y + this.height + 0.5, this.pos.z), '!', 'warn'); this.sys.g.sound.play('warn', null, this.pos); }
    }
    runAttack(dt, face, d) {
      const a = this.atk, fig = this.fig, C = this.sys.C, T = this.T;
      a.t += dt;
      let speed = 0, yaw = this.yaw;
      if (a.phase === 'wind') {
        yaw = turn(this.yaw, face, dt * 5 * a.track);
        if (a.t >= a.wind) {
          a.phase = 'swing'; a.t = 0; a.hit = 0;
          fig.play(a.anim, a.dur);
          this.sys.g.sound.play(a.heavy ? 'swingHeavy' : this.fig.kind === 'human' ? 'swing' : 'growl', null, this.pos);
        }
      } else if (a.phase === 'swing') {
        if (a.spin) { this.yaw += dt * 13; yaw = this.yaw; }
        // vorwärts in den Schlag
        if (a.t > a.dur * 0.25 && a.t < a.dur * 0.5 && d > 0.3) { const k = (this.fig.kind === 'human' ? 2.2 : 5) * dt; this.tryMove(Math.sin(this.yaw) * k, Math.cos(this.yaw) * k); }
        while (a.hit < a.hits.length && a.t >= a.dur * a.hits[a.hit]) {
          a.hit++;
          C.melee(this, a.W, a.mult, a.heavy, this.yaw);
          if (T.slam && a.anim === 'slam') this.slamFx();
        }
        if (a.t >= a.dur) {
          if (a.combo > 0 && d < a.W.reach * (this.reachMul || 1) * 1.2) { a.combo--; a.t = 0; a.hit = 0; a.anim = a.anim === 'atk1' ? 'atk2' : 'atk1'; a.heavy = false; a.mult = 1; a.hits = [0.45]; fig.play(a.anim, this.W.time); a.dur = this.W.time; this.sys.g.sound.play('swing', null, this.pos); }
          else { a.phase = 'rec'; a.t = 0; }
        }
      } else if (a.phase === 'rec') {
        if (a.t > (a.heavy ? 0.55 : 0.3)) {
          this.atk = null;
          const c = T.cool || [1, 2];
          this.cd = rr(c[0], c[1]) * (this.enraged ? 0.65 : 1);
          if (T.hitRun) { this.state = 'flee'; this.fleeT = rr(0.6, 1.2); }
        }
      }
      return { speed, yaw, fast: true };
    }
    slamFx() {
      const S = this.sys, x = this.pos.x + Math.sin(this.yaw) * 2.6 * (this.T.size || 1), z = this.pos.z + Math.cos(this.yaw) * 2.6 * (this.T.size || 1);
      S.g.spawnBits(x, this.pos.y + 0.3, z, '#8e7a62', 14);
      S.g.sound.play('slam', null, this.pos);
      if (this.dist < 16) S.C.shake = Math.max(S.C.shake, 0.45);
    }
    // Felsbrocken
    startThrow() {
      this.atk = null;
      this.shot = { t: 0, draw: 0.9, throw: true };
      this.fig.play('windup', 0);
      this.sys.C.num(new THREE.Vector3(this.pos.x, this.pos.y + this.height + 0.5, this.pos.z), '!', 'warn');
    }
    special(d, face) {
      const T = this.T, S = this.sys;
      const ab = T.abil;
      // Hälfte der Kraft: Hauptmann ruft Verstärkung, Trollkönig wird wütend
      if (this.hp < this.max * 0.5 && !this.phase2) {
        this.phase2 = true;
        if (ab.includes('horn')) {
          S.g.sound.play('horn', null, this.pos);
          S.g.ui.toast(`📯 ${this.name} ruft Verstärkung!`, 'warn');
          for (let i = 0; i < 2; i++) S.spawnExtra(T.summon || 'bandit', this.pos.x + rr(-6, 6), this.pos.z + rr(-6, 6), this.group, this.lvl, this.target);
        }
        if (ab.includes('enrage')) { this.enraged = true; S.g.sound.play('roar', null, this.pos); S.C.num(new THREE.Vector3(this.pos.x, this.pos.y + this.height + 0.6, this.pos.z), 'Rasend!', 'crit'); }
        this.cd = 0.8;
        return true;
      }
      if (ab.includes('spin') && d < 3.2 && R() < 0.35) {
        this.startAttack({ anim: 'heavy', heavy: true, mult: 1.1, wind: 0.6, dur: 0.85, spin: true, hits: [0.35, 0.7], W: Object.assign({}, this.W, { arc: TAU, reach: 3.3 }), warn: true, combo: 0 });
        return true;
      }
      if (ab.includes('charge') && d > 6 && d < 18 && R() < 0.5) {
        this.startAttack({ anim: 'atk3', heavy: true, mult: 1.4, wind: 0.7, dur: 1.1, hits: [0.5], W: Object.assign({}, this.W, { reach: 3.2, arc: 1.2 }), warn: true, combo: 0, track: 0.6 });
        this.atk.charge = true;
        return true;
      }
      if (ab.includes('stomp') && d < 4.5 && R() < 0.4) {
        this.startAttack({ anim: 'slam', heavy: true, mult: 0.9, wind: 0.55, dur: 0.8, hits: [0.5], W: Object.assign({}, this.W, { arc: TAU, reach: 4.2 }), warn: true, combo: 0 });
        return true;
      }
      return false;
    }

    // ---------- Fernkampf ----------
    ranged(dt) {
      const T = this.T, t = this.target, fig = this.fig;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const face = Math.atan2(dx, dz);
      let speed = 0;
      if (this.shot) {
        const s = this.shot; s.t += dt;
        fig.draw = Math.min(1, s.t / s.draw);
        if (s.t >= s.draw) { this.shoot(); this.shot = null; }
        return { speed: 0, yaw: face, fast: true };
      }
      if (this.reloadT > 0) {
        this.reloadT -= dt;
        if (fig.action === 'idle' && this.reloadT > 0.3) fig.play('reload', this.reloadT);
        if (this.reloadT <= 0) fig.setAction('idle');
        if (d < T.keep[0]) speed = this.step(this.pos.x - dx / d * 3, this.pos.z - dz / d * 3, T.speed[0], dt);
        return { speed, yaw: speed ? this.moveYaw : face };
      }
      this.cd -= dt;
      this.losCheck = (this.losCheck || 0) - dt;
      if (this.losCheck <= 0) { this.losT = this.los(t); this.losCheck = 0.4; }
      // ohne freie Schusslinie näher heran, sonst Abstand halten
      if (!this.losT) speed = this.step(t.pos.x, t.pos.z, T.speed[1] * 0.85, dt, 2.5);
      else if (d < T.keep[0] * 0.7) speed = this.step(this.pos.x - dx / d * 4, this.pos.z - dz / d * 4, T.speed[1] * 0.8, dt);
      else if (d > T.keep[1]) speed = this.step(t.pos.x, t.pos.z, T.speed[1] * 0.85, dt, T.keep[0]);
      else speed = this.strafe(dt, 0.6);
      if (this.cd <= 0 && d < T.keep[1] + 6 && this.losT) {
        this.shot = { t: 0, draw: T.draw * rr(0.9, 1.25) };
        fig.play('aim', 0); fig.draw = 0;
        if (this.dist < 20) this.sys.g.sound.play('draw', null, this.pos);
        return { speed: 0, yaw: face, fast: true };
      }
      return { speed, yaw: d < 26 ? face : this.moveYaw, fast: false };
    }
    shoot() {
      const T = this.T, t = this.target, C = this.sys.C, fig = this.fig;
      const hand = T.size || 1;
      const from = new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.6, this.pos.y + this.height * 0.8, this.pos.z + Math.cos(this.yaw) * 0.6);
      const aim = new THREE.Vector3(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);
      const thrown = this.T.throw && !T.ranged;
      const speed = thrown ? 22 : T.shot[0], grav = thrown ? 14 : T.ranged === 'bolt' ? 5 : 11;
      const ft = aim.distanceTo(from) / speed;
      if (t.vel) aim.addScaledVector(t.vel, ft * (thrown ? 0.5 : 0.75));
      const sp = (T.spread || 0.03) * aim.distanceTo(from) / (1 + this.lvl * 0.3);
      aim.x += (R() - 0.5) * sp * 2; aim.y += (R() - 0.5) * sp; aim.z += (R() - 0.5) * sp * 2;
      aim.y += 0.5 * grav * ft * ft;
      if (thrown) {
        C.fire('boulder', from.add(new THREE.Vector3(0, this.height * 0.3, 0)), aim, speed, grav, this, Math.round(26 * this.dmgMul), { radius: 2.6 * hand });
        fig.play('heavy', 0.5); this.sys.g.sound.play('swingHeavy', null, this.pos);
        this.cd = rr(1, 2); this.throwCd = 5;
        return;
      }
      C.fire(T.ranged, from, aim, speed, grav, this, Math.round(T.shot[1] * this.dmgMul), T.ranged === 'bolt' ? { pierce: 0.4, knock: 3 } : {});
      this.sys.g.sound.play(T.ranged === 'bolt' ? 'xbow' : 'bow', null, this.pos);
      fig.play('shoot', 0.3);
      if (T.reload) this.reloadT = T.reload;
      this.cd = rr(T.cool[0], T.cool[1]);
    }

    // ---------- Wölfe: umkreisen, zuschnappen, zurückweichen ----------
    circle(dt) {
      const T = this.T, t = this.target;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, dc = Math.hypot(dx, dz), d = dc - t.radius - this.radius;
      const face = Math.atan2(dx, dz);
      if (this.atk) return this.runAttack(dt, face, d);
      this.cd -= dt;
      const reach = this.W.reach * (T.size || 1);
      if (this.cd <= 0 && (T.boss || this.tokens(t) < 2)) {
        if (d < reach * 0.9) { this.startAttack(); return { speed: 0, yaw: face, fast: true }; }
        return { speed: this.step(t.pos.x, t.pos.z, T.speed[1] * 1.1, dt, reach * 0.5 + t.radius), yaw: face, fast: true };
      }
      // Kreis um das Ziel
      const ang = Math.atan2(this.pos.x - t.pos.x, this.pos.z - t.pos.z) + this.side * 0.55;
      const r = 4.5 + (T.boss ? 1 : 0);
      this.sideT -= dt; if (this.sideT <= 0) { this.sideT = rr(2, 4); this.side = -this.side; }
      const speed = this.step(t.pos.x + Math.sin(ang) * r, t.pos.z + Math.cos(ang) * r, T.speed[1] * 0.55, dt);
      return { speed, yaw: d < 8 ? face : this.moveYaw, fast: false };
    }
    remove() {
      const S = this.sys;
      S.scene.remove(this.fig.root); this.fig.dispose();
      const i = S.C.fighters.indexOf(this); if (i >= 0) S.C.fighters.splice(i, 1);
      this.removed = true;
    }
  }
  // Würfe der Trolle laufen über den Schuss-Takt
  const baseRanged = Enemy.prototype.melee;
  Enemy.prototype.melee = function (dt) {
    if (this.shot && this.shot.throw) {
      const t = this.target, face = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
      this.shot.t += dt;
      if (this.shot.t >= this.shot.draw) { this.shoot(); this.shot = null; }
      return { speed: 0, yaw: face, fast: true };
    }
    this.throwCd = Math.max(0, (this.throwCd || 0) - dt);
    // Ansturm des Hauptmanns: schnell geradeaus
    if (this.atk && this.atk.charge && this.atk.phase === 'swing') {
      const k = 9.5 * dt; this.tryMove(Math.sin(this.yaw) * k, Math.cos(this.yaw) * k);
    }
    return baseRanged.call(this, dt);
  };

  // ====================================================================
  // Drache: fliegt Kreise, speit Feuer im Tiefflug, landet zum Beißen und Schwanzschlagen, greift das Dorf an
  function buildDragon() {
    const M = c => new THREE.MeshLambertMaterial({ color: c });
    const mats = { main: M('#a3342a'), dark: M('#6e1f1a'), belly: M('#e0b066'), wing: M('#7a2a22'), horn: M('#efe6d2'), eye: new THREE.MeshBasicMaterial({ color: '#ffd23a' }) };
    mats.wing.side = THREE.DoubleSide;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const box = (parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mats[mat]); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; parent.add(m); return m;
    };
    const grp = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = new THREE.Group();
    const body = grp(root, 0, 2.1, 0);
    box(body, 2.6, 2.2, 4.8, 'main', 0, 0, 0);
    box(body, 2.0, 0.35, 4.2, 'belly', 0, -1.05, 0.1);
    for (let i = 0; i < 5; i++) box(body, 0.32, 0.7, 0.5, 'horn', 0, 1.25, 1.8 - i * 0.95, 0.35);
    // Hals und Kopf
    const n1 = grp(body, 0, 0.5, 2.2), n2 = grp(n1, 0, 0, 1.9), head = grp(n2, 0, 0, 1.8);
    box(n1, 1.35, 1.3, 2.3, 'main', 0, 0, 0.9); box(n1, 0.28, 0.5, 0.4, 'horn', 0, 0.8, 0.9, 0.3);
    box(n2, 1.15, 1.1, 2.1, 'main', 0, 0, 0.9); box(n2, 0.26, 0.45, 0.4, 'horn', 0, 0.7, 0.9, 0.3);
    box(head, 1.5, 1.15, 1.8, 'main', 0, 0.1, 0.7);
    box(head, 1.05, 0.6, 1.4, 'main', 0, 0.05, 2.1);
    box(head, 0.25, 0.25, 1.4, 'horn', 0.5, 0.75, -0.4, 0.55); box(head, 0.25, 0.25, 1.4, 'horn', -0.5, 0.75, -0.4, 0.55);
    const eyes = [box(head, 0.12, 0.2, 0.3, 'eye', 0.77, 0.35, 1.2), box(head, 0.12, 0.2, 0.3, 'eye', -0.77, 0.35, 1.2)];
    const jaw = grp(head, 0, -0.35, 0.5);
    box(jaw, 1.0, 0.3, 2.1, 'belly', 0, -0.05, 1.05);
    for (const s of [-1, 1]) box(jaw, 0.1, 0.22, 0.1, 'horn', s * 0.38, 0.2, 1.9);
    // Schwanz
    const tail = []; let tp = body;
    for (let i = 0; i < 6; i++) {
      const g = grp(tp, 0, i ? 0 : 0.1, i ? -1.55 : -2.3);
      const s = 1 - i * 0.14;
      box(g, 1.4 * s, 1.2 * s, 1.7, 'main', 0, 0, -0.8);
      box(g, 0.24, 0.5 * s, 0.4, 'horn', 0, 0.75 * s, -0.8, -0.3);
      tail.push(g); tp = g;
    }
    box(tp, 1.2, 0.15, 1.0, 'dark', 0, 0, -1.9);
    // Beine
    const legs = [];
    for (const [x, z] of [[1.05, 1.5], [-1.05, 1.5], [1.1, -1.4], [-1.1, -1.4]]) {
      const g = grp(body, x, -0.7, z);
      box(g, 0.7, 1.7, 0.85, 'main', 0, -0.75, 0);
      box(g, 0.8, 0.3, 1.1, 'dark', 0, -1.55, 0.2);
      legs.push(g);
    }
    // Flügel (Arm mit Haut, außen ein zweites Glied)
    const wings = [];
    for (const s of [1, -1]) {
      const w = grp(body, s * 1.2, 0.85, 0.9);
      box(w, 4.2, 0.32, 0.36, 'dark', s * 2.1, 0, 0);
      box(w, 4.2, 0.08, 3.4, 'wing', s * 2.1, -0.06, -1.6);
      const o = grp(w, s * 4.2, 0, 0);
      box(o, 3.8, 0.26, 0.3, 'dark', s * 1.9, 0, 0);
      box(o, 3.8, 0.08, 2.6, 'wing', s * 1.9, -0.06, -1.25);
      box(o, 1.6, 0.08, 1.4, 'wing', s * 3.2, -0.06, -2.9);
      box(o, 0.2, 0.2, 0.6, 'horn', s * 3.9, 0, 0.2);
      wings.push({ w, o, s });
    }
    root.scale.setScalar(1.25);
    return { root, body, n1, n2, head, jaw, tail, legs, wings, eyes, mats };
  }

  class Dragon extends OW.Fighter {
    constructor(sys, lair) {
      const names = ['Glutschwinge', 'Aschenzahn', 'Flammrachen', 'Schattenglut', 'Feuerdorn'];
      const nm = names[Math.floor(Math.abs(lair.x * 7 + lair.z * 13)) % names.length];
      const L = (sys.g.gen && sys.g.gen.lvl) || 1, dhp = Math.round(1500 * (1 + 0.15 * (L - 1)));
      super({ team: 'dragon', hp: dhp, max: dhp, def: 0.2, poise: 9999, radius: 2.8, height: 3.6, name: nm + ', der Drache', boss: true, mass: 30, blood: '#7a1a12', deathSound: 'roar', big: 3.2 });
      this.sys = sys; this.lair = { x: lair.x, z: lair.z, y: lair.y };
      this.vel = new THREE.Vector3();
      this.pos = new THREE.Vector3(lair.x, lair.y, lair.z);
      this.m = buildDragon();
      sys.scene.add(this.m.root);
      this.yaw = R() * TAU; this.state = 'sleep'; this.t = 0; this.st = 0; this.target = null; this.air = 0;
      this.flap = 0; this.bank = 0; this.breath = 0; this.cd = 2; this.strafes = 0; this.fireT = 0;
      this.onHurt = src => { if (src && src.alive && src.team !== this.team) { this.target = src; this.aggro = true; if (this.state === 'sleep') this.wake(); } };
      this.onStagger = () => {};
      this.onDeath = src => sys.died(this, src);
      this.dist = 999;
    }
    get g() { return this.sys.g; }
    ground(x, z) { return this.sys.W.heightAt(x, z) + 1; }
    wake() {
      if (this.state !== 'sleep') return;
      this.state = 'wake'; this.st = 0; this.aggro = true;
      this.g.sound.play('roar', null, this.pos);
      if (this.dist < 80) this.g.ui.toast(`🐉 <b>${this.name}</b> ist erwacht!`, 'warn');
    }
    raid() {
      const v = this.g.gen.village;
      this.state = 'takeoff'; this.st = 0; this.raidT = 40; this.center = { x: v.x, z: v.z }; this.raiding = true; this.aggro = true;
      this.g.sound.play('roar', null, this.pos);
      this.g.ui.toast(`🐉 <b>${this.name}</b> greift ${(this.g.gen.names && this.g.gen.names.village) || 'das Dorf'} an!`, 'warn');
      this.g.sound.play('horn');
    }
    // Flug zu einem Punkt mit Kurven und Neigung
    fly(dt, tx, ty, tz, speed) {
      const p = this.pos, v = this.vel;
      const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
      const want = Math.atan2(dx, dz);
      const prev = this.yaw;
      this.yaw = turn(this.yaw, want, dt * 1.6);
      this.bank += (Math.max(-0.6, Math.min(0.6, angDiff(prev, this.yaw) / Math.max(dt, 1e-3) * 0.35)) - this.bank) * (1 - Math.exp(-dt * 3));
      const sp = Math.min(speed, d * 1.5 + 2);
      v.x += (Math.sin(this.yaw) * sp - v.x) * (1 - Math.exp(-dt * 2.5));
      v.z += (Math.cos(this.yaw) * sp - v.z) * (1 - Math.exp(-dt * 2.5));
      v.y += (Math.max(-8, Math.min(8, dy * 1.4)) - v.y) * (1 - Math.exp(-dt * 3));
      p.addScaledVector(v, dt);
      const gmin = this.ground(p.x, p.z) + 2;
      if (p.y < gmin) { p.y = gmin; v.y = Math.max(0, v.y); }
      return d;
    }
    update(dt) {
      const S = this.sys, P = S.g.player, C = S.C, m = this.m;
      this.t += dt; this.st += dt;
      this.dist = Math.hypot(this.pos.x - P.pos.x, this.pos.z - P.pos.z);
      let breathing = false, onGround = true, flapK = 0, neckX = -0.35, jaw = 0, tailK = 0.15;
      if (!this.alive) {
        // Absturz und liegen bleiben
        this.vel.y -= 20 * dt; this.pos.addScaledVector(this.vel, dt); this.vel.x *= 0.98; this.vel.z *= 0.98;
        const gy = this.ground(this.pos.x, this.pos.z);
        if (this.pos.y < gy) { this.pos.y = gy; this.vel.set(0, 0, 0); }
        this.dieK = Math.min(1, (this.dieK || 0) + dt * 0.8);
        m.root.position.copy(this.pos); m.root.rotation.set(0, this.yaw, this.dieK * 1.45);
        m.n1.rotation.x = 0.4 * this.dieK; m.jaw.rotation.x = 0.4;
        m.eyes.forEach(e => e.visible = false);
        this.deadT = (this.deadT || 0) + dt;
        if (this.deadT > 40) m.root.position.y -= (this.deadT - 40) * 0.3;
        return this.deadT < 50;
      }
      const t = this.target && this.target.alive ? this.target : null;
      if (!t && this.target) { this.target = null; }
      if (t && Math.hypot(t.pos.x - this.lair.x, t.pos.z - this.lair.z) > 110 && !this.raiding) { this.target = null; this.state = this.air ? 'return' : 'takeoff'; this.st = 0; this.ret = true; }
      switch (this.state) {
        case 'sleep': {
          neckX = 0.5; tailK = 0.05; jaw = 0;
          if (!this.zzT || (this.zzT -= dt) <= 0) { this.zzT = 3; if (this.dist < 40) C.num(new THREE.Vector3(this.pos.x, this.pos.y + 4.5, this.pos.z), 'Zzz', 'miss'); }
          if (this.dist < 26 && !P.frozen) { this.target = C.pf; this.wake(); }
          if (this.hp < this.max) this.hp = Math.min(this.max, this.hp + dt * 10);
          break;
        }
        case 'wake': {
          neckX = -0.6; jaw = Math.min(0.6, this.st * 1.5) * (this.st < 1.6 ? 1 : 0);
          if (t) this.yaw = turn(this.yaw, Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z), dt * 2);
          if (this.st > 1.8) { this.state = 'ground'; this.st = 0; this.cd = 0.8; }
          break;
        }
        case 'takeoff': {
          onGround = false; flapK = 1.4;
          this.vel.y = 7; this.pos.y += this.vel.y * dt;
          if (this.st > 1.6) { this.state = this.ret ? 'return' : 'air'; this.st = 0; this.air = 1; this.circleA = Math.atan2(this.pos.x - (t ? t.pos.x : this.center ? this.center.x : this.lair.x), this.pos.z - (t ? t.pos.z : this.center ? this.center.z : this.lair.z)); }
          break;
        }
        case 'air': {
          onGround = false; flapK = 1;
          const c = t ? t.pos : this.center || this.lair;
          this.circleA += dt * 0.45;
          const r = 20, tx = c.x + Math.sin(this.circleA) * r, tz = c.z + Math.cos(this.circleA) * r;
          this.fly(dt, tx, this.ground(tx, tz) + 15, tz, 13);
          neckX = -0.1;
          if (this.st > 5.5) {
            this.st = 0;
            if (t && this.strafes >= 2) { this.state = 'land'; this.strafes = 0; }
            else if (t || this.raiding) {
              // Tiefflug mit Feuer
              const tp = t ? t.pos : { x: c.x + rr(-10, 10), z: c.z + rr(-10, 10) };
              const ax = tp.x - this.pos.x, az = tp.z - this.pos.z, al = Math.hypot(ax, az) || 1;
              this.pass = { tx: tp.x, tz: tp.z, ex: tp.x + ax / al * 22, ez: tp.z + az / al * 22, dx: ax / al, dz: az / al };
              this.state = 'strafe'; this.strafes++;
              this.g.sound.play('roar', null, this.pos);
            }
          }
          if (this.raiding) { this.raidT -= dt; if (this.raidT <= 0 && !t) { this.raiding = false; this.state = 'return'; this.st = 0; } }
          break;
        }
        case 'strafe': {
          onGround = false; flapK = 0.7;
          const ps = this.pass;
          const tgt = t ? { x: t.pos.x, z: t.pos.z } : { x: ps.tx, z: ps.tz };
          const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, d = Math.hypot(dx, dz);
          const goal = d > 3 && (dx * ps.dx + dz * ps.dz) > 0 ? tgt : { x: ps.ex, z: ps.ez };
          const left = this.fly(dt, goal.x, this.ground(goal.x, goal.z) + 7.5, goal.z, 15);
          // Feuer, solange das Ziel vor dem Drachen liegt
          const ahead = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw));
          if (ahead > -2 && d < 22) {
            breathing = true; jaw = 0.65; neckX = 0.55;
            const hp = this.headPos(), gy = this.ground(tgt.x, tgt.z);
            const dir = new THREE.Vector3(tgt.x - hp.x + Math.sin(this.yaw) * 3, gy + 0.5 - hp.y, tgt.z - hp.z + Math.cos(this.yaw) * 3).normalize();
            this.breathe(dt, hp, dir, 17);
          }
          if (goal === tgt ? false : left < 4 || this.st > 6) { this.state = 'air'; this.st = 0; }
          break;
        }
        case 'land': {
          onGround = false; flapK = 1.2;
          if (!t) { this.state = 'air'; break; }
          if (!this.spot) { const a = Math.atan2(this.pos.x - t.pos.x, this.pos.z - t.pos.z); this.spot = { x: t.pos.x + Math.sin(a) * 10, z: t.pos.z + Math.cos(a) * 10 }; }
          const gy = this.ground(this.spot.x, this.spot.z);
          const d = this.fly(dt, this.spot.x, gy - 1, this.spot.z, 9);
          if (d < 2.5 && this.pos.y - this.ground(this.pos.x, this.pos.z) < 2.2) { this.state = 'ground'; this.st = 0; this.spot = null; this.air = 0; this.cd = 0.9; this.landHp = this.hp; this.g.sound.play('slam', null, this.pos); if (this.dist < 25) C.shake = Math.max(C.shake, 0.5); }
          if (this.st > 8) { this.spot = null; this.st = 0; }
          break;
        }
        case 'ground': {
          if (!t) { if (this.st > 2) { this.state = 'takeoff'; this.st = 0; this.ret = true; } break; }
          this.walkGround(dt, t);
          const r = this.groundAttack(dt, t);
          breathing = r.breathing; jaw = r.jaw; neckX = r.neck;
          if (!this.act && (this.st > 14 || this.hp < this.landHp - this.max * 0.12)) { this.state = 'takeoff'; this.st = 0; this.ret = false; this.g.sound.play('flap', null, this.pos); }
          break;
        }
        case 'return': {
          onGround = false; flapK = 1;
          const L = this.lair;
          const d = this.fly(dt, L.x, (d0 => d0 > 12 ? this.ground(L.x, L.z) + 12 : L.y)(Math.hypot(L.x - this.pos.x, L.z - this.pos.z)), L.z, 13);
          if (d < 2 && Math.abs(this.pos.y - L.y) < 1.5) { this.state = 'sleep'; this.st = 0; this.ret = false; this.aggro = false; this.air = 0; this.vel.set(0, 0, 0); this.pos.y = L.y; }
          if (t && !this.ret) { this.state = 'air'; this.st = 0; }
          break;
        }
      }
      if (onGround && this.state !== 'sleep') { const gy = this.ground(this.pos.x, this.pos.z); this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-dt * 10)); this.vel.y = 0; this.bank *= 0.9; }
      this.fireT = breathing ? this.fireT + dt : 0;
      // Animation
      const flapW = flapK > 0 ? Math.sin(this.t * (5 + flapK * 2)) : 0;
      if (flapK > 0 && flapW > 0.95 && !this.flapped) { this.flapped = true; if (this.dist < 50) this.g.sound.play('flap', null, this.pos); }
      if (flapW < 0) this.flapped = false;
      const k = 1 - Math.exp(-dt * 6);
      for (const w of m.wings) {
        // im Flug schlagen, am Boden über dem Rücken zusammengelegt
        const fly = flapK > 0;
        const z = fly ? (flapW * 0.75 + 0.1) * w.s : 0.32 * w.s, oz = fly ? flapW * 0.45 * w.s : 0, y = fly ? 0 : 1.2 * w.s, oy = fly ? 0 : 2.6 * w.s;
        w.w.rotation.z += (z - w.w.rotation.z) * k; w.o.rotation.z += (oz - w.o.rotation.z) * k; w.w.rotation.y += (y - w.w.rotation.y) * k; w.o.rotation.y += (oy - w.o.rotation.y) * k;
      }
      const sleeping = this.state === 'sleep';
      m.n1.rotation.x += ((sleeping ? 0.55 : neckX * 0.6) - m.n1.rotation.x) * k;
      m.n2.rotation.x += ((sleeping ? 0.4 : neckX * 0.5) - m.n2.rotation.x) * k;
      m.n1.rotation.y += ((sleeping ? 0.8 : 0) - m.n1.rotation.y) * k;
      m.jaw.rotation.x += (jaw - m.jaw.rotation.x) * (1 - Math.exp(-dt * 12));
      m.eyes.forEach(e => e.visible = !sleeping);
      m.tail.forEach((g, i) => { g.rotation.y = sleeping ? 0.45 : Math.sin(this.t * 1.6 - i * 0.6) * tailK; g.rotation.x = onGround ? -0.04 : 0.06; });
      m.legs.forEach((g, i) => { g.rotation.x += ((onGround ? (this.walkS ? Math.sin(this.t * 6 + (i % 3 === 0 ? 0 : Math.PI)) * 0.45 : 0) : (i < 2 ? -0.9 : 1.1)) - g.rotation.x) * k; });
      m.body.position.y = 2.1 + (sleeping ? -0.6 : 0) + (onGround ? 0 : Math.sin(this.t * 6) * 0.15);
      const pitch = onGround ? 0 : Math.max(-0.35, Math.min(0.35, -this.vel.y * 0.04));
      m.root.position.copy(this.pos);
      m.root.rotation.set(pitch, this.yaw, -this.bank, 'YXZ');
      m.root.visible = this.dist < S.viewDist * 1.6;
      return true;
    }
    headPos() {
      const v = new THREE.Vector3(); this.m.head.updateWorldMatrix(true, false);
      return v.set(0, 0, 2.6).applyMatrix4(this.m.head.matrixWorld);
    }
    walkGround(dt, t) {
      this.walkS = 0;
      if (this.act) return;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const face = Math.atan2(dx, dz);
      this.yaw = turn(this.yaw, face, dt * 1.8);
      if (d > 6.5) {
        const s = 3.6 * dt, nx = this.pos.x + Math.sin(this.yaw) * s, nz = this.pos.z + Math.cos(this.yaw) * s;
        if (Math.abs(this.ground(nx, nz) - this.pos.y) < 2.5) { this.pos.x = nx; this.pos.z = nz; this.walkS = 1; }
      }
    }
    groundAttack(dt, t) {
      const C = this.sys.C;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      const rel = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz)));
      const out = { breathing: false, jaw: 0, neck: -0.35 };
      if (!this.act) {
        this.cd -= dt;
        if (this.cd > 0) return out;
        const warn = txt => { C.num(new THREE.Vector3(this.pos.x, this.pos.y + 6, this.pos.z), txt || '!', 'warn'); this.g.sound.play('warn', null, this.pos); };
        if (d < 8 && rel > 1.9) { this.act = { k: 'tail', t: 0, wind: 0.55 }; warn(); }
        else if (d < 7.5 && rel < 0.6) { this.act = { k: 'bite', t: 0, wind: 0.6 }; warn(); }
        else if (d < 16 && rel < 0.9) { this.act = { k: 'breath', t: 0, wind: 0.85 }; this.g.sound.play('roar', null, this.pos); }
        else if (d < 6) { this.act = { k: 'stomp', t: 0, wind: 0.7 }; warn(); }
        else return out;
      }
      const a = this.act; a.t += dt;
      const pf = (dmg, o, test) => { for (const f of C.fighters) { if (!f.alive || f === this || f.team === this.team) continue; if (test(f)) C.damage(f, this, dmg, o); } };
      if (a.k === 'bite') {
        out.neck = a.t < a.wind ? -0.9 : 0.5; out.jaw = a.t < a.wind ? 0.7 : 0;
        if (!a.hit && a.t > a.wind + 0.1) {
          a.hit = true; this.g.sound.play('growl', null, this.pos);
          const hp = this.headPos();
          pf(38, { melee: true, knock: 7, poise: 40 }, f => Math.hypot(f.pos.x - hp.x, f.pos.z - hp.z) < 2.6 + f.radius && Math.abs(f.pos.y - this.pos.y) < 4);
        }
        if (a.t > a.wind + 0.6) this.endAct(1.2);
      } else if (a.k === 'tail') {
        if (a.t > a.wind) this.yaw += dt * 7;
        if (!a.hit && a.t > a.wind + 0.35) {
          a.hit = true; this.g.sound.play('swingHeavy', null, this.pos);
          pf(30, { knock: 10, poise: 60, unblockable: true }, f => { const dd = Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z); return dd < 8.5 && dd > 1.5 && Math.abs(f.pos.y - this.pos.y) < 4; });
        }
        if (a.t > a.wind + 0.9) this.endAct(1.4);
      } else if (a.k === 'stomp') {
        if (!a.hit && a.t > a.wind) {
          a.hit = true; this.g.sound.play('slam', null, this.pos); C.shake = Math.max(C.shake, 0.6);
          this.g.spawnBits(this.pos.x, this.pos.y + 0.3, this.pos.z, '#8e7a62', 20);
          pf(26, { knock: 9, poise: 50, unblockable: true }, f => Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) < 6.5 && Math.abs(f.pos.y - this.pos.y) < 3);
        }
        if (a.t > a.wind + 0.6) this.endAct(1.5);
      } else if (a.k === 'breath') {
        out.neck = 0.1; out.jaw = a.t > a.wind ? 0.7 : 0.25;
        if (a.t < a.wind) this.yaw = turn(this.yaw, Math.atan2(dx, dz), dt * 2);
        else {
          // Feuer fegt langsam über den Boden
          this.yaw += Math.sin((a.t - a.wind) * 1.6) * dt * 0.55;
          out.breathing = true;
          const hp = this.headPos();
          const dir = new THREE.Vector3(Math.sin(this.yaw), -0.28, Math.cos(this.yaw)).normalize();
          this.breathe(dt, hp, dir, 16);
        }
        if (a.t > a.wind + 2.3) this.endAct(2);
      }
      return out;
    }
    endAct(cd) { this.act = null; this.cd = cd * rr(0.8, 1.3); }
    breathe(dt, from, dir, len) {
      const S = this.sys, C = S.C;
      S.fx.emit(dt, from, dir, 22);
      if ((this.sndT = (this.sndT || 0) - dt) <= 0) { this.sndT = 0.6; this.g.sound.play('fire', null, from); }
      this.burnT = (this.burnT || 0) - dt;
      if (this.burnT > 0) return;
      this.burnT = 0.25;
      for (const f of C.fighters) {
        if (!f.alive || f === this || f.team === this.team) continue;
        const px = f.pos.x - from.x, py = f.pos.y + 1 - from.y, pz = f.pos.z - from.z;
        const tt = px * dir.x + py * dir.y + pz * dir.z;
        if (tt < 0 || tt > len) continue;
        const off = Math.hypot(px - dir.x * tt, py - dir.y * tt, pz - dir.z * tt);
        if (off < 1.2 + tt * 0.16 + f.radius) C.damage(f, this, 9, { fire: true, knock: 0.6, poise: 4 });
      }
    }
    remove() { this.sys.scene.remove(this.m.root); const i = this.sys.C.fighters.indexOf(this); if (i >= 0) this.sys.C.fighters.splice(i, 1); this.removed = true; }
  }

  // Flammen (eigene, schnelle Teilchen auf der Leuchtebene)
  class Flames {
    constructor(scene) {
      this.geo = new THREE.BoxGeometry(1, 1, 1);
      this.mats = ['#fff0a0', '#ffc23a', '#ff7a1e', '#e0401a', '#4a3a36'].map(c => new THREE.MeshBasicMaterial({ color: c }));
      this.pool = []; this.live = [];
      for (let i = 0; i < 140; i++) { const m = new THREE.Mesh(this.geo, this.mats[0]); m.visible = false; m.layers.set(1); scene.add(m); this.pool.push(m); }
      this.acc = 0;
    }
    emit(dt, from, dir, speed) {
      this.acc += dt * 70;
      while (this.acc >= 1 && this.pool.length) {
        this.acc -= 1;
        const m = this.pool.pop(); m.visible = true;
        const v = new THREE.Vector3(dir.x + (R() - 0.5) * 0.28, dir.y + (R() - 0.5) * 0.22, dir.z + (R() - 0.5) * 0.28).normalize().multiplyScalar(speed * rr(0.75, 1.1));
        m.position.copy(from);
        this.live.push({ m, v, life: 0, max: rr(0.55, 0.85), s: rr(0.35, 0.6) });
      }
    }
    update(dt, W) {
      for (let i = this.live.length - 1; i >= 0; i--) {
        const p = this.live[i];
        p.life += dt;
        const k = p.life / p.max;
        if (k >= 1) { p.m.visible = false; this.pool.push(p.m); this.live.splice(i, 1); continue; }
        p.m.position.addScaledVector(p.v, dt);
        const gy = W.heightAt(p.m.position.x, p.m.position.z) + 1.1;
        if (p.m.position.y < gy) { p.m.position.y = gy; p.v.multiplyScalar(0.35); p.v.y = 1.5; }
        p.v.y += dt * 3;
        p.m.scale.setScalar(p.s * (0.6 + k * 2.6));
        p.m.rotation.set(p.life * 3, p.life * 4, 0);
        p.m.material = this.mats[Math.min(4, Math.floor(k * 4.6))];
      }
    }
    dispose(scene) { for (const m of this.pool.concat(this.live.map(p => p.m))) scene.remove(m); }
  }

  // ====================================================================
  class Enemies {
    constructor(game, saved) {
      const s = saved || {};
      this.g = game; this.C = game.combat; this.scene = game.scene; this.W = game.world; this.grid = game.pop.grid;
      this.viewDist = game.pop.viewDist || 70;
      this.active = []; this.pathBudget = 2; this.gt = 0; this.night = false;
      this.kills = s.kills || 0;
      this.fx = new Flames(this.scene);
      const gen = game.gen, ent = gen.ent, v = gen.village;
      // Stufe: weiter weg vom Dorf stärker, dazu die Gefahrenstufe der Region (höchstens 6)
      const RL = this.RL = gen.lvl || 1;
      const lvlAt = (x, z) => Math.min(6, Math.max(1, Math.min(3, 1 + Math.floor((Math.hypot(x - v.x, z - v.z) - 70) / 65))) + RL - 1);
      const done = new Set(s.bosses || []);
      this.groups = [];
      (ent.camps || []).forEach((c, i) => this.groups.push({ id: 'camp' + i, comp: c.boss ? 'camp_boss' : 'camp', x: c.x, z: c.z, wander: 7, fire: true, lvl: lvlAt(c.x, c.z), respawn: 480, leash: 40, boss: c.boss, name: c.name }));
      (ent.lairs || []).forEach((l, i) => {
        if (l.kind === 'dragon') { if (!done.has('dragon')) this.dragonLair = l; return; }
        const comp = l.kind === 'wolf' && l.boss ? 'wolf_boss' : l.kind;
        this.groups.push({ id: l.kind + i, comp, x: l.x, z: l.z, wander: comp === 'troll' || comp === 'trollking' ? 5 : 10, lvl: lvlAt(l.x, l.z), respawn: comp === 'skeleton' ? 200 : 540, leash: 50, boss: /boss|king/.test(comp), night: comp === 'skeleton' });
      });
      // Söldnertrupp des Schwarzen Banners: zieht über die fernen Straßen
      this.roadPts = (gen.roadsList || []).flatMap(r => r.pts.filter((p, i) => i % 4 === 0)).map(([x, z]) => ({ x: Math.floor(x), z: Math.floor(z) })).filter(p => this.grid.at(p.x + 0.5, p.z + 0.5) > 0);
      const far = this.roadPts.filter(p => Math.hypot(p.x - v.x, p.z - v.z) > 75);
      if (far.length > 20) {
        const route = [];
        for (let k = 0; k < 40 && route.length < 4; k++) { const p = far[Math.floor(R() * far.length)]; if (route.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 40)) route.push({ x: p.x + 0.5, z: p.z + 0.5 }); }
        if (route.length >= 2) this.groups.push({ id: 'merc', comp: 'merc', x: route[0].x, z: route[0].z, route, ri: 1, lvl: Math.min(6, RL + 1), respawn: 600, leash: 60 });
      }
      for (const gr of this.groups) { if (s.dead && s.dead[gr.id]) gr.deadT = s.dead[gr.id]; if (done.has(gr.id)) gr.cleared = true; }
      // die harmlosen Wölfe der Bevölkerung werden durch echte Rudel ersetzt
      if (game.pop.animals) game.pop.animals = game.pop.animals.filter(a => { if (a.kind === 'wolf') { this.scene.remove(a.fig.root); return false; } return true; });
      this.dragon = null;
      if (this.dragonLair) { this.dragon = new Dragon(this, this.dragonLair); this.C.fighters.push(this.dragon); }
      this.raidT = s.raidT || rr(300, 520);
      this.dragonRaidT = s.dragonRaidT || rr(600, 900);
    }
    spawn(gr) {
      const list = typeof gr.list === 'function' ? gr.list() : gr.list || COMPS[gr.comp];
      gr.members = [];
      list.forEach((it, i) => {
        const type = it.type || it;
        if (gr.cleared && TYPES[type].boss) return;
        const a = i * 2.4, r = i ? 2.5 + (i % 3) : 0;
        const at = it.post || (it.patrol && it.patrol[0]) || { x: gr.x + Math.cos(a) * r, z: gr.z + Math.sin(a) * r };
        const e = new Enemy(this, type, at.x, at.z, gr, TYPES[type].boss ? this.RL || 1 : gr.lvl);
        if (it.post) { e.post = it.post; e.yaw = it.post.yaw || 0; }
        if (it.patrol) e.patrol = it.patrol;
        if (gr.route || gr.march) e.slot = [((i % 2) ? 1.4 : -1.4) * Math.ceil(i / 2) * 0.8, -1.8 * Math.ceil(i / 2)];
        if (gr.night) { e.rise = 1.2; }
        gr.members.push(e); this.active.push(e); this.C.fighters.push(e);
        if (gr.onSpawn) gr.onSpawn(e, it);
      });
      if (!gr.home) gr.home = { x: gr.x, z: gr.z };
    }
    spawnExtra(type, x, z, gr, lvl, target) {
      const e = new Enemy(this, type, x, z, gr, lvl);
      if (gr) gr.members.push(e);
      this.active.push(e); this.C.fighters.push(e);
      if (gr && gr.onSpawn) gr.onSpawn(e, {});
      if (target) e.engage(target, false);
      return e;
    }
    despawn(gr) {
      for (const e of gr.members) if (!e.removed) e.remove();
      this.active = this.active.filter(e => !e.removed);
      if (gr.route && gr.members.length) { const l = gr.members.find(m => m.alive) || gr.members[0]; gr.x = l.pos.x; gr.z = l.pos.z; }
      gr.members = null; gr.home = null;
    }
    checkGroups() {
      const P = this.g.player;
      for (const gr of this.groups) {
        if (gr.deadT > 0) { gr.deadT -= 0.5; continue; }
        if (gr.cleared && COMPS[gr.comp] && !COMPS[gr.comp].some(t => !TYPES[t].boss)) continue;
        if (gr.night && !this.night) { if (gr.members) { for (const e of gr.members) if (e.alive) { e.alive = false; e.fig.play('die', 0); this.g.spawnBits(e.pos.x, e.pos.y + 1, e.pos.z, '#e8e2d0', 8); } gr.members.forEach(e => e.deadT = 5); gr.members = null; } continue; }
        const c = gr.members && gr.home ? gr.home : gr;
        const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
        if (!gr.members && d < 85) this.spawn(gr);
        else if (gr.members && d > 120 && !gr.members.some(m => m.alive && m.target && m.target.isPlayer)) this.despawn(gr);
      }
    }
    died(e, src) {
      const C = this.C, g = this.g;
      this.kills++;
      // Beute: eigene Soldaten lassen nichts fallen, Burgsoldaten nur, wenn Ihr (oder Eure Truppen) sie besiegt habt
      const byUs = src && (src.isPlayer || src.team === 'player');
      // Bosse lassen beim ersten Sieg ein legendäres Einzelstück fallen, danach selten
      const first = e.boss && e.group && !(this.bossesDone && this.bossesDone.has(e.group.id));
      const RID = g.R ? g.R.id : '';
      const uq = !e.boss || !e.group ? null : e.type === 'trollking' ? (/frost|weiss/.test(RID) ? 'frostbiss' : 'trollwall') : e.type === 'chief' ? ['koenigsklinge', 'sturmbogen', 'donnerschlag', 'schattendorn'][Math.floor(Math.random() * 4)] : null;
      if (e.T && e.T.loot && e.team !== 'player' && (!(e.group && e.group.kingdom) || byUs)) C.loot(e, e.T.loot, { unique: uq && (first ? (e.type !== 'chief' || Math.random() < 0.35) : Math.random() < 0.08) ? uq : null });
      if (e.group && e.group.kingdom && g.kingdoms) { g.kingdoms.died(e, src); g.changed(); return; }
      if (e === this.dragon) {
        C.loot(e, { gold: [200, 300], items: [['scale', 1, 5], ['crystal', 1, 2], ['potion', 1, 3], ['trophy', 1]] }, { boss: true, unique: !(this.bossesDone && this.bossesDone.has('dragon')) || Math.random() < 0.15 ? 'drachenzahn' : null });
        this.markBoss('dragon');
        g.ui.banner('Drache besiegt!', e.name);
        g.sound.play('done');
        return;
      }
      if (e.boss && e.group) { this.markBoss(e.group.id); g.ui.banner(`${e.name} besiegt!`, GROUP_NAME[e.group.comp] || ''); g.sound.play('done'); }
      const gr = e.group;
      if (gr && gr.members && gr.members.every(m => !m.alive)) {
        if (gr.raid) { g.ui.toast('🛡️ Der Überfall ist abgewehrt! Der Dorfvorsteher dankt Euch: +25 🪙', 'done'); g.inv.add('gold', 25); g.sound.play('done'); this.groups.splice(this.groups.indexOf(gr), 1); }
        else { gr.deadT = gr.respawn; if (!gr.boss || gr.cleared) g.ui.toast(`⚔️ ${GROUP_NAME[gr.comp] || 'Gegner'} besiegt`, 'done'); }
        setTimeout(() => { if (gr.members && gr.members.every(m => !m.alive)) gr.members = null; }, 9500);
      }
      g.changed();
    }
    markBoss(id) { this.bossesDone = this.bossesDone || new Set(); this.bossesDone.add(id); const gr = this.groups.find(x => x.id === id); if (gr) gr.cleared = true; }
    // Banditen überfallen das Dorf
    startRaid() {
      const g = this.g, v = g.gen.village, P = g.player;
      const pts = this.roadPts.filter(p => { const d = Math.hypot(p.x - v.x, p.z - v.z); return d > v.r + 22 && d < v.r + 40; });
      if (!pts.length) return;
      // möglichst nicht direkt neben dem Spieler auftauchen
      pts.sort((a, b) => Math.hypot(b.x - P.pos.x, b.z - P.pos.z) - Math.hypot(a.x - P.pos.x, a.z - P.pos.z));
      const p = pts[Math.floor(R() * Math.min(10, pts.length))];
      const gr = { id: 'raid' + Date.now(), comp: 'raid', x: p.x + 0.5, z: p.z + 0.5, lvl: this.RL || 1, raid: true, march: { x: v.x + rr(-4, 4), z: v.z + rr(-4, 4) }, leash: 200, respawn: 0 };
      this.groups.push(gr);
      this.spawn(gr);
      g.sound.play('horn');
      g.ui.toast(`⚔️ <b>Banditen überfallen ${(g.gen.names && g.gen.names.village) || 'das Dorf'}!</b> Sie kommen über die Straße.`, 'warn');
    }
    calm(pos, r) {
      for (const e of this.active) if (e.alive && e.target) e.lose();
      if (this.dragon && this.dragon.alive && this.dragon.target) { this.dragon.target = null; this.dragon.ret = true; this.dragon.state = this.dragon.air ? 'return' : 'takeoff'; this.dragon.st = 0; this.dragon.raiding = false; }
      for (const gr of this.groups.slice()) if (gr.raid) { if (gr.members) this.despawn(gr); this.groups.splice(this.groups.indexOf(gr), 1); }
    }
    update(dt) {
      const g = this.g, P = g.player;
      this.night = g.sky.night > 0.5;
      this.pathBudget = 2;
      if ((this.gt -= dt) <= 0) { this.gt = 0.5; this.checkGroups(); }
      for (let i = this.active.length - 1; i >= 0; i--) {
        const e = this.active[i];
        if (!e.update(dt)) { e.remove(); this.active.splice(i, 1); }
        else if (e.rise > 0) { e.rise -= dt; e.fig.root.position.y -= Math.max(0, e.rise) * 1.5; }
      }
      // nicht ineinander laufen
      const A = this.active;
      for (let i = 0; i < A.length; i++) {
        const a = A[i]; if (!a.alive || a.dist > 40) continue;
        for (let j = i + 1; j < A.length; j++) {
          const b = A[j]; if (!b.alive) continue;
          const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.radius + b.radius + 0.15;
          if (d < m && d > 1e-3) { const k = (m - d) * 0.5 / d; a.tryMove(-dx * k, -dz * k); b.tryMove(dx * k, dz * k); }
        }
        const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, d = Math.hypot(dx, dz), m = a.radius + 0.4;
        if (d < m && d > 1e-3 && Math.abs(a.pos.y - P.pos.y) < 2) a.tryMove(dx / d * (m - d), dz / d * (m - d));
      }
      // Drache
      const D = this.dragon;
      if (D) {
        if (!D.update(dt)) { D.remove(); this.dragon = null; }
        this.dragonRaidT -= dt;
        if (this.dragonRaidT <= 0 && D.alive) {
          this.dragonRaidT = rr(700, 1100);
          const v = g.gen.village;
          if (D.state === 'sleep' && Math.hypot(P.pos.x - v.x, P.pos.z - v.z) < 110 && !g.ui.dlgState) D.raid();
        }
      }
      this.fx.update(dt, this.W);
      // Banditenüberfall
      this.raidT -= dt;
      if (this.raidT <= 0) {
        this.raidT = rr(420, 720);
        const v = g.gen.village;
        if (Math.hypot(P.pos.x - v.x, P.pos.z - v.z) < v.r + 50 && !this.groups.some(x => x.raid) && !g.ui.dlgState && this.groups.some(x => x.comp.startsWith('camp') && !(x.deadT > 0))) this.startRaid();
      }
      // Kamera: nächsten aktiven Gegner mit ins Bild nehmen
      let foe = null, fd = 14;
      for (const e of this.active) if (e.alive && e.target === this.C.pf && e.dist < fd) { fd = e.dist; foe = e; }
      if (D && D.alive && D.target === this.C.pf && D.dist < 35) foe = D;
      g.camRig.foe = foe ? foe.pos : null;
    }
    // für die Karte
    markers() {
      const out = [];
      for (const gr of this.groups) if (!(gr.deadT > 0) && !(gr.cleared && gr.boss) && !gr.raid && !gr.kingdom) { const c = gr.members && gr.home ? gr.home : gr; out.push({ x: c.x, z: c.z, kind: gr.comp, boss: gr.boss && !gr.cleared }); }
      if (this.dragon && this.dragon.alive) out.push({ x: this.dragon.pos.x, z: this.dragon.pos.z, kind: 'dragon', boss: true });
      return out;
    }
    toJSON() {
      const dead = {};
      for (const gr of this.groups) if (gr.deadT > 0 && !gr.raid) dead[gr.id] = Math.round(gr.deadT);
      const bosses = this.groups.filter(gr => gr.cleared).map(gr => gr.id);
      if (!this.dragonLair || (this.bossesDone && this.bossesDone.has('dragon'))) bosses.push('dragon');
      return { dead, bosses, kills: this.kills, raidT: Math.round(this.raidT), dragonRaidT: Math.round(this.dragonRaidT) };
    }
    dispose() {
      for (const e of this.active) if (!e.removed) e.remove();
      if (this.dragon) this.dragon.remove();
      this.fx.dispose(this.scene);
    }
  }

  OW.Enemies = Enemies; OW.ENEMY_TYPES = TYPES;
})(window.OW = window.OW || {});
