/* Kingdoms Open World – Ausrüstung und Beute.
   Jedes Ausrüstungsstück ist ein eigenes Ding mit Grundart, Seltenheit, Stufe, Verbesserung (+0 bis +5) und
   zufälligen Zusatzwerten. Rüstung hat fünf Plätze (Kopf, Brust, Hände, Beine, Füße) und gehört manchmal zu
   einem Set, dessen Boni ab zwei, drei, vier oder fünf Teilen wirken. Legendäre Einzelstücke tragen eigene Namen.
   Dazu: Beute-Würfe für Gegner und Truhen, Rezepte für die Schmiede, Zerlegen und Verkaufen.
   Ein Stück im Spielstand: { u: Kennung, b: Grundart, r: Seltenheit 0–4, l: Stufe, up: Verbesserung, a: [[Wert, Zahl], …], s: Set, n: Eigenname } */
(function (OW) {
  'use strict';

  // ---------- Seltenheit ----------
  const RAR = [
    { name: 'Gewöhnlich', col: '#cfc9bb', mul: 1, aff: 0 },
    { name: 'Ungewöhnlich', col: '#6fd35a', mul: 1.12, aff: 1 },
    { name: 'Selten', col: '#4aa8ff', mul: 1.26, aff: 2 },
    { name: 'Episch', col: '#c27bff', mul: 1.44, aff: 3 },
    { name: 'Legendär', col: '#ff9d2e', mul: 1.68, aff: 3 },
  ];
  const MAX_UP = 5;

  // ---------- Grundarten ----------
  // g: Geschlecht des Namens (m, f, n, p = Mehrzahl) für die Beiwörter
  const W = (slot, key, name, icon, g, mat, extra) => Object.assign({ slot, key, name, icon, g, mat }, extra);
  const BASES = {
    shortsword: W('melee', 'shortsword', 'Kurzschwert', '🗡️', 'n', 'iron'),
    longsword: W('melee', 'longsword', 'Langschwert', '⚔️', 'n', 'iron'),
    greatsword: W('melee', 'greatsword', 'Zweihänder', '🗡️', 'm', 'iron'),
    axe: W('melee', 'axe', 'Streitaxt', '🪓', 'f', 'iron'),
    spear: W('melee', 'spear', 'Speer', '🔱', 'm', 'wood'),
    bow: W('bow', 'bow', 'Jagdbogen', '🏹', 'm', 'wood'),
    xbow: W('xbow', 'xbow', 'Armbrust', '🎯', 'f', 'wood'),
    shield: W('shield', 'shield', 'Holzschild', '🛡️', 'm', 'wood', { block: 0.72 }),
    ironshield: W('shield', 'ironshield', 'Eisenschild', '🛡️', 'm', 'iron', { block: 0.84 }),
  };
  // Rüstung: Platz × Material
  const MAT = {
    leather: { name: 'Leder', def: 0.17, res: 'pelt' },
    chain: { name: 'Kette', def: 0.33, res: 'iron' },
    plate: { name: 'Platte', def: 0.5, res: 'iron' },
  };
  const SLOTW = { head: 0.15, chest: 0.38, hands: 0.1, legs: 0.25, feet: 0.12 };
  // Laufgeschwindigkeit: schwere Teile bremsen ein wenig
  const SLOWS = { chest_chain: 0.985, legs_chain: 0.99, chest_plate: 0.965, legs_plate: 0.98, feet_plate: 0.99 };
  const ARMOR_NAMES = {
    head: { leather: ['Lederkappe', 'f'], chain: ['Kettenhaube', 'f'], plate: ['Topfhelm', 'm'] },
    chest: { leather: ['Lederwams', 'n'], chain: ['Kettenhemd', 'n'], plate: ['Brustpanzer', 'm'] },
    hands: { leather: ['Lederhandschuhe', 'p'], chain: ['Kettenhandschuhe', 'p'], plate: ['Panzerhandschuhe', 'p'] },
    legs: { leather: ['Lederhose', 'f'], chain: ['Kettenbeinlinge', 'p'], plate: ['Beinschienen', 'p'] },
    feet: { leather: ['Lederstiefel', 'p'], chain: ['Kettenschuhe', 'p'], plate: ['Eisenstiefel', 'p'] },
  };
  const SLOT_ICON = { head: '🪖', chest: '🦺', hands: '🧤', legs: '👖', feet: '👢' };
  for (const [slot, mats] of Object.entries(ARMOR_NAMES)) for (const [mat, [name, g]] of Object.entries(mats)) {
    BASES[slot + '_' + mat] = { slot, key: slot + '_' + mat, name, g, mat, armor: mat, icon: slot === 'chest' ? (mat === 'leather' ? '🦺' : mat === 'chain' ? '⛓️' : '🛡️') : SLOT_ICON[slot] };
  }
  const SLOTS = ['melee', 'bow', 'xbow', 'shield', 'head', 'chest', 'hands', 'legs', 'feet'];
  const SLOT_NAME = { melee: 'Nahkampf', bow: 'Bogen', xbow: 'Armbrust', shield: 'Schild', head: 'Kopf', chest: 'Brust', hands: 'Hände', legs: 'Beine', feet: 'Füße' };
  const ARMOR_SLOTS = ['head', 'chest', 'hands', 'legs', 'feet'];
  const isWeapon = b => b.slot === 'melee' || b.slot === 'bow' || b.slot === 'xbow';

  // ---------- Zusatzwerte ----------
  // lo/hi: Spanne; pct: als Prozent zeigen; adj: Beiwort-Stamm; suf: Nachsatz
  const AFF = {
    dmg: { name: 'Schaden', lo: 0.04, hi: 0.12, pct: true, adj: 'Scharf', suf: 'der Stärke' },
    crit: { name: 'Kritische Treffer', lo: 0.03, hi: 0.08, pct: true, adj: 'Tödlich', suf: 'des Falken' },
    spd: { name: 'Angriffstempo', lo: 0.04, hi: 0.1, pct: true, adj: 'Flink', suf: 'des Windes' },
    fire: { name: 'Feuerschaden pro Sekunde', lo: 3, hi: 8, adj: 'Glühend', suf: 'der Flammen', lvl: true },
    frost: { name: 'Frost: verlangsamt Gegner', lo: 0.25, hi: 0.4, pct: true, adj: 'Eisig', suf: 'des Winters' },
    life: { name: 'Lebensraub', lo: 0.02, hi: 0.05, pct: true, adj: 'Durstig', suf: 'des Vampirs' },
    hp: { name: 'Leben', lo: 8, hi: 22, adj: 'Robust', suf: 'des Bären', lvl: true },
    def: { name: 'Rüstung', lo: 0.02, hi: 0.06, pts: true, adj: 'Gehärtet', suf: 'der Festung' },
    stam: { name: 'Ausdauer-Erholung', lo: 0.08, hi: 0.2, pct: true, adj: 'Leicht', suf: 'des Wanderers' },
    gold: { name: 'Goldfund', lo: 0.08, hi: 0.2, pct: true, adj: 'Glänzend', suf: 'des Glücks' },
    move: { name: 'Laufgeschwindigkeit', lo: 0.03, hi: 0.06, pct: true, adj: 'Schnell', suf: 'des Hirschs' },
    block: { name: 'Blocken', lo: 0.03, hi: 0.07, pct: true, adj: 'Standhaft', suf: 'des Walls' },
  };
  const POOL = {
    melee: ['dmg', 'crit', 'spd', 'fire', 'frost', 'life', 'gold'],
    bow: ['dmg', 'crit', 'spd', 'fire', 'frost', 'gold'],
    xbow: ['dmg', 'crit', 'spd', 'fire', 'frost', 'gold'],
    shield: ['block', 'hp', 'def', 'stam'],
    head: ['hp', 'def', 'crit', 'gold'], chest: ['hp', 'def', 'stam', 'life'], hands: ['hp', 'crit', 'spd', 'dmg'],
    legs: ['hp', 'def', 'stam', 'move'], feet: ['hp', 'move', 'stam', 'def'],
  };
  const END = { m: 'er', f: 'e', n: 'es', p: 'e' };

  // ---------- Sets ----------
  // b: Boni ab n Teilen; Werte wie bei den Zusatzwerten (dazu boss: Schaden gegen Bosse)
  const SETS = {
    wanderer: { name: 'Wanderer', mat: 'leather', col: '#8a6a3e', trim: '#d8c08a', hat: 'hood',
      parts: { head: 'Wanderkapuze', chest: 'Wanderwams', hands: 'Wanderhandschuhe', legs: 'Wanderhose', feet: 'Wanderstiefel' },
      b: [[2, { stam: 0.15 }, '+15 % Ausdauer-Erholung'], [4, { move: 0.06, hp: 15 }, '+6 % Laufgeschwindigkeit, +15 Leben']] },
    soeldner: { name: 'Söldner', mat: 'chain', col: '#7d8590', trim: '#a8462e', hat: 'kettle',
      parts: { head: 'Söldnerhaube', chest: 'Söldnerhemd', hands: 'Söldnerhandschuhe', legs: 'Söldnerbeinlinge', feet: 'Söldnerschuhe' },
      b: [[2, { hp: 20 }, '+20 Leben'], [4, { dmg: 0.1 }, '+10 % Schaden']] },
    ritter: { name: 'Ritter', mat: 'plate', col: '#c3c9d2', trim: '#e8b64c', hat: 'greathelm',
      parts: { head: 'Ritterhelm', chest: 'Ritterharnisch', hands: 'Rittergauntlets', legs: 'Ritterbeinschienen', feet: 'Ritterstiefel' },
      b: [[2, { block: 0.08 }, '+8 % Blocken'], [4, { hp: 30 }, '+30 Leben'], [5, { def: 0.06, dmg: 0.06 }, '+6 Rüstung, +6 % Schaden']] },
    frost: { name: 'Frostwacht', mat: 'chain', col: '#9fc4dc', trim: '#eaf4fa', hat: 'helmet',
      parts: { head: 'Frostwachthaube', chest: 'Frostwachtkette', hands: 'Frostwachthandschuhe', legs: 'Frostwachtbeinlinge', feet: 'Frostwachtschuhe' },
      b: [[2, { frost: 0.3 }, 'Jeder Treffer verlangsamt Gegner'], [4, { hp: 35, def: 0.03 }, '+35 Leben, +3 Rüstung']] },
    schatten: { name: 'Schattenläufer', mat: 'leather', col: '#33303a', trim: '#7b5ea8', hat: 'hood',
      parts: { head: 'Schattenkapuze', chest: 'Schattenwams', hands: 'Schattenhandschuhe', legs: 'Schattenhose', feet: 'Schattenstiefel' },
      b: [[2, { crit: 0.07 }, '+7 % kritische Treffer'], [4, { life: 0.04, move: 0.04 }, '+4 % Lebensraub, +4 % Laufgeschwindigkeit']] },
    drache: { name: 'Drachenschuppe', mat: 'plate', col: '#7a2a22', trim: '#e0a040', hat: 'horns',
      parts: { head: 'Drachenhelm', chest: 'Drachenschuppenpanzer', hands: 'Drachenklauen', legs: 'Drachenbeinschienen', feet: 'Drachenstiefel' },
      b: [[2, { fire: 5 }, 'Jeder Treffer setzt in Brand'], [3, { boss: 0.15 }, '+15 % Schaden gegen Bosse'], [5, { hp: 50, dmg: 0.08 }, '+50 Leben, +8 % Schaden']] },
  };
  // Welche Sets in welcher Region fallen
  const REGION_SETS = {
    goldfelder: ['wanderer'], kronland: ['ritter', 'soeldner'], kueste: ['wanderer', 'soeldner'], nebelsumpf: ['soeldner', 'schatten'],
    dunkelwald: ['schatten', 'wanderer'], grenzmark: ['soeldner', 'ritter'], aschelande: ['schatten', 'drache'], gluthwueste: ['soeldner', 'wanderer'],
    frostmark: ['frost'], weisstann: ['frost', 'schatten'], eisenzinnen: ['ritter', 'frost'], drachenkamm: ['drache', 'ritter'],
  };

  // ---------- Legendäre Einzelstücke ----------
  const UNIQUES = {
    drachenzahn: { b: 'greatsword', n: 'Drachenzahn', a: [['fire', 10], ['dmg', 0.15], ['crit', 0.06]], lore: 'Aus dem Zahn eines Drachen geschliffen. Die Klinge ist nie ganz kalt.' },
    koenigsklinge: { b: 'longsword', n: 'Königsklinge', a: [['dmg', 0.12], ['crit', 0.07], ['hp', 25]], lore: 'Einst trug sie der erste König des Kontinents.' },
    frostbiss: { b: 'axe', n: 'Frostbiss', a: [['frost', 0.45], ['dmg', 0.12], ['life', 0.03]], lore: 'Wo sie trifft, gefriert das Blut.' },
    sturmbogen: { b: 'bow', n: 'Sturmbogen', a: [['spd', 0.15], ['crit', 0.08], ['dmg', 0.1]], lore: 'Seine Pfeile pfeifen wie der Wind über den Zinnen.' },
    donnerschlag: { b: 'xbow', n: 'Donnerschlag', a: [['dmg', 0.2], ['spd', 0.15], ['fire', 6]], lore: 'Ein Bolzen, ein Donner – und Ruhe.' },
    schattendorn: { b: 'spear', n: 'Schattendorn', a: [['life', 0.05], ['crit', 0.08], ['spd', 0.08]], lore: 'Er trifft, bevor man ihn sieht.' },
    trollwall: { b: 'ironshield', n: 'Trollwall', a: [['block', 0.1], ['hp', 40], ['def', 0.04]], lore: 'Aus der Tür einer Trollhöhle geschmiedet.' },
  };

  // ---------- Hilfen ----------
  let seq = 0;
  const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickW = list => { let s = 0; for (const [, w] of list) s += w; let r = Math.random() * s; for (const [v, w] of list) { r -= w; if (r <= 0) return v; } return list[list.length - 1][0]; };
  const lvlMul = l => 1 + 0.14 * ((l || 1) - 1);
  const upMul = up => 1 + 0.08 * (up || 0);
  const power = it => RAR[it.r].mul * lvlMul(it.l) * upMul(it.up);
  const affVal = (k, l, f = Math.random()) => { const A = AFF[k]; let v = A.lo + (A.hi - A.lo) * f; if (A.lvl) v *= 1 + 0.12 * ((l || 1) - 1); return A.pct || A.pts ? Math.round(v * 1000) / 1000 : Math.round(v); };

  // ---------- Erzeugen ----------
  // o: { b: Grundart, slot, r: Seltenheit, l: Stufe, set, region, unique }
  function make(o = {}) {
    if (o.unique && UNIQUES[o.unique]) {
      const U = UNIQUES[o.unique];
      return { u: uid(), b: U.b, r: 4, l: Math.max(o.l || 1, 3), up: 0, a: U.a.map(([k, v]) => [k, v]), n: U.n, q: o.unique };
    }
    const r = Math.max(0, Math.min(3, o.r != null ? o.r : 0));
    const l = Math.max(1, Math.min(8, Math.round(o.l || 1)));
    let b = o.b;
    let set = o.set && SETS[o.set] ? o.set : null;
    if (!b) {
      const slot = o.slot || pickW([['melee', 3], ['bow', 1], ['xbow', 1], ['shield', 1], ['head', 1.4], ['chest', 1.4], ['hands', 1.2], ['legs', 1.2], ['feet', 1.2]]);
      if (set && !ARMOR_SLOTS.includes(slot)) set = null;
      if (ARMOR_SLOTS.includes(slot)) {
        const mat = set ? SETS[set].mat : pickW([['leather', 3], ['chain', 2 + l * 0.4], ['plate', 0.5 + l * 0.5]]);
        b = slot + '_' + mat;
      } else if (slot === 'melee') b = pickW([['shortsword', 2], ['longsword', 2], ['greatsword', 1], ['axe', 1.5], ['spear', 1.5]]);
      else if (slot === 'shield') b = pickW([['shield', 2], ['ironshield', 1 + l * 0.3]]);
      else b = slot;
    }
    const B = BASES[b];
    if (!B) return null;
    if (set && (!B.armor || SETS[set].mat !== B.mat)) set = null;
    const pool = POOL[B.slot].slice(), a = [];
    const nAff = RAR[r].aff + (set ? 0 : 0);
    for (let i = 0; i < nAff && pool.length; i++) { const k = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; a.push([k, affVal(k, l, Math.random() * 0.6 + r * 0.13)]); }
    const it = { u: uid(), b, r: set ? Math.max(2, r) : r, l, up: 0, a };
    if (set) it.s = set;
    return it;
  }
  // altes Inventar (Zähler wie „w_longsword“) → Grundart
  const LEGACY = {
    w_shortsword: 'shortsword', w_longsword: 'longsword', sword: 'longsword', w_greatsword: 'greatsword', w_axe: 'axe', w_spear: 'spear',
    w_bow: 'bow', w_xbow: 'xbow', a_leather: 'chest_leather', a_chain: 'chest_chain', a_plate: 'chest_plate', s_shield: 'shield', s_ironshield: 'ironshield',
  };
  function fromLegacy(id, o = {}) {
    const b = LEGACY[id]; if (!b) return null;
    const it = make({ b, r: id === 'sword' ? 1 : (o.r || 0), l: o.l || 1 });
    if (id === 'sword') it.n = 'Geschmiedetes Langschwert';
    return it;
  }

  // ---------- Beschreiben ----------
  function name(it) {
    if (it.n) return it.n;
    const B = BASES[it.b];
    if (it.s) return SETS[it.s].parts[B.slot] || B.name;
    const a = it.a || [];
    let s = B.name;
    if (it.r >= 1 && a[0]) s = AFF[a[0][0]].adj + END[B.g] + ' ' + s;
    if (it.r >= 2 && a[1]) s += ' ' + AFF[a[1][0]].suf;
    return s;
  }
  const icon = it => BASES[it.b] ? BASES[it.b].icon : '❔';
  const color = it => RAR[it.r].col;
  const slotOf = it => BASES[it.b] && BASES[it.b].slot;
  const num = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const fmtAff = ([k, v]) => { const A = AFF[k]; if (!A) return ''; return `+${A.pct ? num(v * 100) + ' %' : A.pts ? Math.round(v * 100) : Math.round(v)} ${A.name}`; };
  // Hauptwert: Schaden, Rüstung oder Blocken
  function main(it) {
    const B = BASES[it.b], p = power(it);
    if (isWeapon(B)) {
      const Wd = OW.WEAPONS && OW.WEAPONS[B.key];
      if (!Wd) return { k: 'dmg', v: 0, text: '' };
      const v = Math.round((Wd.maxDmg || Wd.dmg) * p);
      return { k: 'dmg', v, text: `${v} Schaden${Wd.maxDmg ? ' (voll gespannt)' : ''}` };
    }
    if (B.slot === 'shield') { const v = Math.min(0.95, B.block * (1 + (p - 1) * 0.5)); return { k: 'block', v, text: `${Math.round(v * 100)} % Blocken` }; }
    const v = MAT[B.mat].def * SLOTW[B.slot] * p;
    return { k: 'def', v, text: `${Math.round(v * 100)} Rüstung` };
  }
  const score = it => main(it).v * (B => isWeapon(B) ? 1 : 100)(BASES[it.b]) * (1 + (it.a || []).length * 0.12);

  // ---------- Werte der ganzen Ausrüstung ----------
  // eq: { slot: Stück } → { def, hp, crit, life, fire, frost, stam, gold, move, block, dmg, spd, boss, speed, sets: [{ id, n, active: [] }] }
  function totals(eq) {
    const t = { def: 0, hp: 0, crit: 0, life: 0, fire: 0, frost: 0, stam: 0, gold: 0, move: 0, block: 0, dmg: 0, spd: 0, boss: 0, speed: 1, sets: [] };
    const setN = {};
    for (const slot of ARMOR_SLOTS.concat('shield')) {
      const it = eq[slot]; if (!it) continue;
      const B = BASES[it.b];
      if (B.armor) { t.def += main(it).v; t.speed *= SLOWS[it.b] || 1; }
      for (const [k, v] of it.a || []) if (k in t) t[k] += v;
      if (it.s) setN[it.s] = (setN[it.s] || 0) + 1;
    }
    for (const [id, n] of Object.entries(setN)) {
      const S = SETS[id], active = [];
      for (const [need, bon, text] of S.b) if (n >= need) { active.push(text); for (const [k, v] of Object.entries(bon)) t[k] += v; }
      t.sets.push({ id, name: S.name, n, active, all: S.b });
    }
    // Rüstungswert → Schutz in Prozent, mit abnehmendem Ertrag (ganze Platte ≈ 45 %, höchstens 80 %)
    t.armor = t.def;
    t.def = Math.min(0.8, t.def / (t.def + 0.6));
    return t;
  }
  // Waffe mit allen Werten (für den Kampf)
  function weapon(it, t) {
    if (!it || !OW.WEAPONS) return null;
    const B = BASES[it.b], base = OW.WEAPONS[B.key];
    if (!base) return null;
    const p = power(it), w = Object.assign({}, base);
    const own = {}; for (const [k, v] of it.a || []) own[k] = (own[k] || 0) + v;
    const dm = p * (1 + (own.dmg || 0) + (t ? t.dmg : 0));
    w.dmg = base.dmg * dm; if (base.maxDmg) w.maxDmg = base.maxDmg * dm;
    const sp = 1 + (own.spd || 0) + (t ? t.spd : 0);
    if (base.time) w.time = base.time / sp;
    if (base.draw) w.draw = base.draw / sp;
    if (base.reload) w.reload = base.reload / sp;
    w.crit = (own.crit || 0) + (t ? t.crit : 0);
    w.life = (own.life || 0) + (t ? t.life : 0);
    w.fire = (own.fire || 0) + (t ? t.fire : 0);
    w.frost = Math.max(own.frost || 0, t ? t.frost : 0);
    w.boss = t ? t.boss : 0;
    w.item = it;
    return w;
  }

  // ---------- Werte für Schmiede und Handel ----------
  const value = it => Math.round((6 + 5 * it.l) * [1, 1.8, 3.2, 6, 10][it.r] * (1 + 0.25 * (it.up || 0)));
  function salvage(it) {
    const B = BASES[it.b], out = {};
    const res = B.armor ? MAT[B.mat].res : B.mat;
    out[res] = 1 + Math.floor(it.r / 2) + Math.floor((it.l - 1) / 2);
    if (it.r >= 2) out.essence = it.r - 1;
    if (it.r >= 3) out.crystal = it.r - 2;
    return out;
  }
  function upgradeCost(it) {
    if ((it.up || 0) >= MAX_UP) return null;
    const B = BASES[it.b], n = (it.up || 0) + 1;
    const res = B.armor ? MAT[B.mat].res : B.mat;
    const c = { gold: Math.round((18 + 10 * it.l) * n * (1 + 0.3 * it.r)) };
    c[res] = n + 1;
    if (n >= 3) c.crystal = n - 2;
    if (n >= 4) c.essence = n - 3;
    return c;
  }
  // Rezepte der Schmiede: Grundart, Kosten, Menge (für Munition)
  const RECIPES = [
    { id: 'longsword', b: 'longsword', cost: { iron: 4, wood: 1, gold: 30 } },
    { id: 'shortsword', b: 'shortsword', cost: { iron: 2, wood: 1, gold: 15 } },
    { id: 'axe', b: 'axe', cost: { iron: 3, wood: 2, gold: 25 } },
    { id: 'spear', b: 'spear', cost: { iron: 2, wood: 3, gold: 20 } },
    { id: 'greatsword', b: 'greatsword', cost: { iron: 7, wood: 1, gold: 55 } },
    { id: 'bow', b: 'bow', cost: { wood: 4, pelt: 1, gold: 20 } },
    { id: 'xbow', b: 'xbow', cost: { wood: 3, iron: 3, gold: 35 } },
    { id: 'ironshield', b: 'ironshield', cost: { iron: 5, wood: 2, gold: 30 } },
    { id: 'leather', slot: 'armor', mat: 'leather', cost: { pelt: 3, gold: 15 } },
    { id: 'chain', slot: 'armor', mat: 'chain', cost: { iron: 5, gold: 35 } },
    { id: 'plate', slot: 'armor', mat: 'plate', cost: { iron: 8, crystal: 1, gold: 60 } },
    { id: 'drache', slot: 'armor', set: 'drache', cost: { scale: 3, iron: 4, crystal: 1, gold: 90 } },
    { id: 'arrows', item: 'arrows', n: 15, cost: { wood: 2, gold: 2 } },
    { id: 'bolts', item: 'bolts', n: 8, cost: { wood: 1, iron: 1, gold: 3 } },
  ];
  function recipeName(R) {
    if (R.item) return `${OW.ITEMS[R.item].icon} ${OW.ITEMS[R.item].name} ×${R.n}`;
    if (R.set) return `${SLOT_ICON.chest} ${SETS[R.set].name}-Teil (zufälliger Platz)`;
    if (R.mat) return `${R.mat === 'leather' ? '🦺' : R.mat === 'chain' ? '⛓️' : '🛡️'} Rüstungsteil aus ${MAT[R.mat].name} (zufälliger Platz)`;
    return `${BASES[R.b].icon} ${BASES[R.b].name}`;
  }
  function craft(R, l) {
    if (R.item) return null;
    const r = pickW([[1, 70], [2, 25], [3, 5]]);
    if (R.set) return make({ slot: ARMOR_SLOTS[Math.floor(Math.random() * 5)], set: R.set, r: Math.max(3, r), l });
    if (R.mat) { const slot = ARMOR_SLOTS[Math.floor(Math.random() * 5)]; return make({ b: slot + '_' + R.mat, r, l }); }
    return make({ b: R.b, r, l });
  }

  // ---------- Beute ----------
  // Seltenheit würfeln: je höher die Stufe, desto besser
  function rollRarity(l, min = 0, luck = 0) {
    const L = Math.max(1, l);
    const w = [[0, Math.max(10, 62 - L * 8)], [1, 28], [2, 8 + L * 3 + luck * 10], [3, 1.5 + L * 1.4 + luck * 4]];
    return Math.max(min, pickW(w));
  }
  // Gegner: f.T (Art), f.lvl, f.boss; region: Kennung der Region
  function dropFor(kind, lvl, region, o = {}) {
    const boss = !!o.boss, elite = !!o.elite;
    const chance = boss ? 1 : elite ? 0.4 : kind === 'wolf' || kind === 'goblin' || kind === 'skeleton' ? 0.06 + lvl * 0.012 : 0.09 + lvl * 0.015;
    if (Math.random() > chance) return [];
    const out = [];
    const n = boss ? 2 : 1;
    for (let i = 0; i < n; i++) out.push(roll(lvl, region, { min: boss ? 3 : elite ? 2 : 0, luck: o.luck || 0 }));
    return out.filter(Boolean);
  }
  // ein Stück passend zur Region (Sets der Region bevorzugt)
  function roll(lvl, region, o = {}) {
    const r = rollRarity(lvl, o.min || 0, o.luck || 0);
    const sets = REGION_SETS[region] || [];
    let set = null, slot = o.slot || null;
    if (r >= 2 && sets.length && Math.random() < (r >= 3 ? 0.45 : 0.25)) { set = sets[Math.floor(Math.random() * sets.length)]; if (!slot || !ARMOR_SLOTS.includes(slot)) slot = ARMOR_SLOTS[Math.floor(Math.random() * 5)]; }
    return make({ r, l: lvl, set, slot });
  }

  OW.Items = {
    num, RAR, BASES, MAT, AFF, SETS, UNIQUES, SLOTS, SLOT_NAME, ARMOR_SLOTS, LEGACY, RECIPES, REGION_SETS, MAX_UP,
    make, fromLegacy, name, icon, color, slotOf, fmtAff, main, score, totals, weapon, power, isWeapon,
    value, salvage, upgradeCost, recipeName, craft, dropFor, roll, rollRarity,
  };

  // neue Rohstoffe
  Object.assign(OW.ITEMS, {
    essence: { name: 'Arkane Essenz', icon: '✨', mat: true },
    crystal: { name: 'Kristall', icon: '💎', mat: true },
  });
})(window.OW = window.OW || {});
