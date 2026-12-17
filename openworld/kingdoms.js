/* Kingdoms Open World – fremde Königreiche.
   Hinter den Grenzen der Provinz liegen zwei Nachbarreiche (auf der Strategiekarte die echten Nachbarn, sonst erfundene):
   jedes mit Burg im eigenen Baustil, Dorf, Bürgern, Fahnen in seiner Farbe, einer Garnison und einem Herrscher.
   Frieden: man darf hinein, mit Wachen und Herrscher sprechen und in der Waffenkammer kaufen.
   Wer angreift (nach einer Warnung), den Herrscher bedroht oder die Schatzkammer plündert, hat Krieg.
   Fällt der Herrscher, ist die Burg erobert: Fahnen in der eigenen Farbe, die Garnison kämpft für einen, es gibt Tribut. */
(function (OW) {
  'use strict';
  const R = Math.random;
  const FACE = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const T = OW.ENEMY_TYPES;
  const K = { team: 'kingdom', female: false, voice: 'shout' };

  // Kämpfer der Königreiche (Farbe kommt vom Reich)
  Object.assign(T, {
    k_spear: Object.assign({}, K, { name: 'Wache', role: 'soldier', hp: 75, def: 0.3, w: ['spear'], speed: [1.5, 4.5], aggro: 18, wind: 0.42, cool: [1.0, 2.0], heavyP: 0.12, poise: 18,
      loot: { gold: [5, 12], items: [['bread', 0.2], ['w_spear', 0.06]] } }),
    k_sword: Object.assign({}, K, { name: 'Soldat', role: 'soldier', hp: 85, def: 0.3, w: ['longsword', 'axe'], shield: 'shield', speed: [1.5, 4.6], aggro: 18, wind: 0.44, cool: [1.0, 2.1], heavyP: 0.14, blockP: 0.4, parry: 0.15, poise: 20,
      loot: { gold: [6, 14], items: [['potion', 0.08], ['a_chain', 0.04], ['s_shield', 0.05]] } }),
    k_knight: Object.assign({}, K, { name: 'Ritter', role: 'knight', hp: 150, def: 0.45, w: ['longsword', 'axe'], shield: 'ironshield', speed: [1.5, 4.4], aggro: 20, wind: 0.48, cool: [1.0, 2.0], heavyP: 0.2, combo: 1, blockP: 0.55, parry: 0.35, poise: 32, mass: 1.3,
      loot: { gold: [14, 26], items: [['s_ironshield', 0.1], ['w_longsword', 0.08], ['a_plate', 0.04], ['potion', 0.2]] } }),
    k_archer: Object.assign({}, T.merc_archer, K, { name: 'Bogenschütze', color: null, female: undefined }),
    k_xbow: Object.assign({}, T.merc_xbow, K, { name: 'Armbrustschütze', color: null }),
    k_king: Object.assign({}, K, { name: 'König', role: 'knight', crown: true, hp: 560, def: 0.4, w: ['greatsword'], speed: [1.6, 5.0], aggro: 16, wind: 0.5, cool: [0.9, 1.8], heavyP: 0.28, combo: 2, poise: 60, mass: 1.8,
      boss: true, abil: ['spin', 'charge', 'horn'], summon: 'k_sword', big: 1.3,
      loot: { gold: [120, 170], items: [['potion', 1, 2], ['a_plate', 0.7], ['w_greatsword', 0.6], ['trophy', 1]] } }),
    k_vogt: Object.assign({}, K, { name: 'Vogt', role: 'knight', hp: 200, def: 0.45, w: ['longsword'], shield: 'ironshield', speed: [1.5, 4.4], aggro: 20, wind: 0.48, cool: [1.0, 2.0], heavyP: 0.2, combo: 1, blockP: 0.5, poise: 36, mass: 1.4 }),
  });
  T.k_queen = Object.assign({}, T.k_king, { name: 'Königin', female: true });

  const SHOP_BASE = [['potion', 25, 1], ['arrows', 8, 15], ['bolts', 10, 8], ['w_longsword', 60, 1], ['a_chain', 90, 1], ['s_ironshield', 70, 1]];
  const SHOP_STYLE = { hoch: ['a_plate', 160, 1], wald: ['w_axe', 55, 1], sand: ['w_greatsword', 110, 1] };
  const MAX_STR = 12, RESERVE = 8;

  class Kingdoms {
    constructor(game, saved) {
      const s = saved || {};
      this.g = game; this.E = game.enemies; this.C = game.combat;
      this.tributeT = s.tributeT || 300;
      this.list = (game.gen.kingdoms || []).map(k => {
        const o = (s.s && s.s[k.id]) || {};
        const ks = { id: k.id, k, state: o.state || (k.own ? 'conquered' : 'peace'), strength: o.strength != null ? o.strength : MAX_STR, reserve: o.reserve != null ? o.reserve : RESERVE,
          kingAlive: o.kingAlive != null ? o.kingAlive : !k.own, warnT: 0, reT: 0, greeted: !!o.greeted, regen: 0 };
        ks.gr = this.makeGroup(ks);
        this.E.groups.push(ks.gr);
        return ks;
      });
      game.pop.kwar = {};
      for (const ks of this.list) { game.pop.kwar[ks.id] = ks.state === 'war'; if (ks.state === 'conquered') this.paint(ks); }
    }
    get myColor() { return this.g.cfg.realmColor || '#e8b64c'; }
    rulerName(ks) { const k = ks.k; return k.real ? k.ruler : (k.female ? 'Königin ' : 'König ') + k.ruler; }
    makeGroup(ks) {
      const k = ks.k, mine = ks.state === 'conquered';
      return {
        id: 'realm_' + k.id, comp: 'kingdom', kingdom: ks, x: k.x, z: k.z, leash: 80, lvl: 1, respawn: 0,
        team: mine ? 'player' : 'k' + k.i, color: mine ? this.myColor : k.color,
        names: { k_king: this.rulerName(ks), k_queen: this.rulerName(ks), k_vogt: (this.g.cfg.female ? 'Vögtin' : 'Vogt') + ' von ' + k.name },
        list: () => this.garrison(ks),
        onSpawn: (e, it) => { e.onProvoke = src => this.provoke(ks, e, src); e.reinf = !(it && (it.post || it.patrol)); },
      };
    }
    // Posten rund um die Burg, wichtigste zuerst
    posts(ks) {
      const k = ks.k, c = k.castle, F = FACE[k.dir], pr = [-F[1], F[0]];
      const out = Math.atan2(F[0], F[1]);
      const P = (p, ox = 0, oz = 0, yaw = out) => ({ x: p.x + pr[0] * ox + F[0] * oz, z: p.z + pr[1] * ox + F[1] * oz, yaw });
      const sq = k.square;
      return [
        { type: 'k_spear', post: P(c.gate, -2.6, 0.4) },
        { type: 'k_spear', post: P(c.gate, 2.6, 0.4) },
        { type: 'k_knight', post: P(c.hall[2], 0, 0) },
        { type: 'k_knight', post: P(c.hall[3], 0, 0) },
        { type: 'k_knight', post: P(c.yard[0], 0, 0) },
        { type: 'k_sword', patrol: [c.yard[1], c.yard[3], c.yard[2], c.yard[0]].map(p => ({ x: p.x, z: p.z })) },
        { type: 'k_archer', post: P(c.yard[4], 0, 0) },
        { type: 'k_archer', post: P(c.yard[5], 0, 0) },
        { type: 'k_xbow', post: P(c.gateIn, -3, 0) },
        { type: 'k_xbow', post: P(c.gateIn, 3, 0) },
        { type: 'k_sword', patrol: [{ x: sq.x, z: sq.z }, P(c.gate, 0, 4), P(sq, 0, 12), P(sq, -5, 6)] },
        { type: 'k_spear', post: P(sq, 3, 0) },
      ];
    }
    garrison(ks) {
      const k = ks.k, c = k.castle, F = FACE[k.dir], out = Math.atan2(F[0], F[1]);
      const list = this.posts(ks).slice(0, Math.max(0, Math.min(MAX_STR, Math.floor(ks.strength))));
      const throne = { x: c.throne.x, z: c.throne.z, yaw: out, sit: true };
      if (ks.state === 'conquered') list.unshift({ type: 'k_vogt', post: throne });
      else if (ks.kingAlive) list.unshift({ type: k.female ? 'k_queen' : 'k_king', post: throne });
      return list;
    }

    // ---------- Frieden, Warnung, Krieg, Eroberung ----------
    provoke(ks, e, src) {
      if (ks.state !== 'peace') return true;
      if (ks.warnT > 0) { this.war(ks, `Ihr habt ${ks.k.name} angegriffen!`); return true; }
      ks.warnT = 30;
      e.fig.play('block', 0.5);
      this.g.sound.play('shout', null, e.pos);
      this.C.num(new THREE.Vector3(e.pos.x, e.pos.y + e.height + 0.5, e.pos.z), '!', 'warn');
      this.g.ui.toast(`⚠️ <b>${e.name}:</b> „Waffen runter, Fremder! Noch ein Hieb, und ${ks.k.name} zieht gegen Euch in den Krieg!“`, 'warn');
      return false;
    }
    war(ks, why) {
      if (ks.state === 'war') return;
      ks.state = 'war'; ks.warnT = 0; ks.reT = 4;
      this.g.pop.kwar[ks.id] = true;
      const g = this.g, P = g.player;
      g.sound.play('horn');
      g.ui.banner(`Krieg mit ${ks.k.name}!`, `${why || ''} Besiegt ${this.rulerName(ks)} im Thronsaal, um die Burg zu erobern.`);
      if (ks.gr.members) for (const m of ks.gr.members) if (m.alive && !m.T.boss && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 40) m.engage(this.C.pf, false);
      g.changed();
    }
    conquer(ks) {
      const g = this.g, k = ks.k;
      ks.state = 'conquered'; ks.kingAlive = false; ks.strength = Math.max(5, Math.min(MAX_STR, ks.strength)); ks.reserve = 0;
      g.pop.kwar[ks.id] = false;
      // die Garnison ergibt sich und schwört Treue: neu aufstellen in der eigenen Farbe
      if (ks.gr.members) for (const m of ks.gr.members) if (m.alive) g.spawnBits(m.pos.x, m.pos.y + 1, m.pos.z, this.myColor, 10);
      if (ks.gr.members) this.E.despawn(ks.gr);
      const i = this.E.groups.indexOf(ks.gr);
      ks.gr = this.makeGroup(ks);
      this.E.groups[i >= 0 ? i : this.E.groups.length] = ks.gr;
      this.paint(ks);
      g.ui.banner(`Burg ${k.name} erobert!`, `${k.name} gehört jetzt zu Eurem Reich. Die Garnison dient Euch, und es fließt Tribut.`);
      g.sound.play('levelup');
      g.ui.toast(`🏰 Die Schatzkammer von ${k.name} gehört Euch. Der Tribut kommt alle fünf Minuten.`, 'done');
      g.changed();
    }
    paint(ks) {
      for (const p of this.g.gen.ent.props) if (p.kingdom === ks.id) { p.color = this.myColor; if (p.mat) p.mat.color.set(this.myColor); }
    }
    died(e, src) {
      const ks = e.group.kingdom;
      // Nur wer den Herrscher selbst (oder mit seinen Truppen) besiegt, erobert die Burg. Fällt er durch Drachen oder Banditen,
      // folgt ein Erbe auf den Thron, sobald die Garnison das nächste Mal aufzieht.
      if (e.T.boss) { if (ks.state !== 'conquered' && src && (src.isPlayer || src.team === 'player')) this.conquer(ks); return; }
      if (e.type === 'k_vogt') return;
      if (!e.reinf) ks.strength = Math.max(0, ks.strength - 1);
    }

    // ---------- jedes Bild ----------
    update(dt) {
      const g = this.g, P = g.player;
      for (const ks of this.list) {
        const k = ks.k, d = Math.hypot(P.pos.x - k.x, P.pos.z - k.z);
        if (ks.warnT > 0) ks.warnT -= dt;
        if (!ks.greeted && d < 60) {
          ks.greeted = true;
          const what = ks.state === 'conquered' ? 'Euer Reich' : ks.state === 'war' ? 'im Krieg mit Euch' : 'friedlich';
          g.ui.toast(`🏰 <b>${k.name}</b> (${what}) · ${ks.state === 'conquered' ? 'Burg ' + k.name + ' dient Euch' : this.rulerName(ks) + ' herrscht hier'}`, 'found');
        }
        // Frieden oder eigene Burg: die Garnison füllt sich langsam wieder auf
        if (ks.state !== 'war' && ks.strength < MAX_STR && !ks.gr.members) { ks.regen += dt; if (ks.regen > 45) { ks.regen = 0; ks.strength++; } }
        // Krieg: Verstärkung aus dem Bergfried, solange die Reserve reicht
        if (ks.state === 'war' && ks.gr.members && ks.reserve > 0 && d < 70) {
          const alive = ks.gr.members.filter(m => m.alive && !m.T.boss).length;
          if (alive < 5 && (ks.reT -= dt) <= 0) {
            ks.reT = 7; ks.reserve--;
            const p = k.castle.keepIn;
            this.E.spawnExtra(R() < 0.35 ? 'k_knight' : 'k_sword', p.x, p.z, ks.gr, 1, this.C.pf);
            if (!ks.reTold) { ks.reTold = true; g.ui.toast(`📯 Verstärkung aus dem Bergfried von ${k.name}!`, 'warn'); }
          }
        }
      }
      // Tribut der eroberten Burgen
      const mine = this.list.filter(ks => ks.state === 'conquered');
      if (mine.length && (this.tributeT -= dt) <= 0) {
        this.tributeT = 300;
        const sum = mine.reduce((a, ks) => a + 15 + Math.floor(ks.strength), 0);
        g.inv.add('gold', sum); g.sound.play('coin');
        g.ui.toast(`👑 Tribut aus ${mine.map(ks => ks.k.name).join(' und ')}: +${sum} 🪙`, 'loot');
        g.changed();
      }
    }

    // ---------- Gespräche ----------
    talkables() {
      const P = this.g.player, out = [];
      for (const ks of this.list) {
        if (ks.state === 'war' || !ks.gr.members) continue;
        for (const m of ks.gr.members) if (m.alive && !m.target && m.dist < 3.2 && Math.abs(m.pos.y - P.pos.y) < 2) out.push({ f: m, label: 'Sprechen mit ' + m.name });
      }
      return out;
    }
    say(f, title, d) {
      f.yaw = Math.atan2(this.g.player.pos.x - f.pos.x, this.g.player.pos.z - f.pos.z);
      this.g.openDialogue({ name: f.name, title, pos: f.pos, fake: true }, d);
    }
    talk(f) {
      const ks = f.group.kingdom, k = ks.k, g = this.g;
      const pick = a => a[Math.floor(R() * a.length)];
      const ruler = f.T.boss, vogt = f.type === 'k_vogt';
      if (ruler) {
        const greet = ks.warnT > 0 ? `Ihr wagt es, nach diesem Vorfall vor meinen Thron zu treten? Haltet Euer Schwert im Zaum.` : `Seid gegrüßt, Reisender. Ihr steht vor ${f.name}, ${k.female ? 'Herrscherin' : 'Herrscher'} über ${k.name}.`;
        this.say(f, k.title, {
          pages: [greet, `${k.name} ist ein stolzes Reich. Solange Ihr Frieden haltet, seid Ihr willkommen – und meine Waffenkammer steht Euch offen.`],
          options: [{ label: '🛒 Waffenkammer', fn: () => this.shop(ks, f, 1) }, { label: '⚔️ Unterwerfung fordern', fn: () => this.demand(ks, f) }, { label: 'Lebt wohl', fn: () => {} }],
        });
        return;
      }
      if (vogt) {
        this.say(f, 'Burg ' + k.name, {
          pages: [`Majestät! Burg ${k.name} ist Euch treu ergeben.`, `Die Garnison zählt ${Math.floor(ks.strength)} Soldaten. Euer Tribut: ${15 + Math.floor(ks.strength)} 🪙 alle fünf Minuten. Die Waffenkammer gehört nun Euch – zum halben Preis.`],
          options: [{ label: '🛒 Waffenkammer', fn: () => this.shop(ks, f, 0.5) }, { label: 'Weitermachen', fn: () => {} }],
        });
        return;
      }
      const other = this.list.find(o => o !== ks);
      const lines = ks.state === 'conquered'
        ? ['Für Euch, Majestät!', `${k.name} steht treu zu Euch. Kein Bandit kommt durch dieses Tor.`, 'Der neue Vogt ist streng, aber gerecht.', 'Ruft nur, und wir marschieren.']
        : [`Willkommen in ${k.name}. Benehmt Euch, dann gibt es keinen Ärger.`, `${this.rulerName(ks)} hält Hof im Thronsaal hinten im Bergfried.`, 'Zieht hier besser keine Waffe, Fremder.',
           'Die Banditen auf den Straßen werden immer frecher. Gut, dass wir Mauern haben.', other ? `Mit ${other.k.name} hinter den Hügeln traut man sich nicht über den Weg.` : 'Lange war es ruhig hier.'];
      this.say(f, ks.state === 'conquered' ? 'Eure Garnison' : k.name, { pages: [pick(lines)] });
    }
    talkCitizen(n) {
      const ks = this.list.find(o => o.id === n.def.kingdom);
      if (!ks) return false;
      const k = ks.k, pick = a => a[Math.floor(R() * a.length)];
      if (n.role === 'merchant') {
        this.g.openDialogue(n, { pages: [ks.state === 'conquered' ? 'Ah, unser neuer Herrscher! Für Euch gibt es Brot und Tränke.' : `Frisches aus ${k.name}! Was darf es sein?`], options: this.shopOptions(ks, n, [['bread', 4, 1], ['potion', 28, 1], ['arrows', 9, 15]], 1, () => this.talkCitizen(n)) });
        return true;
      }
      const lines = ks.state === 'conquered'
        ? ['Ihr seid jetzt also unser Herrscher? Dann schützt uns auch vor den Banditen.', 'Seit Eure Fahnen über der Burg wehen, ist es ruhiger geworden.', 'Hauptsache, die Ernte wird nicht wieder beschlagnahmt.']
        : [`${this.rulerName(ks)} ist streng, aber das Reich ist sicher.`, 'Habt Ihr schon die Waffenkammer gesehen? Fragt im Thronsaal danach.', `Ihr seid nicht von hier, oder? In ${k.name} grüßt man freundlich.`, 'Nachts verriegeln wir die Türen. Wegen der Wölfe.'];
      this.g.openDialogue(n, { pages: [pick(lines)] });
      return true;
    }
    demand(ks, f) {
      setTimeout(() => this.say(f, ks.k.title, {
        pages: [`Ihr verlangt, dass sich ${ks.k.name} Euch unterwirft? In meinem eigenen Thronsaal? Wisst Ihr, was das bedeutet?`],
        options: [{ label: '⚔️ Ja – Krieg!', fn: () => { this.war(ks, `Ihr habt ${this.rulerName(ks)} herausgefordert!`); f.engage(this.C.pf, true); } }, { label: 'Nein, verzeiht', fn: () => {} }],
      }), 60);
    }
    shopOptions(ks, who, stock, mul, again) {
      const g = this.g;
      return [...stock.map(([id, price, n]) => {
        const it = OW.ITEMS[id], p = Math.max(1, Math.round(price * mul));
        return { label: `${it.icon} ${it.name}${n > 1 ? ' ×' + n : ''} – ${p} 🪙`, fn: () => {
          if (g.inv.gold < p) { g.ui.toast(`🪙 Dafür fehlen Euch ${p - g.inv.gold} Gold.`, 'warn'); }
          else { g.inv.take('gold', p); g.inv.add(id, n, { r: 1, l: g.gen.lvl || 1 }); g.sound.play('coin'); g.ui.toast(`${it.icon} ${it.name}${n > 1 ? ' ×' + n : ''} gekauft${it.gear ? ' – im Inventar ausrüsten' : ''}.`, 'loot'); g.changed(); }
          setTimeout(again, 60);
        } };
      }), { label: 'Fertig', fn: () => {} }];
    }
    shop(ks, f, mul) {
      const stock = SHOP_BASE.concat([SHOP_STYLE[ks.k.style] || SHOP_STYLE.hoch]);
      setTimeout(() => this.say(f, 'Waffenkammer von ' + ks.k.name, { pages: [`Ihr habt ${this.g.inv.gold} 🪙. Was darf es sein?`], options: this.shopOptions(ks, f, stock, mul, () => this.shop(ks, f, mul)) }), 60);
    }
    // Schatzkammer: im Frieden nur mit Kriegserklärung
    allowChest(c, open) {
      const id = (c.c && c.c.kingdom) || (c.loot && c.loot.kingdom);
      const ks = id && this.list.find(o => o.id === id);
      if (!ks || ks.state !== 'peace') return true;
      this.g.openDialogue({ name: 'Schatzkammer', title: ks.k.name, pos: new THREE.Vector3(c.x, c.y, c.z), fake: true }, {
        pages: [`Das ist die Schatzkammer von ${ks.k.name}. Wer sie plündert, bricht den Frieden.`],
        options: [{ label: '💰 Plündern – das bedeutet Krieg!', fn: () => { this.war(ks, 'Ihr habt die Schatzkammer geplündert!'); open(); } }, { label: 'Lieber nicht', fn: () => {} }],
      });
      return false;
    }

    // ---------- Karte und Speichern ----------
    markers() { return this.list.map(ks => ({ x: ks.k.x, z: ks.k.z, name: ks.k.name, color: ks.state === 'conquered' ? this.myColor : ks.k.color, state: ks.state })); }
    toJSON() {
      const s = {};
      for (const ks of this.list) s[ks.id] = { state: ks.state, strength: Math.floor(ks.strength), reserve: ks.reserve, kingAlive: ks.kingAlive, greeted: ks.greeted };
      return { s, tributeT: Math.round(this.tributeT) };
    }
  }

  OW.Kingdoms = Kingdoms;
})(window.OW = window.OW || {});
