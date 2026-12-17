/* Kingdoms Open World – Texturen im Kingdoms-Stil.
   Keine Pixelkunst: die wenigen Bilder (Fenster, Türen, Kisten, Pflanzen …) werden beim Start als glatte
   Vektorgrafik in 64×64 gemalt und weich gefiltert. Fast alle Blöcke sind dagegen flache Farbflächen
   (Kachel „white“ × Blockfarbe), so wie die Gebäude und das Land auf der Kingdoms-Weltkarte. */
(function (OW) {
  'use strict';

  const TS = 64, PER = 16, SIZE = TS * PER;   // 64 px je Kachel, 16×16 Kacheln → 1024²
  const PAD = 2;                               // Rand, den die UV-Koordinaten auslassen (kein Ausbluten bei Mipmaps)

  // flache Kacheln (Namen bleiben für Requisiten und alte Verweise erhalten)
  const FLAT = {
    white: '#ffffff', grass_top: '#8cb258', grass_side: '#9a7350', dirt: '#9a7350', stone: '#a89d8a', cobble: '#9c968b',
    sand: '#e3c98c', gravel: '#a39d93', snow: '#f3f5f7', snow_side: '#e3e8ec', darkstone: '#77705f', sandstone: '#dcc088',
    sandstone_top: '#e6cf98', terracotta: '#c46c44', ice: '#c6e3f1', clay: '#b6a896', leaves: '#4a8a3a', pine_leaves: '#35624b',
    pine_leaves_snow: '#eef2f4', birch_leaves: '#7fae4a', autumn_leaves: '#d08a35', palm_leaves: '#5f9a3a', plaster: '#f1e9d7',
    timber: '#5e3d22', roof_red: '#c4553a', roof_brown: '#8f5d3b', roof_slate: '#64727f', stonebrick: '#e2dbcb',
    mossy_brick: '#c9c7ad', path: '#cdb084', plaza: '#c9c1ae', wool_white: '#f2ede3', wool_red: '#c0443a', wool_blue: '#3f62b5',
    wool_yellow: '#e6b93f', cactus: '#5f9c45', cactus_top: '#6aa84e', iron: '#4d5056', cloth: '#f2ede3', birch_log: '#e8e0d0',
    pine_log: '#5a3e26', torch: '#7a5232',
  };

  function build(opts = {}) {
    const realm = opts.realmColor || '#e5484d';
    const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    const ev = document.createElement('canvas'); ev.width = ev.height = SIZE;
    const g = cv.getContext('2d'), eg = ev.getContext('2d');
    eg.fillStyle = '#000'; eg.fillRect(0, 0, SIZE, SIZE);
    const index = {}, alphaTiles = [];
    let n = 0;
    const R = OW.Noise.rng(1234567);

    // ---- Zeichenhelfer (Koordinaten innerhalb der Kachel, 0…64) ----
    const H = c => {
      const P = (x, y, w, h, col, r = 0) => { c.fillStyle = col; c.beginPath(); if (r && c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
      return {
        c,
        fill(col) { c.fillStyle = col; c.fillRect(-PAD, -PAD, TS + PAD * 2, TS + PAD * 2); },
        rect: P,
        circle(x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); },
        ellipse(x, y, rx, ry, rot, col) { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill(); },
        poly(pts, col) { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); },
        line(x0, y0, x1, y1, w, col, cap = 'round') { c.strokeStyle = col; c.lineWidth = w; c.lineCap = cap; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); },
        curve(x0, y0, cx, cy, x1, y1, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); },
        ring(x, y, r, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); },
        // Grashalm: spitzes, leicht gebogenes Blatt
        blade(x, base, top, lean, w, col) {
          c.fillStyle = col; c.beginPath();
          c.moveTo(x - w / 2, base); c.quadraticCurveTo(x - w * 0.2 + lean * 0.4, (base + top) / 2, x + lean, top);
          c.quadraticCurveTo(x + w * 0.2 + lean * 0.4, (base + top) / 2, x + w / 2, base); c.closePath(); c.fill();
        },
      };
    };

    function tile(name, paint, alpha = false) {
      const tx = n % PER, ty = Math.floor(n / PER);
      index[name] = n++;
      const ox = tx * TS, oy = ty * TS;
      for (const c of [g, eg]) { c.save(); c.beginPath(); c.rect(ox, oy, TS, TS); c.clip(); c.translate(ox, oy); }
      if (alpha) alphaTiles.push([ox, oy]);
      paint(H(g), H(eg), R);
      g.restore(); eg.restore();
    }

    for (const [name, col] of Object.entries(FLAT)) tile(name, t => t.fill(col));

    // ---- Holz ----
    const planks = (base, line) => t => {
      t.fill(base);
      for (const y of [16, 32, 48]) t.rect(0, y - 1, TS, 2.4, line);
      [[0, 22], [1, 46], [2, 14], [3, 38]].forEach(([row, x]) => t.rect(x, row * 16, 2, 16, line));
    };
    tile('planks', planks('#c39466', '#a57a50'));
    tile('dark_planks', planks('#80573a', '#66442d'));
    tile('log', t => { t.fill('#6b4a2c'); for (const x of [9, 27, 45, 58]) t.rect(x, 0, 3, TS, '#5a3d24'); });
    tile('log_top', t => { t.fill('#6b4a2c'); t.circle(32, 32, 27, '#b48a58'); for (const r of [20, 13, 6]) t.ring(32, 32, r, 2, '#94693f'); });
    tile('door', t => {
      t.fill('#8f5d38');
      for (const x of [16, 32, 48]) t.rect(x - 1, 0, 2, TS, '#734827');
      for (const y of [12, 46]) t.rect(0, y, TS, 6, '#5e3d22');
      t.rect(0, 0, 3, TS, '#5e3d22'); t.rect(TS - 3, 0, 3, TS, '#5e3d22');
      t.circle(50, 34, 3.4, '#e3b04a');
    });
    tile('sign', t => {
      t.fill('#cfa874'); t.c.strokeStyle = '#8a6440'; t.c.lineWidth = 5; t.c.strokeRect(2.5, 2.5, TS - 5, TS - 5);
      [[18, 40], [28, 30], [38, 36], [48, 22]].forEach(([y, w]) => t.rect(14, y, w, 3.5, '#5e3d22', 1.5));
    });
    tile('bookshelf', (t, e, r) => {
      t.fill('#80573a');
      const BK = ['#a8443a', '#3f62b5', '#5f8a45', '#c9a03c', '#6e4a8a', '#e9e2cf', '#3d7f86'];
      for (const y0 of [6, 36]) {
        let x = 5;
        while (x < 57) { const w = 4 + Math.floor(r() * 4), h = 18 + Math.floor(r() * 5); if (x + w > 59) break; t.rect(x, y0 + 22 - h, w, h, BK[Math.floor(r() * BK.length)], 1); x += w + 1; }
        t.rect(0, y0 + 22, TS, 5, '#5e3d22');
      }
    });
    tile('crate', t => {
      t.fill('#c08e58');
      t.c.strokeStyle = '#8a6034'; t.c.lineWidth = 7; t.c.strokeRect(3.5, 3.5, TS - 7, TS - 7);
      t.line(6, 58, 58, 6, 7, '#8a6034', 'butt');
    });
    tile('barrel', t => {
      t.fill('#a06a38');
      for (const x of [10, 21, 32, 43, 54]) t.rect(x, 0, 2, TS, '#86562c');
      for (const y of [10, 48]) t.rect(0, y, TS, 6, '#4a3a2a');
    });
    tile('barrel_top', t => { t.fill('#4a3a2a'); t.circle(32, 32, 28, '#a8784a'); for (const x of [20, 32, 44]) t.rect(x - 1, 6, 2, 52, '#8a5e36'); });
    tile('chest_top', t => { t.fill('#a36a36'); for (const x of [10, 54]) t.rect(x - 3, 0, 6, TS, '#5e3d22'); t.rect(0, 0, TS, 4, '#5e3d22'); t.rect(0, TS - 4, TS, 4, '#5e3d22'); });
    tile('chest_side', t => {
      t.fill('#a36a36');
      t.rect(0, 0, TS, 6, '#5e3d22'); t.rect(0, TS - 6, TS, 6, '#5e3d22');
      for (const x of [10, 54]) t.rect(x - 3, 0, 6, TS, '#5e3d22');
      t.rect(26, 22, 12, 16, '#e3b04a', 2); t.rect(30, 28, 4, 6, '#5e3d22', 1);
    });
    tile('gold', t => { t.fill('#e8b64c'); t.poly([[0, 20], [20, 0], [34, 0], [0, 34]], '#f6d488'); t.poly([[30, 64], [64, 30], [64, 40], [40, 64]], '#d09a36'); });

    // ---- Bauten und Stoffe ----
    tile('window', (t, e) => {
      t.fill('#5e3d22');
      t.rect(7, 7, 50, 50, '#3d5470', 3);
      t.poly([[10, 40], [40, 10], [50, 10], [10, 50]], '#56708f');
      t.rect(29.5, 7, 5, 50, '#f1e9d7'); t.rect(7, 29.5, 50, 5, '#f1e9d7');
      e.rect(7, 7, 50, 50, '#ffd890'); e.rect(29.5, 7, 5, 50, '#000'); e.rect(7, 29.5, 50, 5, '#000');
    });
    tile('banner', t => {
      t.fill(realm);
      // goldene Krone wie im Kingdoms-Wappen
      t.poly([[16, 42], [16, 22], [24, 31], [32, 18], [40, 31], [48, 22], [48, 42]], '#e8b64c');
      t.rect(16, 42, 32, 6, '#e8b64c', 1);
      t.rect(0, 58, TS, 6, 'rgba(0,0,0,.18)');
    });
    tile('carpet', t => { t.fill('#a83a32'); t.c.strokeStyle = '#e3b04a'; t.c.lineWidth = 4; t.c.strokeRect(8, 8, TS - 16, TS - 16); });
    tile('bed_top', t => { t.fill('#b33a3a'); t.rect(0, 0, TS, 14, '#f2ede3'); t.rect(0, 14, TS, 4, '#8e2c2c'); });
    tile('bed_pillow', t => { t.fill('#b33a3a'); t.rect(6, 6, 52, 30, '#f6f2e8', 9); t.rect(0, 44, TS, 4, '#8e2c2c'); });
    tile('bed_side', t => { t.fill('#c39466'); t.rect(0, 0, TS, 34, '#b33a3a'); t.rect(0, 34, TS, 3, '#8e2c2c'); });
    tile('hay', t => { t.fill('#dcbc52'); for (let y = 4; y < TS; y += 8) t.rect(0, y, TS, 2, '#c9a53c'); for (const x of [14, 46]) t.rect(x, 0, 5, TS, '#9a7a2a'); });
    tile('hay_top', t => { t.fill('#e2c45c'); for (const r of [24, 16, 8]) t.ring(32, 32, r, 2, '#c9a53c'); for (const x of [14, 46]) t.rect(x, 0, 5, TS, '#9a7a2a'); });
    tile('farmland', t => { t.fill('#7a5636'); for (let y = 0; y < TS; y += 16) { t.rect(0, y + 9, TS, 5, '#664629'); t.rect(0, y + 2, TS, 3, '#8a6440'); } });
    tile('ore', (t, e, r) => {
      t.fill('#a89d8a');
      for (const [x, y, s] of [[16, 16, 7], [44, 22, 6], [24, 44, 6.5], [50, 50, 5], [10, 54, 4]]) {
        t.circle(x, y, s + 1.5, '#8a5530'); t.circle(x, y, s, '#d48a4a'); t.circle(x - s * 0.3, y - s * 0.3, s * 0.35, '#f2b87a');
      }
    });
    tile('pumpkin', t => { t.fill('#e08a2e'); for (const x of [12, 26, 38, 52]) t.rect(x - 1.5, 0, 3, TS, '#b86a20'); });
    tile('pumpkin_top', t => { t.fill('#e08a2e'); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; t.line(32, 32, 32 + Math.cos(a) * 34, 32 + Math.sin(a) * 34, 3, '#b86a20'); } t.circle(32, 32, 7, '#5e7a2e'); });
    tile('melon', t => { t.fill('#5c9a3a'); for (const x of [10, 26, 42, 58]) t.curve(x, 0, x + 6, 32, x, 64, 5, '#3e7a28'); });
    tile('melon_top', t => { t.fill('#5c9a3a'); for (const r of [26, 16]) t.ring(32, 32, r, 4, '#3e7a28'); t.circle(32, 32, 4, '#6a5a2a'); });
    tile('lantern', (t, e) => { t.fill('#3b3530'); t.rect(14, 12, 36, 42, '#ffd27a', 4); t.rect(30, 12, 4, 42, '#3b3530'); e.rect(14, 12, 36, 42, '#ffe2a0', 4); });
    tile('embers', (t, e, r) => {
      t.fill('#3b2a22');
      for (let k = 0; k < 14; k++) { const x = 6 + r() * 52, y = 6 + r() * 52, s = 3 + r() * 5, col = k % 2 ? '#ff8a3a' : '#ffc060'; t.circle(x, y, s, col); e.circle(x, y, s, col); }
    });
    tile('flame', (t, e) => {
      for (const c of [t.c, e.c]) {
        const gr = c.createRadialGradient(32, 40, 2, 32, 36, 38);
        gr.addColorStop(0, '#fff3c0'); gr.addColorStop(0.45, '#ffba48'); gr.addColorStop(1, '#ff6a20');
        c.fillStyle = gr; c.fillRect(-PAD, -PAD, TS + PAD * 2, TS + PAD * 2);
      }
    });

    // ---- Pflanzen (mit Durchsicht) ----
    tile('tallgrass', (t, e, r) => {
      const cols = ['#86b955', '#74a648', '#679a40', '#92c35e'];
      for (let k = 0; k < 7; k++) { const x = 8 + k * 8 + (r() - 0.5) * 4; t.blade(x, 64, 12 + r() * 22, (r() - 0.5) * 16, 7 + r() * 3, cols[k % 4]); }
    }, true);
    tile('fern', (t, e, r) => {
      for (const [a, l, col] of [[-0.9, 30, '#4f8a32'], [0.9, 30, '#4f8a32'], [-0.35, 40, '#5f9a3a'], [0.35, 40, '#5f9a3a'], [0, 46, '#6aa84a']]) {
        const x1 = 32 + Math.sin(a) * l, y1 = 64 - Math.cos(a) * l;
        t.curve(32, 64, 32 + Math.sin(a) * l * 0.4, 64 - Math.cos(a) * l * 0.7, x1, y1, 3, col);
        for (let s = 0.3; s < 1; s += 0.16) { const px = 32 + (x1 - 32) * s, py = 64 + (y1 - 64) * s; t.ellipse(px, py, 7 * (1.1 - s), 2.6, a + 1.2, col); t.ellipse(px, py, 7 * (1.1 - s), 2.6, a - 1.2, col); }
      }
    }, true);
    const flower = (petal, center) => t => {
      t.curve(32, 64, 30, 46, 32, 26, 3.5, '#5a9a3a');
      t.ellipse(25, 48, 7, 3, 0.6, '#6aa84a'); t.ellipse(39, 44, 7, 3, -0.6, '#6aa84a');
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5 - Math.PI / 2; t.circle(32 + Math.cos(a) * 7.5, 22 + Math.sin(a) * 7.5, 7, petal); }
      t.circle(32, 22, 4.5, center);
    };
    tile('flower_red', flower('#d9483b', '#f0c83a'), true);
    tile('flower_yellow', flower('#f0c83a', '#c07a20'), true);
    tile('flower_blue', flower('#5a7fd8', '#f6f2e8'), true);
    tile('flower_white', flower('#f6f2e8', '#e8b64c'), true);
    tile('lavender', (t, e, r) => {
      for (const [x, lean] of [[22, -5], [32, 0], [42, 5]]) {
        t.line(x, 64, x + lean, 20, 3, '#6a9a50');
        for (let y = 14; y < 38; y += 5) t.ellipse(x + lean * (1 - (y - 14) / 50), y, 4, 3.2, 0, y % 10 ? '#9a7ad0' : '#b39ae0');
      }
    }, true);
    tile('herb', (t, e) => {
      for (const [a, l] of [[-0.6, 34], [0.6, 34], [0, 44], [-0.25, 40], [0.25, 40]]) {
        const x1 = 32 + Math.sin(a) * l, y1 = 64 - Math.cos(a) * l;
        t.curve(32, 64, 32 + Math.sin(a) * l * 0.5, 64 - Math.cos(a) * l * 0.6, x1, y1, 3, '#3f9a7a');
        t.ellipse(x1, y1, 5, 8, a, '#5fd0b0'); t.circle(x1, y1 - 2, 3, '#e8fff8');
        e.ellipse(x1, y1, 5, 8, a, '#7fe8d0'); e.circle(x1, y1 - 2, 3, '#ffffff');
      }
    }, true);
    tile('wheat', (t, e, r) => {
      for (let k = 0; k < 6; k++) {
        const x = 7 + k * 10 + (r() - 0.5) * 3, top = 8 + r() * 8, lean = (r() - 0.5) * 6;
        t.line(x, 64, x + lean, top + 12, 2.5, '#c9a63e');
        for (let s = 0; s < 4; s++) { t.ellipse(x + lean - 2.4, top + s * 4.5, 2.6, 3.6, 0.5, '#e8c860'); t.ellipse(x + lean + 2.4, top + s * 4.5, 2.6, 3.6, -0.5, '#ddb94e'); }
      }
    }, true);
    tile('carrots', (t, e, r) => {
      for (const x of [14, 32, 50]) { t.rect(x - 5, 52, 10, 12, '#e08a2e', 4); for (const a of [-0.5, 0, 0.5]) t.blade(x, 54, 24 + r() * 8, a * 18, 6, '#5f9a3a'); }
    }, true);
    tile('reed', (t, e, r) => {
      for (const [x, lean, top] of [[16, -6, 8], [28, 2, 2], [40, 6, 10], [50, -2, 18]]) t.blade(x, 64, top, lean, 5, '#7a9a4a');
      t.ellipse(30, 12, 3.6, 9, 0.05, '#7a5232');
    }, true);
    const mushroom = (cap, dots) => t => {
      t.rect(26, 34, 12, 30, '#efe8dc', 4);
      t.c.fillStyle = cap; t.c.beginPath(); t.c.ellipse(32, 36, 24, 20, 0, Math.PI, 0); t.c.closePath(); t.c.fill();
      if (dots) for (const [x, y, s] of [[22, 26, 3.5], [36, 22, 4], [44, 31, 3], [30, 32, 2.6]]) t.circle(x, y, s, '#f6f2e8');
    };
    tile('mushroom_red', mushroom('#c8402f', true), true);
    tile('mushroom_brown', mushroom('#a07048', false), true);
    tile('deadbush', t => { for (const [x1, y1] of [[14, 20], [30, 8], [48, 16], [54, 36], [8, 38]]) t.curve(32, 64, (32 + x1) / 2, 46, x1, y1, 3, '#8a6440'); }, true);
    const bushTile = berries => (t, e, r) => {
      for (const [x, y, s, col] of [[20, 42, 17, '#4a8238'], [44, 42, 17, '#4a8238'], [32, 30, 20, '#56923f'], [26, 26, 9, '#6aa84e'], [40, 24, 7, '#6aa84e']]) t.circle(x, y, s, col);
      t.rect(18, 50, 28, 14, '#4a8238', 6);
      if (berries) for (let k = 0; k < 9; k++) { const x = 14 + r() * 36, y = 20 + r() * 34; t.circle(x, y, 3.6, '#3a46b8'); t.circle(x - 1, y - 1, 1.2, '#9aa4f0'); }
    };
    tile('berrybush', bushTile(true), true);
    tile('bush', bushTile(false), true);
    tile('lilypad', t => {
      t.c.fillStyle = '#4f8f3a'; t.c.beginPath(); t.c.moveTo(32, 32); t.c.arc(32, 32, 26, 0.35, Math.PI * 2 - 0.05); t.c.closePath(); t.c.fill();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; t.ellipse(22 + Math.cos(a) * 4, 24 + Math.sin(a) * 4, 4, 2.4, a, '#f2a0c0'); }
      t.circle(22, 24, 2.4, '#f0c83a');
    }, true);
    tile('sapling', t => { t.line(32, 64, 32, 30, 3.5, '#6b4a2c'); for (const [x, y] of [[24, 30], [40, 28], [32, 20], [28, 40], [38, 40]]) t.ellipse(x, y, 7, 5, 0.3, '#5f9a3a'); }, true);
    tile('web', t => {
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; t.line(32, 32, 32 + Math.cos(a) * 34, 32 + Math.sin(a) * 34, 1.5, 'rgba(240,240,240,.85)'); }
      for (const r of [10, 20, 28]) t.ring(32, 32, r, 1.4, 'rgba(240,240,240,.75)');
    }, true);
    tile('bones', t => {
      const bone = (x0, y0, x1, y1) => { t.line(x0, y0, x1, y1, 5, '#ece6d6'); for (const [x, y] of [[x0, y0], [x1, y1]]) { t.circle(x - 2, y - 2, 3.4, '#ece6d6'); t.circle(x + 2, y + 2, 3.4, '#ece6d6'); } };
      bone(10, 14, 46, 40); bone(16, 50, 52, 22);
      t.circle(30, 30, 9, '#f2ede0'); t.circle(27, 29, 2.2, '#3a3028'); t.circle(33, 29, 2.2, '#3a3028');
    }, true);
    tile('leafpile', (t, e, r) => { const C = ['#c9862f', '#b0482a', '#d8a43a', '#8a5a2a']; for (let k = 0; k < 26; k++) t.ellipse(6 + r() * 52, 6 + r() * 52, 5, 3, r() * 3, C[k % 4]); }, true);

    // ---- Durchsichtige Kacheln: Farbe in die leeren Pixel ziehen (sonst dunkle Säume in der Ferne) ----
    const img = g.getImageData(0, 0, SIZE, SIZE), d = img.data;
    for (const [ox, oy] of alphaTiles) {
      let r = 0, gg = 0, b = 0, c = 0;
      for (let y = oy; y < oy + TS; y++) for (let x = ox; x < ox + TS; x++) { const k = (y * SIZE + x) * 4; if (d[k + 3] > 128) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; c++; } }
      if (!c) continue;
      r /= c; gg /= c; b /= c;
      for (let y = oy; y < oy + TS; y++) for (let x = ox; x < ox + TS; x++) { const k = (y * SIZE + x) * 4; if (d[k + 3] < 8) { d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = 0; } }
    }
    // Zeilen umdrehen: Bildzeile 0 gehört oben hin (v = 1)
    const flipped = new Uint8Array(d.length), row = SIZE * 4;
    for (let y = 0; y < SIZE; y++) flipped.set(d.subarray(y * row, (y + 1) * row), (SIZE - 1 - y) * row);

    const T = THREE;
    const atlas = new T.DataTexture(flipped, SIZE, SIZE, T.RGBAFormat);
    atlas.colorSpace = T.SRGBColorSpace;
    atlas.magFilter = T.LinearFilter; atlas.minFilter = T.LinearMipmapLinearFilter; atlas.generateMipmaps = true; atlas.anisotropy = 4;
    atlas.needsUpdate = true;
    const emissive = new T.CanvasTexture(ev);
    emissive.colorSpace = T.SRGBColorSpace; emissive.magFilter = T.LinearFilter; emissive.minFilter = T.LinearMipmapLinearFilter;

    // Wasser: helle, weiche Wellenstriche wie auf der Weltkarte
    const wc = document.createElement('canvas'); wc.width = wc.height = 256;
    const wg = wc.getContext('2d');
    wg.fillStyle = '#ffffff'; wg.fillRect(0, 0, 256, 256);
    wg.strokeStyle = 'rgba(255,255,255,1)'; wg.lineCap = 'round';
    const wr = OW.Noise.rng(77);
    for (let k = 0; k < 22; k++) {
      const x = wr() * 256, y = wr() * 256, l = 18 + wr() * 26;
      for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
        wg.strokeStyle = 'rgba(150,190,215,.55)'; wg.lineWidth = 3;
        wg.beginPath(); wg.moveTo(x + dx - l / 2, y + dy); wg.quadraticCurveTo(x + dx, y + dy - 5, x + dx + l / 2, y + dy); wg.stroke();
      }
    }
    const water = new T.CanvasTexture(wc);
    water.wrapS = water.wrapT = T.RepeatWrapping; water.colorSpace = T.SRGBColorSpace;
    water.minFilter = T.LinearMipmapLinearFilter; water.magFilter = T.LinearFilter;

    const E = PAD / SIZE;
    function uv(name) {
      const i = index[name] != null ? index[name] : index.white;
      const tx = i % PER, ty = Math.floor(i / PER);
      return [tx / PER + E, 1 - (ty + 1) / PER + E, (tx + 1) / PER - E, 1 - ty / PER - E];
    }
    return { atlas, emissive, water, index, uv, avg: {}, canvas: cv };
  }

  OW.Textures = { build };
})(window.OW = window.OW || {});
