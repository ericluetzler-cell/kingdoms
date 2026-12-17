/* Kingdoms Open World – Einstieg.
   Wird mit dem Hauptspiel geladen, ist aber winzig: Three.js und alle Open-World-Dateien werden erst geholt,
   wenn man den Modus wirklich öffnet. Bietet:
     OpenWorld.panel(el, profile)   – füllt das Panel im Hauptmenü
     OpenWorld.launch(options)      – betritt den Kontinent (feste Karte, für alle gleich; Spielstand für alle Regionen) */
(function () {
  'use strict';
  const me = document.currentScript;
  const V = (me && /[?&]v=([^&]+)/.exec(me.src) || [])[1] || '1';
  const BASE = me ? me.src.replace(/loader\.js.*$/, '') : 'openworld/';
  const FILES = ['noise', 'blocks', 'textures', 'mesher', 'world', 'structures', 'regions', 'worldgen', 'sky', 'character', 'player', 'npc', 'entities', 'trees', 'items', 'quests', 'ui', 'sound', 'touch', 'combat', 'enemies', 'kingdoms', 'game'];
  const THREE_URLS = ['https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', 'https://unpkg.com/three@0.170.0/build/three.module.min.js'];
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* egal */ } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* egal */ } } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  let loading = null;
  // Aussehen gleich mitladen (klein, betrifft nur .ow-*-Elemente)
  function css() {
    if (document.querySelector('link[data-ow]')) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'openworld.css?v=' + V; l.dataset.ow = '1';
    document.head.appendChild(l);
  }
  css();
  function script(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Datei fehlt: ' + src)); document.head.appendChild(s); });
  }
  // 3D-Prüfung: liefert null (alles gut) oder eine verständliche Erklärung samt Grund vom Browser
  function probeGL() {
    const tryCtx = (kind) => {
      let msg = '';
      try {
        const c = document.createElement('canvas');
        c.addEventListener('webglcontextcreationerror', e => { msg = e.statusMessage || msg; }, false);
        const gl = c.getContext(kind) || c.getContext(kind, { failIfMajorPerformanceCaveat: false, powerPreference: 'low-power' });
        if (gl) { const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); return { ok: true }; }
      } catch (e) { msg = msg || (e && e.message) || ''; }
      return { ok: false, msg };
    };
    const g2 = tryCtx('webgl2');
    if (g2.ok) return null;
    const g1 = tryCtx('webgl');
    const reason = g2.msg || g1.msg;
    const ua = navigator.userAgent;
    const android = /Android/i.test(ua), ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const inApp = /; wv\)|FBAN|FBAV|Instagram|WhatsApp|Line\/|TikTok|GSA\//i.test(ua);
    let text;
    if (!g1.ok && !ios) try { localStorage.setItem('kingdoms-ow-gpulost', String(Date.now())); } catch (e) { /* egal */ }
    if (!g1.ok && !ios) text = 'Der Browser hat die 3D-Grafik für diese Seite gesperrt, weil sie vorhin abgestürzt ist. So klappt es wieder: Chrome ganz beenden – in den Handy-Einstellungen unter Apps → Chrome → „Beenden erzwingen“ (Wegwischen reicht oft nicht) – oder das Handy neu starten. Danach startet die Welt im sicheren Grafikmodus, damit es nicht wieder passiert.';
    else if (ios) text = 'Dein Browser kann keine 3D-Grafik (WebGL 2). Bitte iOS aktualisieren – ab iOS 15 klappt es.';
    else text = 'Dein Browser kann nur alte 3D-Grafik (WebGL 1), die Open World braucht WebGL 2. Bitte Chrome aktualisieren oder einen anderen Browser probieren.';
    if (inApp) text = 'Du hast Kingdoms in einer App geöffnet (z. B. WhatsApp). Öffne den Link bitte direkt in Chrome (⋮ → „Im Browser öffnen“). ' + text;
    return text + (reason ? ' (Grund vom Browser: ' + reason + ')' : '');
  }
  function load(progress) {
    if (loading) return loading;
    loading = (async () => {
      css();
      // Kann das Gerät überhaupt WebGL 2? Wenn nicht: genau sagen, woran es liegt
      // Nur merken, nicht abbrechen: manche Handys melden hier fälschlich „kein 3D“, obwohl es geht.
      // Erst wenn das Spiel die Grafik wirklich nicht öffnen kann, zeigt es diese Erklärung.
      window.OW = window.OW || {};
      window.OW.glWhy = probeGL();
      if (!window.THREE) {
        let err = null;
        for (const u of THREE_URLS) { try { const m = await import(u); window.THREE = m; break; } catch (e) { err = e; } }
        if (!window.THREE) throw new Error('3D-Engine konnte nicht geladen werden (Internet?). ' + (err && err.message || ''));
      }
      progress && progress(0.4);
      for (let i = 0; i < FILES.length; i++) { await script(BASE + FILES[i] + '.js?v=' + V); progress && progress(0.4 + 0.6 * (i + 1) / FILES.length); }
    })();
    loading.catch(() => { loading = null; });
    return loading;
  }

  // ---------- Welt aus Einstellungen ----------
  const BIOMES = [['plain', '🌾', 'Wiesen'], ['forest', '🌲', 'Wald'], ['mountain', '⛰️', 'Gebirge'], ['desert', '🏜️', 'Wüste'], ['snow', '❄️', 'Schnee']];
  const SETTLE = [['village', 'Dorf'], ['town', 'Stadt'], ['capital', 'Hauptstadt']];
  const BIOME_NAME = Object.fromEntries(BIOMES.map(b => [b[0], b[2]]));

  // Provinz der Strategiekarte → Einstellungen für den Weltgenerator
  function fromProvince(p, owner, mine) {
    const blds = [];
    if (p.building) blds.push(p.building);
    const settlement = p.capital || p.throne ? 'capital' : (p.building === 'market' || p.building === 'fort' || (p.pop || 0) >= 14 || p.walls) ? 'town' : 'village';
    return {
      biome: p.terrain, river: !!p.river, coast: !!p.coast, settlement, buildings: blds, walls: !!p.walls,
      lair: p.lair || null, wonder: p.wonder || null, pop: p.pop || 6, troops: p.troops || 2,
      names: { village: p.villageName || p.name, castle: 'Burg ' + p.name },
      ore: !!p.ore,
    };
  }

  const WORLD_KEY = 'kingdoms-ow-welt';
  // ein WebGL-Kontext für alle Regionen (Reisen ohne neue Grafik – wichtig für Handys)
  const shared = { renderer: null, lost: false };
  // Spielstand des Kontinents; beim ersten Mal Inventar und Ausrüstung aus der zuletzt gespielten alten Welt mitnehmen
  function worldSave() {
    let W = null;
    try { W = JSON.parse(store.get(WORLD_KEY) || 'null'); } catch (e) { W = null; }
    if (W) return W;
    let best = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!/^kingdoms-ow-(w|p)/.test(k)) continue;
        const d = JSON.parse(localStorage.getItem(k) || 'null');
        if (d && d.meta && d.inv && (!best || (d.meta.at || 0) > (best.meta.at || 0))) best = d;
      }
    } catch (e) { /* egal */ }
    if (!best) return null;
    W = { v: 3, gv: 2, region: OW.Regions.startFor(), inv: best.inv, combat: best.combat, sword: best.sword, time: best.time, visited: [], regions: {}, migrated: true,
      meta: { name: 'Kontinent', info: 'Ausrüstung aus „' + (best.meta.name || 'alter Welt') + '“ übernommen', at: Date.now() } };
    store.set(WORLD_KEY, JSON.stringify(W));
    return W;
  }
  // Region → Einstellungen für den Weltgenerator
  function regionCfg(R) {
    const pop = { capital: 20, town: 14, village: 8, hamlet: 5 }[R.scale] || 8;
    return { seed: R.seed, biome: R.biome, settlement: R.scale, region: R, wonder: R.wonder || null, walls: !!R.walls, kingdoms: true, coast: !!R.coast,
      pop, troops: R.scale === 'village' || R.scale === 'hamlet' ? 3 : 6, names: { village: R.vname, castle: R.cname || ('Burg ' + R.vname) } };
  }

  async function launch(o) {
    const pr = o.profile || {};
    const travelling = !!o.entry;
    // Kingdoms ausblenden (nichts wird verändert, nur versteckt) und Musik weiterlaufen lassen
    const hidden = o._hidden || [...document.querySelectorAll('body > *')].filter(e => !e.hidden && e.tagName !== 'SCRIPT' && e.tagName !== 'LINK' && e.tagName !== 'STYLE' && !e.classList.contains('ow-root') && getComputedStyle(e).display !== 'none' && !/^svg$/i.test(e.tagName));
    const prev = o._prev || hidden.map(e => [e, e.style.getPropertyValue('display'), e.style.getPropertyPriority('display')]);
    const boot = document.createElement('div');
    boot.className = 'ow-boot';
    boot.innerHTML = '<div><b>🌍 Open World</b><span>Lade 3D-Engine…</span><i><u></u></i></div>';
    boot.style.cssText = 'position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:#0e1219;color:#f1ebdd;font-family:Cinzel,serif';
    document.body.appendChild(boot);
    const bar = boot.querySelector('u');
    if (bar) bar.style.cssText = 'display:block;height:100%;width:0;background:#e8b64c;transition:width .2s';
    const iw = boot.querySelector('i'); if (iw) iw.style.cssText = 'display:block;width:240px;height:6px;margin-top:14px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden';
    const box = boot.querySelector('div'); if (box) box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;font-size:1.4rem';
    const restore = () => { for (const [e, v, p] of prev) { if (v) e.style.setProperty('display', v, p); else e.style.removeProperty('display'); } document.documentElement.classList.remove('ow-on'); };
    try {
      await load(p => { if (bar) bar.style.width = Math.round(p * 100) + '%'; });
    } catch (e) {
      // Fehler stehen lassen, bis man ihn gelesen hat
      boot.querySelector('span').textContent = '⚠️ ' + e.message;
      boot.querySelector('span').style.cssText = 'max-width:86vw;text-align:center;font:15px/1.4 sans-serif';
      const back = document.createElement('button'); back.textContent = 'Zurück'; back.className = 'primary';
      back.style.cssText = 'margin-top:14px;padding:8px 22px;font-size:16px';
      back.onclick = () => { boot.remove(); restore(); o.onExit && o.onExit(); };
      boot.querySelector('div').appendChild(back);
      return;
    }
    const RG = window.OW.Regions;
    const W = worldSave();
    const R = RG.byId[o.region] || RG.byId[W && W.region] || RG.byId[RG.startFor()];
    if (travelling) boot.querySelector('span').textContent = 'Reise nach ' + R.name + '…';
    const cfg = regionCfg(R);
    const own = true;
    cfg.realmColor = pr.color || '#e8b64c';
    // König oder Königin: aus dem Open-World-Menü, wenn der Aufruf (z. B. aus einer Provinz) nichts sagt
    let menuF = false; try { menuF = !!JSON.parse(store.get('kingdoms-ow-menu') || '{}').female; } catch (e) { /* egal */ }
    cfg.female = pr.female != null ? !!pr.female : menuF;
    cfg.realm = { name: pr.realm || '', own, address: 'Majestät', ruler: null, title: null, ownerName: '' };
    for (const e of hidden) e.style.setProperty('display', 'none', 'important');
    document.documentElement.classList.add('ow-on');
    const game = new window.OW.Game({
      cfg, region: R.id, entry: o.entry || null, shared, saveId: 'welt', title: R.name, subtitle: R.vname + ' · Gefahrenstufe ' + R.lvl,
      launchInfo: { region: R.id, profile: { female: cfg.female } },
      onExit: (restart, travel) => {
        if (travel) { launch(Object.assign({}, o, { region: travel.region, entry: travel.entry, _hidden: hidden, _prev: prev })); return; }
        restore();
        if (restart) { launch(Object.assign({}, o, { region: null, entry: null })); return; }
        o.onExit && o.onExit();
      },
    });
    setTimeout(() => boot.remove(), travelling ? 400 : 0);
    game.start();
    return game;
  }

  // ---------- Panel im Hauptmenü ----------
  function panel(el, profile) {
    const prefs = Object.assign({ female: false }, JSON.parse(store.get('kingdoms-ow-menu') || '{}'));
    const save = () => store.set('kingdoms-ow-menu', JSON.stringify(prefs));
    const MAP = [['frostmark', '❄️', 'Frostmark'], ['eisenzinnen', '⛏️', 'Eisenzinnen'], ['drachenkamm', '🐉', 'Drachenkamm'], ['weisstann', '🌲', 'Weißtannwald'],
      ['dunkelwald', '🌳', 'Dunkelwald'], ['kronland', '👑', 'Kronland'], ['grenzmark', '⚔️', 'Grenzmark'], ['aschelande', '💀', 'Aschelande'],
      ['nebelsumpf', '🐸', 'Nebelsumpf'], ['goldfelder', '🌾', 'Goldfelder'], ['kueste', '⚓', 'Sonnenküste'], ['gluthwueste', '🏜️', 'Glutwüste']];
    const render = () => {
      let W = null; try { W = JSON.parse(store.get(WORLD_KEY) || 'null'); } catch (e) { W = null; }
      const vis = new Set(W && W.visited || []);
      el.innerHTML = `<div class="phead"><button class="back" data-go="main">← Zurück</button><h2>🌍 Open World</h2></div>
        <div class="setup-grid ow-setup">
          <div class="setup-opts">
            <div class="opt"><span class="olabel">Deine Figur</span><div class="seg" data-k="female"><button class="${!prefs.female ? 'on' : ''}" data-v="0">👑 König</button><button class="${prefs.female ? 'on' : ''}" data-v="1">👑 Königin</button></div></div>
            <div class="opt"><span class="olabel">Der Kontinent</span><div class="ow-conti">${MAP.map(([id, i, n]) => `<span class="${vis.has(id) ? 'seen' : ''}${W && W.region === id ? ' here' : ''}" title="${esc(n)}">${i}<small>${esc(n)}</small></span>`).join('')}</div></div>
            ${W && W.meta ? `<div class="opt"><span class="olabel">Spielstand</span><div class="ow-saves"><button data-ow-act="go"><b>▶ Weiterspielen – ${esc(W.meta.name || '')}</b><small>${esc(W.meta.info || '')}</small></button></div></div>` : ''}
          </div>
          <div class="preview ow-pv">
            <div class="ow-pv-art"><span>🏰</span><span>🌲</span><span>🏔️</span><span>🌊</span><span>🐉</span></div>
            <p class="pv-desc">Ein <b>ganzer Kontinent in echtem 3D</b> – für alle Spieler derselbe: zwölf Regionen mit Wäldern, Gebirgen, Minen, Schneefeldern, Sümpfen, Wüste, Küste, verlassenen Dörfern, fremden Königreichen und einer Drachenhöhle. Wetter, Tag und Nacht, Gegner, die mit jeder Region stärker werden. An den Grenzsteinen am Rand reist du weiter.</p>
            <div class="ow-pv-keys"><span><kbd>WASD</kbd> Laufen</span><span><kbd>Maus</kbd> Kamera</span><span><kbd>Shift</kbd> Sprint</span><span><kbd>Leertaste</kbd> Springen</span><span><kbd>E</kbd> Interagieren</span><span><kbd>M</kbd> Karte</span></div>
            ${matchMedia('(pointer: coarse)').matches ? '<p class="hint">📱 Auf Handy und Tablet steuerst du mit dem Daumen: links laufen, rechts wischen für die Kamera. Am besten im Querformat.</p>' : ''}
          </div>
        </div>
        <div class="pfoot">${W ? '<button data-ow-act="new">Neu beginnen</button>' : ''}<button class="primary big" data-ow-act="go">🌍 ${W ? 'Weiterspielen' : 'Kontinent betreten'}</button></div>`;
    };
    if (!el.dataset.owBound) {
      el.dataset.owBound = '1';
      el.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const seg = b.closest('.seg[data-k]');
        if (seg) { prefs.female = b.dataset.v === '1'; save(); render(); window.Sound && Sound.play('click'); return; }
        if (b.dataset.owAct === 'new') {
          if (!confirm('Den gesamten Fortschritt auf dem Kontinent löschen und ganz neu beginnen?')) return;
          store.del(WORLD_KEY); render(); return;
        }
        if (b.dataset.owAct === 'go') {
          window.Sound && Sound.play('select');
          launch({ profile: Object.assign({}, el._profile, { female: prefs.female }), onExit: () => render() });
        }
      });
    }
    el._profile = profile || {};
    render();
  }

  window.OpenWorld = { panel, launch, load, fromProvince, BIOME_NAME };
})();
