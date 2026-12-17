/* Kingdoms Open World – Einstieg.
   Wird mit dem Hauptspiel geladen, ist aber winzig: Three.js und alle Open-World-Dateien werden erst geholt,
   wenn man den Modus wirklich öffnet. Bietet:
     OpenWorld.panel(el, profile)   – füllt das Panel im Hauptmenü
     OpenWorld.launch(options)      – startet eine Welt (frei gewählt oder aus einer Provinz der Strategiekarte) */
(function () {
  'use strict';
  const me = document.currentScript;
  const V = (me && /[?&]v=([^&]+)/.exec(me.src) || [])[1] || '1';
  const BASE = me ? me.src.replace(/loader\.js.*$/, '') : 'openworld/';
  const FILES = ['noise', 'blocks', 'textures', 'mesher', 'world', 'structures', 'worldgen', 'sky', 'character', 'player', 'npc', 'entities', 'trees', 'quests', 'ui', 'sound', 'touch', 'combat', 'enemies', 'kingdoms', 'game'];
  const THREE_URLS = ['https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', 'https://unpkg.com/three@0.170.0/build/three.module.min.js'];
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* egal */ } } };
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

  async function launch(o) {
    const pr = o.profile || {};
    const cfg = Object.assign({ seed: o.seed >>> 0 }, o.world);
    const own = o.owner ? !!o.owner.me : true;
    cfg.realmColor = (o.owner && !own ? o.owner.color : pr.color) || '#e8b64c';
    cfg.female = !!pr.female;
    cfg.realm = {
      name: pr.realm || '', own, address: pr.female ? 'Majestät' : 'Majestät',
      ruler: o.owner && !own ? o.owner.name : null, title: o.owner && !own ? (o.owner.realm ? 'Herrschaft über ' + o.owner.realm : 'Herrschaft dieser Provinz') : null,
      ownerName: o.owner ? o.owner.name : '',
    };
    if (!o.owner || own) cfg.realm.ruler = null;
    // Kingdoms ausblenden (nichts wird verändert, nur versteckt) und Musik weiterlaufen lassen
    const hidden = [...document.querySelectorAll('body > *')].filter(e => !e.hidden && e.tagName !== 'SCRIPT' && e.tagName !== 'LINK' && e.tagName !== 'STYLE' && !e.classList.contains('ow-root') && getComputedStyle(e).display !== 'none' && !/^svg$/i.test(e.tagName));
    const boot = document.createElement('div');
    boot.className = 'ow-boot';
    boot.innerHTML = '<div><b>🌍 Open World</b><span>Lade 3D-Engine…</span><i><u></u></i></div>';
    boot.style.cssText = 'position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:#0e1219;color:#f1ebdd;font-family:Cinzel,serif';
    document.body.appendChild(boot);
    const bar = boot.querySelector('u');
    if (bar) bar.style.cssText = 'display:block;height:100%;width:0;background:#e8b64c;transition:width .2s';
    const iw = boot.querySelector('i'); if (iw) iw.style.cssText = 'display:block;width:240px;height:6px;margin-top:14px;border-radius:3px;background:rgba(255,255,255,.12);overflow:hidden';
    const box = boot.querySelector('div'); if (box) box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;font-size:1.4rem';
    const prev = hidden.map(e => [e, e.style.getPropertyValue('display'), e.style.getPropertyPriority('display')]);
    const restore = () => { for (const [e, v, p] of prev) { if (v) e.style.setProperty('display', v, p); else e.style.removeProperty('display'); } document.documentElement.classList.remove('ow-on'); };
    try {
      await load(p => { if (bar) bar.style.width = Math.round(p * 100) + '%'; });
    } catch (e) {
      // Fehler stehen lassen, bis man ihn gelesen hat
      boot.querySelector('span').textContent = '⚠️ ' + e.message;
      boot.querySelector('span').style.cssText = 'max-width:86vw;text-align:center;font:15px/1.4 sans-serif';
      const back = document.createElement('button'); back.textContent = 'Zurück'; back.className = 'primary';
      back.style.cssText = 'margin-top:14px;padding:8px 22px;font-size:16px';
      back.onclick = () => { boot.remove(); o.onExit && o.onExit(); };
      boot.querySelector('div').appendChild(back);
      return;
    }
    for (const e of hidden) e.style.setProperty('display', 'none', 'important');
    document.documentElement.classList.add('ow-on');
    boot.remove();
    const game = new window.OW.Game({
      cfg, saveId: o.saveId, title: o.title || cfg.names && cfg.names.village || 'Open World', subtitle: o.subtitle || '',
      launchInfo: { seed: o.seed, saveId: o.saveId, world: o.world, title: o.title, subtitle: o.subtitle, owner: o.owner || null, profile: { female: !!pr.female } },
      onExit: restart => {
        restore();
        if (restart) { launch(o); return; }
        o.onExit && o.onExit();
      },
    });
    game.start();
    return game;
  }

  // ---------- Panel im Hauptmenü ----------
  function panel(el, profile) {
    const prefs = Object.assign({ biome: 'plain', settle: 'village', female: false, seed: (Math.random() * 1e9) >>> 0 }, JSON.parse(store.get('kingdoms-ow-menu') || '{}'));
    const save = () => store.set('kingdoms-ow-menu', JSON.stringify(prefs));
    const worldName = () => {
      // Name aus dem Seed ableiten, damit dieselbe Welt immer gleich heißt
      const A = ['Grün', 'Eich', 'Lind', 'Birk', 'Wolf', 'Hirsch', 'Falk', 'Rab', 'Stein', 'Wald', 'Sonn', 'Gold', 'Silber', 'Rot', 'Blau', 'Weiß', 'Tann', 'Moor', 'Bach', 'Hag'];
      const B = ['dorf', 'feld', 'heim', 'au', 'furt', 'tal', 'hausen', 'stett', 'brunn', 'wiesen'];
      const s = prefs.seed;
      return A[s % A.length] + B[Math.floor(s / 97) % B.length];
    };
    const saves = () => {
      const out = [];
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^kingdoms-ow-(w|p)/.test(k)) { const d = JSON.parse(localStorage.getItem(k)); if (d && d.meta) out.push({ k, d }); } } } catch (e) { /* egal */ }
      return out.sort((a, b) => (b.d.meta.at || 0) - (a.d.meta.at || 0)).slice(0, 4);
    };
    const render = () => {
      const sv = saves();
      el.innerHTML = `<div class="phead"><button class="back" data-go="main">← Zurück</button><h2>🌍 Open World</h2></div>
        <div class="setup-grid ow-setup">
          <div class="setup-opts">
            <div class="opt"><span class="olabel">Landschaft</span><div class="seg" data-k="biome">${BIOMES.map(([v, i, n]) => `<button class="${prefs.biome === v ? 'on' : ''}" data-v="${v}">${i} ${n}</button>`).join('')}</div></div>
            <div class="opt"><span class="olabel">Siedlung</span><div class="seg" data-k="settle">${SETTLE.map(([v, n]) => `<button class="${prefs.settle === v ? 'on' : ''}" data-v="${v}">${n}</button>`).join('')}</div></div>
            <div class="opt"><span class="olabel">Deine Figur</span><div class="seg" data-k="female"><button class="${!prefs.female ? 'on' : ''}" data-v="0">👑 König</button><button class="${prefs.female ? 'on' : ''}" data-v="1">👑 Königin</button></div></div>
            <div class="opt"><span class="olabel">Welt</span><div class="row ow-seedrow"><b>${esc(worldName())}</b><button data-ow-act="reroll">🎲 Andere Welt</button></div></div>
            ${sv.length ? `<div class="opt"><span class="olabel">Weiterspielen</span><div class="ow-saves">${sv.map(s => `<button data-ow-save="${esc(s.k)}"><b>${esc(s.d.meta.name)}</b><small>${esc(s.d.meta.info || '')}</small></button>`).join('')}</div></div>` : ''}
          </div>
          <div class="preview ow-pv">
            <div class="ow-pv-art"><span>🏰</span><span>🌲</span><span>🏡</span><span>🌊</span><span>⛰️</span></div>
            <p class="pv-desc">Erkunde dein Reich in <b>echtem 3D</b>: ein lebendiges Dorf mit Gasthaus, Schmiede und Markt, eine Burg mit Thronsaal, Wälder, Flüsse, einen See mit Schatzinsel, eine alte Mine und verborgene Orte. Sprich mit den Bewohnern, hilf ihnen bei ihren Aufgaben und sammle, was das Land hergibt.</p>
            <div class="ow-pv-keys"><span><kbd>WASD</kbd> Laufen</span><span><kbd>Maus</kbd> Kamera</span><span><kbd>Shift</kbd> Sprint</span><span><kbd>Leertaste</kbd> Springen</span><span><kbd>E</kbd> Interagieren</span><span><kbd>Esc</kbd> Menü</span></div>
            <p class="hint">Tipp: Im Spiel kannst du jede Provinz anklicken und mit „🌍 In 3D erkunden“ genau diese Provinz betreten.</p>
            ${matchMedia('(pointer: coarse)').matches ? '<p class="hint">📱 Auf Handy und Tablet steuerst du mit dem Daumen: links laufen, rechts wischen für die Kamera. Am besten im Querformat.</p>' : ''}
          </div>
        </div>
        <div class="pfoot"><button class="primary big" data-ow-act="go">🌍 Welt betreten</button></div>`;
    };
    if (!el.dataset.owBound) {
      el.dataset.owBound = '1';
      el.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const seg = b.closest('.seg[data-k]');
        if (seg) { const k = seg.dataset.k; prefs[k] = k === 'female' ? b.dataset.v === '1' : b.dataset.v; save(); render(); window.Sound && Sound.play('click'); return; }
        if (b.dataset.owAct === 'reroll') { prefs.seed = (Math.random() * 1e9) >>> 0; save(); render(); window.Sound && Sound.play('click'); return; }
        const go = (seed, biome, settle, saveId) => {
          window.Sound && Sound.play('select');
          const prof = Object.assign({}, el._profile, { female: prefs.female });
          launch({
            seed, saveId, profile: prof, title: worldName(),
            subtitle: (prof.realm ? prof.realm + ' · ' : '') + BIOME_NAME[biome],
            world: { biome, settlement: settle, river: true, pop: settle === 'capital' ? 20 : settle === 'town' ? 14 : 8, troops: settle === 'village' ? 3 : 6, walls: settle === 'capital', names: { village: settle === 'capital' && prof.cap ? prof.cap : worldName() } },
            onExit: () => render(),
          });
        };
        if (b.dataset.owAct === 'go') go(prefs.seed, prefs.biome, prefs.settle, 'w' + prefs.seed + '-' + prefs.biome + '-' + prefs.settle);
        if (b.dataset.owSave) {
          const d = JSON.parse(store.get(b.dataset.owSave) || 'null');
          if (!d || !d.meta || !d.meta.launch) return;
          const L = d.meta.launch;
          launch(Object.assign({}, L, { profile: Object.assign({}, el._profile, L.profile && { female: L.profile.female }), onExit: () => render() }));
        }
      });
    }
    el._profile = profile || {};
    render();
  }

  window.OpenWorld = { panel, launch, load, fromProvince, BIOME_NAME };
})();
