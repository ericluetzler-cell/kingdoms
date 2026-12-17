/* Kingdoms Open World – das Spiel selbst: baut eine Region des Kontinents, startet die Schleife, verbindet alle Teile.
   Ein Spielstand für den ganzen Kontinent: Inventar, Ausrüstung, Leben, Tageszeit und Wetter gelten überall,
   Aufgaben, Entdeckungen, geöffnete Truhen, gesammelte Dinge, Gegner und Karte werden je Region gemerkt.
   An den Grenzübergängen reist man in die Nachbarregion, über die Weltkarte schnell in bekannte Regionen. */
(function (OW) {
  'use strict';

  const QUALITY = {
    low: { name: 'low', shadows: 0, lights: 4, viewDist: 95, plantDist: 48, particles: false, pixel: 1, aa: false },
    mid: { name: 'mid', shadows: 1024, lights: 6, viewDist: 135, plantDist: 72, particles: true, pixel: 1.25, aa: true },
    high: { name: 'high', shadows: 2048, lights: 8, viewDist: 185, plantDist: 105, particles: true, pixel: 2, aa: true },
  };
  // Truhen und sammelbare Dinge werden im Spielstand nach ihrem Ort gemerkt
  const chestKey = c => Math.round(c.x * 2) + ',' + Math.round(c.z * 2);
  const propKey = p => p.type + '@' + Math.round(p.x * 2) + ',' + Math.round(p.z * 2);
  const COLLECT = new Set(['log', 'woodpile', 'rock']);
  const PREFS_KEY = 'kingdoms-ow-prefs', BOOT_KEY = 'kingdoms-ow-boot', LOST_KEY = 'kingdoms-ow-gpulost';
  // Ist das Laden beim letzten Mal abgestürzt (Handy ohne Speicher)? Dann startet die Welt im sicheren Grafikmodus.
  const SAFE = { shadows: 0, lights: 3, viewDist: 72, plantDist: 34, particles: false, pixel: 0.75, aa: false, plain: true };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* voll oder gesperrt */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* egal */ } } };
  const LABEL = { herb: 'Mondkraut pflücken', mushroom: 'Pilze sammeln', berry: 'Beeren pflücken', ore: 'Erz abbauen' };
  const WORLD_KEY = 'kingdoms-ow-welt';
  // Wasserfarbe je Landschaft (Sumpf trüb, Schnee eisig, Wüste türkis)
  const WATER_TINT = { swamp: '#8d9c64', snow: '#d2e6f0', desert: '#a8e4e6', ash: '#b4b8a8' };

  class Game {
    constructor(opts) {
      this.opts = opts; this.cfg = opts.cfg;
      this.subtitle = opts.subtitle || '';
      this.prefs = Object.assign({ quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'mid', sens: 1 }, JSON.parse(store.get(PREFS_KEY) || '{}'));
      this.R = (OW.Regions && OW.Regions.byId[opts.region]) || null;
      this.saveKey = WORLD_KEY;
      this.running = false; this.paused = true; this.t = 0;
      this.timers = { scan: 0, slow: 0, amb: 0, mini: 0, save: 10 };
      this.target = null; this.lastLoc = ''; this.locT = 0; this.bannerShown = {};
      this.fogN = 64; this.fog = new Uint8Array(this.fogN * this.fogN);
      this.bits = [];
      this.fps = { n: 0, t: 0, v: 60, low: 0 }; this.frames = 0;
    }
    savePrefs() { store.set(PREFS_KEY, JSON.stringify(this.prefs)); }
    // im Hochformat (Handy) etwas weiter schauen, sonst sieht man links und rechts kaum etwas
    fov() { const a = window.innerWidth / window.innerHeight; return a >= 1.2 ? 40 : Math.min(62, 2 * Math.atan(Math.tan(24 * Math.PI / 180) / a) * 180 / Math.PI); }

    async start() {
      const root = this.root = document.createElement('div');
      root.className = 'ow-root';
      document.body.appendChild(root);
      this.ui = new OW.UI(root, this);
      this.ui.loading(0.02, 'Die Welt wird erschaffen…', this.opts.title || 'Open World');
      this.sound = new OW.SoundFX();
      // Spielstand des Kontinents; für diese Region die eigenen Teile darüberlegen
      const W = this.wsave = JSON.parse(store.get(this.saveKey) || 'null');
      const rid = this.R ? this.R.id : 'x', rs = W && W.regions && W.regions[rid];
      const same = W && W.region === rid && !this.opts.entry;
      const saved = W ? Object.assign({}, W, { gv: 2 }, rs || {}, { pos: same ? W.pos : null, cam: same ? W.cam : null }) : null;
      this.saved = saved;
      this.visited = new Set(W && W.visited || []);
      this.visited.add(rid);
      // sicherer Grafikmodus: Laden zuletzt abgebrochen, oder die Grafik ist in den letzten zwei Wochen abgestürzt
      const lost = +(store.get(LOST_KEY) || 0);
      this.safe = !!store.get(BOOT_KEY) || /[?&]safe\b/.test(location.search) || (lost && Date.now() - lost < 14 * 864e5 && this.prefs.quality === 'low');
      store.set(BOOT_KEY, String(Date.now()));
      try {
        await this.build(saved);
      } catch (e) {
        console.error(e);
        store.del(BOOT_KEY);
        this.ui.loadError('Die Welt konnte nicht geladen werden: ' + (e && e.message || e));
        return;
      }
      this.ui.ready();
      this.ui.showStart(!saved, !!this.opts.entry, !(saved && saved.story));
      this.running = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(t => this.frame(t));
    }

    async build(saved) {
      const prog = (a, b) => p => this.ui.loading(a + (b - a) * p, null);
      // 1. Gelände und Siedlungen erzeugen
      const gen = this.gen = await OW.WorldGen.generate(this.cfg, (p, text) => this.ui.loading(0.02 + p * 0.5, text));
      this.subtitle = this.subtitle || `${gen.biomeName || ''}`;
      // 2. Grafik vorbereiten
      this.ui.loading(0.54, 'Texturen werden gemalt…');
      await new Promise(r => setTimeout(r, 0));
      const q = this.q = Object.assign({}, QUALITY[this.prefs.quality] || QUALITY.mid, this.safe ? SAFE : null);
      const tex = this.tex = OW.Textures.build({ realmColor: this.cfg.realmColor });
      OW.Mesher.init(tex);
      const world = this.world = new OW.World(gen);
      world.createMaterials(tex, q);
      if (WATER_TINT[gen.biome]) world.mats.water.color.set(WATER_TINT[gen.biome]);
      // gespeicherte Änderungen (gepflückte Kräuter, abgebautes Erz) übernehmen
      if (saved && saved.blocks) { for (const [x, y, z, id] of saved.blocks) world.set(x, y, z, id); world.dirty.clear(); }
      this.changes = new Map((saved && saved.blocks || []).map(b => [b[0] + ',' + b[1] + ',' + b[2], b]));

      // beim Reisen bleibt die Grafik (ein WebGL-Kontext für alle Regionen – schont Handys)
      const shared = this.opts.shared || {};
      let R = shared.renderer && !shared.lost ? shared.renderer : null;
      if (R) this.renderer = R;
      else {
        try { R = this.renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'high-performance' }); }
        catch (e) {
          // zweiter Versuch mit den sparsamsten Einstellungen, erst dann aufgeben
          try { R = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' }); }
          catch (e2) { throw new Error(OW.glWhy || '3D-Grafik (WebGL 2) ist auf diesem Gerät nicht verfügbar. Bitte Browser oder System aktualisieren.'); }
        }
        shared.renderer = R; shared.lost = false;
      }
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixel));
      R.setSize(window.innerWidth, window.innerHeight);
      R.outputColorSpace = THREE.SRGBColorSpace;
      R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
      R.shadowMap.enabled = q.shadows > 0; R.shadowMap.type = THREE.PCFSoftShadowMap;
      this.canvas = R.domElement; this.canvas.className = 'ow-canvas';
      // Gerät hat die Grafik zurückgesetzt (zu wenig Speicher, App gewechselt): sauber neu laden statt schwarzem Bild
      this.onCtxLost = e => {
        e.preventDefault();
        shared.lost = true;
        if (!this.running) return;
        this.save();
        store.set(LOST_KEY, String(Date.now()));   // nächstes Mal sparsamer starten, damit es nicht wieder passiert
        this.ui.toast('⚠️ Das Gerät hat die 3D-Grafik zurückgesetzt. Beim nächsten Start läuft die Welt im sicheren Grafikmodus.');
        this.lostCtx = true;
        setTimeout(() => this.quit(true), 1500);
      };
      this.canvas.addEventListener('webglcontextlost', this.onCtxLost);
      this.root.insertBefore(this.canvas, this.root.firstChild);
      const scene = this.scene = new THREE.Scene();
      const cam = this.camera = new THREE.PerspectiveCamera(this.fov(), window.innerWidth / window.innerHeight, 0.3, 700);

      // 3. Dinge, dann Chunks
      this.things = new OW.Things(world, gen, scene, tex, this.cfg.realmColor);
      this.things.onDoor = () => this.sound.play('door');
      this.ui.loading(0.58, 'Häuser, Bäume und Flüsse entstehen…');
      await world.buildAll(scene, prog(0.58, 0.88));
      // 4. Licht, Himmel, Bewohner
      this.ui.loading(0.9, 'Die Sonne geht auf…');
      this.sky = new OW.Sky(scene, world, q);
      this.trees = new OW.Trees(world, gen, scene, q);
      this.sky.onThunder = d => setTimeout(() => { if (this.running) this.sound.play('thunder'); }, d * 1000);
      this.makeRT();
      if (saved && saved.time != null) this.sky.time = saved.time;
      if (this.sky.setWeather) this.sky.setWeather(saved && saved.weather);
      this.ui.loading(0.93, 'Die Bewohner erwachen…');
      await new Promise(r => setTimeout(r, 0));
      this.pop = new OW.Population(world, gen, scene, {
        realmColor: this.cfg.realmColor, lodDist: q.viewDist * 0.55, viewDist: q.viewDist * 0.8,
        onGreet: n => { if (!this.ui.dlgState) { n.say = this.story.greet(n); n.sayT = 2.6; } },
        touchDoor: (x, z) => this.things.touchDoor(x, z, null, 'npc'),
      });
      // 5. Spielfigur
      let sp = saved && saved.pos ? saved.pos : gen.spawn;
      // angereist über einen Grenzübergang: dort ankommen
      const en = this.opts.entry;
      if (en && en.side) { const ex = (gen.exits || []).find(e => e.side === en.side); if (ex) sp = ex.arrive; }
      // alter Spielstand: Stand man dort, wo jetzt eine fremde Burg steht, beginnt man auf ihrem Dorfplatz
      if (saved && !saved.gv && sp) for (const k of gen.kingdoms || []) {
        const c = k.castle;
        if (sp.x > c.x0 - 2 && sp.x < c.x1 + 3 && sp.z > c.z0 - 2 && sp.z < c.z1 + 3) sp = { x: k.square.x, y: gen.H[Math.floor(k.square.z) * 320 + Math.floor(k.square.x)] + 1.5, z: k.square.z, yaw: 0 };
      }
      this.inv = new OW.Inventory(saved && saved.inv);
      this.inv.onChange = () => { this.ui.setGold(this.inv.gold); this.story && this.story.check(); this.questsDirty = true; this.changed(); };
      this.makePlayer(sp, !!(saved && saved.sword));
      this.camRig = new OW.CamRig(cam);
      this.camRig.yaw = (sp.yaw || 0) + Math.PI;
      if (saved && saved.cam) Object.assign(this.camRig, saved.cam);
      this.input = new OW.Input(this.canvas);
      this.input.sens = this.prefs.sens || 1;
      this.touch = new OW.Touch(this, this.root);
      this.story = new OW.Story(this, saved && saved.story);
      this.story.check();
      // Kampf und Gegner
      this.combat = new OW.Combat(this, saved && saved.combat);
      this.refreshLook();
      this.enemies = new OW.Enemies(this, saved && saved.enemies);
      this.kingdoms = OW.Kingdoms ? new OW.Kingdoms(this, saved && saved.kingdoms) : null;
      // Truhen und Requisiten, die schon geleert sind
      if (saved) {
        // Seit den Königreichen nach Ort gespeichert. Ältere Spielstände zählten nach Nummer in der Welt ohne Königreiche:
        // diese alte Welt kurz erzeugen, um zu wissen, wo die geleerten Truhen und gesammelten Dinge lagen.
        let ck = saved.chestsAt, pk = saved.propsAt;
        if (!saved.gv && ((saved.chests || []).length || (saved.props || []).length)) {
          let old = gen;
          if (gen.kingdoms && gen.kingdoms.length) {
            this.ui.loading(0.9, 'Spielstand wird übernommen…');
            try { old = await OW.WorldGen.generate(Object.assign({}, this.cfg, { kingdoms: false }), () => {}); } catch (e) { console.warn(e); old = null; }
          }
          if (old) {
            ck = (saved.chests || []).map(i => old.ent.chests[i]).filter(Boolean).map(chestKey);
            pk = (saved.props || []).map(i => old.ent.props[i]).filter(p => p && COLLECT.has(p.type)).map(propKey);
          }
        }
        const cs = new Set(ck || []), ps = new Set(pk || []);
        for (const c of this.things.chests) if (cs.has(chestKey(c))) { c.opened = true; c.open = -1.75; }
        for (const r of [...this.things.props]) if (ps.has(propKey(r.p))) this.things.removeProp(r);
        if (saved.fog) for (let i = 0; i < this.fog.length; i++) this.fog[i] = saved.fog.charCodeAt(i >> 3) >> (i & 7) & 1;
      }
      this.ui.buildMapImage();
      this.ui.setGold(this.inv.gold);
      this.ui.renderQuests();
      this.onResize = () => { const w = window.innerWidth, h = window.innerHeight; R.setSize(w, h); cam.aspect = w / h; cam.fov = this.fov(); cam.updateProjectionMatrix(); this.sizeRT(); };
      window.addEventListener('resize', this.onResize);
      this.onLock = () => {
        if (!this.running) return;
        if (document.pointerLockElement === this.canvas) {
          if (this.touch && this.touch.active) { this.unlockIntent = true; this.input.unlock(); return; }
          this.ui.hideStart(); return;
        }
        if (this.unlockIntent) { this.unlockIntent = false; return; }
        // Esc hat die Maus freigegeben → Pause
        if (!this.ui.anyOpen()) this.openPanel('menu');
      };
      document.addEventListener('pointerlockchange', this.onLock);
      this.onVis = () => { if (document.hidden) this.save(); };
      document.addEventListener('visibilitychange', this.onVis);
      // erste Bilder vorbereiten (Shader übersetzen, bevor man losläuft)
      this.camRig.update(0.016, this.input, this.player.visualPos, this.player.vel, world, false);
      this.sky.update(0.016, this.player.pos, cam, 15);
      world.update(0, cam, this.player.pos);
      R.compile(scene, cam); cam.layers.set(1); R.compile(scene, cam); cam.layers.set(0);
      this.ui.loading(1, 'Bereit!');
      if (/[?&]debug\b/.test(location.search)) window.__ow = this;   // nur zum Testen
    }

    makePlayer(sp, sword) {
      if (this.player) { this.scene.remove(this.player.fig.root); this.player.fig.dispose(); }
      const fig = OW.Character.createHuman('player', OW.Noise.rng(7), this.cfg.realmColor, { sword, female: this.cfg.female });
      this.scene.add(fig.root);
      const old = this.player;
      this.player = new OW.Player(this.world, fig, sp);
      if (old) { this.player.pos.copy(old.pos); this.player.yaw = old.yaw; }
      this.sword = sword;
    }
    // Rüstung sichtbar machen: Figur mit den angelegten Teilen neu bauen
    refreshLook() {
      const P = this.player; if (!P || !this.combat) return;
      const old = P.fig, IT = OW.Items, eq = this.combat.eq || {};
      const gear = {};
      for (const s of IT.ARMOR_SLOTS) { const it = eq[s]; if (it) gear[s] = { mat: IT.BASES[it.b].mat, set: it.s || null, r: it.r }; }
      const fig = OW.Character.createHuman('player', OW.Noise.rng(7), this.cfg.realmColor, { sword: this.sword, female: this.cfg.female, gear });
      fig.yaw = old.yaw; fig.root.position.copy(old.root.position); fig.root.rotation.copy(old.root.rotation);
      this.scene.remove(old.root); old.dispose();
      this.scene.add(fig.root);
      P.fig = fig;
      this.combat.pf.fig = fig;
      this.combat.applyGear();
    }
    equipSword() { if (this.combat) this.combat.equipItem(this.inv.has('sword') ? 'sword' : 'w_longsword'); this.sword = true; this.changed(); }

    // ---------- Pausen, Panels ----------
    resume() {
      if (this.touch && !this.ui.start.hidden) this.touch.fullscreen();
      this.ui.hideStart();
      this.closePanels(true);
      this.paused = false;
      this.sound.ensure();
      // Maus fangen nur am PC: auf Handy/Tablet würde Chrome sonst jede Berührung oben links melden (Joystick hängt)
      if (!(this.touch && this.touch.active)) this.input.lock();
    }
    openPanel(which) {
      this.closePanels(true);
      this.paused = true;
      if (document.pointerLockElement) { this.unlockIntent = true; this.input.unlock(); }
      if (which === 'menu') this.ui.openMenu();
      if (which === 'inv') { this.ui.renderInventory(); this.ui.inv.hidden = false; }
      if (which === 'map') { this.ui.renderMap(); this.ui.map.hidden = false; }
      if (which === 'shop') { this.ui.renderShop(); this.ui.shop.hidden = false; }
      this.panel = which;
    }
    // Schmiede oder Händler öffnen (aus dem Gespräch)
    openShop(mode, npc) { this.shopCtx = { mode, npc }; this.ui.sel = null; this.ui.shopTab = null; setTimeout(() => this.openPanel('shop'), 60); }
    togglePanel(which) { if (this.panel === which) this.resume(); else this.openPanel(which); }
    closePanels(silent) {
      this.ui.closeMenu(); this.ui.inv.hidden = true; this.ui.map.hidden = true; this.ui.shop.hidden = true;
      this.panel = null;
      if (!silent) this.resume();
    }

    // ---------- Schleife ----------
    frame(now) {
      if (!this.running) return;
      this.raf = requestAnimationFrame(t => this.frame(t));
      // ein Fehler in einem Bild soll nicht das ganze Spiel anhalten
      try { this.tick(now); } catch (e) { if ((this.errs = (this.errs || 0) + 1) <= 3) console.error('[Open World]', e); this.input.endFrame(); }
    }
    tick(now) {
      // nie rückwärts (rAF-Zeitstempel können vor performance.now() liegen) und nie zu große Sprünge
      let dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      const I = this.input, ui = this.ui;
      // Tasten, die immer gehen
      if (!ui.dlgState && I.hit('Escape')) { if (this.panel) this.resume(); else if (!ui.dlgState && !this.paused && !document.pointerLockElement) this.openPanel('menu'); }
      if (I.hit('Tab') || I.hit('KeyI')) { if (!ui.dlgState && ui.start.hidden) this.togglePanel('inv'); }
      if (I.hit('KeyM')) { if (!ui.dlgState && ui.start.hidden) this.togglePanel('map'); }
      // 40 Bilder sicher gezeichnet → Absturz-Merker löschen
      if (!this.bootOk && ++this.frames > 40) { this.bootOk = true; store.del(BOOT_KEY); if (this.safe) setTimeout(() => ui.toast('🛟 Sicherer Grafikmodus: weniger Details, weil die Grafik auf diesem Gerät zuletzt abgestürzt ist. Im Menü kannst du sie wieder erhöhen.'), 1500); }
      if (this.touch) this.touch.update({ play: !this.paused, dialog: !!ui.dlgState, combat: !!this.combat, weapon: this.combat ? this.combat.weaponKind() : 'melee', target: !!this.target, tkind: this.target && this.target.kind, army: !!(this.war && this.war.army.length) });
      if (this.paused) { I.endFrame(); this.render(); return; }
      // Trefferpause: ein kurzer Ruck bei harten Treffern
      if (this.combat && this.combat.hitstop > 0) { this.combat.hitstop -= dt; dt *= 0.12; }
      this.t += dt;
      // FPS-Messung (bei Ruckeln Tipp geben)
      const F = this.fps; F.n++; F.t += dt;
      if (F.t > 1) { F.v = F.n / F.t; F.n = 0; F.t = 0; F.low = F.v < 28 ? F.low + 1 : 0; this.autoQuality(F); }

      // Gespräch
      const P = this.player;
      if (ui.dlgState) {
        P.frozen = true;
        ui.tickDialogue(dt);
        if (I.hit('KeyE') || I.hit('Space') || I.hit('Enter') || I.clicked) ui.dlgNext();
        for (let i = 0; i < 3; i++) if (I.hit('Digit' + (i + 1))) ui.dlgChoose(i);
        if (I.hit('Escape')) ui.closeDialogue();
        I.dx = 0; I.dy = 0;
      } else {
        P.frozen = false;
        if (I.hit('KeyE')) this.interact();
      }
      I.clicked = false;

      if (this.boost > 0) this.boost -= dt;
      P.speedMul = this.boost > 0 ? 1.35 : 1;
      if (this.combat) this.combat.control(dt, I, !!ui.dlgState);
      P.update(dt, I, this.camRig.yaw, ui);
      for (const e of P.events) {
        if (e === 'step') { const id = this.world.surfaceBlock(P.pos.x, P.pos.z, P.pos.y + 0.3); const d = OW.BLOCKS[id]; this.sound.play('step', d && d.sound); }
        else this.sound.play(e);
      }
      P.events.length = 0;
      this.pop.update(dt, this.sky.hour, P);
      if (this.enemies) this.enemies.update(dt);
      if (this.kingdoms) this.kingdoms.update(dt);
      if (this.combat) this.combat.update(dt);
      this.things.update(dt, this.t, P);
      this.updateBits(dt);

      // drinnen? (Dach aus Baublöcken über dem Kopf)
      const k = Math.floor(P.pos.z) * this.world.SX + Math.floor(P.pos.x);
      const roofY = this.world.roofTop[k], roofId = roofY > 0 ? this.world.data[(roofY * this.world.SZ + Math.floor(P.pos.z)) * this.world.SX + Math.floor(P.pos.x)] : 0;
      const under = roofY > P.pos.y + 1.8;
      this.indoor = under && OW.BL.BUILD[roofId] === 1;
      this.cave = under && !this.indoor && !OW.BLOCKS[roofId].leaves;
      const U = this.world.uniforms;
      U.uIndoor.value += ((this.indoor || this.cave ? 1 : 0) - U.uIndoor.value) * (1 - Math.exp(-dt * 5));
      this.sky.caveK = (this.sky.caveK || 0) + ((this.cave ? 1 : 0) - (this.sky.caveK || 0)) * (1 - Math.exp(-dt * 3));
      this.sky.cover = U.uIndoor.value;
      this.pop.rain = this.sky.wx && this.sky.wx.rain > 0.45;

      // Kamera
      let focus = P.visualPos;
      if (ui.dlgState && ui.dlgState.npc) { const n = ui.dlgState.npc.pos; focus = focus.clone().lerp(new THREE.Vector3(n.x, n.y, n.z), 0.4); }
      this.camRig.update(dt, I, focus, P.vel, this.world, this.indoor || this.cave);
      this.sky.update(dt, P.pos, this.camera, this.camRig.dist * Math.sin(this.camRig.pitch));
      this.world.update(dt, this.camera, P.visualPos);
      if (this.combat) this.combat.overlay(dt);
      this.sound.ear = P.pos;
      this.trees.update(P.pos);
      this.renderer.toneMappingExposure = this.sky.exposure || 1.05;
      // Durchblick nur, wenn wirklich etwas zwischen Kamera und Figur steht
      const occ = this.indoor || this.cave || this.occluded(P.visualPos);
      this.cutK = (this.cutK || 0) + ((occ ? 1 : 0) - (this.cutK || 0)) * (1 - Math.exp(-dt * (occ ? 14 : 5)));
      U.uCutR.value = (this.indoor ? 4.2 : 3.2) * this.cutK;

      // seltener: Ziel suchen, Orte, Geräusche
      const T = this.timers;
      if ((T.scan -= dt) <= 0) { T.scan = 0.1; this.scan(); }
      if ((T.slow -= dt) <= 0) { T.slow = 0.5; this.slowTick(); }
      if ((T.amb -= dt) <= 0) { this.ambient(0.25 - T.amb); T.amb = 0.25; }
      if ((T.save -= dt) <= 0) { T.save = 15; this.save(); }

      // Oberfläche
      if (this.questsDirty) { this.questsDirty = false; ui.renderQuests(); }
      ui.setClock(this.sky.clock, this.sky.night > 0.5, this.sky.wxIcon ? this.sky.wxIcon() : null);
      if ((T.mini -= dt) <= 0) { T.mini = 1 / 20; ui.drawMinimap(P, this.camRig.yaw, this.questTargets()); }
      this.updateMarks(dt);
      I.endFrame();
      this.render();
    }

    // ruckelt es länger, wird die Grafik von selbst eine Stufe leichter, danach die Auflösung
    autoQuality(F) {
      if (F.low < 5) return;
      F.low = 0;
      const order = ['high', 'mid', 'low'], i = order.indexOf(this.prefs.quality);
      if (i >= 0 && i < 2) { this.setQuality(order[i + 1]); this.ui.toast('🐢 Grafik automatisch auf „' + { mid: 'Mittel', low: 'Niedrig' }[order[i + 1]] + '“ gesenkt, damit es flüssig läuft.'); return; }
      const R = this.renderer, pr = R.getPixelRatio();
      if (pr > 0.62) { R.setPixelRatio(Math.max(0.6, pr * 0.85)); this.sizeRT(); }
    }
    occluded(p) {
      const W = this.world, c = this.camera.position, B = OW.BL;
      for (const dy of [0.3, 1.0, 1.7]) {
        const tx = p.x, ty = p.y + dy, tz = p.z;
        const dx = tx - c.x, dy2 = ty - c.y, dz = tz - c.z, L = Math.hypot(dx, dy2, dz);
        const n = Math.ceil(L / 0.5);
        for (let i = 2; i < n - 1; i++) {
          const k = i / n, x = c.x + dx * k, y = c.y + dy2 * k, z = c.z + dz * k;
          const id = W.get(Math.floor(x), Math.floor(y), Math.floor(z));
          if (id && (B.OPAQUE[id] || B.ROOF[id] || B.TREE[id])) return true;
        }
      }
      return false;
    }

    // ---------- Zeichnen im Kingdoms-Stil ----------
    // 1. Welt, Häuser, Bäume, Figuren (Schicht 0) in ein Bild mit Tiefe
    // 2. Umrisse aus Tiefensprüngen und Knicken darüber legen (dunkles, warmes Braun wie auf der Weltkarte)
    // 3. Pflanzen, Wasser, Glühen und Funken (Schicht 1) ohne Umriss obendrauf, mit richtiger Tiefe
    makeRT() {
      const T = THREE, R = this.renderer;
      if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); }
      const size = R.getDrawingBufferSize(new T.Vector2());
      const ext = R.extensions;
      this.rt = null;
      if (this.q.plain) return;     // sicherer Modus: ohne Umriss-Durchgang
      // Handys: 8-Bit-Puffer (manche Grafikchips können keine Halbfloat-Ziele), sonst HDR
      const hdr = this.q.name !== 'low' && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
      const tryRT = (type, samples) => {
        const t = new T.WebGLRenderTarget(size.x, size.y, { type, samples });
        t.depthTexture = new T.DepthTexture(size.x, size.y);
        t.depthTexture.type = T.UnsignedIntType;
        // prüfen, ob das Gerät in dieses Ziel zeichnen kann
        R.setRenderTarget(t);
        const gl = R.getContext(), ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        R.setRenderTarget(null);
        if (ok) return t;
        t.depthTexture.dispose(); t.dispose();
        return null;
      };
      const rt = this.rt = (hdr && tryRT(T.HalfFloatType, this.q.aa ? 4 : 0)) || tryRT(T.UnsignedByteType, this.q.aa ? 4 : 0) || tryRT(T.UnsignedByteType, 0);
      if (!rt) { console.warn('[Open World] Umriss-Durchgang nicht möglich, zeichne direkt'); return; }
      if (!this.post) {
        const mat = new T.ShaderMaterial({
          uniforms: {
            tColor: { value: null }, tDepth: { value: null }, uRes: { value: new T.Vector2() }, uNear: { value: 0.3 }, uFar: { value: 700 },
            uFog: { value: new T.Vector2(60, 140) }, uOut: { value: new T.Color('#2b1d12') }, uPx: { value: 1 },
            uSil: { value: new T.Vector2(0.012, 0.028) }, uCrease: { value: new T.Vector2(0.06, 0.14) }, uStr: { value: 0.88 },
          },
          vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          fragmentShader: `
            uniform sampler2D tColor, tDepth; uniform vec2 uRes, uFog, uSil, uCrease; uniform float uNear, uFar, uPx, uStr; uniform vec3 uOut;
            varying vec2 vUv;
            float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
            void main() {
              vec4 c = texture2D(tColor, vUv);
              float d0 = texture2D(tDepth, vUv).x;
              vec2 px = uPx / uRes;
              float zc = lin(d0);
              float zl = lin(texture2D(tDepth, vUv - vec2(px.x, 0.0)).x), zr = lin(texture2D(tDepth, vUv + vec2(px.x, 0.0)).x);
              float zu = lin(texture2D(tDepth, vUv + vec2(0.0, px.y)).x), zd = lin(texture2D(tDepth, vUv - vec2(0.0, px.y)).x);
              // Umriss nur auf dem vorderen Körper (Nachbar liegt deutlich weiter hinten)
              float far = max(max(zl, zr), max(zu, zd)) - zc;
              float sil = smoothstep(uSil.x, uSil.y, far / zc);
              // Knicke: 1/z ist auf ebenen Flächen linear → zweite Ableitung nur an Kanten ungleich 0
              float wc = 1.0 / zc;
              float lap = abs(1.0 / zl + 1.0 / zr + 1.0 / zu + 1.0 / zd - 4.0 * wc) / wc;
              float crease = smoothstep(uCrease.x, uCrease.y, lap);
              float e = max(sil, crease * 0.75) * uStr;
              e *= 1.0 - smoothstep(uFog.x, uFog.y, zc);
              if (d0 >= 0.99999) e = 0.0;
              gl_FragColor = vec4(mix(c.rgb, uOut, e), 1.0);
              gl_FragDepth = d0;
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
          depthTest: true, depthWrite: true, depthFunc: T.AlwaysDepth,
        });
        const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
        quad.frustumCulled = false;
        const scene = new T.Scene(); scene.add(quad);
        this.post = { scene, cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), mat };
      }
      const U = this.post.mat.uniforms;
      U.tColor.value = rt.texture; U.tDepth.value = rt.depthTexture;
      U.uRes.value.copy(size); U.uPx.value = Math.max(2, R.getPixelRatio() * 1.6);
    }
    sizeRT() {
      if (!this.rt) return;
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.rt.setSize(size.x, size.y);
      this.post.mat.uniforms.uRes.value.copy(size);
      this.post.mat.uniforms.uPx.value = Math.max(2, this.renderer.getPixelRatio() * 1.6);
    }
    render() {
      const R = this.renderer, cam = this.camera, scene = this.scene;
      if (!this.rt) { cam.layers.enableAll(); R.render(scene, cam); cam.layers.set(0); return; }
      const U = this.post.mat.uniforms;
      U.uNear.value = cam.near; U.uFar.value = cam.far;
      if (scene.fog) U.uFog.value.set(scene.fog.near * 0.85, scene.fog.far * 0.9);
      R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true;
      cam.layers.set(0);
      R.setRenderTarget(this.rt);
      R.render(scene, cam);
      R.setRenderTarget(null);
      R.render(this.post.scene, this.post.cam);
      R.autoClear = false;
      cam.layers.set(1);
      R.render(scene, cam);
      cam.layers.set(0);
      R.autoClear = true;
    }

    // ---------- Umgebung ----------
    slowTick() {
      const P = this.player, g = this.gen;
      // Ort bestimmen
      let loc = null;
      const v = g.village;
      if (Math.hypot(P.pos.x - v.x, P.pos.z - v.z) < v.r + 4) loc = g.names.village;
      if (!loc) {
        let best = null;
        for (const r of g.ent.regions) { const d = Math.hypot(P.pos.x - r.x, P.pos.z - r.z); if (d < r.r && (!best || r.r < best.r)) best = r; }
        if (best) loc = best.name;
      }
      if (!loc) { const z = g.zone[Math.floor(P.pos.z) * g.SX + Math.floor(P.pos.x)]; loc = (g.zoneNames && g.zoneNames[z]) || 'Wildnis'; }
      if (this.indoor) { const b = g.ent.buildings.find(b => P.pos.x >= b.x0 && P.pos.x <= b.x1 + 1 && P.pos.z >= b.z0 && P.pos.z <= b.z1 + 1); if (b) loc = b.name; }
      if (this.cave) for (const m of g.mines || []) if (Math.hypot(P.pos.x - m.x, P.pos.z - m.z) < 60) loc = m.name;
      this.ui.setLocation(loc);
      if (loc !== this.lastLoc) { this.lastLoc = loc; this.locT = 0; }
      else if ((this.locT += 0.5) === 1 && (!this.bannerShown[loc] || this.t - this.bannerShown[loc] > 90)) {
        this.bannerShown[loc] = this.t;
        if (!this.indoor) this.ui.banner(loc, loc === g.names.village && this.R ? this.R.name + ' · Gefahrenstufe ' + this.R.lvl : '');
      }
      // Orte entdecken
      for (const p of g.ent.pois) {
        if (this.story.found.has(p.id)) continue;
        if (Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < p.r && Math.abs(P.pos.y - (p.y || P.pos.y)) < 8) {
          this.story.discover(p);
          this.ui.toast(`⭐ Entdeckt: <b>${p.name}</b>`, 'found');
          this.ui.banner(p.name, p.hint ? 'Verborgener Ort entdeckt' : 'Wahrzeichen entdeckt');
          this.bannerShown[p.name] = this.t;
          this.sound.play('discover');
          this.questsDirty = true;
        }
      }
      // Karte aufdecken
      const FN = this.fogN, cs = g.SX / FN, rr = 40 / cs;
      const cx = P.pos.x / cs, cz = P.pos.z / cs;
      for (let z = Math.max(0, Math.floor(cz - rr)); z <= Math.min(FN - 1, Math.ceil(cz + rr)); z++) for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(FN - 1, Math.ceil(cx + rr)); x++) if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < rr) this.fog[z * FN + x] = 1;
    }
    ambient(dt) {
      if (!this.sound.ctx) return;
      const P = this.player, g = this.gen, SX = g.SX;
      let water = 0, trees = 0, n = 0;
      const px = Math.floor(P.pos.x), pz = Math.floor(P.pos.z);
      for (let dz = -12; dz <= 12; dz += 2) for (let dx = -12; dx <= 12; dx += 2) {
        const x = px + dx, z = pz + dz;
        if (x < 0 || z < 0 || x >= SX || z >= g.SZ) continue;
        const zn = g.zone[z * SX + x], d = Math.hypot(dx, dz);
        if (zn === 5 || (g.riverD && g.riverD[z * SX + x] < 2)) water = Math.max(water, 1 - d / 14);
        else if (zn === 3) water = Math.max(water, 0.5 * (1 - d / 14));
        if (zn === 1) trees++;
        n++;
      }
      let fire = 0;
      for (const s of this.sky.sources) if (s.kind === 'fire') fire = Math.max(fire, 1 - Math.hypot(s.x - P.pos.x, s.z - P.pos.z) / 9);
      if (this.gen.falls) water = Math.max(water, 1.3 * (1 - Math.hypot(this.gen.falls.x - P.pos.x, this.gen.falls.z - P.pos.z) / 22));
      this.sound.ambient(dt, { water: Math.max(0, Math.min(1.3, water)) * (this.indoor ? 0.3 : 1), trees: trees / n + 0.15, fire, height: Math.max(0, Math.min(1, (P.pos.y - g.WL - 18) / 30)), day: this.sky.day, night: this.sky.night, indoor: this.indoor, cave: this.cave, rain: (this.sky.wx ? this.sky.wx.rain : 0) * (this.indoor || this.cave ? 0.35 : 1), windy: this.sky.wx ? this.sky.wx.wind : 0 });
    }

    // ---------- Interaktion ----------
    scan() {
      const P = this.player, W = this.world;
      if (this.ui.dlgState) { this.target = null; this.ui.prompt(null); return; }
      const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
      const rx = P.pos.x + fx * 0.9, rz = P.pos.z + fz * 0.9, ry = P.pos.y + 0.8;
      let best = null, bd = 1e9;
      const take = (o, x, y, z, maxD) => {
        const dp = Math.hypot(x - P.pos.x, z - P.pos.z);
        if (dp > maxD || Math.abs(y - ry) > 2.2) return;
        const d = Math.hypot(x - rx, z - rz) + Math.abs(y - ry) * 0.3;
        if (d < bd) { bd = d; best = o; }
      };
      for (const n of this.pop.npcs) if (!n.hidden && n.dist < 4) take({ kind: 'npc', n, label: 'Sprechen mit ' + n.name }, n.pos.x, n.pos.y + 0.9, n.pos.z, 2.8);
      if (this.kingdoms) for (const k of this.kingdoms.talkables()) take({ kind: 'kf', f: k.f, label: k.label }, k.f.pos.x, k.f.pos.y + 0.9, k.f.pos.z, 2.8);
      for (const c of this.things.chests) if (!c.opened) take({ kind: 'chest', c, label: 'Truhe öffnen' }, c.x, c.y + 0.3, c.z, 2.2);
      for (const p of this.things.props) if (p.interact && !p.gone) take({ kind: 'prop', p, label: p.label }, p.x, p.y + 0.5, p.z, 2.5);
      const bx = Math.floor(P.pos.x), by = Math.floor(P.pos.y), bz = Math.floor(P.pos.z);
      for (let y = by - 1; y <= by + 2; y++) for (let z = bz - 2; z <= bz + 2; z++) for (let x = bx - 2; x <= bx + 2; x++) {
        const id = W.get(x, y, z), d = OW.BLOCKS[id];
        if (d && d.interact) take({ kind: 'block', x, y, z, id, label: LABEL[d.interact] || 'Nehmen' }, x + 0.5, y + 0.5, z + 0.5, 2.4);
      }
      // am Rand der Region mit Nachbarn: reisen
      const ex = this.exitNear(P.pos);
      if (ex && !best) best = { kind: 'travel', exit: ex, label: 'Reisen nach ' + ex.name + ' ➜' };
      this.target = best;
      if (!best) { this.ui.prompt(null); return; }
      let wp;
      if (best.kind === 'npc') wp = new THREE.Vector3(best.n.pos.x, best.n.pos.y + best.n.fig.height + 0.55, best.n.pos.z);
      else if (best.kind === 'kf') wp = new THREE.Vector3(best.f.pos.x, best.f.pos.y + best.f.height + 0.55, best.f.pos.z);
      else if (best.kind === 'block') wp = new THREE.Vector3(best.x + 0.5, best.y + 1.4, best.z + 0.5);
      else if (best.kind === 'travel') wp = new THREE.Vector3(P.pos.x, P.pos.y + 2.4, P.pos.z);
      else { const o = best.c || best.p; wp = new THREE.Vector3(o.x, o.y + 1.6, o.z); }
      if (best.kind === 'travel') { this.ui.prompt(best.label, null); return; }
      wp.project(this.camera);
      this.ui.prompt(best.label, { x: (wp.x + 1) / 2 * window.innerWidth, y: (1 - wp.y) / 2 * window.innerHeight });
    }
    interact() {
      const t = this.target, P = this.player;
      if (!t) return;
      const face = (x, z) => { P.yaw = Math.atan2(x - P.pos.x, z - P.pos.z); };
      if (t.kind === 'npc') {
        face(t.n.pos.x, t.n.pos.z);
        if (t.n.def.kingdom && this.kingdoms && this.kingdoms.talkCitizen(t.n)) return;
        this.openDialogue(t.n, this.story.talk(t.n));
        return;
      }
      if (t.kind === 'kf') { face(t.f.pos.x, t.f.pos.z); this.kingdoms.talk(t.f); return; }
      if (t.kind === 'travel') { this.travel(t.exit.to, { side: OW.Regions.OPP[t.exit.side] }); return; }
      if (t.kind === 'chest') {
        const c = t.c; face(c.x, c.z);
        if (this.kingdoms && !this.kingdoms.allowChest(c, () => this.openChest(c))) return;
        this.openChest(c);
        return;
      }
      if (t.kind === 'prop') {
        const p = t.p; face(p.x, p.z);
        if (p.interact === 'collect') {
          P.fig.setAction('collect', 0.8);
          this.inv.add(p.item, p.amount);
          this.things.removeProp(p);
          this.sound.play(p.item === 'wood' ? 'wood' : 'ore');
          this.spawnBits(p.x, p.y + 0.4, p.z, p.item === 'wood' ? '#8a5a2e' : '#8e8a82', 10);
          this.ui.toast(`+${p.amount} ${OW.ITEMS[p.item].icon} ${OW.ITEMS[p.item].name}`, 'item');
          this.changed();
        } else if (p.interact === 'board') this.openDialogue({ name: 'Aushang', title: 'Dorfplatz von ' + this.gen.names.village, pos: new THREE.Vector3(p.x, p.y, p.z), fake: true }, { pages: this.boardText() });
        else if (p.interact === 'sign') this.openDialogue({ name: 'Schild', title: '', pos: new THREE.Vector3(p.x, p.y, p.z), fake: true }, { pages: ['„' + (p.p.text || '…') + '“'] });
        else if (p.interact === 'well') { this.sound.play('well'); P.fig.setAction('collect', 0.8); this.ui.toast('💧 Das Wasser ist eiskalt und klar. Erfrischend!'); }
        else if (p.interact === 'fire') {
          if (this.sky.night > 0.4) { this.ui.toast('🔥 Ihr rastet am Feuer, bis der Morgen graut…'); this.fadeTo(() => { this.sky.time = 0.27; }); }
          else this.ui.toast('🔥 Das Feuer knistert gemütlich. Nachts könntet Ihr hier bis zum Morgen rasten.');
        }
        return;
      }
      if (t.kind === 'block') {
        const d = OW.BLOCKS[t.id], X = OW.B;
        face(t.x + 0.5, t.z + 0.5);
        P.fig.setAction('collect', 0.8);
        let item = null, n = 1, to = 0, col = '#7fd0ff';
        if (d.interact === 'herb') { item = 'herb'; col = '#7fd0ff'; }
        else if (d.interact === 'mushroom') { item = 'mushroom'; col = '#c84a3a'; }
        else if (d.interact === 'berry') { item = 'berry'; n = 2; to = X.BUSH; col = '#4a5ad8'; }
        else if (d.interact === 'ore') { item = 'iron'; to = X.STONE; col = '#b07a55'; }
        this.setBlock(t.x, t.y, t.z, to);
        this.inv.add(item, n);
        this.sound.play(item === 'iron' ? 'ore' : 'pick');
        this.spawnBits(t.x + 0.5, t.y + 0.5, t.z + 0.5, col, 10);
        this.ui.toast(`+${n} ${OW.ITEMS[item].icon} ${OW.ITEMS[item].name}`, 'item');
      }
    }
    // ---------- Reisen ----------
    // Grenzübergang in der Nähe? (am Rand der Region, auf einer Seite mit Nachbarn)
    exitNear(p) {
      const g = this.gen, m = 3.2;
      for (const e of g.exits || []) {
        const d = e.side === 'N' ? p.z : e.side === 'S' ? g.SZ - p.z : e.side === 'W' ? p.x : g.SX - p.x;
        if (d < m) return e;
      }
      return null;
    }
    inFight() { const C = this.combat; return !!(this.enemies && C && (this.enemies.active.some(e => e.alive && e.target === C.pf && e.dist < 30) || (this.enemies.dragon && this.enemies.dragon.alive && this.enemies.dragon.target === C.pf))); }
    travel(id, entry) {
      if (this.traveling || !OW.Regions.byId[id]) return;
      if (this.inFight()) { this.ui.toast('⚔️ Mitten im Kampf könnt Ihr nicht reisen!', 'warn'); return; }
      this.traveling = true;
      this.save();
      const W = this.wsave; W.region = id; W.pos = null; W.cam = null;
      store.set(this.saveKey, JSON.stringify(W));
      this.sound.play('step');
      const f = this.root.querySelector('.ow-fade');
      f.classList.add('on');
      setTimeout(() => this.quit(false, { region: id, entry }), 700);
    }
    // Schnellreise über die Weltkarte: in eine schon besuchte Region (oder hier zurück ins Dorf)
    fastTravel(id) {
      if (this.inFight()) { this.ui.toast('⚔️ Mitten im Kampf könnt Ihr nicht reisen!', 'warn'); return false; }
      if (this.R && id === this.R.id) {
        const sp = this.gen.spawn;
        this.closePanels(true);
        this.fadeTo(() => { this.player.pos.set(sp.x, sp.y, sp.z); this.player.vel.set(0, 0, 0); this.player.yaw = sp.yaw || 0; this.camRig.yaw = (sp.yaw || 0) + Math.PI; });
        setTimeout(() => this.resume(), 950);
        return true;
      }
      if (!this.visited.has(id)) return false;
      this.travel(id, { fast: true });
      return true;
    }

    setBlock(x, y, z, id) {
      this.world.set(x, y, z, id);
      this.changes.set(x + ',' + y + ',' + z, [x, y, z, id]);
      this.changed();
    }
    boardText() {
      const S = this.story, lines = [];
      for (const [id, d] of Object.entries(S.defs)) {
        if (id === 'arrival') continue;
        const giver = S.npc(d.giver);
        if (S.available(id)) lines.push(`• ${d.title} – ${giver ? giver.title + ' ' + giver.name : 'jemand im Dorf'} sucht Hilfe.`);
      }
      const pages = ['AUSHANG\n' + (lines.length ? lines.join('\n') : (S.status('arrival') !== 'done' ? '• Neu im Dorf? Meldet Euch beim Dorfvorsteher!' : '• Keine neuen Aushänge.'))];
      pages.push(['Ein Zettel: „Wer hat meinen Hund gesehen? Er liegt meist am Brunnen.“', 'Ein Zettel: „Markttag ist jeden Tag. Außer, wenn es regnet.“', 'Ein Zettel: „Vorsicht vor den Wölfen im Wald!“'][Math.floor(Math.random() * 3)]);
      return pages;
    }
    openChest(c) {
      const P = this.player;
      if (c.opened) return;
      P.fig.setAction('open', 0.6);
      c.opened = true;
      const L = c.loot || {}, parts = [];
      if (L.gold) { this.inv.add('gold', L.gold); parts.push(`${L.gold} 🪙`); }
      if (L.item) { this.inv.add(L.item, 1); const it = OW.ITEMS[L.item]; parts.push(`${it.icon} ${it.name}`); }
      // Ausrüstung: in bewachten Truhen und an besonderen Orten öfter und besser
      const lvl = this.gen.lvl || 1, IT = OW.Items;
      const special = c.guarded || c.poi || (c.loot && c.loot.kingdom);
      if (Math.random() < (special ? 0.8 : 0.35)) {
        const it = IT.roll(lvl, this.R ? this.R.id : '', { min: special ? 1 : 0, luck: special ? 1 : 0 });
        if (it && this.inv.addGear(it)) parts.push(`${IT.icon(it)} <b style="color:${IT.color(it)}">${IT.name(it)}</b>`);
        else if (it) this.combat.drop(c.x, c.y + 1, c.z, 'gear', null, 1, it);
      }
      this.ui.toast(`🧰 Truhe: ${parts.join(' · ') || 'leer'}`, 'loot');
      this.sound.play('chest');
      this.spawnBits(c.x, c.y + 0.6, c.z, '#ffd36a', 14);
      if (c.poi) { const p = this.gen.ent.pois.find(p => p.id === c.poi); if (p && this.story.discover(p)) { this.ui.toast(`⭐ Entdeckt: <b>${p.name}</b>`, 'found'); this.questsDirty = true; } }
      this.changed();
    }
    openDialogue(npc, d) {
      if (!npc.fake) { npc.talking = true; npc.say = null; }
      this.sound.play('talk');
      this.ui.dialogue(npc, d, () => { if (!npc.fake) npc.talking = false; this.questsDirty = true; });
    }
    useItem(id) {
      if (!this.inv.has(id)) return;
      const it = OW.ITEMS[id];
      if (it && it.gear) { this.combat.equipItem(id); return; }
      this.inv.take(id, 1);
      const heal = { potion: 60, bread: 25, fish: 20, berry: 6, mushroom: 10, egg: 8 }[id] || 0;
      if (heal && this.combat) this.combat.heal(heal);
      if (id === 'potion') { this.sound.play('drink'); this.ui.toast('🧪 Ihr fühlt Euch stark und leicht: +60 Leben, und eine Weile lauft Ihr schneller!'); this.boost = 60; }
      else { this.sound.play('eat'); this.ui.toast(`${it.icon} Lecker! +${heal} Leben`); }
    }
    fadeTo(fn) {
      const f = this.root.querySelector('.ow-fade');
      f.classList.add('on');
      setTimeout(() => { fn(); f.classList.remove('on'); }, 900);
    }

    // ---------- Partikel beim Sammeln ----------
    spawnBits(x, y, z, color, n) {
      if (!this.bitGeo) this.bitGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(this.bitGeo, mat);
        m.position.set(x, y, z);
        this.scene.add(m);
        this.bits.push({ m, mat, v: new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 3), life: 0.7 + Math.random() * 0.3 });
      }
    }
    updateBits(dt) {
      for (let i = this.bits.length - 1; i >= 0; i--) {
        const b = this.bits[i];
        b.life -= dt; b.v.y -= 9 * dt;
        b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 5; b.m.rotation.y += dt * 4;
        b.m.material.opacity = Math.min(1, b.life * 2);
        if (b.life <= 0) { this.scene.remove(b.m); this.bits.splice(i, 1); if (!this.bits.some(o => o.mat === b.mat)) b.mat.dispose(); }
      }
    }

    // ---------- Zeichen über Köpfen ----------
    questTargets() {
      const out = [];
      for (const a of this.story.active()) { const t = this.story.target(a.id); if (t) out.push({ x: t.x, z: t.z, sym: a.step.type === 'talk' ? '?' : '!' }); }
      return out;
    }
    updateMarks(dt) {
      const P = this.player, list = [];
      for (const n of this.pop.npcs) {
        if (n.hidden || n.dist > 30 || !n.fig.root.visible) continue;
        if (n.sayT > 0) n.sayT -= dt; else n.say = null;
        const sym = this.story.markFor(n);
        const tg = this.target && this.target.n === n;
        const near = n.dist < 7 && !tg;
        if (!sym && !near && !n.say) continue;
        if (tg && !n.say) continue;
        list.push({ key: 'n' + n.i, x: n.pos.x, y: n.pos.y + n.fig.height + 0.45, z: n.pos.z, sym, name: near ? n.name : null, say: n.say, alpha: n.dist > 22 ? Math.max(0, (30 - n.dist) / 8) : 1 });
      }
      this.ui.updateMarks(this.camera, list);
    }

    // ---------- Speichern ----------
    changed() { this.dirtySave = true; }
    save() {
      if (!this.player || !this.story) return;
      const P = this.player, rid = this.R ? this.R.id : 'x';
      const fog = []; for (let i = 0; i < this.fog.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b |= this.fog[i + j] << j; fog.push(String.fromCharCode(b)); }
      const W = this.wsave = this.wsave || { regions: {} };
      W.regions = W.regions || {};
      this.visited.add(rid);
      // was nur diese Region betrifft
      W.regions[rid] = {
        story: this.story.toJSON(), enemies: this.enemies && this.enemies.toJSON(), kingdoms: this.kingdoms && this.kingdoms.toJSON(),
        chestsAt: this.things.chests.filter(c => c.opened).map(chestKey), propsAt: this.things.props.filter(p => p.gone).map(p => propKey(p.p)),
        blocks: [...this.changes.values()], fog: fog.join(''), at: Date.now(),
      };
      // was überall gilt
      const done = Object.values(W.regions).reduce((n, r) => n + Object.values((r.story && r.story.quests) || {}).filter(q => q.done).length, 0);
      const found = Object.values(W.regions).reduce((n, r) => n + ((r.story && r.story.found) || []).length, 0);
      Object.assign(W, {
        v: 3, gv: 2, region: rid, pos: { x: P.pos.x, y: P.pos.y + 0.05, z: P.pos.z, yaw: P.yaw }, cam: { yaw: this.camRig.yaw, pitch: this.camRig.pitch, want: this.camRig.want },
        time: this.sky.time, weather: this.sky.weatherState ? this.sky.weatherState() : null, inv: this.inv.toJSON(), sword: this.sword,
        combat: this.combat && this.combat.toJSON(), visited: [...this.visited],
        meta: { name: this.R ? this.R.name : 'Kontinent', info: `${this.visited.size}/12 Regionen · ${found} Orte · ${done} Aufgaben`, at: Date.now() },
      });
      store.set(this.saveKey, JSON.stringify(W));
      this.dirtySave = false;
    }
    resetSave() { store.del(this.saveKey); this.quit(true); }

    setQuality(name) {
      const q = QUALITY[name]; if (!q) return;
      this.prefs.quality = name; this.savePrefs();
      Object.assign(this.q, q, { plain: false });
      const R = this.renderer;
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixel));
      const sun = this.sky.sun;
      const shadowsWere = R.shadowMap.enabled;
      R.shadowMap.enabled = q.shadows > 0; sun.castShadow = q.shadows > 0;
      if (q.shadows) { if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(q.shadows, q.shadows); }
      // Lichtpool anpassen
      while (this.sky.pool.length > q.lights) { const l = this.sky.pool.pop(); this.scene.remove(l); l.dispose && l.dispose(); }
      while (this.sky.pool.length < q.lights) { const l = new THREE.PointLight('#ffb35a', 0, 13, 1.6); l.layers.enableAll(); this.scene.add(l); this.sky.pool.push(l); }
      this.makeRT();
      this.sky.assignT = 0;
      if (shadowsWere !== R.shadowMap.enabled || true) this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
      this.pop.lodDist = q.viewDist * 0.55; this.pop.viewDist = q.viewDist * 0.8;
      this.ui.toast('Grafik: ' + { low: 'Niedrig', mid: 'Mittel', high: 'Hoch' }[name]);
    }

    // ---------- Beenden ----------
    quit(restart, travel) {
      if (this.quitting) return;
      this.quitting = true;
      if (this.world && !restart && !travel) this.save();
      this.running = false;
      cancelAnimationFrame(this.raf);
      try {
        this.input && this.input.dispose();
        this.touch && this.touch.dispose();
        if (!this.lostCtx) store.del(BOOT_KEY);
        document.removeEventListener('pointerlockchange', this.onLock);
        document.removeEventListener('visibilitychange', this.onVis);
        window.removeEventListener('resize', this.onResize);
        this.enemies && this.enemies.dispose(); this.combat && this.combat.dispose();
        this.pop && this.pop.dispose(); this.things && this.things.dispose(); this.sky && this.sky.dispose(); this.world && this.world.dispose();
        this.trees && this.trees.dispose();
        if (this.rt) { this.rt.depthTexture.dispose(); this.rt.dispose(); }
        if (this.post) { this.post.mat.dispose(); this.post.scene.children[0].geometry.dispose(); }
        this.player && this.player.fig.dispose();
        this.bitGeo && this.bitGeo.dispose();
        this.tex && [this.tex.atlas, this.tex.emissive, this.tex.water].forEach(t => t && t.dispose());
        this.sound.dispose();
        if (this.canvas && this.onCtxLost) this.canvas.removeEventListener('webglcontextlost', this.onCtxLost);
        const shared = this.opts.shared;
        if (this.renderer && travel && shared && !shared.lost) { this.renderer.renderLists.dispose(); this.canvas.remove(); }
        else if (this.renderer) { this.renderer.dispose(); this.renderer.forceContextLoss(); if (shared) shared.renderer = null; }
      } catch (e) { console.warn(e); }
      this.root.remove();
      if (window.__ow === this) delete window.__ow;
      this.opts.onExit && this.opts.onExit(restart, travel);
    }
  }

  OW.Game = Game;
  OW.QUALITY = QUALITY;
})(window.OW = window.OW || {});
