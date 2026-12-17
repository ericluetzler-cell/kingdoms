/* Kingdoms Open World – Baupläne.
   Jedes Gebäude wird in einem eigenen kleinen Koordinatensystem gebaut (Vorderseite bei lz = 0)
   und dann gedreht in die Welt gesetzt. Gebäude melden Türen, Lichter, Truhen und NPC-Plätze an. */
(function (OW) {
  'use strict';
  const B = () => OW.B;
  // Blickrichtung der Vorderseite: 0 Nord, 1 Ost, 2 Süd, 3 West
  const FACE = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  class Builder {
    constructor(gen, ox, oy, oz, r) { Object.assign(this, { gen, ox, oy, oz, r }); }
    w(lx, lz) {
      const r = this.r;
      if (r === 0) return [this.ox + lx, this.oz + lz];
      if (r === 1) return [this.ox - lz, this.oz + lx];
      if (r === 2) return [this.ox - lx, this.oz - lz];
      return [this.ox + lz, this.oz - lx];
    }
    set(lx, ly, lz, id) { const [x, z] = this.w(lx, lz); this.gen.set(x, this.oy + ly, z, id); }
    get(lx, ly, lz) { const [x, z] = this.w(lx, lz); return this.gen.get(x, this.oy + ly, z); }
    fill(x0, y0, z0, x1, y1, z1, id) {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, id);
    }
    pt(lx, lz, ly = 0) { const [x, z] = this.w(lx, lz); return { x: x + 0.5, y: this.oy + ly, z: z + 0.5 }; }
    face(localDir = 0) { return (this.r + localDir) % 4; }   // 0 = vorn, 2 = hinten (lokal)
    door(lx, lz, opts = {}) {
      const [x, z] = this.w(lx, lz);
      const d = { x, y: this.oy, z, facing: this.face(opts.back ? 2 : 0), building: opts.building || null };
      this.gen.ent.doors.push(d);
      this.set(lx, 0, lz, 0); this.set(lx, 1, lz, 0);
      return d;
    }
    light(lx, ly, lz, kind = 'lantern') { const p = this.pt(lx, lz, ly); this.gen.ent.lights.push({ x: p.x, y: p.y + 0.5, z: p.z, kind }); }
    lantern(lx, ly, lz) { this.set(lx, ly, lz, B().LANTERN); this.light(lx, ly, lz, 'lantern'); }
    torch(lx, ly, lz) { this.set(lx, ly, lz, B().TORCH); this.light(lx, ly + 0.3, lz, 'torch'); }
    chest(lx, ly, lz, loot, dir = 0) { const p = this.pt(lx, lz, ly); this.gen.ent.chests.push({ x: p.x, y: p.y, z: p.z, facing: this.face(dir), loot }); this.set(lx, ly, lz, 0); }
    prop(type, lx, lz, ly = 0, extra = {}) { const p = this.pt(lx, lz, ly); this.gen.ent.props.push(Object.assign({ type, x: p.x, y: p.y, z: p.z, facing: this.face(extra.dir || 0) }, extra)); }
    smoke(lx, ly, lz) { const p = this.pt(lx, lz, ly); this.gen.ent.smokes.push(p); }
  }

  // Bauplatz finden und einebnen. fx/fz = Mitte der Vorderkante, r = Blickrichtung
  function site(gen, fx, fz, r, w, d, margin = 1, opts = {}) {
    const cx = Math.floor(w / 2);
    // Ursprung so wählen, dass (cx, 0) auf (fx, fz) liegt
    const probe = new Builder(gen, 0, 0, 0, r);
    const [px, pz] = probe.w(cx, 0);
    const ox = fx - px, oz = fz - pz;
    const b = new Builder(gen, ox, 0, oz, r);
    const hs = [];
    for (let lz = -margin; lz < d + margin; lz++) for (let lx = -margin; lx < w + margin; lx++) {
      const [x, z] = b.w(lx, lz);
      if (x < 2 || z < 2 || x >= gen.SX - 2 || z >= gen.SZ - 2) return null;
      const o = gen.occ[z * gen.SX + x];
      const inside = lx >= 0 && lx < w && lz >= 0 && lz < d;
      if (o >= 2 || (inside && o === 1 && !opts.onRoad)) return null;
      if (inside) hs.push(gen.H[z * gen.SX + x]);
    }
    hs.sort((a, b) => a - b);
    const med = hs[hs.length >> 1];
    if (hs[hs.length - 1] - hs[0] > (opts.maxSlope || 5)) return null;
    if (med <= gen.WL && !opts.water) return null;
    const floorY = (opts.floorY != null ? opts.floorY : med) + 1;
    b.oy = floorY;
    // Boden vorbereiten
    for (let lz = -margin; lz < d + margin; lz++) for (let lx = -margin; lx < w + margin; lx++) {
      const [x, z] = b.w(lx, lz);
      const k = z * gen.SX + x;
      const inside = lx >= 0 && lx < w && lz >= 0 && lz < d;
      const g = gen.H[k], top = floorY - 1;
      if (!inside && Math.abs(g - top) > 3) { continue; }
      const roadTop = gen.get(x, g, z) === OW.B.PATH || gen.get(x, g, z) === OW.B.PLAZA ? gen.get(x, g, z) : 0;
      for (let y = Math.min(g, top) - (inside ? 3 : 0); y <= top; y++) if (y > 0) gen.set(x, y, z, y === top ? (roadTop || gen.style.top) : y > top - 3 ? gen.style.under : OW.B.STONE);
      for (let y = top + 1; y < top + (inside ? 18 : 6); y++) gen.set(x, y, z, 0);
      gen.H[k] = top;
      if (inside || margin > 0) gen.occ[k] = Math.max(gen.occ[k], inside ? 2 : (opts.keepMargin ? gen.occ[k] : 2));
    }
    b.w0 = w; b.d0 = d;
    return b;
  }

  function record(gen, b, type, name, extra = {}) {
    const cs = [b.w(0, 0), b.w(b.w0 - 1, 0), b.w(0, b.d0 - 1), b.w(b.w0 - 1, b.d0 - 1)];
    const rec = Object.assign({
      type, name, floorY: b.oy, facing: b.r,
      x0: Math.min(...cs.map(c => c[0])), x1: Math.max(...cs.map(c => c[0])), z0: Math.min(...cs.map(c => c[1])), z1: Math.max(...cs.map(c => c[1])),
      inside: b.pt(Math.floor(b.w0 / 2), Math.floor(b.d0 / 2)),
      front: b.pt(Math.floor(b.w0 / 2), -2),
    }, extra);
    gen.ent.buildings.push(rec);
    return rec;
  }

  // ---- Bausteine ----
  function walls(b, w, d, h, wall, frame, opts = {}) {
    for (let lz = 0; lz < d; lz++) for (let lx = 0; lx < w; lx++) {
      const edgeX = lx === 0 || lx === w - 1, edgeZ = lz === 0 || lz === d - 1;
      if (!edgeX && !edgeZ) continue;
      for (let ly = 0; ly < h; ly++) {
        let id = wall;
        if (frame) {
          const corner = edgeX && edgeZ;
          const pillar = (edgeZ && !edgeX && lx % (opts.span || 3) === 0) || (edgeX && !edgeZ && lz % (opts.span || 3) === 0);
          if (corner || pillar || ly === h - 1 || (opts.band && ly === opts.band)) id = frame;
        }
        b.set(lx, ly, lz, id);
      }
    }
  }
  function windows(b, w, d, h, rows = [1]) {
    const W = OW.B.WINDOW;
    for (const ly of rows) {
      for (let lx = 2; lx < w - 2; lx += 2) { if (b.get(lx, ly, d - 1) !== OW.B.TIMBER) b.set(lx, ly, d - 1, W); }
      for (let lz = 2; lz < d - 2; lz += 2) { b.set(0, ly, lz, W); b.set(w - 1, ly, lz, W); }
    }
  }
  // Satteldach, First parallel zur Vorderseite
  function gableRoof(b, w, d, h, roof, gable, over = 1) {
    for (let k = 0; ; k++) {
      const y = h + k, zA = -over + k, zB = d - 1 + over - k;
      if (zA > zB) break;
      const last = zB - zA <= 1;
      for (let lx = -over; lx < w + over; lx++) {
        if (lx < 0 || lx >= w) continue;   // Giebelseite bündig: saubere Dreiecksform statt Zacken
        b.set(lx, y, zA, roof); b.set(lx, y, zB, roof);
        if (last) for (let z = zA; z <= zB; z++) b.set(lx, y, z, roof);
      }
      if (last) break;
      for (let z = zA + 1; z < zB; z++) {
        if (z < 0 || z > d - 1) continue;
        b.set(0, y, z, gable); b.set(w - 1, y, z, gable);
      }
    }
    return h + Math.ceil(d / 2) + over;
  }
  // Satteldach, First von vorn nach hinten (Giebel zur Straße)
  function frontGableRoof(b, w, d, h, roof, gable, over = 1) {
    for (let k = 0; ; k++) {
      const y = h + k, xA = -over + k, xB = w - 1 + over - k;
      if (xA > xB) break;
      const last = xB - xA <= 1;
      for (let lz = -over; lz < d + over; lz++) {
        if (lz < 0 || lz >= d) continue;
        b.set(xA, y, lz, roof); b.set(xB, y, lz, roof);
        if (last) for (let x = xA; x <= xB; x++) b.set(x, y, lz, roof);
      }
      if (last) break;
      for (let x = xA + 1; x < xB; x++) { if (x < 0 || x > w - 1) continue; b.set(x, y, 0, gable); b.set(x, y, d - 1, gable); }
    }
  }
  function floor(b, w, d, id) { b.fill(0, -1, 0, w - 1, -1, d - 1, id); }

  function furnish(b, w, d, rnd, kind) {
    const X = OW.B;
    const free = (lx, lz) => b.get(lx, 0, lz) === 0;
    // Bett hinten links
    if (kind !== 'shop' && kind !== 'smithy') { b.set(1, 0, d - 2, X.BED_HEAD); b.set(1, 0, d - 3, X.BED); }
    // Tisch mit Hockern
    const tx = Math.floor(w / 2) + 1, tz = Math.floor(d / 2);
    if (free(tx, tz) && tx < w - 1) { b.set(tx, 0, tz, X.TABLE); if (free(tx - 1, tz)) b.set(tx - 1, 0, tz, X.STOOL); if (tx + 1 < w - 1 && free(tx + 1, tz)) b.set(tx + 1, 0, tz, X.STOOL); }
    // Fässer, Kisten, Regal
    const spots = [[w - 2, d - 2], [w - 2, 1], [1, 1], [w - 3, d - 2]];
    const stuff = [X.BARREL, X.CRATE, X.SHELF, X.BOOKSHELF, X.BARREL, X.HAY];
    for (const [lx, lz] of spots) if (free(lx, lz) && rnd() < 0.75) b.set(lx, 0, lz, stuff[Math.floor(rnd() * stuff.length)]);
    if (w >= 6 && d >= 5) for (let lx = 2; lx < w - 2; lx++) for (let lz = 2; lz < d - 2; lz++) if (free(lx, lz) && rnd() < 0.5) b.set(lx, 0, lz, X.CARPET);
    if (rnd() < 0.6) b.chest(w - 2, 0, d - 2, { gold: 2 + Math.floor(rnd() * 5), item: rnd() < 0.4 ? 'bread' : null }, 2);
  }

  // ---- Gebäude ----
  const S = {};

  S.house = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style, rnd = gen.rnd;
    const w = o.w || (6 + Math.floor(rnd() * 2) * 2 + 1), d = o.d || (6 + Math.floor(rnd() * 2)), h = o.h || 4;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    const roof = o.roof || st.roofs[Math.floor(rnd() * st.roofs.length)];
    floor(b, w, d, X.PLANKS);
    walls(b, w, d, h, o.wall || st.wall, st.frame, { band: h >= 5 ? 2 : 0 });
    windows(b, w, d, h, h >= 5 ? [1, 3] : [1]);
    for (const lx of [1, w - 2]) b.set(lx, 1, 0, X.WINDOW);
    const top = rnd() < 0.5 || o.front ? frontGableRoof(b, w, d, h, roof, o.wall || st.wall) : gableRoof(b, w, d, h, roof, o.wall || st.wall);
    const dx = Math.floor(w / 2);
    const rec = record(gen, b, o.kind || 'house', o.name || 'Wohnhaus');
    rec.door = b.door(dx, 0, { building: rec });
    // Schornstein
    if (o.chimney !== false) { const cy = h + Math.ceil(d / 2) + 1; for (let y = 0; y <= cy; y++) if (y >= h - 1) b.set(w - 2, y, d - 2, X.COBBLE); b.smoke(w - 2, cy + 1, d - 2); }
    b.lantern(dx, h - 1, Math.floor(d / 2));
    furnish(b, w, d, rnd, o.kind);
    // Kleinigkeiten vor dem Haus
    if (rnd() < 0.6) b.set(dx - 2, 0, -1, rnd() < 0.5 ? X.BARREL : X.CRATE);
    if (rnd() < 0.5) { b.set(dx + 2, 0, -1, X.FLOWER_RED + Math.floor(rnd() * 4)); }
    b.torch(dx + 1, 0, -1);
    rec.spot = b.pt(dx, Math.floor(d / 2) + 1);
    return rec;
  };

  S.tavern = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style, rnd = gen.rnd;
    const w = 13, d = 10, h = 6;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    floor(b, w, d, X.DARK_PLANKS);
    walls(b, w, d, h, st.wall, st.frame, { band: 3, span: 4 });
    windows(b, w, d, h, [1, 4]);
    for (const lx of [2, 3, 9, 10]) b.set(lx, 1, 0, X.WINDOW);
    for (const lx of [2, 4, 8, 10]) b.set(lx, 4, 0, X.WINDOW);
    gableRoof(b, w, d, h, st.roofs[0], st.wall);
    const rec = record(gen, b, 'tavern', o.name);
    rec.door = b.door(6, 0, { building: rec });
    b.set(5, 2, 0, X.TIMBER); b.set(7, 2, 0, X.TIMBER);
    // Theke hinten, Fässer, Tische
    for (let lx = 2; lx <= 9; lx++) b.set(lx, 0, 6, X.PLANKS);
    b.set(10, 0, 6, X.PLANKS);
    for (let lx = 2; lx <= 10; lx += 2) b.set(lx, 0, 8, X.BARREL);
    for (let lx = 3; lx <= 9; lx += 2) b.set(lx, 0, 8, X.BARREL);
    for (const [tx, tz] of [[2, 2], [9, 2], [3, 4], [9, 4]]) { b.set(tx, 0, tz, X.TABLE); b.set(tx + 1, 0, tz, X.STOOL); b.set(tx - 1, 0, tz, X.STOOL); }
    // Kamin
    b.fill(w - 1, 0, 3, w - 1, h + 5, 4, X.COBBLE); b.set(w - 2, 0, 3, X.FORGE); b.set(w - 2, 0, 4, X.FORGE); b.light(w - 2, 1, 3, 'fire'); b.smoke(w - 1, h + 6, 3);
    b.lantern(4, h - 1, 3); b.lantern(8, h - 1, 3); b.lantern(6, h - 1, 7);
    b.prop('sign', 9, -1, 1, { text: o.name, dir: 0 });
    b.set(1, 0, -1, X.BARREL); b.set(2, 0, -1, X.BARREL); b.set(11, 0, -1, X.TABLE); b.set(10, 0, -1, X.STOOL);
    b.torch(4, 0, -1); b.torch(8, 0, -1);
    rec.spot = b.pt(6, 7); rec.bar = b.pt(5, 7);
    rec.seats = [b.pt(3, 2), b.pt(10, 2), b.pt(4, 4), b.pt(8, 4)];
    return rec;
  };

  S.smithy = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style, rnd = gen.rnd;
    const w = 11, d = 8, h = 4;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    floor(b, w, d, X.COBBLE);
    walls(b, w, d, h, st.wall, st.frame);
    // vordere rechte Hälfte offen (Werkstatt), Pfosten tragen das Dach
    for (let lx = 6; lx < w - 1; lx++) for (let ly = 0; ly < h - 1; ly++) b.set(lx, ly, 0, 0);
    for (let lz = 1; lz < 4; lz++) for (let ly = 0; ly < h - 1; ly++) b.set(w - 1, ly, lz, 0);
    b.fill(w - 1, 0, 0, w - 1, h - 2, 0, X.TIMBER);
    windows(b, 6, d, h);
    gableRoof(b, w, d, h, X.ROOF_BROWN, st.wall);
    const rec = record(gen, b, 'smithy', o.name || 'Schmiede');
    rec.door = b.door(3, 0, { building: rec });
    b.fill(8, 0, 5, 9, 1, 6, X.COBBLE); b.set(8, 1, 5, X.FORGE); b.set(9, 1, 5, X.FORGE); b.light(8, 2, 5, 'fire');
    for (let y = 2; y < h + 6; y++) b.set(9, y, 6, X.COBBLE);
    b.smoke(9, h + 6, 6);
    b.set(8, 0, 2, X.ANVIL); b.set(6, 0, 5, X.BARREL); b.set(w - 2, 0, 1, X.CRATE);
    b.set(1, 0, d - 2, X.BED_HEAD); b.set(1, 0, d - 3, X.BED); b.set(3, 0, d - 2, X.TABLE); b.set(4, 0, d - 2, X.STOOL);
    b.lantern(3, h - 1, 3);
    b.prop('sign', 7, -1, 1, { text: 'Schmiede', dir: 0 });
    rec.spot = b.pt(8, 3); rec.anvil = b.pt(8, 2);
    return rec;
  };

  S.chapel = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style;
    const w = 9, d = 15, h = 6;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    floor(b, w, d, X.STONEBRICK);
    walls(b, w, d, h, st.stone, null);
    for (let lz = 3; lz < d - 2; lz += 3) for (const ly of [1, 2, 3]) { b.set(0, ly, lz, X.WINDOW); b.set(w - 1, ly, lz, X.WINDOW); }
    gableRoof(b, w, d, h, X.ROOF_SLATE, st.stone);
    // Glockenturm über dem Eingang
    b.fill(2, 0, 0, 6, h + 8, 3, st.stone);
    b.fill(3, h, 1, 5, h + 7, 2, 0);
    for (const lx of [2, 6]) for (const ly of [h + 5, h + 6]) { b.set(lx, ly, 1, 0); b.set(lx, ly, 2, 0); }
    b.set(4, h + 6, 1, X.GOLD);
    for (let k = 0; k < 4; k++) b.fill(2 + k, h + 9 + k, 0 + k, 6 - k, h + 9 + k, 3 - k, X.ROOF_SLATE);
    b.fill(3, 1, 0, 5, h - 1, 3, 0); b.fill(3, h, 0, 5, h, 3, st.stone);
    const rec = record(gen, b, 'chapel', o.name || 'Kapelle');
    rec.door = b.door(4, 0, { building: rec });
    b.set(3, 0, 0, st.stone); b.set(5, 0, 0, st.stone); b.set(3, 1, 0, st.stone); b.set(5, 1, 0, st.stone); b.set(4, 2, 0, st.stone);
    for (let lz = 1; lz < d - 1; lz++) b.set(4, 0, lz, X.CARPET);
    for (let lz = 5; lz < d - 4; lz += 2) for (const lx of [1, 2, 6, 7]) b.set(lx, 0, lz, X.STOOL);
    b.set(4, 0, d - 2, X.GOLD); b.set(3, 0, d - 2, X.LANTERN); b.set(5, 0, d - 2, X.LANTERN);
    b.light(3, 0, d - 2, 'candle'); b.light(5, 0, d - 2, 'candle');
    b.lantern(4, h - 1, 6); b.lantern(4, h - 1, 10);
    rec.spot = b.pt(4, d - 3);
    return rec;
  };

  S.well = (gen, x, z) => {
    const X = OW.B;
    const b = site(gen, x, z, 0, 3, 3, 0, { onRoad: true, keepMargin: true });
    if (!b) return null;
    b.fill(0, 0, 0, 2, 0, 2, X.COBBLE); b.fill(1, -3, 1, 1, 0, 1, X.WATER);
    b.fill(0, -4, 0, 2, -4, 2, X.COBBLE);
    for (const [lx, lz] of [[0, 0], [2, 2]]) for (let ly = 1; ly <= 2; ly++) b.set(lx, ly, lz, X.FENCE);
    b.fill(0, 3, 0, 2, 3, 2, X.ROOF_BROWN); b.set(1, 3, 1, X.PLANKS);
    gen.ent.props.push({ type: 'well', x: x + 0.5, y: b.oy, z: z + 0.5 });
    return record(gen, b, 'well', 'Brunnen');
  };

  S.stall = (gen, fx, fz, r, goods) => {
    const X = OW.B;
    const b = site(gen, fx, fz, r, 3, 3, 0, { onRoad: true, keepMargin: true });
    if (!b) return null;
    for (const [lx, lz] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { b.set(lx, 0, lz, X.FENCE); b.set(lx, 1, lz, X.FENCE); b.set(lx, 2, lz, X.FENCE); }
    // gestreifte Markise als kleines Satteldach
    for (let lx = -1; lx <= 3; lx++) {
      const m = (lx + 10) % 2 ? X.AWNING_RED : X.AWNING_CREAM;
      b.set(lx, 2, -1, m); b.set(lx, 2, 3, m);
      for (let lz = 0; lz <= 2; lz++) b.set(lx, 3, lz, m);
    }
    b.set(1, 0, 0, X.CRATE); b.set(0, 0, 1, X.BARREL);
    b.set(1, 1, 0, goods || X.PUMPKIN);
    const rec = record(gen, b, 'stall', 'Marktstand');
    rec.spot = b.pt(1, 1);
    return rec;
  };

  S.windmill = (gen, fx, fz, r) => {
    const X = OW.B, st = gen.style;
    const w = 7, d = 7;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    floor(b, w, d, X.PLANKS);
    for (let ly = 0; ly < 12; ly++) {
      const s = ly < 4 ? 0 : ly < 8 ? 1 : 2;
      for (let lz = s; lz < d - s; lz++) for (let lx = s; lx < w - s; lx++) {
        const edge = lx === s || lx === w - 1 - s || lz === s || lz === d - 1 - s;
        if (edge) b.set(lx, ly, lz, ly % 4 === 3 ? st.frame : st.wall);
      }
    }
    for (let k = 0; k < 3; k++) b.fill(2 + k - 1, 12 + k, 2 + k - 1, 4 - k + 1, 12 + k, 4 - k + 1, X.ROOF_BROWN);
    const rec = record(gen, b, 'mill', 'Windmühle');
    rec.door = b.door(3, 0, { building: rec });
    b.set(3, 6, 1, X.WINDOW); b.set(1, 3, 3, X.WINDOW); b.set(5, 3, 3, X.WINDOW);
    b.set(1, 0, d - 2, X.HAY); b.set(2, 0, d - 2, X.HAY); b.set(5, 0, d - 2, X.CRATE);
    b.lantern(3, 3, 3);
    b.prop('windmill', 3, 1, 9, { dir: 0 });
    rec.spot = b.pt(3, -2);
    return rec;
  };

  S.tower = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style;
    const w = 5, d = 5, h = o.h || 11;
    const b = site(gen, fx, fz, r, w, d, 1);
    if (!b) return null;
    floor(b, w, d, X.COBBLE);
    walls(b, w, d, h, st.stone, null);
    b.fill(-1, h, -1, w, h, d, X.PLANKS);
    for (let lx = -1; lx <= w; lx++) for (let lz = -1; lz <= d; lz++) if ((lx === -1 || lx === w || lz === -1 || lz === d) && (lx + lz) % 2 === 0) b.set(lx, h + 1, lz, st.stone);
    b.set(2, 4, 0, X.WINDOW); b.set(0, 7, 2, X.WINDOW); b.set(4, 7, 2, X.WINDOW);
    const rec = record(gen, b, 'tower', o.name || 'Wachturm');
    rec.door = b.door(2, 0, { building: rec });
    b.torch(0, h + 1, 0); b.torch(w - 1, h + 1, d - 1);
    b.prop('flag', 2, 2, h + 1, {});
    b.lantern(2, 3, 2);
    b.set(1, 0, 3, X.BARREL); b.set(3, 0, 3, X.CRATE);
    rec.spot = b.pt(2, -2);
    return rec;
  };

  // Burg: Mauern mit Wehrgang, vier Ecktürme, Torhaus, Bergfried mit Thronsaal
  // Baustile der Burgen. Die eigene Burg: helle Mauern und orangefarbene Kegeldächer wie auf der Kingdoms-Karte.
  // Fremde Reiche: dunkler Fels mit Schieferdächern und hohem Turm, bemooste Waldburg mit grünen Dächern
  // oder Sandsteinfeste mit flachen Zinnen und Ziegelkuppeln.
  const CASTLE_STYLES = {
    home: { stone: 'STONEBRICK', cone: '#e39a3b', coneH: 8.5, wh: 8, th: 13, T: 7, keep: 'hall', flatTowers: false, floor: 'GRAVEL' },
    hoch: { stone: 'COBBLE', trim: 'STONEBRICK', cone: '#55687f', coneH: 10, wh: 9, th: 15, T: 7, keep: 'tower', flatTowers: false, floor: 'GRAVEL' },
    wald: { stone: 'MOSSY_BRICK', trim: 'DARK_PLANKS', cone: '#4f8a4a', coneH: 7, wh: 7, th: 12, T: 7, keep: 'hall', flatTowers: false, floor: 'PATH', hoard: true },
    sand: { stone: 'SANDSTONE', trim: 'TERRACOTTA', cone: '#c8643c', coneH: 3.4, wh: 8, th: 12, T: 7, keep: 'hall', flatTowers: true, floor: 'SAND' },
  };
  S.castle = (gen, fx, fz, r, o = {}) => {
    const X = OW.B, st = gen.style, rnd = gen.rnd;
    const Y = Object.assign({}, CASTLE_STYLES[o.style || 'home']);
    const N = o.size || 35, wh = Y.wh, th = Y.th;
    const b = site(gen, fx, fz, r, N, N, 2, { maxSlope: 9, onRoad: true });
    if (!b) return null;
    const STONE = X[Y.stone], TRIM = X[Y.trim || Y.stone];
    const stone = () => STONE;
    const flagC = o.color ? { color: o.color, kingdom: o.kingdom } : {};
    b.fill(0, -1, 0, N - 1, -1, N - 1, X[Y.floor]);
    for (let lz = 0; lz < N; lz++) for (let lx = 0; lx < N; lx++) if ((lx + lz) % 7 === 0 || (Math.abs(lx - N / 2) < 2.5)) b.set(lx, -1, lz, X.PLAZA);
    // Ringmauer, 2 dick, mit Zinnen (Waldburg: hölzerner Wehrgang obendrauf)
    for (let lz = 0; lz < N; lz++) for (let lx = 0; lx < N; lx++) {
      const e = Math.min(lx, lz, N - 1 - lx, N - 1 - lz);
      if (e > 1) continue;
      for (let ly = 0; ly < wh; ly++) b.set(lx, ly, lz, ly === wh - 1 && Y.trim ? TRIM : stone());
      if (e === 0 && (lx + lz) % 2 === 0) b.set(lx, wh, lz, Y.hoard ? X.DARK_PLANKS : stone());
      if (Y.hoard && e === 0) { b.set(lx, wh + 1, lz, (lx + lz) % 4 === 0 ? X.DARK_PLANKS : 0); }
    }
    // Ecktürme
    const T = Y.T;
    for (const [tx, tz] of [[0, 0], [N - T, 0], [0, N - T], [N - T, N - T]]) {
      for (let lz = 0; lz < T; lz++) for (let lx = 0; lx < T; lx++) {
        const edge = lx === 0 || lz === 0 || lx === T - 1 || lz === T - 1;
        for (let ly = 0; ly < th; ly++) b.set(tx + lx, ly, tz + lz, edge ? (ly === th - 2 && Y.trim ? TRIM : stone()) : ly === wh - 1 ? X.PLANKS : 0);
        b.set(tx + lx, th - 1, tz + lz, edge ? stone() : X.PLANKS);
        if (Y.flatTowers && edge && (lx + lz) % 2 === 0) b.set(tx + lx, th, tz + lz, stone());
      }
      for (const ly of [3, 6, 10]) { b.set(tx + 3, ly, tz, X.WINDOW); b.set(tx + 3, ly, tz + T - 1, X.WINDOW); b.set(tx, ly, tz + 3, X.WINDOW); b.set(tx + T - 1, ly, tz + 3, X.WINDOW); }
      // Kegeldach (Sandsteinfeste: flache Kuppel), Fahne auf der Spitze
      const cp = b.pt(tx + 3, tz + 3, th);
      if (Y.flatTowers) { gen.ent.cones.push({ x: cp.x, y: cp.y, z: cp.z, r: T / 2 - 0.6, h: Y.coneH, color: Y.cone }); b.prop('flag', tx + 3, tz + 3, th + Y.coneH + 0.1, flagC); }
      else { gen.ent.cones.push({ x: cp.x, y: cp.y, z: cp.z, r: T / 2 + 1.1, h: Y.coneH, color: Y.cone }); b.prop('flag', tx + 3, tz + 3, th + Y.coneH + 0.1, flagC); }
    }
    // Torhaus vorn in der Mitte
    const gx = Math.floor(N / 2);
    for (let lz = 0; lz < 4; lz++) for (let lx = gx - 4; lx <= gx + 4; lx++) for (let ly = 0; ly < wh + 3; ly++) b.set(lx, ly, lz, ly === wh + 2 && Y.trim ? TRIM : stone());
    for (let lx = gx - 4; lx <= gx + 4; lx += 2) b.set(lx, wh + 3, 0, stone());
    for (const lx of [gx - 4, gx + 4]) { const p = b.pt(lx, 1, wh + 4); gen.ent.cones.push({ x: p.x, y: p.y, z: p.z, r: 1.6, h: Y.flatTowers ? 1.6 : 3.6, color: Y.cone }); }
    b.fill(gx - 1, 0, 0, gx + 1, 4, 3, 0);
    b.fill(gx - 1, 5, 0, gx + 1, 5, 0, X.DARK_PLANKS);
    for (const lx of [gx - 3, gx + 3]) { b.set(lx, wh, 0, X.BANNER); b.set(lx, wh - 1, 0, X.BANNER); b.set(lx, wh - 2, 0, X.BANNER); }
    b.torch(gx - 2, 0, -1); b.torch(gx + 2, 0, -1);
    if (o.color) { b.prop('flag', gx - 5, -2, 0, Object.assign({ big: true }, flagC)); b.prop('flag', gx + 5, -2, 0, Object.assign({ big: true }, flagC)); }
    // Bergfried hinten: Halle mit vier Türmchen oder hoher Turm mit Zinnen
    const tall = Y.keep === 'tower';
    const kw = tall ? 11 : 15, kd = 11, kx = gx - Math.floor(kw / 2), kz = N - kd - 3, kh = tall ? 22 : 13, mid = Math.floor(kw / 2);
    for (let lz = 0; lz < kd; lz++) for (let lx = 0; lx < kw; lx++) {
      const edge = lx === 0 || lz === 0 || lx === kw - 1 || lz === kd - 1;
      b.set(kx + lx, -1, kz + lz, X.STONEBRICK);
      for (let ly = 0; ly < kh; ly++) if (edge) b.set(kx + lx, ly, kz + lz, Y.trim && (ly === 6 || ly === kh - 1) ? TRIM : stone());
      b.set(kx + lx, kh, kz + lz, edge ? stone() : X.STONEBRICK);
      if (edge && (lx + lz) % 2 === 0) b.set(kx + lx, kh + 1, kz + lz, stone());
    }
    for (let lx = 2; lx < kw - 2; lx += 3) for (const ly of tall ? [2, 3, 8, 9, 14, 15, 19] : [2, 3, 7, 8]) b.set(kx + lx, ly, kz, X.WINDOW);
    if (tall) { const p = b.pt(kx + mid, kz + Math.floor(kd / 2), kh + 1); if (!Y.flatTowers) gen.ent.cones.push({ x: p.x, y: p.y, z: p.z, r: kw / 2 + 0.6, h: Y.coneH + 3, color: Y.cone }); }
    else for (const [lx, lz] of [[0, 0], [kw - 1, 0], [0, kd - 1], [kw - 1, kd - 1]]) { const p = b.pt(kx + lx, kz + lz, kh + 2); gen.ent.cones.push({ x: p.x, y: p.y, z: p.z, r: 1.7, h: Y.flatTowers ? 1.8 : 4.2, color: Y.cone }); }
    for (let lz = 2; lz < kd - 2; lz += 3) for (const ly of [2, 3, 7, 8]) { b.set(kx, ly, kz + lz, X.WINDOW); b.set(kx + kw - 1, ly, kz + lz, X.WINDOW); }
    const rec = record(gen, b, 'castle', o.name || 'Burg');
    const keepRec = { type: 'keep', name: o.keepName || 'Bergfried', floorY: b.oy };
    const kc = b.pt(kx + mid, kz + 5);
    Object.assign(keepRec, { inside: kc });
    rec.keepDoor = b.door(kx + mid, kz, { building: keepRec });
    b.set(kx + mid - 1, 2, kz, X.BANNER); b.set(kx + mid + 1, 2, kz, X.BANNER);
    b.fill(kx + mid - 1, 3, kz, kx + mid + 1, 3, kz, stone());
    // Thronsaal
    for (let lz = 1; lz < kd - 1; lz++) b.set(kx + mid, 0, kz + lz, X.CARPET);
    b.fill(kx + mid - 2, 0, kz + kd - 3, kx + mid + 2, 0, kz + kd - 2, X.SLAB_STONE);
    b.set(kx + mid, 1, kz + kd - 2, X.THRONE);
    b.set(kx + mid, 0, kz + kd - 2, X.STONEBRICK);
    for (const lx of [kx + mid - 2, kx + mid + 2]) { b.set(lx, 1, kz + kd - 2, X.LANTERN); b.light(lx, 1, kz + kd - 2, 'candle'); }
    for (const lz of [kz + 2, kz + 6]) { b.lantern(kx + 3, 5, lz); b.lantern(kx + kw - 4, 5, lz); }
    for (let lx = 1; lx < kw - 1; lx += 2) { if (lx === mid) continue; b.set(kx + lx, 0, kz + 1, X.BOOKSHELF); }
    for (const lz of [kz + 3, kz + 5, kz + 7]) { b.set(kx + 1, 2, lz, X.BANNER); b.set(kx + 1, 3, lz, X.BANNER); b.set(kx + kw - 2, 2, lz, X.BANNER); b.set(kx + kw - 2, 3, lz, X.BANNER); }
    b.set(kx + 2, 0, kz + 3, X.TABLE); b.set(kx + 2, 0, kz + 4, X.TABLE); b.set(kx + 3, 0, kz + 3, X.STOOL); b.set(kx + 3, 0, kz + 4, X.STOOL);
    b.chest(kx + kw - 2, 0, kz + kd - 2, o.treasure || { gold: 12, item: 'relic' }, 2);
    rec.treasury = gen.ent.chests[gen.ent.chests.length - 1];
    b.prop('flag', kx + mid, kz + Math.floor(kd / 2), kh + 1, Object.assign({ big: true }, flagC));
    // Hof: Brunnen, Übungspuppen, Ställe, Fackeln
    b.fill(4, 0, 18, 4, 0, 18, X.WATER);
    for (const [lx, lz] of [[3, 17], [5, 17], [3, 19], [5, 19], [4, 17], [4, 19], [3, 18], [5, 18]]) b.set(lx, 0, lz, X.COBBLE);
    for (const lx of [8, 11]) b.prop('dummy', lx, 9, 0, {});
    for (let lz = 8; lz < 14; lz++) { b.set(N - 3, 0, lz, lz % 2 ? X.HAY : X.FENCE); b.set(N - 3, 3, lz, X.ROOF_BROWN); b.set(N - 4, 3, lz, X.ROOF_BROWN); }
    for (const lz of [8, 13]) { b.set(N - 5, 0, lz, X.FENCE); b.set(N - 5, 1, lz, X.FENCE); b.set(N - 5, 2, lz, X.FENCE); }
    for (const [lx, lz] of [[3, 3], [N - 4, 3], [3, N - 4], [N - 4, N - 4], [gx - 2, 5], [gx + 2, 5], [kx - 1, kz - 1], [kx + kw, kz - 1]]) b.torch(lx, lx > 6 && lx < N - 6 && lz > 6 ? 0 : wh, lz);
    for (const lx of [Math.round(N * 0.29), Math.round(N * 0.69)]) { b.torch(lx, wh, 1); b.torch(lx, wh, N - 2); }
    b.set(8, 0, N - 13, X.BARREL); b.set(9, 0, N - 13, X.CRATE); b.set(8, 0, N - 12, X.CRATE);
    rec.throne = b.pt(kx + mid, kz + kd - 4);
    rec.throneSeat = b.pt(kx + mid, kz + kd - 2, 1);
    rec.yard = [b.pt(gx, 8), b.pt(10, 14), b.pt(N - 10, 14), b.pt(gx, 16), b.pt(8, N - 13), b.pt(N - 8, N - 13)];
    rec.walls = [b.pt(gx - 6, 1, wh), b.pt(gx + 6, 1, wh), b.pt(1, gx, wh), b.pt(N - 2, gx, wh)];
    rec.gate = b.pt(gx, -2);
    rec.gateIn = b.pt(gx, 5);
    rec.keepIn = b.pt(kx + mid, kz + 3);
    rec.hall = [b.pt(kx + 2, kz + 6), b.pt(kx + kw - 3, kz + 6), b.pt(kx + mid - 2, kz + 2), b.pt(kx + mid + 2, kz + 2)];
    rec.size = N;
    rec.keep = keepRec;
    gen.ent.buildings.push(keepRec);
    return rec;
  };

  OW.Structures = { Builder, site, record, S, FACE, walls, windows, gableRoof, frontGableRoof };
})(window.OW = window.OW || {});
