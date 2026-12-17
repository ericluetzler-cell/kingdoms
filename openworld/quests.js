/* Kingdoms Open World – Quests, Gespräche und Inventar.
   Die Spielfigur ist Herrscherin oder Herrscher des eigenen Reichs (aus dem Kingdoms-Profil) und besucht eine Provinz.
   Quests sind Daten: jede besteht aus Schritten (sprich mit…, sammle…, entdecke…). Gesprächstexte hängen von Rolle,
   Tageszeit, Ort und Quest-Fortschritt ab. */
(function (OW) {
  'use strict';

  const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];

  // Inventar: Dinge als Zähler (Holz, Tränke …) und Ausrüstung als einzelne Stücke (siehe items.js)
  class Inventory {
    constructor(data) {
      this.gold = data && data.gold || 0; this.items = Object.assign({}, data && data.items); this.onChange = null;
      this.gear = (data && data.gear || []).filter(it => it && OW.Items.BASES[it.b]);
      this.cap = 48;
      // alte Spielstände: Waffen und Rüstungen waren Zähler → in Stücke umwandeln
      for (const id of Object.keys(OW.Items.LEGACY)) if (this.items[id]) { for (let i = 0; i < this.items[id]; i++) { const it = OW.Items.fromLegacy(id); if (it) this.gear.push(it); } delete this.items[id]; }
    }
    count(id) { if (OW.Items.LEGACY[id]) return this.gear.filter(it => it.b === OW.Items.LEGACY[id]).length; return this.items[id] || 0; }
    has(id, n = 1) { return this.count(id) >= n; }
    add(id, n = 1, o) {
      if (id === 'gold') this.gold += n;
      else if (OW.Items.LEGACY[id]) { for (let i = 0; i < n; i++) { const it = OW.Items.fromLegacy(id, o); if (it) this.gear.push(it); } }
      else this.items[id] = this.count(id) + n;
      this.onChange && this.onChange(id, n);
    }
    take(id, n = 1) {
      if (id === 'gold') this.gold = Math.max(0, this.gold - n);
      else if (OW.Items.LEGACY[id]) { for (let i = 0; i < n; i++) { const k = this.gear.findIndex(it => it.b === OW.Items.LEGACY[id] && !it.eq); if (k >= 0) this.gear.splice(k, 1); } }
      else { this.items[id] = Math.max(0, this.count(id) - n); if (!this.items[id]) delete this.items[id]; }
      this.onChange && this.onChange(id, -n);
    }
    // Ausrüstung
    full() { return this.gear.length >= this.cap; }
    addGear(it) { if (!it) return false; if (this.full()) return false; this.gear.push(it); this.onChange && this.onChange('gear', 1); return true; }
    getGear(u) { return this.gear.find(it => it.u === u) || null; }
    removeGear(u) { const k = this.gear.findIndex(it => it.u === u); if (k < 0) return null; const it = this.gear.splice(k, 1)[0]; this.onChange && this.onChange('gear', -1); return it; }
    // Kosten { gold, iron, … } bezahlbar?
    afford(cost) { return Object.entries(cost).every(([k, v]) => (k === 'gold' ? this.gold : this.count(k)) >= v); }
    pay(cost) { for (const [k, v] of Object.entries(cost)) this.take(k, v); }
    toJSON() { return { gold: this.gold, items: this.items, gear: this.gear.map(it => { const o = Object.assign({}, it); delete o.eq; return o; }) }; }
  }

  class Story {
    constructor(game, saved) {
      this.g = game; this.gen = game.gen;
      this.st = saved && saved.quests || { arrival: { stage: 0 } };
      this.found = new Set(saved && saved.found || []);
      this.talked = saved && saved.talked || {};
      this.ctx = this.makeCtx();
      this.defs = this.makeDefs();
      // fehlende Questgeber? Dann übernimmt der Dorfvorsteher
      for (const d of Object.values(this.defs)) if (d.giver && !this.npc(d.giver)) d.giver = 'elder';
    }
    npc(role) { return this.g.pop.find(role); }
    makeCtx() {
      const g = this.gen, G = this.g, n = r => { const x = G.pop.find(r); return x ? x.name : null; };
      const lord = G.pop.find('lord');
      return {
        V: g.names.village, castle: g.names.castle, realm: G.cfg.realm.name || 'Euer Reich', you: G.cfg.realm.address || 'Majestät',
        elder: n('elder') || 'der Dorfvorsteher', smith: n('smith') || 'die Schmiedin', healer: n('healer') || 'die Heilerin', inn: n('innkeeper') || 'die Wirtin',
        lord: lord ? lord.name : 'der Burgherr', captain: n('captain') || 'der Hauptmann', tavern: g.blds.tavern ? g.blds.tavern.name : 'das Gasthaus',
        own: G.cfg.realm.own !== false, owner: G.cfg.realm.ownerName || '',
      };
    }
    makeDefs() {
      const c = this.ctx, g = this.gen;
      const hidden = g.ent.pois.filter(p => p.hint).length;
      const D = {
        arrival: { title: 'Ankunft in ' + c.V, giver: 'elder', steps: [{ type: 'talk', role: 'elder', text: `Sprich mit ${c.elder}, dem Dorfvorsteher. Er wartet am Dorfplatz beim Brunnen.` }], reward: { gold: 5 } },
        wood: { title: 'Holz für den Winter', giver: 'elder', after: 'arrival', steps: [
          { type: 'have', item: 'wood', n: 6, text: 'Sammle Holz: umgestürzte Stämme im Wald und Holzstapel an den Häusern.' },
          { type: 'talk', role: 'elder', take: { wood: 6 }, text: `Bring das Holz zu ${c.elder}.` }], reward: { gold: 12 } },
        explore: { title: 'Verborgene Orte', giver: 'elder', after: 'arrival', steps: [
          { type: 'discover', n: Math.min(5, hidden), text: 'Finde verborgene Orte im Land. Die Leute im Dorf kennen Gerüchte.' },
          { type: 'talk', role: 'elder', text: `Erzähl ${c.elder} von deinen Entdeckungen.` }], reward: { gold: 15, relic: 1 } },
        herbs: { title: 'Mondkraut', giver: 'healer', after: 'arrival', steps: [
          { type: 'have', item: 'herb', n: 5, text: 'Pflücke Mondkraut. Es leuchtet bläulich – am Seeufer und tief im Wald.' },
          { type: 'talk', role: 'healer', take: { herb: 5 }, text: `Bring das Mondkraut zu ${c.healer}.` }], reward: { gold: 8, potion: 2 } },
        iron: g.mine ? { title: 'Eisen für die Schmiede', giver: 'smith', after: 'arrival', steps: [
          { type: 'have', item: 'iron', n: 4, text: `Schlag Eisenerz in der ${g.mine.name || 'Alten Mine'} – rostbraune Adern im Fels.`, where: 'mine' },
          { type: 'talk', role: 'smith', take: { iron: 4 }, text: `Bring das Erz zu ${c.smith} in die Schmiede.` }], reward: { gold: 10, sword: 1 } } : null,
        berries: { title: 'Beerenkuchen', giver: 'innkeeper', after: 'arrival', steps: [
          { type: 'have', item: 'berry', n: 6, text: 'Pflücke Beeren von den Sträuchern am Waldrand.' },
          { type: 'talk', role: 'innkeeper', take: { berry: 6 }, text: `Bring die Beeren zu ${c.inn} ins Gasthaus.` }], reward: { gold: 6, bread: 2 } },
      };
      for (const k of Object.keys(D)) if (!D[k]) delete D[k];
      if (g.blds.castle && this.npc('lord')) D.letter = { title: 'Botschaft an die Burg', giver: 'elder', after: 'wood', give: { letter: 1 }, steps: [
        { type: 'talk', role: 'lord', take: { letter: 1 }, text: `Bring den versiegelten Brief zu ${c.lord} in den Thronsaal von ${c.castle}.` }], reward: { gold: 20 } };
      return D;
    }

    // ---------- Zustand ----------
    status(id) { const s = this.st[id]; return !s ? 'new' : s.done ? 'done' : 'active'; }
    available(id) { const d = this.defs[id]; return d && this.status(id) === 'new' && (!d.after || this.status(d.after) === 'done'); }
    step(id) { const d = this.defs[id], s = this.st[id]; return s && !s.done ? d.steps[s.stage] : null; }
    active() { return Object.keys(this.defs).filter(id => this.status(id) === 'active').map(id => ({ id, def: this.defs[id], step: this.step(id), st: this.st[id] })); }
    progress(step) {
      if (!step) return '';
      if (step.type === 'have') return ` (${Math.min(step.n, this.g.inv.count(step.item))}/${step.n})`;
      if (step.type === 'discover') return ` (${Math.min(step.n, this.hiddenFound())}/${step.n})`;
      return '';
    }
    hiddenFound() { return this.gen.ent.pois.filter(p => p.hint && this.found.has(p.id)).length; }
    start(id) {
      const d = this.defs[id];
      this.st[id] = { stage: 0 };
      if (d.give) for (const [k, n] of Object.entries(d.give)) this.g.inv.add(k, n);
      this.g.ui.toast(`📜 Neue Aufgabe: <b>${d.title}</b>`, 'quest');
      this.g.sound.play('quest');
      this.check();
      this.g.changed();
    }
    advance(id) {
      const d = this.defs[id], s = this.st[id];
      s.stage++;
      if (s.stage >= d.steps.length) {
        s.done = true;
        const parts = [];
        for (const [k, n] of Object.entries(d.reward || {})) { this.g.inv.add(k, n); parts.push(k === 'gold' ? `${n} 🪙` : `${n}× ${OW.ITEMS[k].icon} ${OW.ITEMS[k].name}`); }
        this.g.ui.toast(`✅ <b>${d.title}</b> abgeschlossen${parts.length ? ' · ' + parts.join(', ') : ''}`, 'done');
        this.g.sound.play('done');
        if (id === 'iron') this.g.equipSword();
        if (id === 'arrival' && this.available('explore')) setTimeout(() => this.start('explore'), 1200);
      } else if (d.steps[s.stage].type === 'talk') {
        this.g.ui.toast(`➜ ${d.steps[s.stage].text}`, 'quest');
        this.g.sound.play('step');
      }
      this.g.changed();
    }
    // nach jeder Änderung: Sammel- und Entdecker-Schritte prüfen
    check() {
      for (const a of this.active()) {
        const s = a.step;
        if (s.type === 'have' && this.g.inv.has(s.item, s.n)) this.advance(a.id);
        else if (s.type === 'discover' && this.hiddenFound() >= s.n) this.advance(a.id);
      }
    }
    discover(poi) {
      if (this.found.has(poi.id)) return false;
      this.found.add(poi.id);
      this.check();
      this.g.changed();
      return true;
    }
    // Wo liegt das aktuelle Ziel? (für Karte, Minikarte und Kompass)
    target(id) {
      const step = this.step(id);
      if (!step) return null;
      if (step.type === 'talk') { const n = this.npc(step.role); return n ? { x: n.pos.x, z: n.pos.z, y: n.pos.y, npc: n } : null; }
      if (step.where === 'mine' && this.gen.mine && this.gen.mine.entrance) return { x: this.gen.mine.entrance.x, z: this.gen.mine.entrance.z };
      return null;
    }
    // Zeichen über Köpfen: ! = neue Aufgabe, ? = Abgabe
    markFor(npc) {
      if (npc.def && npc.def.kingdom) return null;
      for (const a of this.active()) if (a.step.type === 'talk' && a.step.role === npc.role) return '?';
      for (const id of Object.keys(this.defs)) if (this.available(id) && this.defs[id].giver === npc.role && !(id === 'arrival')) return '!';
      if (npc.role === 'elder' && this.status('arrival') === 'active') return '?';
      return null;
    }

    // ---------- Gespräche ----------
    // Schmied und Händler bieten nach dem Gespräch ihre Werkstatt oder Ware an
    talk(npc) {
      const d = this.talk0(npc), g = this.g;
      if (d.options || d.after) return d;
      if (npc.role === 'smith') d.options = [{ label: '⚒️ Schmiede: verbessern, herstellen, zerlegen', fn: () => g.openShop('smith', npc) }, { label: 'Auf Wiedersehen', fn: () => {} }];
      else if (npc.role === 'merchant' || npc.role === 'innkeeper') d.options = [{ label: npc.role === 'merchant' ? '🛒 Handeln' : '🍺 Vorräte kaufen', fn: () => g.openShop('merchant', npc) }, { label: 'Auf Wiedersehen', fn: () => {} }];
      return d;
    }
    talk0(npc) {
      const c = this.ctx, role = npc.role, h = this.g.sky.hour;
      this.talked[npc.name] = (this.talked[npc.name] || 0) + 1;
      // 1. Abgaben
      for (const a of this.active()) {
        if (a.step.type !== 'talk' || a.step.role !== role) continue;
        const pages = this.turnIn(a.id, npc);
        return { pages, after: () => { if (a.step.take) for (const [k, n] of Object.entries(a.step.take)) this.g.inv.take(k, n); this.advance(a.id); this.offerChain(npc); } };
      }
      // 2. neue Aufgaben dieser Person
      for (const id of Object.keys(this.defs)) {
        if (!this.available(id) || this.defs[id].giver !== role) continue;
        return { pages: this.offer(id, npc), options: [{ label: 'Annehmen', fn: () => this.start(id) }, { label: 'Später', fn: () => {} }] };
      }
      // 3. Erinnerung an laufende Aufgaben dieser Person
      for (const a of this.active()) {
        if (a.def.giver !== role) continue;
        return { pages: [this.reminder(a.id) + this.progress(a.step)] };
      }
      // 4. Plaudern
      return { pages: this.chatter(npc, h) };
    }
    offerChain(npc) {
      // direkt die nächste Aufgabe derselben Person anbieten
      setTimeout(() => {
        for (const id of Object.keys(this.defs)) if (this.available(id) && this.defs[id].giver === npc.role && id !== 'explore') { this.g.openDialogue(npc, { pages: this.offer(id, npc), options: [{ label: 'Annehmen', fn: () => this.start(id) }, { label: 'Später', fn: () => {} }] }); return; }
      }, 250);
    }
    turnIn(id, npc) {
      const c = this.ctx;
      switch (id) {
        case 'arrival': return [
          `${c.you}! Welch eine Ehre – willkommen in ${c.V}! ${c.own ? 'Wir hatten Euch erst zur Erntezeit erwartet.' : `Gäste aus ${c.realm} sieht man hier selten.`}`,
          `Seht Euch ruhig um. Am Brunnen trifft sich das Dorf, ${c.tavern} schenkt das beste Bier weit und breit${this.gen.blds.castle ? `, und oben auf dem Hügel wacht ${c.castle}` : ''}.`,
          'Eine Bitte hätte ich: Der Winter naht und uns fehlt Feuerholz. Und wer neugierig ist – man erzählt sich von verborgenen Orten in diesem Land.',
        ];
        case 'wood': return ['Sechs Bündel Holz! Damit kommen wir gut durch die kalten Nächte. Habt Dank.', this.defs.letter ? `Darf ich Euch noch um etwas bitten? Dieser Brief muss zu ${c.lord}. Ihr kennt den Weg zur Burg?` : 'Die Leute werden von Eurer Hilfe erzählen.'];
        case 'explore': return ['Ihr wart wirklich überall! Die alten Geschichten stimmen also.', 'Nehmt dieses Amulett. Es lag seit Generationen in meiner Truhe – bei Euch ist es besser aufgehoben.'];
        case 'herbs': return ['Mondkraut, frisch und duftend! Daraus koche ich Heiltränke für das ganze Dorf.', 'Zwei davon gehören Euch. Möge das Licht Euch schützen.'];
        case 'iron': return ['Gutes Erz, schwer und rein. Gebt mir einen Augenblick…', '*klirr* *klirr* – Hier. Ein Schwert, würdig einer Krone. Tragt es mit Stolz.'];
        case 'berries': return ['Oh, wie die duften! Heute Abend gibt es Beerenkuchen für alle.', 'Und für Euch zwei Laibe frisches Brot, warm aus dem Ofen.'];
        case 'letter': return [`Ein Brief aus ${c.V}? Zeigt her…`, c.own ? `Das Dorf bittet um Schutz für die Felder. Richtet aus: ${c.captain} wird zusätzliche Wachen schicken. Und Ihr, ${c.you} – Ihr seid hier jederzeit willkommen.` : `Interessant. Sagt dem Dorf, ${c.castle} hält die Straßen sicher – auch für Reisende aus ${c.realm}.`];
      }
      return ['Danke!'];
    }
    offer(id, npc) {
      const c = this.ctx;
      switch (id) {
        case 'wood': return ['Der Winter naht. Bringt uns sechs Bündel Holz – im Wald liegen umgestürzte Stämme, und an manchem Haus steht ein Stapel.'];
        case 'explore': return ['Man erzählt sich von verborgenen Orten: einer Grotte, einer Insel, alten Steinen… Findet sie, und kommt zu mir zurück.'];
        case 'herbs': return [`${c.you}, gut dass Ihr kommt. Im Dorf gehen Fieber um, und mir fehlt Mondkraut.`, 'Es leuchtet nachts in einem kalten Blau – am Seeufer und tief im Wald. Fünf Stängel würden reichen.'];
        case 'iron': return [`Ah, ${c.you}! Ich hätte da ein Stück Arbeit, das einer Krone würdig wäre.`, 'In der Alten Mine stecken noch Eisenadern im Fels. Bringt mir vier Brocken Erz, und ich schmiede Euch ein Schwert.'];
        case 'berries': return ['Heute ist Markttag, und ich will Beerenkuchen backen – aber die Körbe sind leer.', 'Am Waldrand wachsen Beerensträucher. Sechs Handvoll, und Ihr bekommt das beste Brot im Land.'];
        case 'letter': return [`Dieser Brief muss zu ${c.lord} nach ${c.castle}. Dem Boten trau ich nicht – würdet Ihr ihn überbringen?`];
      }
      return ['…'];
    }
    reminder(id) {
      const c = this.ctx;
      return {
        wood: 'Habt Ihr schon Holz gefunden? Die Stämme liegen meist im Wald.',
        explore: 'Die Leute im Dorf kennen viele Gerüchte – hört Euch um.',
        herbs: 'Das Mondkraut leuchtet nachts. Haltet nach blauem Schimmer Ausschau.',
        iron: 'Die Mine liegt im Norden, im Berg. Nehmt eine Laterne mit… ach, die hängen ja schon dort.',
        berries: 'Die Beerensträucher wachsen am Waldrand – rote Punkte im Grün.',
        letter: `Der Brief muss zu ${c.lord}, im Thronsaal von ${c.castle}.`,
      }[id] || '…';
    }
    chatter(npc, h) {
      const c = this.ctx, r = Math.random;
      const time = h < 5 || h >= 22 ? 'night' : h < 11 ? 'morning' : h < 18 ? 'day' : 'evening';
      const hello = { night: 'So spät noch unterwegs, ' + c.you + '?', morning: 'Guten Morgen, ' + c.you + '!', day: 'Seid gegrüßt, ' + c.you + '.', evening: 'Guten Abend, ' + c.you + '.' }[time];
      const hints = this.gen.ent.pois.filter(p => p.hint && !this.found.has(p.id));
      const hint = hints.length && r() < 0.55 ? pick(hints).hint : null;
      const L = {
        elder: ['Seit ich denken kann, lebt dieses Dorf vom Land und vom Fleiß seiner Leute.', `${c.V} ist klein, aber wir halten zusammen.`],
        smith: ['Hört Ihr das? Gutes Eisen singt, wenn man es schlägt.', 'Pferdeeisen, Pflugscharen, Schwerter – alles geht durch diese Hände.'],
        innkeeper: [`Willkommen in ${c.tavern}! Setzt Euch, ruht Euch aus.`, 'Abends wird es hier voll. Dann erzählen die Bauern ihre Geschichten.'],
        healer: ['Kräuter, Ruhe und ein gutes Wort – mehr braucht es selten.', 'Die Kapelle ist immer offen, für jeden.'],
        merchant: ['Frische Ware! Äpfel, Stoffe, Gewürze aus fernen Provinzen!', 'Die Straßen sind sicher, seit die Wachen patrouillieren. Gut fürs Geschäft.'],
        farmer: ['Der Weizen steht gut dieses Jahr.', 'Wenn das Wetter hält, wird die Ernte reich.'],
        fisher: ['Psst… Ihr verscheucht die Fische.', 'Im See leben Karpfen, so groß wie ein Hund. Ehrlich!'],
        miner: ['Die Alte Mine ist tiefer als man denkt. Am Ende liegt eine Höhle voller Erz.', 'Bleibt im Licht der Laternen, dann passiert Euch nichts.'],
        lord: c.own ? [`${c.you}! Die Provinz ist in guten Händen, keine Sorge.`, 'Die Steuern fließen, die Speicher sind voll. Möge es so bleiben.'] : [`Willkommen auf ${c.castle}. Benehmt Euch, dann sind wir Freunde.`, `Grüßt Euren Hof in ${c.realm} von mir.`],
        captain: ['Die Mauern sind stark und die Wachen wachsam.', `Meine Leute stehen bereit, ${c.you}.`],
        guard: ['Alles ruhig.', c.own ? `Zu Diensten, ${c.you}!` : 'Weitergehen, Reisende. Weitergehen.', 'Haltet Euch von den Wölfen im Wald fern.'],
        hermit: ['Hm. Besuch. Selten genug.', 'Die Bäume erzählen mehr als die Menschen. Man muss nur zuhören.'],
        scholar: ['In den Büchern steht, dieses Land war einst ein Meer.', 'Wissen ist der wahre Schatz eines Reiches.'],
        child: ['Fang mich doch!', 'Bist du echt eine Königin? Oder ein König? Mit Krone und allem?', 'Der Hund vom Dorfplatz heißt Bello. Glaub ich.'],
        villager: ['Schönes Wetter heute.', 'Habt Ihr schon den Brunnen gesehen? Das Wasser ist eiskalt.', `In ${c.tavern} gibt es heute Eintopf.`, 'Mein Nachbar schnarcht so laut, das hört man bis zur Burg.'],
      };
      const lines = L[npc.role] || L.villager;
      const pages = [hello + ' ' + pick(lines)];
      if (hint) pages.push('Habt Ihr schon gehört? ' + hint);
      else if (time === 'night' && r() < 0.5) pages.push('Nachts leuchten im Wald blaue Kräuter. Unheimlich schön.');
      return pages;
    }
    // kurze Grüße im Vorbeigehen
    greet(npc) {
      const h = this.g.sky.hour, c = this.ctx;
      if (npc.role === 'child') return pick(['Hallo!', 'Huhu!', 'Eine Krone!']);
      if (npc.role === 'guard') return pick([c.own ? c.you + '!' : 'Halt… schon gut.', 'Zu Diensten.']);
      return pick([h < 11 ? 'Guten Morgen!' : h < 18 ? 'Seid gegrüßt!' : 'Guten Abend!', c.you + '!', 'Willkommen!']);
    }
    toJSON() { return { quests: this.st, found: [...this.found], talked: this.talked }; }
  }

  OW.Inventory = Inventory; OW.Story = Story;
})(window.OW = window.OW || {});
