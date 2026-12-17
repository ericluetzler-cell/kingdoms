/* Kingdoms Open World – Weltgenerator.
   Aus einer Provinz (Gelände, Fluss, Küste, Gebäude, Herrscher) entsteht eine begehbare Landschaft:
   ein Dorf (oder eine Stadt) um einen Marktplatz, eine Burg auf dem Hügel, Berge mit einer alten Mine,
   ein Fluss mit Wasserfall und Brücke, ein See mit Insel, Wälder, Felder und versteckte Orte.
   Die grobe Anordnung folgt einer Vorlage, die je nach Startwert gespiegelt und verschoben wird. */
(function (OW) {
  'use strict';
  const { rng, simplex2, fbm, clamp, lerp, smooth, hash2 } = OW.Noise;

  const NAME_A = ['Eichen', 'Raben', 'Wolfs', 'Gold', 'Silber', 'Stein', 'Eisen', 'Falken', 'Hirsch', 'Drachen', 'Sturm', 'Nebel', 'Moos', 'Bären',
    'Adler', 'Schwarz', 'Weiß', 'Grün', 'Hohen', 'Tiefen', 'Sonnen', 'Mond', 'Stern', 'Kron', 'Greifen', 'Ulmen', 'Birken', 'Fuchs', 'Linden', 'Dorn', 'Rosen', 'Frost', 'Wind', 'Krähen', 'Elster'];
  const FEMALE_N = new Set(['Greta', 'Mechthild', 'Agnes', 'Hildegard', 'Adelheid', 'Gisela', 'Liesel', 'Kunigunde', 'Irmgard', 'Margarete', 'Lotte', 'Anna', 'Elsbeth', 'Brunhild', 'Hedwig', 'Walburga', 'Ida', 'Richlind', 'Mathilde', 'Berta']);
  const FIRST = ['Hans', 'Greta', 'Konrad', 'Mechthild', 'Ulrich', 'Agnes', 'Berthold', 'Hildegard', 'Dietrich', 'Adelheid', 'Otto', 'Gisela', 'Heinrich',
    'Liesel', 'Wolfram', 'Kunigunde', 'Ruprecht', 'Irmgard', 'Friedrich', 'Margarete', 'Lotte', 'Jakob', 'Anna', 'Ludwig', 'Elsbeth', 'Gunther',
    'Brunhild', 'Volker', 'Hedwig', 'Albrecht', 'Kuno', 'Walburga', 'Eckhart', 'Ida', 'Lambert', 'Richlind', 'Gottfried', 'Mathilde', 'Arnold', 'Berta'];

  const BIO = {
    plain: { hills: 1, mount: 1, forest: 0.55, trees: ['oak', 'oak', 'birch', 'oak', 'bigoak'], flowers: 1.2 },
    forest: { hills: 1.1, mount: 0.9, forest: 1.05, trees: ['oak', 'pine', 'birch', 'oak', 'bigoak', 'autumn'], flowers: 0.8 },
    mountain: { hills: 1.45, mount: 1.45, forest: 0.5, trees: ['pine', 'pine', 'oak', 'birch'], flowers: 0.7 },
    desert: { hills: 0.6, mount: 0.75, forest: 0.12, trees: ['palm', 'dead', 'palm'], flowers: 0.1 },
    snow: { hills: 1.1, mount: 1.25, forest: 0.6, trees: ['snowpine', 'snowpine', 'pine'], flowers: 0.2 },
    swamp: { hills: 0.3, mount: 0.4, forest: 0.85, trees: ['willow', 'dead', 'willow', 'oak', 'dead', 'willow'], flowers: 0.25 },
    ash: { hills: 1.05, mount: 1, forest: 0.45, trees: ['dead', 'dead', 'oak', 'dead', 'pine'], flowers: 0.04 },
  };

  function spline(pts, step = 0.5) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let s = 0; s < n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }

  async function generate(cfg, progress) {
    const tick = async (p, label) => { progress(p, label); await new Promise(r => setTimeout(r, 0)); };
    const SX = 320, SZ = 320, SY = 64, WL = 12;
    // Region des Kontinents (regions.js): feste Lage aller Orte, Merkmale, Grenzübergänge
    const RG = cfg.region || null;
    const FT = Object.assign({ castle: true, mine: true, lake: true, falls: true, farms: true, stones: true, ruin: true, giant: true, lookout: true, hermit: true, lair: cfg.lair || null }, RG && RG.feats);
    const AT = (RG && RG.at) || {};
    const EXITS = RG ? OW.Regions.exits(RG) : [];
    const exitOn = side => EXITS.find(e => e.side === side) || null;
    const seed = cfg.seed >>> 0;
    const rnd = rng(seed);
    const biome = BIO[cfg.biome] ? cfg.biome : 'plain';
    const bio = Object.assign({}, BIO[biome]);
    if (RG) { bio.mount = RG.mount != null ? RG.mount : bio.mount; bio.forest *= RG.forest != null ? RG.forest : 1; }
    const X = OW.B;
    const N = SX * SZ;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const shuffled = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

    const gen = {
      SX, SY, SZ, WL, seed, rnd, biome, cfg,
      data: new Uint8Array(SX * SY * SZ), H: new Int16Array(N), occ: new Uint8Array(N), tint: new Float32Array(N * 3), zone: new Uint8Array(N),
      ent: { doors: [], lights: [], chests: [], props: [], smokes: [], npcs: [], animals: [], pois: [], regions: [], buildings: [], roads: [], trees: [], cones: [] },
    };
    gen.set = (x, y, z, id) => { if (x >= 0 && z >= 0 && y >= 0 && x < SX && z < SZ && y < SY) gen.data[(y * SZ + z) * SX + x] = id; };
    gen.get = (x, y, z) => (x >= 0 && z >= 0 && y >= 0 && x < SX && z < SZ && y < SY) ? gen.data[(y * SZ + z) * SX + x] : 0;
    const setIfAir = (x, y, z, id) => { const c = gen.get(x, y, z); if (!c || OW.BL.PLANT[c]) gen.set(x, y, z, id); };

    // Baustil je Landschaft
    const style = gen.style = {
      plain: { top: X.GRASS, under: X.DIRT, wall: X.PLASTER, frame: X.TIMBER, roofs: [X.ROOF_RED, X.ROOF_BROWN, X.ROOF_RED], stone: X.STONEBRICK },
      forest: { top: X.GRASS, under: X.DIRT, wall: X.PLASTER, frame: X.TIMBER, roofs: [X.ROOF_BROWN, X.ROOF_RED, X.ROOF_BROWN], stone: X.STONEBRICK },
      mountain: { top: X.GRASS, under: X.DIRT, wall: X.PLASTER, frame: X.DARK_PLANKS, roofs: [X.ROOF_SLATE, X.ROOF_BROWN, X.ROOF_RED], stone: X.STONEBRICK },
      desert: { top: X.SAND, under: X.SAND, wall: X.SANDSTONE, frame: X.TERRACOTTA, roofs: [X.ROOF_TERRA, X.ROOF_RED], stone: X.SANDSTONE },
      snow: { top: X.SNOW, under: X.DIRT, wall: X.DARK_PLANKS, frame: X.TIMBER, roofs: [X.ROOF_SNOW, X.ROOF_SNOW, X.ROOF_SLATE], stone: X.STONEBRICK },
      swamp: { top: X.GRASS, under: X.MUD, wall: X.DARK_PLANKS, frame: X.TIMBER, roofs: [X.ROOF_THATCH, X.ROOF_BROWN, X.ROOF_THATCH], stone: X.MOSSY_BRICK },
      ash: { top: X.GRASS, under: X.DIRT, wall: X.PLASTER, frame: X.DARK_PLANKS, roofs: [X.ROOF_SLATE, X.ROOF_BROWN], stone: X.STONEBRICK },
    }[biome];

    const DIRS0 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const rnd2 = (() => { const r = rng(seed + 780); return () => r(); })();
    // ---------- Vorlage: wo liegt was ----------
    const flip0 = rnd() < 0.5;
    const flip = RG ? !!RG.flip : flip0;
    const P = (x, z) => [flip ? SX - 1 - x : x, z];
    const J = (v, a = 8) => v + Math.round((rnd() - 0.5) * 2 * a);
    const JA = (key, x, z, ax = 6, az = 6) => { const jx = J(x, ax), jz = J(z, az); return AT[key] ? P(AT[key][0], AT[key][1]) : P(jx, jz); };
    const scale = cfg.settlement || 'village';
    const rv = scale === 'capital' ? 60 : scale === 'town' ? 52 : scale === 'hamlet' ? 32 : 42;
    const V = JA('V', 160, 184);
    const C = JA('C', 236, 104, 6, 6);
    const M = JA('M', 118, 84, 6, 4);
    const LK = JA('LK', 252, 244);
    const LR = (biome === 'desert' ? 13 : 23) + Math.floor(rnd() * 5);
    const PF = JA('PF', 92, 56, 6, 4);             // Wasserfall-Becken
    const farmC = [V[0] + (flip ? -1 : 1) * 54, V[1] + 6];
    const riverX = V[0] + (flip ? 1 : -1) * (rv + 18);
    const hasRiver = RG ? !!FT.falls : cfg.river !== false;
    const coast = RG ? !!RG.coast : !!cfg.coast;
    // Weiler und verlassene Dörfer der Region
    const HAMLETS = ((RG && RG.extra && RG.extra.hamlets) || []).map((h, i) => Object.assign({ i, x: P(h.c[0], h.c[1])[0], z: h.c[1], r: 13 + Math.min(8, h.n) }, h));
    const lvl = RG ? RG.lvl : 1;
    // Himmelsrichtung vom Dorf aus (für Gerüchte)
    const where = (x, z) => ['im Norden', 'im Nordosten', 'im Osten', 'im Südosten', 'im Süden', 'im Südwesten', 'im Westen', 'im Nordwesten'][Math.round(((Math.atan2(x - V[0], -(z - V[1])) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

    // Fremde Königreiche hinter den Grenzen: Nachbarn auf der Strategiekarte, sonst erfundene Reiche.
    // Eigener Zufall, damit der Rest der Welt (Namen, Lagen) gleich bleibt.
    const KN = 29;
    const kingdoms = gen.kingdoms = [];
    if (RG) {
      for (const [i, s] of (RG.kingdoms || []).entries()) {
        const [cx, cz] = P(s.c[0], s.c[1]), dir = flip && (s.dir === 1 || s.dir === 3) ? 4 - s.dir : s.dir, F = DIRS0[dir];
        kingdoms.push({
          id: 'k' + i, i, name: s.name, ruler: s.ruler, female: !!s.female, color: s.color, style: s.style, dir, x: cx + 0.5, z: cz + 0.5, cx, cz,
          title: (s.female ? 'Königin von ' : 'König von ') + s.name, real: false, own: false, seat: null,
          gateP: [cx + F[0] * (KN / 2 + 3), cz + F[1] * (KN / 2 + 3)], approach: [cx + F[0] * (KN / 2 + 20), cz + F[1] * (KN / 2 + 20)],
        });
      }
    } else if (cfg.kingdoms !== false) {
      const kr = rng(seed + 779), kp = a => a[Math.floor(kr() * a.length)];
      const KJ = (v, a) => v + Math.round((kr() - 0.5) * 2 * a);
      const east = flip ? 3 : 1, west = flip ? 1 : 3;
      const spots = [{ c: P(KJ(40, 3), KJ(172, 4)), dir: east }, { c: P(KJ(290, 3), KJ(206, 4)), dir: west }];
      const REALMS = ['Valdoria', 'Eschenmark', 'Rabenstein', 'Goldau', 'Nordheim', 'Silberfels', 'Dornland', 'Weißenfels', 'Brannhall', 'Krähenwald', 'Falkenried', 'Morgenrot'];
      const KINGS = ['Harald', 'Konrad', 'Ulrich', 'Leopold', 'Gottfried', 'Bertold', 'Rupert', 'Ansgar', 'Wolfram', 'Siegmund'];
      const QUEENS = ['Mathilda', 'Adelheid', 'Brunhild', 'Kunigunde', 'Hedwig', 'Ermengard', 'Ottilie'];
      const COLORS = ['#2f6fb5', '#2e8b57', '#7b3fa0', '#c9a227', '#1f8a8a', '#a33b6b', '#4a5a9a'];
      const mine = (cfg.realmColor || '').toLowerCase();
      const styles = biome === 'desert' ? ['sand', kp(['hoch', 'wald'])] : biome === 'snow' || biome === 'mountain' ? ['hoch', kp(['wald', 'sand'])] : kr() < 0.5 ? ['wald', 'hoch'] : ['hoch', 'sand'];
      const nb = (cfg.neighbors || []).filter(n => n && (n.realm || n.name)).slice(0, 2);
      const used = new Set([mine]);
      spots.forEach((sp, i) => {
        const n = nb[i] || null;
        let color = n && n.color ? n.color : COLORS.find(c => !used.has(c) && kr() < 0.6) || COLORS.find(c => !used.has(c));
        used.add(color);
        const female = n ? false : kr() < 0.35;
        const name = n ? (n.me && n.province ? n.province : n.realm || 'Reich von ' + n.name) : kp(REALMS.filter(r => !kingdoms.some(k => k.name === r)));
        const ruler = n ? n.name : kp(female ? QUEENS : KINGS);
        const [cx, cz] = sp.c, F = DIRS0[sp.dir];
        kingdoms.push({
          id: 'k' + i, i, name, ruler, female, color, style: styles[i], dir: sp.dir, x: cx + 0.5, z: cz + 0.5, cx, cz,
          title: n ? 'Herrscher von ' + name : (female ? 'Königin von ' : 'König von ') + name, real: !!n, own: !!(n && n.me), seat: n && n.province ? n.province : null,
          gateP: [cx + F[0] * (KN / 2 + 3), cz + F[1] * (KN / 2 + 3)], approach: [cx + F[0] * (KN / 2 + 20), cz + F[1] * (KN / 2 + 20)],
        });
      });
    }

    const n1 = simplex2(seed + 1), n2 = simplex2(seed + 2), n3 = simplex2(seed + 3), n4 = simplex2(seed + 4), n5 = simplex2(seed + 5), n6 = simplex2(seed + 6);
    const Hf = new Float32Array(N);
    const mmask = new Float32Array(N);
    await tick(0.02, 'Berge werden aufgetürmt…');
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const tx = flip ? SX - 1 - x : x, tz = z;
      let h = 16 + fbm(n1, x / 120, z / 120, 4) * 7 * bio.hills + fbm(n2, x / 28, z / 28, 2) * 1.5;
      if (biome === 'swamp') {
        // flaches Moor knapp über dem Wasser, dazwischen viele Tümpel
        h = WL + 1.6 + fbm(n1, x / 90, z / 90, 3) * 2.2 + fbm(n2, x / 20, z / 20, 2) * 0.7;
        const pv = fbm(n5, x / 24, z / 24, 2) + n6(x / 9, z / 9) * 0.08;
        if (pv > 0.1) h = lerp(h, WL - 1.1, smooth(0.1, 0.3, pv));
      }
      let mm = smooth(104, 30, tz + n2(x / 50, 3) * 12);
      if (biome === 'mountain') mm = Math.max(mm, smooth(82, 18, tx) * 0.95, smooth(268, 312, tz) * 0.7);
      mm = clamp(mm * bio.mount, 0, 1.5);
      const ridge = 1 - Math.abs(n3(x / 55, z / 55));
      const peaks = Math.pow(ridge, 1.8) * (0.55 + 0.45 * (fbm(n4, x / 34, z / 34, 3) * 0.5 + 0.5));
      h += mm * (6 + peaks * 30);
      if (biome === 'desert') h += Math.pow(Math.abs(n5(x / 24 + n2(x / 60, z / 60) * 0.7, z / 42)), 1.4) * 3.2;
      // Rand: Hügel, außer an Grenzübergängen (dort führt der Weg hinüber) und an der Küste
      let rim = 0;
      for (const [side, d, along] of [['N', z, x], ['S', SZ - 1 - z, x], ['W', x, z], ['E', SX - 1 - x, z]]) {
        if (d > 22) continue;
        if (side === 'S' && coast) continue;
        const ex = exitOn(side);
        rim = Math.max(rim, smooth(22, 0, d) * (ex ? smooth(8, 30, Math.abs(along - ex.t)) : 1));
      }
      h += rim * 7;
      if (coast) h = lerp(h, WL - 7, smooth(268, 296, tz + n2(x / 40, 7) * 10));
      Hf[z * SX + x] = Math.min(h, SY - 9);
      mmask[z * SX + x] = mm;
    }

    // Flächen einebnen: Dorf, Burghügel, Felder
    function flatten(cx, cz, r0, r1, target, strength = 1) {
      for (let z = Math.max(0, Math.floor(cz - r1 - 6)); z < Math.min(SZ, cz + r1 + 6); z++) for (let x = Math.max(0, Math.floor(cx - r1 - 6)); x < Math.min(SX, cx + r1 + 6); x++) {
        const d = Math.hypot(x - cx, z - cz) + n2(x / 14, z / 14) * 4;
        const w = (1 - smooth(r0, r1, d)) * strength;
        if (w > 0) Hf[z * SX + x] = lerp(Hf[z * SX + x], target, w);
      }
    }
    const Hv = WL + 5, Hc = WL + 15;
    flatten(V[0], V[1], rv, rv + 26, Hv);
    if (FT.farms) flatten(farmC[0], farmC[1], 24, 40, Hv - 0.4, 0.9);
    if (FT.castle) flatten(C[0], C[1], 23, 44, Hc);
    if (FT.mine) flatten(M[0], M[1] + 9, 7, 16, Hv + 2, 0.8);
    const MINES = FT.mine ? [{ x: M[0], z: M[1], name: 'Alte Mine', id: 'mine' }] : [];
    for (const [i, m] of ((RG && RG.extra && RG.extra.mines) || []).entries()) { const [mx, mz] = P(m[0], m[1]); MINES.push({ x: mx, z: mz, name: m[2] || 'Mine', id: 'mine' + (i + 2) }); flatten(mx, mz + 9, 6, 14, Math.max(Hv + 2, Hf[clamp(mz + 12, 0, SZ - 1) * SX + clamp(mx, 0, SX - 1)]), 0.8); }
    for (const hm of HAMLETS) {
      let sum = 0, n = 0;
      for (let dz = -hm.r; dz <= hm.r; dz += 3) for (let dx = -hm.r; dx <= hm.r; dx += 3) { const xx = clamp(hm.x + dx, 0, SX - 1), zz = clamp(hm.z + dz, 0, SZ - 1); sum += Hf[zz * SX + xx]; n++; }
      hm.y = Math.max(WL + 3, Math.round(sum / n));
      flatten(hm.x, hm.z, hm.r, hm.r + 18, hm.y, 0.95);
    }
    for (const k of kingdoms) { const F = DIRS0[k.dir]; flatten(k.cx + F[0] * 9, k.cz + F[1] * 9, 27, 44, Hv + 2); flatten(k.cx + F[0] * 36, k.cz + F[1] * 36, 16, 30, Hv + 2, 0.85); }

    // See, Insel, Becken am Wasserfall
    const lakeD = new Float32Array(N).fill(1e9);
    function basin(cx, cz, r, depth) {
      for (let z = Math.max(0, Math.floor(cz - r - 14)); z < Math.min(SZ, cz + r + 14); z++) for (let x = Math.max(0, Math.floor(cx - r - 14)); x < Math.min(SX, cx + r + 14); x++) {
        const k = z * SX + x;
        const d = Math.hypot(x - cx, z - cz) + n6(x / 10, z / 10) * 3.5;
        lakeD[k] = Math.min(lakeD[k], d - r);
        if (d < r) Hf[k] = Math.min(Hf[k], WL - 1 - depth * (1 - (d / r) ** 2));
        else if (d < r + 12) Hf[k] = Math.min(Hf[k], WL + 0.2 + (d - r) * 0.55);
      }
    }
    const ISL = [LK[0] + (flip ? -1 : 1) * 7, LK[1] + 5];
    const island = FT.lake && LR >= 20;
    if (FT.lake) basin(LK[0], LK[1], LR, biome === 'desert' ? 3 : 4.5);
    if (island) for (let z = ISL[1] - 7; z <= ISL[1] + 7; z++) for (let x = ISL[0] - 7; x <= ISL[0] + 7; x++) {
      const d = Math.hypot(x - ISL[0], z - ISL[1]);
      if (d < 6) Hf[z * SX + x] = Math.max(Hf[z * SX + x], WL + 2 - d * 0.42);
    }
    if (hasRiver) basin(PF[0], PF[1], 6, 3);

    // Fluss: vom Wasserfall nach Süden, westlich am Dorf vorbei
    const riverD = new Float32Array(N).fill(1e9);
    let riverPts = [];
    if (hasRiver) {
      const ctrl = [P(flip ? SX - 1 - PF[0] : PF[0], PF[1]), [riverX + (flip ? -1 : 1) * 4, PF[1] + 50], [riverX, V[1] - 20], [riverX - (flip ? -1 : 1) * 6, V[1] + 40], [riverX + (flip ? -1 : 1) * 8, SZ + 4]];
      ctrl[0] = PF.slice();
      riverPts = spline(ctrl, 0.5).map((p, i) => {
        const t = i * 0.5;
        const off = n5(t / 40, 0.5) * 7;
        return [p[0] + off, p[1]];
      });
      for (const [px, pz] of riverPts) {
        for (let z = Math.floor(pz - 12); z <= pz + 12; z++) for (let x = Math.floor(px - 12); x <= px + 12; x++) {
          if (x < 0 || z < 0 || x >= SX || z >= SZ) continue;
          const k = z * SX + x, d = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
          if (d < riverD[k]) riverD[k] = d;
        }
      }
      for (let k = 0; k < N; k++) {
        const z = Math.floor(k / SX), x = k - z * SX;
        const w = 2.7 + n6(x / 30, z / 30) * 0.9;
        const d = riverD[k];
        if (d < w) Hf[k] = Math.min(Hf[k], WL - 0.6 - 1.8 * (1 - d / w));
        else if (d < w + 9) Hf[k] = Math.min(Hf[k], WL + 0.2 + (d - w) * 0.75);
      }
    }
    const riverW = (x, z) => 2.7 + n6(x / 30, z / 30) * 0.9;
    // Felskante nördlich des Beckens, über die der Wasserfall stürzt
    if (hasRiver) {
      for (let z = PF[1] - 24; z <= PF[1] - 7; z++) for (let x = PF[0] - 16; x <= PF[0] + 16; x++) {
        if (x < 0 || z < 0 || x >= SX || z >= SZ) continue;
        const k = z * SX + x;
        const e = Math.min(z - (PF[1] - 24), (PF[1] - 7) - z + 6, 16 - Math.abs(x - PF[0])) + n6(x / 6, z / 6) * 2;
        if (e > 0) Hf[k] = Math.max(Hf[k], WL + 10 + Math.min(3, e * 0.3));
      }
    }

    // ---------- Wege ----------
    await tick(0.12, 'Wege werden angelegt…');
    const roadD = new Float32Array(N).fill(1e9), roadH = new Float32Array(N), roadW = new Float32Array(N), roadB = new Uint8Array(N);
    const roads = [];
    function addRoad(ctrl, hw, opts = {}) {
      const pts = spline(ctrl, 0.5);
      const hp = pts.map(([x, z]) => Hf[clamp(Math.round(z), 0, SZ - 1) * SX + clamp(Math.round(x), 0, SX - 1)]);
      const br = pts.map(([x, z]) => {
        const xi = clamp(Math.round(x), 0, SX - 1), zi = clamp(Math.round(z), 0, SZ - 1), k = zi * SX + xi;
        return hasRiver && riverD[k] < riverW(xi, zi) + 2.2 ? 1 : 0;
      });
      for (let pass = 0; pass < 3; pass++) {
        const src = hp.slice();
        for (let i = 0; i < hp.length; i++) {
          if (br[i]) continue;
          let s = 0, c = 0;
          for (let j = Math.max(0, i - 8); j <= Math.min(hp.length - 1, i + 8); j++) if (!br[j]) { s += src[j]; c++; }
          hp[i] = s / c;
        }
      }
      for (let i = 0; i < hp.length; i++) hp[i] = Math.max(hp[i], WL + 1.2);
      for (let i = 1; i < hp.length; i++) if (!br[i]) hp[i] = clamp(hp[i], hp[i - 1] - 0.3, hp[i - 1] + 0.3);
      for (let i = hp.length - 2; i >= 0; i--) if (!br[i]) hp[i] = clamp(hp[i], hp[i + 1] - 0.3, hp[i + 1] + 0.3);
      // Brückenabschnitte: so hoch wie die Ufer, mindestens knapp über dem Wasser
      const bridges = [];
      for (let i = 0; i < br.length; i++) if (br[i] && (i === 0 || !br[i - 1])) {
        let j = i; while (j < br.length && br[j]) j++;
        const hb = Math.max(hp[Math.max(0, i - 1)], hp[Math.min(hp.length - 1, j)], WL + 2.2);
        for (let q = i; q < j; q++) hp[q] = hb;
        bridges.push([i, j, Math.round(hb)]);
      }
      for (let i = 0; i < pts.length; i++) {
        const [px, pz] = pts[i];
        const R = hw + 4.5;
        for (let z = Math.floor(pz - R); z <= pz + R; z++) for (let x = Math.floor(px - R); x <= px + R; x++) {
          if (x < 0 || z < 0 || x >= SX || z >= SZ) continue;
          const k = z * SX + x, d = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
          if (d < roadD[k] - 0.01 || (Math.abs(d - roadD[k]) < 0.01 && hw > roadW[k])) { roadD[k] = d; roadH[k] = hp[i]; roadW[k] = hw; roadB[k] = br[i]; }
        }
      }
      const r = { pts, hp, hw, bridges, name: opts.name || '' };
      roads.push(r);
      return r;
    }
    const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const toward = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0); };
    const at = (d, t, o = V) => [o[0] + DIRS[d][0] * t, o[1] + DIRS[d][1] * t];
    const dC = toward(V, C);
    const dirE = flip ? 3 : 1, dirW = flip ? 1 : 3;
    const SIDE_D = { N: 0, E: 1, S: 2, W: 3 };
    const EX = d => EXITS.find(e => SIDE_D[e.side] === d) || null;
    // Punkt t Blöcke vom Rand nach innen, auf Höhe des Übergangs
    const inner = (e, t) => e.side === 'N' ? [e.x, t] : e.side === 'S' ? [e.x, SZ - 1 - t] : e.side === 'W' ? [t, e.z] : [SX - 1 - t, e.z];
    // Dorfstraßen: gerade aus dem Marktplatz hinaus
    const mainHW = scale === 'village' || scale === 'hamlet' ? 1.6 : 2.1;
    addRoad([V, at(0, rv * 0.7), at(0, rv), ...(FT.mine ? [[M[0], M[1] + 16], [M[0], M[1] + 6]] : [at(0, rv + 16)])], mainHW, { name: FT.mine ? 'Bergstraße' : 'Nordweg' });
    addRoad([V, at(dirE, rv * 0.7), at(dirE, rv), ...(FT.castle ? [[C[0] + (flip ? 30 : -30), C[1] + 44], [C[0], C[1] + 30], [C[0], C[1] + 20]] : [at(dirE, rv + 16)])], mainHW, { name: FT.castle ? 'Burgweg' : 'Feldweg' });
    const westEnd = [flip ? SX - 26 : 26, V[1] + 22];
    const KW = RG ? null : kingdoms[0], KE = RG ? null : kingdoms[1];
    const exW = EX(dirW), exE = EX(dirE), exS = EX(2), exN = EX(0);
    addRoad([V, at(dirW, rv * 0.7), at(dirW, rv), [riverX, V[1] + 2], [riverX - (flip ? -1 : 1) * 30, V[1] + 8], ...(KW ? [KW.approach, KW.gateP] : exW ? [inner(exW, 22), inner(exW, 0)] : [westEnd])], mainHW, { name: KW ? 'Weg nach ' + KW.name : exW ? 'Straße nach ' + exW.name : 'Westweg' });
    if (KE) addRoad([at(dirE, rv * 0.85), [V[0] + (flip ? -1 : 1) * (rv + 30), V[1] + 8], KE.approach, KE.gateP], mainHW, { name: 'Königsweg nach ' + KE.name });
    if (exE) addRoad([at(dirE, rv * 0.85), [V[0] + (flip ? -1 : 1) * (rv + 30), V[1] + 8], inner(exE, 22), inner(exE, 0)], mainHW, { name: 'Straße nach ' + exE.name });
    if (RG) for (const k of kingdoms) { const d = toward(V, k.approach); addRoad([at(d, rv * 0.85), [lerp(V[0], k.approach[0], 0.55), lerp(V[1], k.approach[1], 0.55) + 6], k.approach, k.gateP], mainHW, { name: 'Königsweg nach ' + k.name }); }
    const southEnd = coast ? [V[0], SZ - 30] : [V[0] - (flip ? -1 : 1) * 12, SZ - 22];
    addRoad([V, at(2, rv * 0.7), at(2, rv), [V[0] + 4, Math.min(SZ - 34, V[1] + rv + 30)], ...(exS ? [inner(exS, 18), inner(exS, 0)] : [southEnd])], mainHW, { name: exS ? 'Straße nach ' + exS.name : 'Südweg' });
    if (exN) addRoad([at(0, rv * 0.85), [lerp(at(0, rv)[0], exN.x, 0.5), Math.max(44, V[1] - rv - 26)], inner(exN, 34), inner(exN, 0)], mainHW, { name: 'Pass nach ' + exN.name });
    // Pfade zum See und zu den Feldern
    if (FT.lake) addRoad([at(dirE, rv * 0.85), ...(FT.farms ? [[farmC[0], farmC[1] + 26]] : []), [LK[0] - (flip ? -1 : 1) * (LR + 2), LK[1] - 4]], 1.1, { name: biome === 'desert' ? 'Weg zur Oase' : 'Seeweg' });
    if (hasRiver) addRoad([[riverX - (flip ? -1 : 1) * 30, V[1] + 8], [PF[0] - (flip ? -1 : 1) * 10, PF[1] + 40], [PF[0] - (flip ? -1 : 1) * 9, PF[1] + 10]], 1.0, { name: 'Pfad zum Wasserfall' });
    // Aussichtspunkt oben am Berg (liegt ein Pass im Norden, dann an der Passhöhe)
    const LOOK0 = P(J(178, 6), J(34, 4));
    const LOOK = exN ? [exN.x + (exN.x > SX / 2 ? -22 : 22), 30] : LOOK0;
    if (FT.lookout) {
      if (exN) addRoad([inner(exN, 34), [LOOK[0], LOOK[1] + 10], [LOOK[0], LOOK[1] + 6]], 1.0, { name: 'Gipfelpfad' });
      else addRoad([FT.mine ? [M[0], M[1] + 16] : at(0, rv + 10), [(FT.mine ? M[0] : V[0]) + (flip ? -1 : 1) * 26, (FT.mine ? M[1] : V[1] - rv) + 8], [LOOK[0] - (flip ? -1 : 1) * 14, LOOK[1] + 22], [LOOK[0], LOOK[1] + 6]], 1.0, { name: 'Gipfelpfad' });
    }
    // Wege zu den Weilern: zum nächsten Punkt einer Straße
    for (const hm of HAMLETS) {
      let best = null, bd = 1e9;
      for (const r of roads) for (let i = 0; i < r.pts.length; i += 3) { const p = r.pts[i], d = Math.hypot(p[0] - hm.x, p[1] - hm.z); if (d < bd && d > hm.r + 6) { bd = d; best = p; } }
      if (best) addRoad([[hm.x, hm.z], [lerp(hm.x, best[0], 0.5), lerp(hm.z, best[1], 0.5)], best], 1.2, { name: hm.name });
    }

    for (let k = 0; k < N; k++) {
      const d = roadD[k];
      if (d > 1e8 || roadB[k]) continue;
      const hw = roadW[k];
      const w = 1 - smooth(hw + 0.6, hw + 4.5, d);
      if (w > 0) Hf[k] = lerp(Hf[k], roadH[k], w);
    }

    // ---------- Blöcke ----------
    await tick(0.2, 'Erde und Stein…');
    const H = gen.H;
    for (let k = 0; k < N; k++) H[k] = clamp(Math.round(Hf[k]), 2, SY - 8);
    const nearWater = k => (hasRiver && riverD[k] < riverW(k % SX, Math.floor(k / SX)) + 3.2) || lakeD[k] < 3 || (coast && H[k] <= WL + 1);
    const B = gen.data;
    const SXZ = SX * SZ;
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const k = z * SX + x, h = H[k];
      let slope = 0;
      for (const [dx, dz] of DIRS) { const xx = x + dx, zz = z + dz; if (xx >= 0 && zz >= 0 && xx < SX && zz < SZ) slope = Math.max(slope, Math.abs(h - H[zz * SX + xx])); }
      const mm = mmask[k];
      let top = style.top, under = style.under;
      const wet = nearWater(k);
      if (biome === 'swamp' && h <= WL + 1) { const v = hash2(x, z, seed); top = h <= WL - 1 ? (v < 0.7 ? X.MUD : X.CLAY) : v < 0.55 ? X.MUD : X.GRASS; under = X.MUD; }
      else if (h <= WL - 1) { const v = hash2(x, z, seed); top = v < 0.5 ? X.SAND : v < 0.8 ? X.GRAVEL : X.CLAY; under = X.SAND; }
      else if (h <= WL + 1 && wet) { top = X.SAND; under = X.SAND; }
      else if (h >= 47) { top = X.SNOWBLOCK; under = X.STONE; }
      else if (slope >= 3 || (mm > 0.75 && h > 30 && hash2(x, z, seed + 9) < 0.55 + (h - 30) * 0.04)) { top = hash2(x, z, seed + 3) < 0.15 ? X.GRAVEL : X.STONE; under = X.STONE; }
      else if (biome === 'desert' && hasRiver && riverD[k] < 11) { top = X.GRASS; under = X.DIRT; }
      else if (biome === 'snow' && h < WL + 3 && wet) { top = X.SNOW; }
      if (biome === 'snow' && top === X.GRASS) top = X.SNOW;
      if (biome === 'ash' && top === X.GRASS) { const v = hash2(x, z, seed + 5) + n5(x / 14, z / 14) * 0.25; top = v < 0.14 ? X.GRAVEL : v < 0.3 ? X.DIRT : X.GRASS; }
      if (biome === 'swamp' && top === X.GRASS && n5(x / 11, z / 11) > 0.35) top = X.MUD;
      for (let y = 0; y <= h; y++) B[y * SXZ + k] = y === 0 ? X.DARKSTONE : y === h ? top : y > h - 4 ? under : (biome === 'desert' && y > h - 8 ? X.SANDSTONE : X.STONE);
      for (let y = h + 1; y <= WL; y++) B[y * SXZ + k] = X.WATER;
      if (biome === 'snow' && h < WL && lakeD[k] < 0 && !(hasRiver && riverD[k] < 6)) B[WL * SXZ + k] = X.ICE;
      gen.zone[k] = h <= WL - 1 ? 3 : mm > 0.6 && h > 26 ? 2 : 0;
    }
    // Wege und Plätze
    for (let k = 0; k < N; k++) {
      const d = roadD[k];
      if (d > 1e8 || roadB[k]) continue;
      const z = Math.floor(k / SX), x = k - z * SX;
      if (d <= roadW[k] + n6(x / 3, z / 3) * 0.6 && H[k] > WL) {
        const vd = Math.hypot(x - V[0], z - V[1]);
        B[H[k] * SXZ + k] = vd < 16 && scale !== 'village' && scale !== 'hamlet' ? X.PLAZA : X.PATH;
        gen.occ[k] = 1;
      }
    }
    for (let z = V[1] - 8; z <= V[1] + 8; z++) for (let x = V[0] - 8; x <= V[0] + 8; x++) {
      if (Math.abs(x - V[0]) + Math.abs(z - V[1]) > 14) continue;
      const k = z * SX + x;
      H[k] = Hv; for (let y = Hv - 3; y <= Hv; y++) B[y * SXZ + k] = y === Hv ? X.PLAZA : X.COBBLE;
      for (let y = Hv + 1; y < Hv + 8; y++) B[y * SXZ + k] = 0;
      gen.occ[k] = 1;
    }

    // Brücken
    for (const r of roads) for (const [i0, i1, hb] of r.bridges) {
      const pts = r.pts.slice(Math.max(0, i0 - 2), Math.min(r.pts.length, i1 + 2));
      for (const [px, pz] of pts) {
        for (let z = Math.floor(pz - 3); z <= pz + 3; z++) for (let x = Math.floor(px - 3); x <= px + 3; x++) {
          const d = Math.hypot(x + 0.5 - px, z + 0.5 - pz);
          if (d <= r.hw + 0.3) { gen.set(x, hb, z, X.PLANKS); for (let y = hb + 1; y < hb + 4; y++) if (gen.get(x, y, z) !== X.PLANKS) gen.set(x, y, z, 0); gen.occ[z * SX + x] = 1; }
        }
      }
      for (let q = i0; q <= Math.min(i1, r.pts.length - 2); q++) {
        const [px, pz] = r.pts[q], [qx, qz] = r.pts[q + 1];
        const L = Math.hypot(qx - px, qz - pz) || 1, nx = -(qz - pz) / L, nz = (qx - px) / L;
        for (const s of [-1, 1]) {
          const x = Math.floor(px + nx * (r.hw + 0.9) * s), z = Math.floor(pz + nz * (r.hw + 0.9) * s);
          if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) < r.hw + 0.2) continue;
          gen.set(x, hb, z, X.PLANKS); gen.set(x, hb + 1, z, X.FENCE); gen.occ[z * SX + x] = 2;
        }
      }
      // Pfeiler
      for (let q = i0; q < i1; q += 5) {
        const [px, pz] = r.pts[q];
        for (const s of [-1, 1]) {
          const dir = r.pts[Math.min(r.pts.length - 1, q + 1)], ddx = dir[0] - px, ddz = dir[1] - pz, L = Math.hypot(ddx, ddz) || 1;
          const x = Math.round(px - ddz / L * (r.hw + 1) * s), z = Math.round(pz + ddx / L * (r.hw + 1) * s);
          for (let y = hb - 1; y > 0 && (gen.get(x, y, z) === X.WATER || !gen.get(x, y, z)); y--) gen.set(x, y, z, X.COBBLE);
          if (q % 10 === 0) { gen.set(x, hb + 1, z, X.STONE_FENCE); gen.set(x, hb + 2, z, X.TORCH); gen.ent.lights.push({ x: x + 0.5, y: hb + 2.6, z: z + 0.5, kind: 'torch' }); }
        }
      }
    }

    // Wasserfall: Wasser stürzt über die Felswand ins Becken, dahinter eine Grotte
    const pois = gen.ent.pois;
    if (hasRiver) {
      const fx = PF[0], cz = PF[1] - 7;
      const cliffTop = Math.max(H[cz * SX + fx], H[cz * SX + fx - 1], H[cz * SX + fx + 1]);
      if (cliffTop > WL + 6) {
        for (let x = fx - 1; x <= fx + 1; x++) {
          for (let y = WL + 1; y <= cliffTop; y++) gen.set(x, y, cz, X.WATER);
          for (let z = cz - 7; z < cz; z++) { const hh = H[z * SX + x]; gen.set(x, hh, z, X.WATER); gen.set(x, hh - 1, z, X.STONE); }
        }
        for (let z = cz - 4; z < cz; z++) for (let x = fx - 2; x <= fx + 2; x++) {
          gen.set(x, WL + 1, z, X.STONE);
          for (let y = WL + 2; y <= WL + 5; y++) gen.set(x, y, z, 0);
        }
        for (const x of [fx - 2, fx + 2]) { gen.set(x, WL + 1, cz, X.STONE); gen.set(x, WL + 2, cz, 0); gen.set(x, WL + 3, cz, 0); gen.set(x, WL + 1, cz + 1, X.STONE); }
        gen.set(fx - 2, WL + 2, cz - 4, X.HERB); gen.set(fx + 2, WL + 2, cz - 3, X.HERB); gen.set(fx + 1, WL + 2, cz - 4, X.LANTERN);
        gen.ent.lights.push({ x: fx + 1.5, y: WL + 2.5, z: cz - 3.5, kind: 'lantern' });
        gen.ent.chests.push({ x: fx + 0.5, y: WL + 2, z: cz - 3.5, facing: 2, loot: { gold: 15, item: 'potion' }, poi: 'falls' });
        pois.push({ id: 'falls', name: 'Grotte hinter dem Wasserfall', x: fx + 0.5, y: WL + 2, z: cz - 2, r: 3.5, hint: 'Hinter dem rauschenden Wasser soll ein Versteck liegen.' });
        for (let x = fx - 4; x <= fx + 4; x++) for (let z = cz - 8; z <= cz + 2; z++) gen.occ[z * SX + x] = 4;
        gen.ent.regions.push({ name: 'Rauschender Fall', x: fx, z: cz + 6, r: 14, kind: 'falls' });
        gen.falls = { x: fx + 0.5, y: WL + 1, z: cz + 1, top: cliffTop };
      }
    }

    // ---------- Gebäude ----------
    await tick(0.3, 'Das Dorf wird gebaut…');
    const S = OW.Structures.S;
    const vName0 = pick(NAME_A) + pick(['dorf', 'feld', 'heim', 'au', 'furt', 'tal', 'hausen', 'stett']);
    const cName0 = 'Burg ' + pick(NAME_A) + pick(['stein', 'fels', 'eck', 'burg', 'wacht']);
    const vName = RG ? RG.vname : cfg.names && cfg.names.village || vName0;
    const cName = RG ? RG.cname || cName0 : cfg.names && cfg.names.castle || cName0;
    gen.names = { village: vName, castle: cName };
    const blds = {};
    const want = [];
    want.push(['house', { kind: 'elder', name: 'Haus des Dorfvorstehers', w: 9, d: 8, h: 5 }, 'elder']);
    want.push(['tavern', { name: 'Gasthaus „Zum ' + pick(['Goldenen Hirsch', 'Tanzenden Bären', 'Grünen Krug', 'Schwarzen Raben', 'Lachenden Eber', 'Alten Fass']) + '“' }, 'tavern']);
    want.push(['smithy', {}, 'smithy']);
    if (scale !== 'hamlet') want.push(['chapel', { name: cfg.buildings && cfg.buildings.includes('temple') ? 'Tempel' : 'Kapelle' }, 'chapel']);
    if (cfg.buildings && cfg.buildings.includes('library')) want.push(['house', { kind: 'library', name: 'Bibliothek', w: 9, d: 7, h: 5, wall: style.stone }, 'library']);
    if (cfg.buildings && cfg.buildings.includes('barracks')) want.push(['house', { kind: 'barracks', name: 'Kaserne', w: 11, d: 7, h: 4, wall: style.stone }, 'barracks']);
    if (cfg.buildings && cfg.buildings.includes('granary')) want.push(['house', { kind: 'granary', name: 'Kornspeicher', w: 7, d: 7, h: 6 }, 'granary']);
    const nHouses = scale === 'capital' ? 22 : scale === 'town' ? 15 : scale === 'hamlet' ? 5 : 9 + Math.min(4, Math.floor((cfg.pop || 8) / 4));
    for (let i = 0; i < nHouses; i++) want.push(['house', { name: 'Wohnhaus' }, null]);
    const slots = [];
    for (let d = 0; d < 4; d++) for (const side of [-1, 1]) {
      const perp = [DIRS[d][1] * -side, DIRS[d][0] * side];   // senkrecht zur Straße
      const facing = toward([0, 0], [-perp[0], -perp[1]]);
      for (let t = 12; t < rv + 6; t += 1) slots.push({ d, side, t, x: V[0] + DIRS[d][0] * t + perp[0] * (mainHW + 2.5), z: V[1] + DIRS[d][1] * t + perp[1] * (mainHW + 2.5), facing });
    }
    slots.sort((a, b) => a.t - b.t || a.d - b.d || a.side - b.side);
    const usedSlot = new Set();
    for (const [type, o, key] of want) {
      for (const s of slots) {
        const sk = s.d + ':' + s.side + ':' + s.t;
        if (usedSlot.has(sk)) continue;
        const rec = S[type](gen, Math.round(s.x), Math.round(s.z), s.facing, Object.assign({}, o));
        if (rec) {
          if (key) blds[key] = rec;
          (blds.houses = blds.houses || []).push(rec);
          usedSlot.add(sk);
          break;
        }
      }
    }
    // zweite Häuserreihe für Städte: kleine Gassen parallel zu den Hauptstraßen
    if (scale === 'town' || scale === 'capital') {
      for (let i = 0; i < 10; i++) {
        const a = rnd() * Math.PI * 2, r = rv * (0.45 + rnd() * 0.5);
        const x = Math.round(V[0] + Math.cos(a) * r), z = Math.round(V[1] + Math.sin(a) * r);
        const rec = S.house(gen, x, z, toward([x, z], V));
        if (rec) blds.houses.push(rec);
      }
    }
    S.well(gen, V[0] - 1, V[1] - 1);
    gen.ent.props.push({ type: 'board', x: V[0] + 3.5, y: Hv + 1, z: V[1] - 3.5, facing: 2 });
    const stallGoods = [X.PUMPKIN, X.MELON, X.HAY, X.CRATE, X.BARREL];
    blds.stalls = [];
    for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
      const st = S.stall(gen, V[0] + dx, V[1] + dz, toward([V[0] + dx, V[1] + dz], V), stallGoods[blds.stalls.length % stallGoods.length]);
      if (st) blds.stalls.push(st);
    }
    for (const [dx, dz] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) { gen.set(V[0] + dx, Hv + 1, V[1] + dz, X.STONE_FENCE); gen.set(V[0] + dx, Hv + 2, V[1] + dz, X.TORCH); gen.ent.lights.push({ x: V[0] + dx + 0.5, y: Hv + 2.6, z: V[1] + dz + 0.5, kind: 'torch' }); }
    // Laternenpfähle entlang der Hauptstraßen
    for (let d = 0; d < 4; d++) for (let t = 14; t < rv; t += 11) {
      const [x, z] = at(d, t);
      const px = Math.round(x + DIRS[d][1] * (mainHW + 1.2)), pz = Math.round(z + DIRS[d][0] * (mainHW + 1.2));
      const k = pz * SX + px;
      if (gen.occ[k] >= 2 || H[k] <= WL) continue;
      gen.set(px, H[k] + 1, pz, X.FENCE); gen.set(px, H[k] + 2, pz, X.TORCH);
      gen.ent.lights.push({ x: px + 0.5, y: H[k] + 2.6, z: pz + 0.5, kind: 'torch' });
      gen.occ[k] = 2;
    }

    // Stadtmauer (Hauptstadt oder Provinz mit Stadtmauern)
    if (scale === 'capital' || (cfg.walls)) {
      const R = rv + 6;
      for (let a = 0; a < Math.PI * 2; a += 0.004) {
        const x = Math.round(V[0] + Math.cos(a) * R), z = Math.round(V[1] + Math.sin(a) * R);
        if (x < 2 || z < 2 || x >= SX - 2 || z >= SZ - 2) continue;
        const k = z * SX + x;
        if (gen.occ[k] === 1 || roadD[k] < 3.5 || H[k] <= WL) continue;
        for (let y = H[k] + 1; y <= H[k] + 5; y++) gen.set(x, y, z, style.stone);
        if (Math.round(a * 200) % 2) gen.set(x, H[k] + 6, z, style.stone);
        gen.occ[k] = 2;
      }
    }

    // Burg
    await tick(0.38, 'Die Burg wird errichtet…');
    const cStyle = biome === 'desert' ? 'sand' : biome === 'snow' || biome === 'mountain' ? 'hoch' : undefined;
    if (FT.castle) blds.castle = S.castle(gen, C[0], C[1] + 18, 2, Object.assign({ name: cName }, cStyle && { style: cStyle }));
    if (FT.castle && !blds.castle) blds.castle = S.castle(gen, C[0], C[1] + 18, 2, Object.assign({ name: cName, size: 31 }, cStyle && { style: cStyle }));
    if (blds.castle) {
      gen.ent.regions.push({ name: cName, x: (blds.castle.x0 + blds.castle.x1) / 2, z: (blds.castle.z0 + blds.castle.z1) / 2, r: 30, kind: 'castle' });
      pois.push({ id: 'castle', name: cName, x: blds.castle.gate.x, y: blds.castle.floorY, z: blds.castle.gate.z, r: 10, landmark: true });
    }

    // Wachturm am Dorfrand
    const twr = at(dC === 0 ? 2 : 0, rv + 4);
    blds.tower = S.tower(gen, Math.round(twr[0] + 5), Math.round(twr[1]), toward(twr, V)) || S.tower(gen, Math.round(twr[0] - 6), Math.round(twr[1]), toward(twr, V));

    // Felder, Mühle, Scheune, Weide
    await tick(0.44, 'Felder werden bestellt…');
    blds.farms = [];
    if (FT.farms) {
    const fieldAt = (fx, fz, w, d, crop) => {
      for (let z = fz; z < fz + d; z++) for (let x = fx; x < fx + w; x++) {
        const k = z * SX + x;
        if (x < 2 || z < 2 || x >= SX - 2 || z >= SZ - 2 || gen.occ[k] || H[k] <= WL + 0) return false;
      }
      const hs = [];
      for (let z = fz; z < fz + d; z++) for (let x = fx; x < fx + w; x++) hs.push(H[z * SX + x]);
      hs.sort((a, b) => a - b);
      if (hs[hs.length - 1] - hs[0] > 3) return false;
      const h = hs[hs.length >> 1];
      for (let z = fz - 1; z <= fz + d; z++) for (let x = fx - 1; x <= fx + w; x++) {
        const k = z * SX + x, border = z === fz - 1 || z === fz + d || x === fx - 1 || x === fx + w;
        if (border) { if (!gen.occ[k] && Math.abs(H[k] - h) <= 1 && (x + z) % 9 !== 0) { for (let y = H[k] + 1; y < H[k] + 4; y++) gen.set(x, y, z, 0); gen.set(x, H[k] + 1, z, X.FENCE); gen.occ[k] = 3; } continue; }
        for (let y = Math.min(H[k], h) - 2; y <= h; y++) gen.set(x, y, z, y === h ? ((x - fx) % 5 === 2 ? X.WATER : X.FARMLAND) : X.DIRT);
        for (let y = h + 1; y < h + 6; y++) gen.set(x, y, z, 0);
        if ((x - fx) % 5 !== 2) gen.set(x, h + 1, z, crop);
        H[k] = h; gen.occ[k] = 3;
      }
      blds.farms.push({ x0: fx, z0: fz, x1: fx + w - 1, z1: fz + d - 1, y: h + 1 });
      for (let z = fz; z < fz + d; z++) for (let x = fx; x < fx + w; x++) gen.zone[z * SX + x] = 4;
      return true;
    };
    const fdir = flip ? -1 : 1;
    let tries = 0;
    for (let i = 0; i < 40 && blds.farms.length < (scale === 'village' ? 4 : 5) && tries < 200; tries++) {
      const fx = Math.round(farmC[0] + (rnd() - 0.5) * 50 * fdir - 7), fz = Math.round(farmC[1] + (rnd() - 0.5) * 46 - 6);
      fieldAt(fx, fz, 12 + Math.floor(rnd() * 4), 9 + Math.floor(rnd() * 4), rnd() < 0.7 ? X.WHEAT : X.CARROTS);
    }
    blds.mill = S.windmill(gen, Math.round(farmC[0] + 14 * fdir), Math.round(farmC[1] - 18), toward([farmC[0] + 14 * fdir, farmC[1] - 18], V)) ||
      S.windmill(gen, Math.round(farmC[0] - 4 * fdir), Math.round(farmC[1] + 22), 0);
    blds.farmhouse = S.house(gen, Math.round(farmC[0] + 2 * fdir), Math.round(farmC[1] - 20), 2, { kind: 'farm', name: 'Bauernhof', w: 9, d: 7 }) ||
      S.house(gen, Math.round(farmC[0] - 12 * fdir), Math.round(farmC[1] + 24), 0, { kind: 'farm', name: 'Bauernhof', w: 9, d: 7 });
    // Weide mit Zaun
    const pasture = { x: Math.round(farmC[0] + 24 * fdir), z: Math.round(farmC[1] + 6), r: 9 };
    for (let a = 0; a < Math.PI * 2; a += 0.02) {
      const x = Math.round(pasture.x + Math.cos(a) * pasture.r), z = Math.round(pasture.z + Math.sin(a) * pasture.r * 0.8);
      const k = z * SX + x;
      if (x < 2 || z < 2 || x >= SX - 2 || z >= SZ - 2 || gen.occ[k] || H[k] <= WL || a > 1.4 && a < 1.7) continue;
      gen.set(x, H[k] + 1, z, X.FENCE); gen.occ[k] = 3;
    }
    for (let i = 0; i < 6; i++) gen.ent.animals.push({ kind: i < 4 ? 'sheep' : 'cow', x: pasture.x + (rnd() - 0.5) * 8, z: pasture.z + (rnd() - 0.5) * 6, zone: pasture });
    gen.ent.regions.push({ name: 'Felder von ' + vName, x: farmC[0], z: farmC[1], r: 36, kind: 'farm' });
    for (let i = 0; i < 3; i++) { const h = blds.farmhouse || blds.mill; if (h) gen.ent.props.push({ type: 'hay', x: h.front.x + (rnd() - 0.5) * 8, y: 0, z: h.front.z + 3 + rnd() * 3 }); }
    if (blds.farms[0]) { const f = blds.farms[0]; gen.ent.props.push({ type: 'scarecrow', x: (f.x0 + f.x1) / 2 + 0.5, y: f.y, z: (f.z0 + f.z1) / 2 + 0.5 }); }
    }

    // Mine im Berg
    await tick(0.5, 'Die alte Mine wird gegraben…');
    const mineAt = MM => {
      const mine = { x: MM.x, z: MM.z + 6, name: MM.name, id: MM.id };
      const ex = MM.x, ez = MM.z + 6;
      const floorY = Math.max(WL + 3, H[ez * SX + ex] + 1);
      let len = 0;
      for (let t = 0; t < 46; t++) {
        const z = ez - t, wob = Math.round(Math.sin(t / 7) * 1.5);
        for (let dx = -1; dx <= 1; dx++) {
          const x = ex + dx + wob;
          gen.set(x, floorY - 1, z, X.GRAVEL);
          for (let y = floorY; y < floorY + 3; y++) gen.set(x, y, z, 0);
          if (gen.get(x, floorY + 3, z) === 0 && t > 8) gen.set(x, floorY + 3, z, X.STONE);
          gen.occ[z * SX + x] = 4;
          const k = z * SX + x; H[k] = Math.min(H[k], floorY - 1);
        }
        if (t % 5 === 2) {
          for (const dx of [-2, 2]) for (let y = floorY; y < floorY + 3; y++) gen.set(ex + dx + wob, y, z, X.TIMBER);
          for (let dx = -2; dx <= 2; dx++) gen.set(ex + dx + wob, floorY + 3, z, X.TIMBER);
          if (t % 10 === 2) { gen.set(ex + wob, floorY + 2, z, X.LANTERN); gen.ent.lights.push({ x: ex + wob + 0.5, y: floorY + 2.5, z: z + 0.5, kind: 'lantern' }); }
        }
        len = t;
      }
      // Höhle mit Erz am Ende
      const hx = ex + Math.round(Math.sin(len / 7) * 1.5), hz = ez - len - 5;
      for (let z = hz - 7; z <= hz + 7; z++) for (let x = hx - 8; x <= hx + 8; x++) for (let y = floorY - 1; y < floorY + 7; y++) {
        const d = Math.hypot((x - hx) / 8, (z - hz) / 7, (y - floorY - 1.5) / 5);
        if (d < 1 + n6(x / 3 + y / 4, z / 3) * 0.15) { gen.set(x, y, z, y === floorY - 1 ? X.GRAVEL : 0); gen.occ[z * SX + x] = 4; }
      }
      let ores = 0;
      for (let z = hz - 9; z <= hz + 9; z++) for (let x = hx - 10; x <= hx + 10; x++) for (let y = floorY; y < floorY + 8; y++) {
        const id = gen.get(x, y, z);
        if (id !== X.STONE && id !== X.GRAVEL) continue;
        const air = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]].some(([a, b, c]) => gen.get(x + a, y + b, z + c) === 0);
        if (air && hash2(x * 7 + y, z, seed + 11) < 0.13) { gen.set(x, y, z, X.ORE); ores++; }
      }
      for (let t = 10; t < 40; t += 7) { const z = ez - t; for (const dx of [-2, 2]) { const x = ex + dx + Math.round(Math.sin(t / 7) * 1.5); if (gen.get(x, floorY + 1, z) === X.STONE) { gen.set(x, floorY + 1, z, X.ORE); ores++; } } }
      gen.set(hx, floorY, hz + 6, X.CRATE); gen.set(hx + 1, floorY, hz + 6, X.BARREL);
      for (const [dx, dz] of [[-4, 0], [4, 0], [0, -4]]) { gen.set(hx + dx, floorY, hz + dz, X.LANTERN); gen.ent.lights.push({ x: hx + dx + 0.5, y: floorY + 0.5, z: hz + dz + 0.5, kind: 'lantern' }); }
      if (cfg.wonder === 'crystal' || MM.name === 'Kristallhöhle') for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; gen.set(Math.round(hx + Math.cos(a) * 6), floorY + Math.floor(rnd() * 3), Math.round(hz + Math.sin(a) * 5), X.HERB); }
      // Eingang mit Holzrahmen, Kisten und Fackeln
      for (let y = floorY; y < floorY + 4; y++) { gen.set(ex - 2, y, ez + 1, X.TIMBER); gen.set(ex + 2, y, ez + 1, X.TIMBER); }
      for (let dx = -2; dx <= 2; dx++) gen.set(ex + dx, floorY + 3, ez + 1, X.TIMBER);
      gen.set(ex - 3, floorY, ez + 2, X.CRATE); gen.set(ex + 3, floorY, ez + 2, X.BARREL); gen.set(ex - 3, floorY + 1, ez + 2, X.TORCH); gen.set(ex + 3, floorY + 1, ez + 2, X.TORCH);
      gen.ent.lights.push({ x: ex - 2.5, y: floorY + 1.6, z: ez + 2.5, kind: 'torch' }, { x: ex + 3.5, y: floorY + 1.6, z: ez + 2.5, kind: 'torch' });
      gen.ent.props.push({ type: 'sign', x: ex + 0.5, y: floorY + 3, z: ez + 1.5, facing: 2, text: MM.name });
      mine.floorY = floorY; mine.entrance = { x: ex + 0.5, z: ez + 3.5 }; mine.cave = { x: hx + 0.5, z: hz + 0.5 }; mine.ores = ores;
      gen.ent.regions.push({ name: MM.name, x: hx, z: hz + 14, r: 26, kind: 'mine' });
      pois.push(Object.assign({ id: MM.id, name: MM.name, x: ex + 0.5, y: floorY, z: ez + 2, r: 8 }, MM.id === 'mine' ? { landmark: true } : { hint: 'In den Bergen ' + where(ex, ez) + ' liegt die ' + MM.name + '. Man sagt, ganz hinten stehe eine Truhe.' }));
      if (MM.id !== 'mine') gen.ent.chests.push({ x: hx + 0.5, y: floorY, z: hz - 2.5, facing: 2, loot: { gold: 25 + lvl * 6, item: 'potion' }, poi: MM.id });
      return mine;
    };
    const mines = MINES.map(mineAt), mine = mines[0] || null;


    // Steg am See und Boot
    const dockAt = (cx, cz, r, name) => {
      let best = null;
      for (let a = 0; a < Math.PI * 2; a += 0.1) {
        const x = Math.round(cx + Math.cos(a) * (r + 3)), z = Math.round(cz + Math.sin(a) * (r + 3));
        if (x < 4 || z < 4 || x >= SX - 4 || z >= SZ - 4) continue;
        const d = Math.hypot(x - V[0], z - V[1]);
        if (H[z * SX + x] > WL && gen.occ[z * SX + x] < 2 && (!best || d < best.d)) best = { x, z, d, a };
      }
      if (!best) return null;
      const dx = -Math.cos(best.a), dz = -Math.sin(best.a);
      const pier = [];
      for (let t = 0; t < 12; t++) {
        const x = Math.round(best.x + dx * t), z = Math.round(best.z + dz * t);
        for (const s of [-1, 0, 1]) {
          const xx = x + Math.round(-dz * s), zz = z + Math.round(dx * s);
          gen.set(xx, WL + 1, zz, X.PLANKS);
          for (let y = WL + 2; y < WL + 5; y++) if (gen.get(xx, y, zz) !== X.PLANKS) gen.set(xx, y, zz, 0);
          gen.occ[zz * SX + xx] = 2;
          if (t % 4 === 3 && s !== 0) for (let y = WL; y > 0 && gen.get(xx, y, zz) === X.WATER; y--) gen.set(xx, y, zz, X.LOG);
        }
        pier.push({ x: x + 0.5, z: z + 0.5 });
      }
      const end = pier[pier.length - 1];
      gen.set(Math.floor(end.x), WL + 2, Math.floor(end.z), X.BARREL);
      gen.ent.props.push({ type: 'boat', x: end.x - dz * 2.2, y: WL + 0.9, z: end.z + dx * 2.2, rot: Math.atan2(dx, dz) });
      gen.set(Math.round(best.x - dz * 2), WL + 2, Math.round(best.z + dx * 2), X.TORCH);
      gen.ent.lights.push({ x: Math.round(best.x - dz * 2) + 0.5, y: WL + 2.6, z: Math.round(best.z + dx * 2) + 0.5, kind: 'torch' });
      return { name, start: { x: best.x + 0.5, z: best.z + 0.5 }, end, y: WL + 2 };
    };
    if (FT.lake && biome !== 'desert') blds.dock = dockAt(LK[0], LK[1], LR, 'Steg');
    const lakeName = biome === 'desert' ? 'Oase von ' + vName : pick(NAME_A) + 'see';
    if (FT.lake) gen.ent.regions.push({ name: lakeName, x: LK[0], z: LK[1], r: LR + 10, kind: 'lake' });
    // Insel mit Schatz
    if (island) {
      const x = ISL[0], z = ISL[1], k = z * SX + x;
      gen.ent.chests.push({ x: x + 0.5, y: H[k] + 1, z: z + 0.5, facing: 1, loot: { gold: 20, item: 'relic' }, poi: 'island' });
      gen.occ[k] = 4;
      pois.push({ id: 'island', name: 'Schatzinsel im ' + lakeName, x: x + 0.5, y: H[k] + 1, z: z + 0.5, r: 5, hint: 'Mitten im See liegt eine kleine Insel. Schwimmen soll gesund sein.' });
    }
    if (coast) { blds.harbor = dockAt(V[0], SZ + 8, 30, 'Hafen'); gen.ent.regions.push({ name: 'Küste von ' + vName, x: V[0], z: SZ - 10, r: 50, kind: 'coast' }); }

    // ---------- Versteckte Orte ----------
    await tick(0.56, 'Geheimnisse werden versteckt…');
    const clearing = (cx, cz, r) => { for (let z = cz - r; z <= cz + r; z++) for (let x = cx - r; x <= cx + r; x++) if (Math.hypot(x - cx, z - cz) <= r && x > 1 && z > 1 && x < SX - 2 && z < SZ - 2 && !gen.occ[z * SX + x]) gen.occ[z * SX + x] = 4; };
    // Fremde Königreiche: Burg im eigenen Baustil, Dorf vor dem Tor, Fahnen in der Farbe des Reichs.
    // Ihre Truhen und Dinge kommen ans Ende der Listen, damit alte Spielstände (nach Nummer gespeichert) stimmen.
    const kp0 = gen.ent.props.length, kc0 = gen.ent.chests.length;
    for (const k of kingdoms) {
      const F = DIRS0[k.dir], pr = [-F[1], F[0]];
      const KS = { hoch: { roof: X.ROOF_SLATE, wall: X.PLASTER }, wald: { roof: X.ROOF_BROWN, wall: X.DARK_PLANKS }, sand: { roof: X.ROOF_TERRA, wall: X.SANDSTONE } }[k.style];
      let rec = null;
      for (const [ox, oz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, -3]]) {
        const fx = Math.round(k.cx + F[0] * KN / 2 + pr[0] * ox + F[0] * oz), fz = Math.round(k.cz + F[1] * KN / 2 + pr[1] * ox + F[1] * oz);
        rec = S.castle(gen, fx, fz, k.dir, { name: 'Burg ' + k.name, keepName: 'Thronsaal von ' + k.name, size: KN, style: k.style, color: k.color, kingdom: k.id,
          treasure: { gold: 90 + Math.floor(rnd2(k) * 60), item: 'potion', kingdom: k.id } });
        if (rec) break;
      }
      if (!rec) { k.failed = true; continue; }
      k.castle = rec; rec.kingdom = k.id;
      if (rec.treasury) rec.treasury.kingdom = k.id;
      k.x = (rec.x0 + rec.x1) / 2 + 0.5; k.z = (rec.z0 + rec.z1) / 2 + 0.5; k.y = rec.floorY;
      // Häuser beidseits der Straße vor dem Tor
      k.houses = [];
      const g0 = rec.gate;
      // bis zu fünf Häuser; je Platz mehrere Versuche (weiter weg von der Straße, etwas vor oder zurück)
      for (const [t, side] of [[9, 1], [9, -1], [19, 1], [19, -1], [29, 1], [29, -1], [37, 1], [37, -1]]) {
        if (k.houses.length >= 5) break;
        let h = null;
        for (const [lat, fw] of [[8.5, 0], [8.5, 3], [11, 0], [8.5, -3], [11, 3], [13, 0]]) {
          const hx = Math.round(g0.x + F[0] * (t + fw) + pr[0] * side * lat), hz = Math.round(g0.z + F[1] * (t + fw) + pr[1] * side * lat);
          const face = toward([hx, hz], [Math.round(g0.x + F[0] * (t + fw)), Math.round(g0.z + F[1] * (t + fw))]);
          h = S.house(gen, hx, hz, face, { roof: KS.roof, wall: KS.wall, name: 'Haus in ' + k.name, chimney: true });
          if (h) break;
        }
        if (h) { h.kingdom = k.id; k.houses.push(h); }
      }
      k.square = { x: g0.x + F[0] * 14, z: g0.z + F[1] * 14 };
      gen.ent.props.push({ type: 'flag', x: k.square.x + pr[0] * 3.5, y: null, z: k.square.z + pr[1] * 3.5, big: true, color: k.color, kingdom: k.id });
      clearing(Math.round(k.cx + F[0] * 10), Math.round(k.cz + F[1] * 10), 34);
      gen.ent.regions.push({ name: k.name, x: k.x + F[0] * 12, z: k.z + F[1] * 12, r: 40, kind: 'kingdom', kingdom: k.id });
      pois.push({ id: k.id, name: 'Burg ' + k.name, x: g0.x, y: rec.floorY, z: g0.z, r: 12, landmark: true });
    }
    gen.kingdoms = kingdoms.filter(k => !k.failed);
    const kProps = gen.ent.props.splice(kp0), kChests = gen.ent.chests.splice(kc0);

    // Steinkreis
    if (FT.stones) {
      const SC = AT.SC ? P(AT.SC[0], AT.SC[1]) : P(J(58, 6), J(212, 8));
      const big = cfg.wonder === 'stones';
      const r = big ? 9 : 6;
      clearing(SC[0], SC[1], r + 5);
      const k0 = SC[1] * SX + SC[0], h0 = H[k0];
      for (let i = 0; i < (big ? 12 : 8); i++) {
        const a = i / (big ? 12 : 8) * Math.PI * 2;
        const x = Math.round(SC[0] + Math.cos(a) * r), z = Math.round(SC[1] + Math.sin(a) * r);
        const hh = H[z * SX + x], th = big ? 5 : 3 + (i % 2);
        for (let y = hh + 1; y <= hh + th; y++) gen.set(x, y, z, rnd() < 0.3 ? X.MOSSY_BRICK : X.STONE);
        if (i % 2 === 0) { const a2 = (i + 1) / (big ? 12 : 8) * Math.PI * 2; const x2 = Math.round(SC[0] + Math.cos(a2) * r), z2 = Math.round(SC[1] + Math.sin(a2) * r); gen.set(x2, H[z2 * SX + x2] + th + 1, z2, X.STONE); gen.set(x, hh + th + 1, z, X.STONE); }
      }
      gen.set(SC[0], h0 + 1, SC[1], X.SLAB_STONE);
      gen.ent.chests.push({ x: SC[0] + 1.5, y: H[k0] + 1, z: SC[1] + 0.5, facing: 2, loot: { gold: 10, item: 'relic' }, poi: 'stones' });
      for (let i = 0; i < 6; i++) { const a = rnd() * 6.28, rr = rnd() * r; const x = Math.round(SC[0] + Math.cos(a) * rr), z = Math.round(SC[1] + Math.sin(a) * rr); if (gen.get(x, H[z * SX + x] + 1, z) === 0) gen.set(x, H[z * SX + x] + 1, z, i % 2 ? X.MUSHROOM_RED : X.HERB); }
      pois.push({ id: 'stones', name: big ? 'Großer Steinkreis (Weltwunder)' : 'Uralter Steinkreis', x: SC[0] + 0.5, y: h0 + 1, z: SC[1] + 0.5, r: r + 2, hint: 'Draußen ' + where(SC[0], SC[1]) + ' sollen alte Steine im Kreis stehen.' });
      gen.ent.regions.push({ name: big ? 'Steinkreis' : 'Steinkreis', x: SC[0], z: SC[1], r: r + 6, kind: 'poi' });
    }
    // Ruine eines Wachturms auf einem Hügel
    if (FT.ruin) {
      const RU = AT.RU ? P(AT.RU[0], AT.RU[1]) : P(J(46, 6), J(130, 8));
      clearing(RU[0], RU[1], 7);
      const hh = H[RU[1] * SX + RU[0]];
      for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
        const edge = Math.abs(x) === 3 || Math.abs(z) === 3;
        const xx = RU[0] + x, zz = RU[1] + z, g = H[zz * SX + xx];
        for (let y = Math.min(g, hh) - 2; y <= hh; y++) gen.set(xx, y, zz, y === hh ? X.COBBLE : X.STONE);
        for (let y = hh + 1; y < hh + 10; y++) gen.set(xx, y, zz, 0);
        H[zz * SX + xx] = hh;
        if (edge) { const top = hh + 2 + Math.floor(hash2(xx, zz, seed) * (x === 3 ? 7 : 4)); for (let y = hh + 1; y <= top; y++) gen.set(xx, y, zz, rnd() < 0.35 ? X.MOSSY_BRICK : style.stone); }
      }
      gen.set(RU[0] - 3, hh + 1, RU[1], 0); gen.set(RU[0] - 3, hh + 2, RU[1], 0);
      for (let i = 0; i < 10; i++) { const x = RU[0] + Math.floor((rnd() - 0.5) * 12), z = RU[1] + Math.floor((rnd() - 0.5) * 12); const k = z * SX + x; if (Math.abs(x - RU[0]) > 3 || Math.abs(z - RU[1]) > 3) gen.set(x, H[k] + 1, z, X.COBBLE); }
      gen.ent.chests.push({ x: RU[0] + 1.5, y: hh + 1, z: RU[1] + 1.5, facing: 3, loot: { gold: 12, item: 'potion' }, poi: 'ruin' });
      gen.set(RU[0] - 1, hh + 1, RU[1] - 1, X.WEB); gen.set(RU[0] + 2, hh + 3, RU[1] - 2, X.WEB);
      pois.push({ id: 'ruin', name: 'Verfallener Wachturm', x: RU[0] + 0.5, y: hh + 1, z: RU[1] + 0.5, r: 6, hint: 'Weit ' + where(RU[0], RU[1]) + ' steht ein zerfallener Turm aus alter Zeit.' });
      gen.ent.regions.push({ name: 'Verfallener Wachturm', x: RU[0], z: RU[1], r: 10, kind: 'poi' });
    }
    // Uralter Baum
    const giant = AT.G ? P(AT.G[0], AT.G[1]) : P(J(70, 6), J(276, 6));
    if (FT.giant) clearing(giant[0], giant[1], 9);
    // Aussichtspunkt
    if (FT.lookout) {
      const k = (LOOK[1] + 6) * SX + LOOK[0];
      const hh = H[k];
      for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { const xx = LOOK[0] + x, zz = LOOK[1] + 6 + z; gen.set(xx, hh, zz, X.STONEBRICK); for (let y = hh + 1; y < hh + 6; y++) gen.set(xx, y, zz, 0); gen.occ[zz * SX + xx] = 4; }
      gen.set(LOOK[0], hh + 1, LOOK[1] + 6, X.GOLD); gen.set(LOOK[0], hh + 2, LOOK[1] + 6, X.LANTERN);
      gen.ent.lights.push({ x: LOOK[0] + 0.5, y: hh + 2.5, z: LOOK[1] + 6.5, kind: 'lantern' });
      gen.set(LOOK[0] - 2, hh + 1, LOOK[1] + 6, X.STOOL); gen.set(LOOK[0] + 2, hh + 1, LOOK[1] + 6, X.STOOL);
      pois.push({ id: 'peak', name: 'Adlerblick', x: LOOK[0] + 0.5, y: hh + 1, z: LOOK[1] + 6.5, r: 4, hint: exN ? 'Oben am Pass nach ' + exN.name + ' steht ein Schrein mit weitem Blick.' : 'Ein Pfad führt hinauf in die Berge, zu einem Schrein mit weitem Blick.' });
      gen.ent.regions.push({ name: 'Adlerblick', x: LOOK[0], z: LOOK[1] + 6, r: 10, kind: 'poi' });
    }
    // Einsiedlerhütte
    const HE = AT.HE ? P(AT.HE[0], AT.HE[1]) : P(J(300, 4), J(168, 10));
    if (FT.hermit) blds.hermit = S.house(gen, HE[0], HE[1], flip ? 1 : 3, { kind: 'hermit', name: 'Einsiedlerhütte', w: 5, d: 5, h: 3, chimney: true, roof: X.ROOF_BROWN, wall: X.DARK_PLANKS });
    if (blds.hermit) { clearing(HE[0], HE[1], 8); gen.ent.props.push({ type: 'campfire', x: blds.hermit.front.x, y: 0, z: blds.hermit.front.z + 1 }); }
    // Monsterhort
    if (FT.lair) {
      const LA = AT.LA ? P(AT.LA[0], AT.LA[1]) : P(J(292, 4), J(56, 6));
      const hh = H[LA[1] * SX + LA[0]];
      clearing(LA[0], LA[1], 8);
      for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) {
        const xx = LA[0] + x, zz = LA[1] + z, d = Math.hypot(x, z);
        if (d > 4.5) continue;
        for (let y = hh; y < hh + 4; y++) if (d < 3.5) gen.set(xx, y, zz, 0);
        gen.set(xx, hh - 1, zz, X.DARKSTONE);
        if (d >= 3.5) for (let y = hh; y < hh + 2 + (x + z) % 3; y++) gen.set(xx, y, zz, X.MOSSY_BRICK);
        H[zz * SX + xx] = hh - 1;
      }
      for (let i = 0; i < 8; i++) gen.set(LA[0] + Math.floor((rnd() - 0.5) * 7), hh, LA[1] + Math.floor((rnd() - 0.5) * 7), i % 3 ? X.BONES : X.WEB);
      gen.ent.chests.push({ x: LA[0] + 0.5, y: hh, z: LA[1] + 0.5, facing: 2, loot: { gold: 25, item: 'relic' }, poi: 'lair' });
      gen.ent.lights.push({ x: LA[0] + 0.5, y: hh + 1, z: LA[1] + 2.5, kind: 'eerie' });
      const lairName = { wolves: 'Wolfsbau', trolls: biome === 'swamp' ? 'Höhle des Moortrolls' : 'Trollhöhle', dragon: 'Drachenhort', worms: 'Sandwurmnest' }[FT.lair] || 'Monsterhort';
      pois.push({ id: 'lair', name: lairName, x: LA[0] + 0.5, y: hh, z: LA[1] + 0.5, r: 6, hint: 'Die Leute meiden den ' + where(LA[0], LA[1]).replace(/^im /, '') + '. Dort hausen Bestien.' });
      gen.ent.regions.push({ name: lairName, x: LA[0], z: LA[1], r: 14, kind: 'lair' });
      if (FT.lair === 'wolves' || FT.lair === 'dragon') for (let i = 0; i < 3; i++) gen.ent.animals.push({ kind: 'wolf', x: LA[0] + (rnd() - 0.5) * 6, z: LA[1] + 5 + rnd() * 4, zone: { x: LA[0], z: LA[1] + 6, r: 10 } });
    }
    // Weltwunder in der Nähe des Dorfes
    if (cfg.wonder && ['spring', 'pyramids', 'lighthouse', 'volcano'].includes(cfg.wonder)) {
      const WP = cfg.wonder === 'lighthouse' && coast ? [V[0] + (flip ? -46 : 46), 262] : cfg.wonder === 'pyramids' && RG ? [V[0] + (flip ? 58 : -58), V[1] + 46] : at(dC === 2 ? 0 : 2, rv + 16, [V[0] + (flip ? 16 : -16), V[1]]);
      const x0 = Math.round(WP[0]), z0 = Math.round(WP[1]);
      const hh = H[z0 * SX + x0];
      const wname = { spring: 'Heilige Quelle', pyramids: 'Pyramide', lighthouse: 'Leuchtturm', volcano: 'Feuerberg' }[cfg.wonder];
      if (!RG) { /* Weltwunder der Provinz */ }
      clearing(x0, z0, 10);
      if (cfg.wonder === 'pyramids') {
        for (let s = 0; s < 9; s++) for (let z = -9 + s; z <= 9 - s; z++) for (let x = -9 + s; x <= 9 - s; x++) gen.set(x0 + x, hh + 1 + s, z0 + z, s === 8 ? X.GOLD : X.SANDSTONE);
        // Gang von Süden in die Schatzkammer
        for (let z = -2; z <= 9; z++) for (let x = -1; x <= 1; x++) for (let y = hh + 2; y <= hh + 3; y++) gen.set(x0 + x, y, z0 + z, 0);
        for (let z = -3; z <= 1; z++) for (let x = -3; x <= 3; x++) for (let y = hh + 2; y <= hh + 4; y++) gen.set(x0 + x, y, z0 + z, 0);
        for (let x = -3; x <= 3; x += 6) { gen.set(x0 + x, hh + 2, z0 - 3, X.LANTERN); gen.ent.lights.push({ x: x0 + x + 0.5, y: hh + 2.5, z: z0 - 2.5, kind: 'eerie' }); }
        gen.set(x0 - 2, hh + 2, z0, X.BONES); gen.set(x0 + 2, hh + 2, z0 - 2, X.WEB); gen.set(x0 + 3, hh + 2, z0 + 1, X.BARREL);
        for (const s of [-2, 2]) { gen.set(x0 + s, hh + 2, z0 + 10, X.TORCH); gen.ent.lights.push({ x: x0 + s + 0.5, y: hh + 2.6, z: z0 + 10.5, kind: 'torch' }); }
        gen.ent.chests.push({ x: x0 + 0.5, y: hh + 2, z: z0 - 2.5, facing: 2, loot: { gold: 60 + lvl * 10, item: 'relic' }, poi: 'pyramid' });
        pois.push({ id: 'pyramid', name: 'Schatzkammer der Pyramide', x: x0 + 0.5, y: hh + 2, z: z0 - 1, r: 3.5, hint: 'Die Pyramide ' + where(x0, z0) + ' hat einen Eingang im Süden. Drinnen soll ein Pharaonenschatz liegen.' });
        for (let z = z0 + 9; z <= z0 + 16; z++) for (let x = x0 - 2; x <= x0 + 2; x++) gen.occ[z * SX + x] = 4;
        gen.pyramid = { x: x0 + 0.5, z: z0 + 13.5, y: hh + 1 };
      }
      else if (cfg.wonder === 'spring') {
        for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) { const d = Math.hypot(x, z); if (d < 4.5) gen.set(x0 + x, hh, z0 + z, d < 3 ? X.WATER : X.STONEBRICK); }
        for (let y = 1; y <= 4; y++) gen.set(x0, hh + y, z0, y === 4 ? X.GOLD : X.STONEBRICK);
        for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { gen.set(x0 + dx, hh + 1, z0 + dz, X.TORCH); gen.ent.lights.push({ x: x0 + dx + 0.5, y: hh + 1.6, z: z0 + dz + 0.5, kind: 'torch' }); }
      } else {
        for (let y = 1; y <= 16; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (Math.abs(x) === 2 || Math.abs(z) === 2 || y === 16) gen.set(x0 + x, hh + y, z0 + z, y % 4 < 2 ? X.WOOL_WHITE : X.WOOL_RED);
        gen.set(x0, hh + 17, z0, cfg.wonder === 'volcano' ? X.FORGE : X.LANTERN);
        gen.ent.lights.push({ x: x0 + 0.5, y: hh + 17.5, z: z0 + 0.5, kind: 'fire' });
      }
      pois.push({ id: 'wonder', name: wname + ' (Weltwunder)', x: x0 + 0.5, y: hh + 1, z: z0 + 0.5, r: 8, landmark: true });
      gen.ent.regions.push({ name: wname, x: x0, z: z0, r: 14, kind: 'poi' });
    }

    // ---------- Weiler und verlassene Dörfer ----------
    // verfallen lassen: Dach und Wände mit Löchern, keine Tür, kein Licht, kein Rauch, Spinnweben
    const ruinate = rec => {
      const inB = (x, z, m = 1) => x >= rec.x0 - m && x <= rec.x1 + m && z >= rec.z0 - m && z <= rec.z1 + m;
      for (let y = rec.floorY; y < rec.floorY + 14; y++) for (let z = rec.z0 - 1; z <= rec.z1 + 1; z++) for (let x = rec.x0 - 1; x <= rec.x1 + 1; x++) {
        const id = gen.get(x, y, z); if (!id) continue;
        const D = OW.BLOCKS[id], hv = hash2(x * 5 + y * 17, z * 3 - y, seed + 404);
        if (D.roof) { if (hv < 0.55) gen.set(x, y, z, 0); }
        else if (id === X.WINDOW || id === X.LANTERN || id === X.TORCH) gen.set(x, y, z, hv < 0.6 ? 0 : X.WEB);
        else if (D.build && y > rec.floorY) { if (hv < 0.16 + (y - rec.floorY) * 0.05) gen.set(x, y, z, 0); else if (hv > 0.85) gen.set(x, y, z, X.MOSSY_BRICK); }
        else if (id === X.CARPET || id === X.BED || id === X.BED_HEAD) gen.set(x, y, z, hv < 0.5 ? X.WEB : 0);
      }
      gen.ent.doors = gen.ent.doors.filter(d => d.building !== rec);
      gen.ent.smokes = gen.ent.smokes.filter(p => !inB(Math.floor(p.x), Math.floor(p.z), 2));
      gen.ent.lights = gen.ent.lights.filter(p => !inB(Math.floor(p.x), Math.floor(p.z), 2));
      if (rec.door) { gen.set(rec.door.x, rec.door.y, rec.door.z, 0); gen.set(rec.door.x, rec.door.y + 1, rec.door.z, 0); }
      rec.ruined = true; rec.name = 'Verlassenes Haus';
    };
    for (const hm of HAMLETS) {
      const recs = [];
      for (let i = 0; i < hm.n * 4 && recs.length < hm.n; i++) {
        const a = i * 2.39996 + hm.i * 1.3, r = 8 + (i % 3) * 3 + Math.floor(i / 6) * 2;
        const x = Math.round(hm.x + Math.cos(a) * r), z = Math.round(hm.z + Math.sin(a) * r);
        const rec = S.house(gen, x, z, toward([x, z], [hm.x, hm.z]), { name: 'Haus in ' + hm.name, chimney: !hm.ruined });
        if (rec) { rec.hamlet = hm.i; recs.push(rec); }
      }
      if (hm.ruined) {
        for (const rec of recs) ruinate(rec);
        gen.ent.chests = gen.ent.chests.filter(c => !recs.some(r => c.x >= r.x0 && c.x <= r.x1 + 1 && c.z >= r.z0 && c.z <= r.z1 + 1));
        recs.slice(0, 3).forEach((r, i) => gen.ent.chests.push({ x: r.inside.x, y: r.floorY, z: r.inside.z, facing: 2, loot: { gold: 12 + lvl * 6 + i * 4, item: i === 0 ? 'relic' : 'potion' } }));
        for (let i = 0; i < 10; i++) { const x = hm.x + Math.floor((rnd() - 0.5) * hm.r * 2), z = hm.z + Math.floor((rnd() - 0.5) * hm.r * 2), k = z * SX + x; if (!gen.occ[k] && H[k] > WL && !gen.get(x, H[k] + 1, z)) gen.set(x, H[k] + 1, z, i % 3 ? X.COBBLE : X.BONES); }
      } else {
        S.well(gen, hm.x - 1, hm.z - 1);
        gen.ent.props.push({ type: 'campfire', x: hm.x + 4.5, y: 0, z: hm.z + 3.5 });
      }
      hm.houses = recs;
      gen.ent.regions.push({ name: hm.name, x: hm.x, z: hm.z, r: hm.r + 8, kind: hm.ruined ? 'ruins' : 'hamlet' });
      pois.push(Object.assign({ id: 'hamlet' + hm.i, name: hm.name, x: hm.x + 0.5, y: hm.y + 1, z: hm.z + 0.5, r: hm.r }, hm.ruined ? { hint: 'Weit ' + where(hm.x, hm.z) + ' liegt ' + hm.name.replace(/ \(verlassen\)$/, '') + '. Seit Jahren lebt dort niemand mehr.' } : { landmark: true }));
    }
    gen.hamlets = HAMLETS;

    // ---------- Grenzübergänge: Grenzsteine, Wegweiser, Banner ----------
    gen.exits = EXITS.map(e => {
      const n = DIRS[SIDE_D[e.side]], [ix, iz] = inner(e, 9), [sx, sz] = inner(e, 14);
      const ax = Math.round(ix), az = Math.round(iz), side = [n[1], -n[0]];
      for (const s of [-1, 1]) {
        const px = ax + side[0] * s * 4, pz = az + side[1] * s * 4, k = clamp(pz, 0, SZ - 1) * SX + clamp(px, 0, SX - 1), hh = H[k];
        if (hh <= WL) continue;
        for (let y = hh + 1; y <= hh + 3; y++) gen.set(px, y, pz, X.STONEBRICK);
        gen.set(px, hh + 4, pz, X.TORCH); gen.ent.lights.push({ x: px + 0.5, y: hh + 4.6, z: pz + 0.5, kind: 'torch' });
        gen.occ[k] = 2;
      }
      const sk = clamp(Math.round(sz), 0, SZ - 1) * SX + clamp(Math.round(sx + side[0] * 3), 0, SX - 1);
      gen.ent.props.push({ type: 'sign', x: Math.round(sx + side[0] * 3) + 0.5, y: H[sk] + 1, z: Math.round(sz + side[1] * 3) + 0.5, facing: (SIDE_D[e.side] + 2) % 4, text: '➜ ' + e.name + ' (Gefahrenstufe ' + OW.Regions.byId[e.to].lvl + ')' });
      const [px, pz] = inner(e, 6), k = clamp(Math.round(pz), 0, SZ - 1) * SX + clamp(Math.round(px), 0, SX - 1);
      gen.ent.regions.push({ name: 'Grenze nach ' + e.name, x: ix, z: iz, r: 12, kind: 'border' });
      return Object.assign({}, e, { arrive: { x: px + 0.5, y: H[k] + 1.2, z: pz + 0.5, yaw: Math.atan2(-n[0], -n[1]) } });
    });

    // ---------- Lager der Banditen und Reviere der Monster (eigener Zufall: bestehende Welten bleiben gleich) ----------
    {
      const r2 = rng(seed + 777);
      const camps = gen.ent.camps = [];
      const nCamps = RG ? RG.camps : 2;
      const far = (x, z, d0 = rv + 40) => Math.hypot(x - V[0], z - V[1]) > d0 && (!FT.castle || Math.hypot(x - C[0], z - C[1]) > 52) && MINES.every(m => Math.hypot(x - m.x, z - m.z) > 26) && (!FT.lake || Math.hypot(x - LK[0], z - LK[1]) > LR + 10) && gen.kingdoms.every(k => Math.hypot(x - k.x, z - k.z) > 58) && HAMLETS.every(h => Math.hypot(x - h.x, z - h.z) > h.r + 26) && EXITS.every(e => Math.hypot(x - e.x, z - e.z) > 40);
      const used = [];
      const free = (x, z, d) => used.every(u => Math.hypot(u[0] - x, u[1] - z) > d);
      const flat = (x, z, rad, maxD = 2) => {
        x = Math.round(x); z = Math.round(z);
        if (x < rad + 6 || z < rad + 6 || x >= SX - rad - 6 || z >= SZ - rad - 6) return false;
        let lo = 1e9, hi = -1e9;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          const k = (z + dz) * SX + x + dx;
          if (gen.occ[k] >= 2 || gen.zone[k] === 3 || gen.zone[k] === 5 || H[k] <= WL) return false;
          lo = Math.min(lo, H[k]); hi = Math.max(hi, H[k]);
        }
        return hi - lo <= maxD;
      };
      // zwei Banditenlager abseits der Wege
      for (let tries = 0; tries < 900 && camps.length < nCamps; tries++) {
        const rd = roads[Math.floor(r2() * roads.length)], i = Math.floor(r2() * rd.pts.length), p = rd.pts[i], q = rd.pts[Math.min(rd.pts.length - 1, i + 2)];
        const tx = q[0] - p[0], tz = q[1] - p[1], tl = Math.hypot(tx, tz) || 1, side = r2() < 0.5 ? 1 : -1, off = 11 + r2() * 8;
        const x = Math.round(p[0] - tz / tl * off * side), z = Math.round(p[1] + tx / tl * off * side);
        if (!far(x, z, rv + 30 + Math.min(2, camps.length) * 10) || !free(x, z, nCamps > 2 ? 52 : 70) || !flat(x, z, 5, 2)) continue;
        used.push([x, z]);
        clearing(x, z, 9);
        const y = H[z * SX + x] + 1;
        const name = camps.length ? ['Räuberlager', 'Wegelagererlager', 'Verstecktes Lager', 'Schmugglerlager'][(camps.length - 1) % 4] : 'Banditenlager';
        camps.push({ x: x + 0.5, z: z + 0.5, y, kind: 'bandit', boss: camps.length === 0, name });
        gen.ent.props.push({ type: 'campfire', x: x + 0.5, y, z: z + 0.5 });
        for (let t = 0; t < 3; t++) { const a = t * 2.1 + r2(); gen.ent.props.push({ type: 'tent', x: x + 0.5 + Math.cos(a) * 4.6, y: null, z: z + 0.5 + Math.sin(a) * 4.6, rot: -a + Math.PI / 2, color: ['#a8875a', '#8a6a4a', '#9a7a5a'][t] }); }
        gen.ent.props.push({ type: 'woodpile', x: x + 0.5 + 2.6, y: null, z: z + 0.5 - 2.4 });
        gen.ent.chests.push({ x: x + 0.5 - 2.2, y, z: z + 0.5 + 2.4, facing: 0, loot: { gold: 14 + lvl * 6, item: 'potion' }, guarded: true });
        gen.ent.regions.push({ name, x, z, r: 13, kind: 'camp' });
      }
      gen.ent.campUsed = used;
    }

    // ---------- Pflanzen und Bäume ----------
    await tick(0.62, 'Wälder wachsen…');
    const treeAt = new Uint8Array(N);
    const surface = k => B[H[k] * SXZ + k];
    const canGrow = (x, z, r = 2) => {
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
        const xx = x + dx, zz = z + dz;
        if (xx < 2 || zz < 2 || xx >= SX - 2 || zz >= SZ - 2) return false;
        const k = zz * SX + xx;
        if (gen.occ[k] || H[k] <= WL) return false;
      }
      return true;
    };
    function blob(cx, cy, cz, r, id, squash = 1.3) {
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = (x - cx) ** 2 + ((y - cy) * squash) ** 2 + (z - cz) ** 2;
        if (d <= r * r + hash2(x * 3 + y, z, seed) * 1.6 - 0.4) setIfAir(x, y, z, id);
      }
    }
    function tree(x, z, type) {
      const k = z * SX + x, g = H[k], s = surface(k);
      if (s !== X.GRASS && s !== X.SNOW && s !== X.DIRT && !(type === 'palm' || type === 'dead' || (type === 'willow' && s === X.MUD))) return false;
      if (type === 'palm' && s !== X.SAND && s !== X.GRASS) return false;
      const t = rnd();
      // jeder Baum wird für die Darstellung gemerkt (runde Krone, runder Stamm); die Blöcke bleiben für Kollision und Schatten
      const rec = { type, x: x + 0.5, y: g + 1, z: z + 0.5, h: 0, crowns: [], t, k: rnd() };
      gen.ent.trees.push(rec);
      if (type === 'oak' || type === 'apple' || type === 'autumn') {
        const h = 4 + Math.floor(t * 3), r = 2.4 + t * 0.7;
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.TREE_LOG);
        blob(x, g + h + 0.5, z, r, type === 'autumn' ? X.AUTUMN_LEAVES : X.LEAVES);
        rec.h = h + 0.6; rec.crowns.push([0, h + 1.1, 0, r + 0.25, (r + 0.25) / 1.25]);
        if (type === 'autumn') for (let i = 0; i < 6; i++) { const xx = x + Math.floor((rnd() - 0.5) * 6), zz = z + Math.floor((rnd() - 0.5) * 6), kk = zz * SX + xx; if (kk >= 0 && kk < N && !gen.occ[kk] && gen.get(xx, H[kk] + 1, zz) === 0 && H[kk] > WL) gen.set(xx, H[kk] + 1, zz, X.LEAFPILE); }
      } else if (type === 'willow') {
        // Trauerweide: kurzer Stamm, breite, flache Krone, hängende Zweige
        const h = 4 + Math.floor(t * 2), r = 3 + t * 0.7;
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.TREE_LOG);
        blob(x, g + h + 0.3, z, r, X.LEAVES, 1.9);
        for (const [dx, dz] of [[r - 0.5, 0], [-(r - 0.5), 0], [0, r - 0.5], [0, -(r - 0.5)]]) for (let y = h - 2; y <= h; y++) setIfAir(Math.round(x + dx), g + y, Math.round(z + dz), X.LEAVES);
        rec.h = h + 0.3; rec.crowns.push([0, h + 0.7, 0, r + 0.5, (r + 0.5) / 1.9], [0, h - 0.6, 0, r + 0.1, 1.3]);
      } else if (type === 'bigoak') {
        const h = 7 + Math.floor(t * 3), r = 3.6 + t * 0.6;
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.TREE_LOG);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { gen.set(x + dx, g + 1, z + dz, X.TREE_LOG); if (rnd() < 0.5) gen.set(x + dx * 2, g + h - 2, z + dz * 2, X.TREE_LOG); }
        blob(x, g + h, z, r, X.LEAVES, 1.5);
        blob(x + 2, g + h - 1.5, z + 1, 2.2, X.LEAVES);
        rec.h = h; rec.w = 1.5; rec.crowns.push([0, h + 0.7, 0, r + 0.3, (r + 0.3) / 1.4], [2, h - 0.8, 1, 2.4, 2.0]);
      } else if (type === 'birch') {
        const h = 5 + Math.floor(t * 3), r = 1.9 + t * 0.5;
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.BIRCH_LOG);
        blob(x, g + h, z, r, X.BIRCH_LEAVES, 0.9);
        rec.h = h; rec.crowns.push([0, h + 0.7, 0, r + 0.2, (r + 0.2) / 0.85]);
      } else if (type === 'pine' || type === 'snowpine') {
        const h = 7 + Math.floor(t * 5);
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.PINE_LOG);
        rec.h = h; rec.cone = [3, h + 2.6, (h - 2) * 0.42 + 0.9];
        for (let y = 3; y <= h + 1; y++) {
          const r = Math.max(0.6, (h + 1 - y) * 0.42 + ((y % 2) ? 0.6 : 0));
          for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (dx * dx + dz * dz <= r * r + 0.3) setIfAir(x + dx, g + y, z + dz, type === 'snowpine' && (y % 2 || y === h + 1) ? X.SNOW_LEAVES : X.PINE_LEAVES);
        }
        setIfAir(x, g + h + 2, z, type === 'snowpine' ? X.SNOW_LEAVES : X.PINE_LEAVES);
      } else if (type === 'palm') {
        const h = 6 + Math.floor(t * 3), lean = rnd() < 0.5 ? 1 : -1;
        let tx = x;
        for (let y = 1; y <= h; y++) { if (y === Math.floor(h * 0.6)) tx += lean; gen.set(tx, g + y, z, X.TREE_LOG); }
        setIfAir(tx, g + h + 1, z, X.PALM_LEAVES);
        rec.h = h + 1; rec.lean = tx - x;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let r = 1; r <= 3; r++) setIfAir(tx + dx * r, g + h + (r === 3 ? -1 : 0), z + dz * r, X.PALM_LEAVES);
      } else if (type === 'dead') {
        const h = 3 + Math.floor(t * 3);
        for (let y = 1; y <= h; y++) gen.set(x, g + y, z, X.TREE_LOG);
        gen.set(x + 1, g + h, z, X.TREE_LOG); gen.set(x - 1, g + h - 1, z, X.TREE_LOG);
        rec.h = h + 0.5;
      }
      treeAt[k] = 1;
      return true;
    }
    // Riesenbaum (bei Weltenbaum noch größer)
    if (FT.giant) {
      const [x, z] = giant, k = z * SX + x, g = H[k];
      const huge = cfg.wonder === 'tree';
      const h = huge ? 22 : 15, tr = huge ? 2 : 1;
      for (let y = -2; y <= h; y++) for (let dz = -tr; dz <= tr; dz++) for (let dx = -tr; dx <= tr; dx++) if (dx * dx + dz * dz <= tr * tr + 1) gen.set(x + dx, g + y, z + dz, X.TREE_LOG);
      blob(x, g + h, z, huge ? 9 : 6.5, X.LEAVES, 1.6);
      const giantRec = { type: 'giant', x: x + 0.5, y: g + 1, z: z + 0.5, h: h + 1, w: tr + 0.9, crowns: [[0, h + 0.5, 0, (huge ? 9 : 6.5) + 0.4, ((huge ? 9 : 6.5) + 0.4) / 1.5]], t: 0.5, k: 0.5, roots: true };
      for (let i = 0; i < 5; i++) { const a = i * 1.26; blob(x + Math.cos(a) * 5, g + h - 3, z + Math.sin(a) * 5, huge ? 4.5 : 3.2, X.LEAVES, 1.4); giantRec.crowns.push([Math.cos(a) * 5, h - 2.6, Math.sin(a) * 5, (huge ? 4.5 : 3.2) + 0.3, ((huge ? 4.5 : 3.2) + 0.3) / 1.3]); }
      gen.ent.trees.push(giantRec);
      // Truhe zwischen den Wurzeln, Laterne daneben
      gen.ent.chests.push({ x: x + 0.5, y: g + 1, z: z + tr + 1.5, facing: 2, loot: { gold: 14, item: 'relic' }, poi: 'tree' });
      gen.set(x + tr + 1, g + 1, z + tr + 1, X.LANTERN); gen.ent.lights.push({ x: x + tr + 1.5, y: g + 1.5, z: z + tr + 1.5, kind: 'lantern' });
      for (let i = 0; i < 8; i++) { const a = rnd() * 6.28, rr = 4 + rnd() * 4; const xx = Math.round(x + Math.cos(a) * rr), zz = Math.round(z + Math.sin(a) * rr); if (gen.get(xx, H[zz * SX + xx] + 1, zz) === 0) gen.set(xx, H[zz * SX + xx] + 1, zz, i % 3 ? X.MUSHROOM_RED : X.MUSHROOM_BROWN); }
      treeAt[k] = 1;
      pois.push({ id: 'tree', name: huge ? 'Weltenbaum (Weltwunder)' : 'Der Alte Riese', x: x + 0.5, y: g + 1, z: z + tr + 1.5, r: 6, hint: 'Weit ' + where(x, z) + ' steht ein Baum, so alt wie das Land selbst.' });
      gen.ent.regions.push({ name: huge ? 'Weltenbaum' : 'Der Alte Riese', x, z, r: 14, kind: 'poi' });
    }

    const forestMask = (x, z) => {
      const tx = flip ? SX - 1 - x : x;
      let f = bio.forest * (0.45 + fbm(n4, x / 70, z / 70, 2) * 0.9);
      f += smooth(110, 50, tx) * 0.55 * Math.min(1, bio.forest + 0.3);
      if (FT.giant) f += smooth(30, 0, Math.hypot(x - giant[0], z - giant[1]) - 20) * 0.5;
      f -= smooth(rv + 30, rv, Math.hypot(x - V[0], z - V[1])) * 0.9;
      if (FT.farms) f -= smooth(30, 18, Math.hypot(x - farmC[0], z - farmC[1])) * 0.8;
      for (const hm of HAMLETS) if (!hm.ruined) f -= smooth(hm.r + 14, hm.r, Math.hypot(x - hm.x, z - hm.z)) * 0.8;
      if (blds.castle) f -= smooth(36, 26, Math.hypot(x - C[0], z - C[1] - 18)) * 0.9;
      return clamp(f, 0, 1.2);
    };
    const flowerKinds = [X.FLOWER_RED, X.FLOWER_YELLOW, X.FLOWER_BLUE, X.FLOWER_WHITE, X.LAVENDER];
    let herbs = 0, berries = 0;
    for (let z = 3; z < SZ - 3; z++) {
      if (z % 40 === 0) await tick(0.62 + 0.2 * z / SZ, 'Wälder wachsen…');
      for (let x = 3; x < SX - 3; x++) {
        const k = z * SX + x;
        if (gen.occ[k] || H[k] <= WL) continue;
        const s = surface(k);
        if (s !== X.GRASS && s !== X.SNOW && s !== X.SAND && s !== X.DIRT && s !== X.MUD) continue;
        if (gen.get(x, H[k] + 1, z) !== 0) continue;
        const fm = forestMask(x, z);
        const hv = hash2(x, z, seed + 21);
        const g = H[k];
        if (fm > 0.35 && mmask[k] < 1.1 && g < 44 && hv < 0.05 * fm && canGrow(x, z, 2)) {
          let ok = true;
          for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2; dx++) if (treeAt[(z + dz) * SX + x + dx]) { ok = false; break; }
          if (ok) { const type = g > 34 ? (biome === 'snow' ? 'snowpine' : 'pine') : pick(bio.trees); if (tree(x, z, type)) continue; }
        }
        if (fm < 0.35 && hv < 0.0035 && canGrow(x, z, 2) && s === X.GRASS) { if (tree(x, z, biome === 'swamp' ? 'willow' : biome === 'ash' ? 'dead' : rnd() < 0.7 ? 'oak' : 'birch')) continue; }
        if (biome === 'swamp' && s === X.MUD && hv < 0.012 && canGrow(x, z, 2)) { if (tree(x, z, rnd() < 0.6 ? 'willow' : 'dead')) continue; }
        if (biome === 'desert' && s === X.SAND && hv < 0.004) {
          const ch = 1 + Math.floor(rnd() * 3);
          for (let y = 1; y <= ch; y++) gen.set(x, g + y, z, X.CACTUS);
          gen.ent.trees.push({ type: 'cactus', x: x + 0.5, y: g + 1, z: z + 0.5, h: ch, k: hash2(x, z, seed + 71), t: hash2(x, z, seed + 72), crowns: [] });
          continue;
        }
        // Bodendecker
        const pn = n5(x / 9, z / 9), r2 = hash2(x, z, seed + 33);
        const wetk = nearWater(k);
        let id = 0;
        if (s === X.MUD) id = r2 < 0.3 ? X.REED : r2 < 0.42 ? X.TALLGRASS : r2 < 0.46 ? X.FERN : r2 < 0.475 ? X.MUSHROOM_BROWN : 0;
        else if (s === X.SAND) id = biome === 'desert' ? (r2 < 0.02 ? X.DEADBUSH : 0) : (wetk && r2 < 0.12 ? X.REED : 0);
        else if (biome === 'ash' && (s === X.GRASS || s === X.DIRT)) id = r2 < 0.05 ? X.DEADBUSH : r2 < 0.2 ? X.TALLGRASS : r2 < 0.203 ? X.BONES : 0;
        else if (wetk && r2 < 0.18) id = X.REED;
        else if (fm > 0.5) {
          if (r2 < 0.09) id = X.FERN;
          else if (r2 < 0.12) id = rnd() < 0.5 ? X.MUSHROOM_RED : X.MUSHROOM_BROWN;
          else if (r2 < 0.15) id = X.BUSH;
          else if (r2 < 0.158) { id = X.BERRYBUSH; berries++; }
          else if (r2 < 0.40) id = X.TALLGRASS;
        } else if (s === X.GRASS) {
          if (pn > 0.45 && r2 < 0.35 * bio.flowers) id = flowerKinds[Math.floor((n6(x / 25, z / 25) * 0.5 + 0.5) * 5) % 5];
          else if (r2 < 0.32) id = X.TALLGRASS;
          else if (r2 < 0.34) id = X.BUSH;
          else if (r2 < 0.343) { id = X.BERRYBUSH; berries++; }
        } else if (s === X.SNOW && r2 < 0.05) id = X.TALLGRASS;
        if (!id && r2 > 0.997 && s !== X.SAND) { gen.set(x, g + 1, z, rnd() < 0.5 ? X.COBBLE : X.STONE); if (rnd() < 0.4) gen.set(x + 1, g + 1, z, X.STONE); continue; }
        if (id) gen.set(x, g + 1, z, id);
      }
    }
    // Seerosen auf ruhigem, flachem Wasser
    for (let z = 3; z < SZ - 3; z++) for (let x = 3; x < SX - 3; x++) {
      const k = z * SX + x;
      if (H[k] > WL - 1 || gen.occ[k] >= 2 || B[WL * SXZ + k] !== X.WATER || B[(WL + 1) * SXZ + k]) continue;
      if (hasRiver && riverD[k] < 8) continue;
      const p = biome === 'swamp' ? 0.09 : lakeD[k] > -8 && lakeD[k] < 0 ? 0.03 : 0;
      if (p && hash2(x, z, seed + 61) < p) B[(WL + 1) * SXZ + k] = X.LILYPAD;
    }
    // Mondkraut gezielt am Seeufer und im Wald verteilen
    const herbSpots = [];
    for (let a = 0; FT.lake && a < Math.PI * 2 && herbs < 7; a += 0.45) {
      const x = Math.round(LK[0] + Math.cos(a) * (LR + 4)), z = Math.round(LK[1] + Math.sin(a) * (LR + 4)), k = z * SX + x;
      if (x < 3 || z < 3 || x >= SX - 3 || z >= SZ - 3 || gen.occ[k] >= 2 || H[k] <= WL) continue;
      const id = gen.get(x, H[k] + 1, z);
      if (id === 0 || OW.BL.PLANT[id]) { gen.set(x, H[k] + 1, z, X.HERB); herbs++; herbSpots.push({ x, z }); }
    }
    for (let i = 0; i < 400 && herbs < 12; i++) {
      const x = 10 + Math.floor(rnd() * (SX - 20)), z = 10 + Math.floor(rnd() * (SZ - 20)), k = z * SX + x;
      if (gen.occ[k] || H[k] <= WL || forestMask(x, z) < 0.6) continue;
      const id = gen.get(x, H[k] + 1, z);
      if (id === 0 || OW.BL.PLANT[id]) { gen.set(x, H[k] + 1, z, X.HERB); herbs++; herbSpots.push({ x, z }); }
    }
    gen.herbSpots = herbSpots;

    // Holz zum Sammeln: umgestürzte Stämme im Wald, Holzstapel bei Häusern
    let logs = 0;
    for (let i = 0; i < 2000 && logs < 18; i++) {
      const x = 8 + Math.floor(rnd() * (SX - 16)), z = 8 + Math.floor(rnd() * (SZ - 16)), k = z * SX + x;
      if (gen.occ[k] || H[k] <= WL || forestMask(x, z) < 0.55 || treeAt[k]) continue;
      if (Math.abs(H[k] - H[k + 1]) > 0 || Math.abs(H[k] - H[k + SX]) > 0) continue;
      gen.ent.props.push({ type: 'log', x: x + 0.5, y: H[k] + 1, z: z + 0.5, rot: rnd() * Math.PI, collect: 'wood', amount: 2 });
      gen.set(x, H[k] + 1, z, 0);
      gen.occ[k] = 4; logs++;
    }
    for (const h of (blds.houses || []).slice(0, 6)) gen.ent.props.push({ type: 'woodpile', x: h.front.x + 2.5, y: 0, z: h.front.z + 0.5, collect: 'wood', amount: 2 });
    // Steine zum Sammeln in den Bergen
    let rocks = 0;
    for (let i = 0; i < 3000 && rocks < 14; i++) {
      const x = 8 + Math.floor(rnd() * (SX - 16)), z = 8 + Math.floor(rnd() * (SZ - 16)), k = z * SX + x;
      if (gen.occ[k] || H[k] <= WL || mmask[k] < 0.35 || H[k] > 40) continue;
      if (gen.get(x, H[k] + 1, z) && !OW.BL.PLANT[gen.get(x, H[k] + 1, z)]) continue;
      gen.set(x, H[k] + 1, z, 0);
      gen.ent.props.push({ type: 'rock', x: x + 0.5, y: H[k] + 1, z: z + 0.5, rot: rnd() * 6, collect: 'stone', amount: 1 });
      gen.occ[k] = 4; rocks++;
    }

    // Wald- und Gebirgsnamen für die Ortsanzeige
    const forestName = pick(NAME_A) + pick(['wald', 'hain', 'forst', 'holz']);
    const mountName = pick(NAME_A) + pick(['berge', 'kamm', 'horn', 'gipfel']);
    const riverName = pick(NAME_A) + 'bach';
    for (let k = 0; k < N; k++) {
      const z = Math.floor(k / SX), x = k - z * SX;
      if (gen.zone[k] === 0 && forestMask(x, z) > 0.55) gen.zone[k] = 1;
      if (hasRiver && riverD[k] < 7) gen.zone[k] = 5;
    }
    const openName = ({ desert: 'Dünen von ', snow: 'Schneefelder von ', swamp: 'Moor von ', ash: 'Ödland von ', mountain: 'Hochweiden von ' })[biome] || 'Wiesen von ';
    gen.zoneNames = [openName + vName, biome === 'swamp' ? pick(NAME_A) + 'bruch' : forestName, mountName, lakeName, 'Felder von ' + vName, riverName];
    gen.ent.regions.unshift({ name: vName, x: V[0], z: V[1], r: rv + 12, kind: 'village' });

    // Farbton von Gras und Laub: trockenere und sattere Flecken
    for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
      const k = z * SX + x;
      const dry = clamp(n4(x / 90, z / 90) * 0.7 + 0.3, 0, 1) * (biome === 'desert' ? 1.4 : biome === 'forest' ? 0.5 : biome === 'swamp' ? 0.3 : 0.85);
      const lush = forestMask(x, z) * 0.12;
      let r = 1 + dry * 0.16 - lush, g = 1 + dry * 0.03 - lush * 0.3, b = 1 - dry * 0.22 - lush * 0.2;
      if (biome === 'swamp') { r *= 0.82; g *= 0.86; b *= 0.62; }
      // Ödland: Gras wird grau-braun (Farbton ist ein Faktor auf die Blockfarbe, daher Grün dämpfen, Blau anheben)
      if (biome === 'ash') { r *= 0.95; g *= 0.72; b *= 1.18; }
      gen.tint[k * 3] = r; gen.tint[k * 3 + 1] = g; gen.tint[k * 3 + 2] = b;
    }

    // ---------- Bewohner ----------
    await tick(0.86, 'Die Bewohner erwachen…');
    const MALE = shuffled(FIRST.filter((n, i) => !FEMALE_N.has(n))), FEM = shuffled(FIRST.filter(n => FEMALE_N.has(n)));
    let mi = 0, fi = 0;
    const nm = (f = false) => f ? FEM[fi++ % FEM.length] : MALE[mi++ % MALE.length];
    const coin = () => rnd() < 0.5;
    const npcs = gen.ent.npcs;
    const H1 = (p) => p && { x: p.x, z: p.z };
    const plaza = (i) => ({ x: V[0] + 0.5 + Math.cos(i) * 5, z: V[1] + 0.5 + Math.sin(i) * 5 });
    // Burgherr: eigene Provinz → ein Vogt/eine Vögtin der Krone, fremde Provinz → deren Herrscher
    const lordF = rnd() < 0.5;
    const ruler = cfg.realm && cfg.realm.ruler ? cfg.realm.ruler : pick(lordF ? ['Adelheid', 'Mathilde', 'Gisela', 'Irmgard', 'Kunigunde', 'Richenza'] : ['Lothar', 'Konrad', 'Heinrich', 'Albrecht', 'Rudolf', 'Eberhard']);
    const lordTitle = cfg.realm && cfg.realm.ruler ? (cfg.realm.title || 'Herrscher') : lordF ? 'Gräfin, Vögtin der Krone' : 'Graf, Vogt der Krone';
    npcs.push({ role: 'elder', name: nm(), female: false, title: 'Dorfvorsteher', home: blds.elder, work: { x: V[0] + 2.5, z: V[1] - 2.5 }, act: 'stand' });
    if (blds.smithy) npcs.push({ role: 'smith', name: nm(), female: false, title: 'Schmied', home: blds.smithy, work: H1(blds.smithy.spot), act: 'hammer' });
    if (blds.tavern) npcs.push({ role: 'innkeeper', name: nm(true), title: 'Wirtin', female: true, home: blds.tavern, work: H1(blds.tavern.bar), act: 'stand', indoor: true });
    if (blds.chapel) npcs.push({ role: 'healer', name: nm(true), title: 'Heilerin', female: true, home: blds.chapel, work: H1(blds.chapel.spot), act: 'stand', indoor: true });
    for (const st of (blds.stalls || []).slice(0, 2)) { const f = coin(); npcs.push({ role: 'merchant', name: nm(f), female: f, title: f ? 'Händlerin' : 'Händler', home: st, work: H1(st.spot), act: 'stand' }); }
    if (blds.farms.length) for (let i = 0; i < 2; i++) { const f = blds.farms[i % blds.farms.length], fem = i === 1; npcs.push({ role: 'farmer', name: nm(fem), female: fem, title: fem ? 'Bäuerin' : 'Bauer', home: blds.farmhouse, work: { x: (f.x0 + f.x1) / 2 + 0.5, z: f.z0 - 1.5 }, act: 'farm', field: f }); }
    if (blds.dock) npcs.push({ role: 'fisher', name: nm(), female: false, title: 'Fischer', home: null, work: { x: blds.dock.end.x, z: blds.dock.end.z }, act: 'fish', y: blds.dock.y });
    if (mine) npcs.push({ role: 'miner', name: nm(), female: false, title: 'Bergmann', home: null, work: { x: mine.entrance.x + 2, z: mine.entrance.z + 1 }, act: 'stand' });
    if (blds.castle) {
      npcs.push({ role: 'lord', name: ruler, title: lordTitle, female: cfg.realm && cfg.realm.ruler ? undefined : lordF, home: blds.castle.keep, work: H1(blds.castle.throne), y: blds.castle.throne.y, act: 'throne', indoor: true, crown: true });
      npcs.push({ role: 'captain', name: nm(), female: false, title: 'Hauptmann', home: blds.castle, work: H1(blds.castle.yard[0]), act: 'stand', guard: true });
      for (let i = 0; i < 2; i++) npcs.push({ role: 'guard', name: nm(), female: false, title: 'Wache', home: blds.castle, work: { x: blds.castle.gate.x + (i ? 2.5 : -2.5), z: blds.castle.gate.z }, act: 'stand', guard: true });
      npcs.push({ role: 'guard', name: nm(), female: false, title: 'Wache', home: blds.castle, patrol: blds.castle.yard, act: 'patrol', guard: true });
    }
    const troops = Math.min(4, Math.max(1, Math.round((cfg.troops || 3) / 3)));
    for (let i = 0; i < troops; i++) npcs.push({ role: 'guard', name: nm(), female: false, title: 'Wache', home: null, patrol: [plaza(i), at(i % 4, rv - 6), at((i + 1) % 4, rv - 6), plaza(i + 2)].map(p => p.x != null ? p : { x: p[0] + 0.5, z: p[1] + 0.5 }), act: 'patrol', guard: true });
    if (blds.hermit) npcs.push({ role: 'hermit', name: nm(), female: false, title: 'Einsiedler', home: blds.hermit, work: { x: blds.hermit.front.x + 1.5, z: blds.hermit.front.z }, act: 'stand' });
    if (blds.library) npcs.push({ role: 'scholar', name: nm(true), female: true, title: 'Gelehrte', home: blds.library, work: H1(blds.library.spot), act: 'stand', indoor: true });
    const nVill = Math.min(14, 4 + Math.floor((cfg.pop || 10) / 2) + (scale === 'capital' ? 6 : scale === 'town' ? 3 : 0));
    const homes = (blds.houses || []).filter(h => h.type === 'house');
    for (let i = 0; i < nVill; i++) { const f = i % 2 === 1; npcs.push({ role: i < 2 ? 'child' : 'villager', name: nm(f), female: f, title: i < 2 ? 'Kind' : pick(f ? ['Bürgerin', 'Magd', 'Wäscherin', 'Bäckerin', 'Weberin', 'Kräuterfrau'] : ['Bürger', 'Knecht', 'Zimmermann', 'Bäcker', 'Weber', 'Fuhrmann']), home: homes[i % Math.max(1, homes.length)] || null, act: 'wander', child: i < 2 }); }
    // Bürger der fremden Reiche (Wachen und Herrscher sind Kämpfer, siehe kingdoms.js)
    for (const k of gen.kingdoms) {
      const n = Math.min(5, 2 + k.houses.length);
      for (let i = 0; i < n; i++) {
        const f = i % 2 === 1, home = k.houses[i % Math.max(1, k.houses.length)] || null;
        npcs.push({ role: i === 0 ? 'merchant' : i === 3 ? 'farmer' : 'villager', name: nm(f), female: f, title: (i === 0 ? (f ? 'Händlerin' : 'Händler') : f ? 'Bürgerin' : 'Bürger') + ' aus ' + k.name,
          home, kingdom: k.id, anchor: { x: k.square.x, z: k.square.z }, color: k.color, act: 'wander' });
      }
    }
    // Bewohner der Weiler
    for (const hm of HAMLETS) {
      if (hm.ruined) continue;
      for (let i = 0; i < Math.min(5, hm.houses.length + 1); i++) {
        const f = i % 2 === 1;
        npcs.push({ role: i === 0 ? 'farmer' : 'villager', name: nm(f), female: f, title: (i === 0 ? (f ? 'Bäuerin' : 'Bauer') : f ? 'Bürgerin' : 'Bürger') + ' aus ' + hm.name, home: hm.houses[i % Math.max(1, hm.houses.length)] || null, anchor: { x: hm.x + 0.5, z: hm.z + 0.5 }, act: 'wander' });
      }
    }
    // Tiere im Dorf und in der Wildnis
    for (let i = 0; i < 7; i++) { const p = plaza(i * 0.9); gen.ent.animals.push({ kind: 'chicken', x: p.x + (rnd() - 0.5) * 20, z: p.z + (rnd() - 0.5) * 20, zone: { x: V[0], z: V[1], r: 18 } }); }
    for (let i = 0; FT.farms && i < 3; i++) gen.ent.animals.push({ kind: 'pig', x: farmC[0] + (rnd() - 0.5) * 20, z: farmC[1] - 26 + rnd() * 6, zone: { x: farmC[0], z: farmC[1] - 26, r: 10 } });
    for (let i = 0; i < 6; i++) { const a = rnd() * 6.28; const p = [giant[0] + Math.cos(a) * 30, giant[1] - 30 + Math.sin(a) * 30]; gen.ent.animals.push({ kind: i < 4 ? 'deer' : 'rabbit', x: p[0], z: p[1], zone: { x: p[0], z: p[1], r: 26 } }); }
    gen.ent.animals.push({ kind: 'dog', x: V[0] + 3, z: V[1] + 3, zone: { x: V[0], z: V[1], r: 25 } });

    // Reviere der Monster (nach den Wäldern, damit Goblins im Wald hausen)
    {
      const r2 = rng(seed + 778), used = gen.ent.campUsed.slice(), lairs = gen.ent.lairs = [];
      const far = (x, z, d0) => Math.hypot(x - V[0], z - V[1]) > d0 && (!FT.castle || Math.hypot(x - C[0], z - C[1]) > 52) && MINES.every(m => Math.hypot(x - m.x, z - m.z) > 26) && (!FT.lake || Math.hypot(x - LK[0], z - LK[1]) > LR + 10) && gen.kingdoms.every(k => Math.hypot(x - k.x, z - k.z) > 58) && HAMLETS.every(h => Math.hypot(x - h.x, z - h.z) > h.r + 20) && EXITS.every(e => Math.hypot(x - e.x, z - e.z) > 36);
      const free = (x, z, d) => used.every(u => Math.hypot(u[0] - x, u[1] - z) > d);
      const flat = (x, z, rad, maxD) => {
        if (x < rad + 6 || z < rad + 6 || x >= SX - rad - 6 || z >= SZ - rad - 6) return false;
        let lo = 1e9, hi = -1e9;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          const k = (z + dz) * SX + x + dx;
          if (gen.occ[k] >= 2 || gen.zone[k] === 3 || gen.zone[k] === 5 || H[k] <= WL) return false;
          lo = Math.min(lo, H[k]); hi = Math.max(hi, H[k]);
        }
        return hi - lo <= maxD;
      };
      const pickSpot = (test, d0, n, kind, rad = 3) => {
        for (let tries = 0, got = 0; tries < 700 && got < n; tries++) {
          const x = 10 + Math.floor(r2() * (SX - 20)), z = 10 + Math.floor(r2() * (SZ - 20)), k = z * SX + x;
          if (!far(x, z, d0) || !free(x, z, 45) || !test(k, x, z) || !flat(x, z, rad, 3)) continue;
          used.push([x, z]); got++;
          lairs.push({ kind, x: x + 0.5, z: z + 0.5, y: H[k] + 1 });
        }
      };
      const LC = RG ? RG.lairs : { goblin: 3, wolf: 2, troll: 2 };
      pickSpot(k => gen.zone[k] === 1 || (biome === 'swamp' && gen.zone[k] === 0), rv + 35, LC.goblin || 0, 'goblin');
      pickSpot(k => gen.zone[k] === 1 || gen.zone[k] === 0, rv + 45, LC.wolf || 0, 'wolf');
      pickSpot(k => H[k] > WL + 14, rv + 55, LC.troll || 0, 'troll', 2);
      // Untote in verlassenen Dörfern und in der Pyramide (nachts)
      for (const hm of HAMLETS) if (hm.ruined) lairs.push({ kind: 'skeleton', x: hm.x + 0.5, z: hm.z + 0.5, y: hm.y + 1 });
      if (gen.pyramid) lairs.push({ kind: 'skeleton', x: gen.pyramid.x, z: gen.pyramid.z, y: gen.pyramid.y });
      const lr = gen.ent.regions.find(r => r.kind === 'lair');
      const ruin = gen.ent.pois.find(p => p.id === 'ruin' || p.id === 'ruins');
      if (ruin) lairs.push({ kind: 'skeleton', x: ruin.x, z: ruin.z, y: ruin.y });
      if (lr) lairs.push({ kind: FT.lair === 'trolls' ? 'trollking' : FT.lair === 'wolves' ? 'wolf' : 'dragon', x: lr.x + 0.5, z: lr.z + 6.5, y: H[(lr.z + 6) * SX + lr.x] + 1, boss: true });
      if (!RG && !lairs.some(l => l.kind === 'dragon')) pickSpot(k => H[k] > WL + 18, rv + 80, 1, 'dragon', 2);
      if (!RG && !lairs.some(l => l.kind === 'trollking')) { const t = lairs.find(l => l.kind === 'troll'); if (t) t.kind = 'trollking'; }
    }

    // Startpunkt: auf der Südstraße, mit Blick aufs Dorf
    const sp = at(2, rv + 8);
    const spx = Math.round(sp[0]), spz = Math.round(sp[1]);
    gen.spawn = { x: spx + 0.5, y: H[spz * SX + spx] + 1, z: spz + 0.5, yaw: Math.atan2(V[0] - spx, V[1] - spz) };
    gen.village = { x: V[0] + 0.5, z: V[1] + 0.5, y: Hv + 1, r: rv };
    gen.blds = blds; gen.mine = mine; gen.mines = mines; gen.lake = FT.lake ? { x: LK[0], z: LK[1], r: LR } : null;
    gen.region = RG; gen.lvl = lvl; gen.scale = scale;
    gen.roadsList = roads;
    gen.riverD = riverD;
    gen.ent.props.push(...kProps); gen.ent.chests.push(...kChests);
    await tick(0.92, 'Fertig…');
    return gen;
  }

  OW.WorldGen = { generate };
})(window.OW = window.OW || {});
