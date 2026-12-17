/* Kingdoms Open World – aus dem Blockraster werden 3D-Flächen im Kingdoms-Stil.
   Das Raster bleibt die Spiellogik (Kollision, Wege, Häuser), gezeichnet wird es aber weich:
   – natürlicher Boden als eine zusammenhängende, sanft geneigte Geländefläche (keine Treppenstufen),
   – Dächer als echte Schrägen, Bauten als flache Farbflächen,
   – Bäume gar nicht (die zeichnet trees.js als runde Kronen).
   Pro Chunk (32×32 Säulen) entstehen vier Netze: Gelände/Gebäude, Pflanzen, Wasser und Leuchtendes. */
(function (OW) {
  'use strict';

  const FACES = [
    { n: [1, 0, 0], R: [0, 0, -1], U: [0, 1, 0] },
    { n: [-1, 0, 0], R: [0, 0, 1], U: [0, 1, 0] },
    { n: [0, 1, 0], R: [1, 0, 0], U: [0, 0, -1] },
    { n: [0, -1, 0], R: [1, 0, 0], U: [0, 0, 1] },
    { n: [0, 0, 1], R: [1, 0, 0], U: [0, 1, 0] },
    { n: [0, 0, -1], R: [-1, 0, 0], U: [0, 1, 0] },
  ];
  const CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const AOV = [0.66, 0.79, 0.9, 1];

  class Buf {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.x = []; this.vc = 0; }
    vert(px, py, pz, nx, ny, nz, u, v, r, g, b, x) {
      this.p.push(px, py, pz); this.n.push(nx * 127, ny * 127, nz * 127); this.u.push(u, v);
      this.c.push(r > 1 ? 255 : r * 255, g > 1 ? 255 : g * 255, b > 1 ? 255 : b * 255);
      if (x !== undefined) this.x.push(x);
      return this.vc++;
    }
    quad(a, b, c, d, flip) { if (flip) this.i.push(b, c, d, b, d, a); else this.i.push(a, b, c, a, c, d); }
    tri(a, b, c) { this.i.push(a, b, c); }
    out() {
      if (!this.vc) return null;
      return {
        pos: new Float32Array(this.p), nrm: new Int8Array(this.n), uv: new Float32Array(this.u), col: new Uint8Array(this.c),
        x: this.x.length ? new Uint8Array(this.x) : null, idx: this.vc > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i),
      };
    }
  }

  // je Block und Seite: UV-Bereich und Grundfarbe (linear)
  let FUV = null, FCOL = null, CLIFF = null, EXTRA = null, WUV = null, WALLCOL = null;
  const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  function init(tex) {
    FUV = new Float32Array(256 * 6 * 4); FCOL = new Float32Array(256 * 6 * 3); CLIFF = new Float32Array(256 * 3); WALLCOL = new Float32Array(256 * 3);
    const white = tex.uv('white');
    WUV = [(white[0] + white[2]) / 2, (white[1] + white[3]) / 2];
    for (const d of OW.BLOCKS) {
      const useTex = d.detail || !d.col || d.shape === 'cross' || d.shape === 'flat';
      for (let f = 0; f < 6; f++) {
        const key = f === 2 ? 'top' : f === 3 ? 'bottom' : 'side';
        let name = null;
        if (typeof d.tex === 'string') name = d.tex; else if (d.tex) name = d.tex[key];
        FUV.set(useTex && name ? tex.uv(name) : white, (d.id * 6 + f) * 4);
        const c = useTex ? [1, 1, 1] : lin(typeof d.col === 'string' ? d.col : d.col[key]);
        FCOL.set(c, (d.id * 6 + f) * 3);
      }
      // Wandfarbe (auch für Blöcke mit Bildtextur): füllt die Giebeldreiecke unter den Dachschrägen
      const wc = typeof d.col === 'string' ? d.col : d.col ? d.col.side : d.map;
      WALLCOL.set(wc ? lin(wc) : [1, 1, 1], d.id * 3);
      const top = FCOL.subarray(d.id * 18 + 6, d.id * 18 + 9);
      CLIFF.set(top.map(v => v * 0.78), d.id * 3);
    }
    const B = OW.B;
    for (const [id, h] of [[B.GRASS, '#728c47'], [B.DIRT, '#8a6a4a'], [B.PATH, '#a88a64'], [B.SAND, '#cfb27a'], [B.STONE, '#8f8576'],
      [B.GRAVEL, '#8f8a80'], [B.SNOW, '#d6dde3'], [B.SNOWBLOCK, '#d6dde3'], [B.CLAY, '#9d8f7f'], [B.DARKSTONE, '#615a4e'], [B.ORE, '#8f8576']]) CLIFF.set(lin(h), id * 3);
    EXTRA = { flame: tex.uv('flame'), torch: tex.uv('torch'), planks: tex.uv('planks') };
    OW.Mesher.WATER = { shallow: lin('#7cc6dc'), deep: lin('#2f7fae') };
  }

  // Quader (Möbel, Zaun, Fackel): alle sechs Seiten, Textur anteilig zur Größe
  function box(buf, x, y, z, bx, faceUV, bright, skipBottom, faceCol) {
    for (let f = 0; f < 6; f++) {
      if (f === 3 && skipBottom && bx[1] === 0) continue;
      const F = FACES[f];
      const uvr = faceUV(f);
      const ax = (v) => v[0] !== 0 ? 0 : v[1] !== 0 ? 1 : 2;
      const ra = ax(F.R), ua = ax(F.U), rs = F.R[ra], us = F.U[ua];
      const lo = [bx[0], bx[1], bx[2]], hi = [bx[3], bx[4], bx[5]];
      const uA = rs > 0 ? lo[ra] : 1 - hi[ra], uB = rs > 0 ? hi[ra] : 1 - lo[ra];
      const vA = us > 0 ? lo[ua] : 1 - hi[ua], vB = us > 0 ? hi[ua] : 1 - lo[ua];
      const sh = f === 2 ? 1 : f === 3 ? 0.7 : 0.95;
      const fc = faceCol ? faceCol(f) : [1, 1, 1];
      const vs = [];
      for (let k = 0; k < 4; k++) {
        const [a, b] = CORN[k];
        const px = F.n[0] + a * F.R[0] + b * F.U[0], py = F.n[1] + a * F.R[1] + b * F.U[1], pz = F.n[2] + a * F.R[2] + b * F.U[2];
        const u = uvr[0] + (uvr[2] - uvr[0]) * (a < 0 ? uA : uB), v = uvr[1] + (uvr[3] - uvr[1]) * (b < 0 ? vA : vB);
        const c = bright * sh;
        vs.push(buf.vert(x + (px > 0 ? hi[0] : lo[0]), y + (py > 0 ? hi[1] : lo[1]), z + (pz > 0 ? hi[2] : lo[2]), F.n[0], F.n[1], F.n[2], u, v, c * fc[0], c * fc[1], c * fc[2]));
      }
      buf.quad(vs[0], vs[1], vs[2], vs[3], false);
    }
  }

  function buildChunk(W, cx, cz) {
    const { SX, SY, SZ, data, CS, sY, sK, ch, wTop } = W;
    const { OPAQUE, NAT, TREE, ROOF, SOLID } = OW.BL, DEFS = OW.BLOCKS, B = OW.B;
    const x0 = cx * CS, z0 = cz * CS, x1 = Math.min(SX, x0 + CS), z1 = Math.min(SZ, z0 + CS);
    const L = { opaque: new Buf(), plant: new Buf(), water: new Buf(), flame: new Buf() };
    const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= SX || y >= SY || z >= SZ) ? 0 : data[(y * SZ + z) * SX + x];
    const hash = OW.Noise.hash3, seed = W.seed;
    const CW = SX + 1;
    const CH = (i, j) => ch[(j < 0 ? 0 : j > SZ ? SZ : j) * CW + (i < 0 ? 0 : i > SX ? SX : i)];
    const colK = (x, z) => (x < 0 || z < 0 || x >= SX || z >= SZ) ? -1 : z * SX + x;
    let ymax = 0;
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) ymax = Math.max(ymax, W.top[z * SX + x]);
    ymax = Math.min(SY - 1, ymax + 2);

    const cover = (x, y, z) => {
      if (x < 0 || z < 0 || x >= SX || z >= SZ) return 1;
      const k = z * SX + x;
      return y <= W.roofTop[k] ? 0.6 : y <= W.leafTop[k] ? 0.84 : 1;
    };
    // Kanten zum Nachbarn: wird diese Seite von der weichen Geländefläche verdeckt?
    const underSkin = (y, nx, nz) => { const k = colK(nx, nz); return k >= 0 && sK[k] > 0 && y >= sY[k] - 0.01; };
    const culls = (id, n) => OPAQUE[n] && !(ROOF[n] && !ROOF[id]) && !TREE[n];

    // ---------- 1. weiche Geländefläche ----------
    const WC = OW.Mesher.WATER;
    // Farbe und Schatten einer Gitterecke: Mittel der (bis zu vier) angrenzenden Säulen
    const cornerInfo = (i, j) => {
      let r = 0, g = 0, b = 0, cr = 0, cg = 0, cb = 0, cov = 0, n = 0;
      // erst nur weiches Gelände (sonst färbt der Steinboden eines Hauses die Wiese davor grau)
      for (let pass = 0; pass < 2 && !n; pass++) for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const k = colK(i + dx, j + dz);
        if (k < 0 || !sK[k] || (pass === 0 && sK[k] !== 1)) continue;
        const id = data[((sY[k] - 1) * SZ + (j + dz)) * SX + (i + dx)];
        const o = (id * 6 + 2) * 3;
        let tr = 1, tg = 1, tb = 1;
        if (DEFS[id].tint) { tr = W.tint[k * 3]; tg = W.tint[k * 3 + 1]; tb = W.tint[k * 3 + 2]; }
        r += FCOL[o] * tr; g += FCOL[o + 1] * tg; b += FCOL[o + 2] * tb;
        cr += CLIFF[id * 3] * tr; cg += CLIFF[id * 3 + 1] * tg; cb += CLIFF[id * 3 + 2] * tb;
        cov += cover(i + dx, sY[k], j + dz); n++;
      }
      if (!n) return [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1];
      return [r / n, g / n, b / n, cr / n, cg / n, cb / n, cov / n];
    };
    const cornerNormal = (i, j) => {
      const nx = CH(i - 1, j) - CH(i + 1, j), nz = CH(i, j - 1) - CH(i, j + 1), ny = 2;
      const l = Math.hypot(nx, ny, nz);
      return [nx / l, ny / l, nz / l];
    };
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const k = z * SX + x;
      if (sK[k] !== 1) continue;
      const buf = L.opaque;
      const P = [[x, z + 1], [x + 1, z + 1], [x + 1, z], [x, z]];
      const hs = P.map(p => CH(p[0], p[1]));
      const vs = P.map((p, q) => {
        const info = cornerInfo(p[0], p[1]), nrm = cornerNormal(p[0], p[1]);
        const steep = OW.Noise.smooth(0.78, 0.55, nrm[1]);
        const c = info[6] * (0.97 + 0.06 * hash(p[0], 7, p[1], seed));
        return buf.vert(p[0], hs[q], p[1], nrm[0], nrm[1], nrm[2], WUV[0], WUV[1],
          (info[0] + (info[3] - info[0]) * steep) * c, (info[1] + (info[4] - info[1]) * steep) * c, (info[2] + (info[5] - info[2]) * steep) * c);
      });
      // Diagonale so legen, dass die Fläche dem Gelände folgt (dieselbe Regel nutzt World.heightAt)
      buf.quad(vs[0], vs[1], vs[2], vs[3], Math.abs(hs[3] - hs[1]) < Math.abs(hs[2] - hs[0]));

      // Ufer: Wasser reicht über die Uferkante, wo das Gelände tiefer liegt als der Wasserspiegel
      if (wTop[k] < 0) {
        let wl = -1;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = colK(x + dx, z + dz); if (n >= 0 && wTop[n] > wl) wl = wTop[n]; }
        if (wl > 0 && Math.min(...hs) < wl - 0.02) {
          const wb = L.water;
          const ws = P.map(p => wb.vert(p[0], wl, p[1], 0, 1, 0, p[0] * 0.09, p[1] * 0.09, WC.shallow[0], WC.shallow[1], WC.shallow[2], 0));
          wb.quad(ws[0], ws[1], ws[2], ws[3], false);
        }
      }
    }

    // ---------- 2. Blöcke ----------
    for (let y = 0; y <= ymax; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const id = data[(y * SZ + z) * SX + x];
      if (!id || TREE[id]) continue;
      const d = DEFS[id];
      const shape = d.shape;
      const k = z * SX + x;

      if (shape === 'cube' && ROOF[id] && roofBlock(L, x, y, z, id, get, cover, culls)) continue;

      if (shape === 'cube') {
        const buf = d.layer === 'flame' ? L.flame : L.opaque;
        const nat = NAT[id] && sK[k] > 0;
        const vr = 0.985 + hash(x, y, z, seed) * 0.03;
        let tr = 1, tg = 1, tb = 1;
        if (d.tint) { tr = W.tint[k * 3]; tg = W.tint[k * 3 + 1]; tb = W.tint[k * 3 + 2]; }
        for (let f = 0; f < 6; f++) {
          const F = FACES[f], nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
          if (ny < 0) continue;
          const nid = get(nx, ny, nz);
          if (culls(id, nid)) continue;
          if (nat) {
            if (f === 2 && sK[k] === 1 && y === sY[k] - 1) continue;          // Oberseite: zeichnet die Geländefläche
            if (F.n[1] === 0 && y < sY[k] && underSkin(y, nx, nz)) continue;   // Stufenkanten: von der Fläche verdeckt
          }
          const o = (id * 6 + f) * 4, oc = (id * 6 + f) * 3;
          const u0 = FUV[o], v0 = FUV[o + 1], u1 = FUV[o + 2], v1 = FUV[o + 3];
          const cv = buf === L.flame ? 1 : cover(nx, ny, nz) * vr;
          const tint = d.tint && f === 2;
          const fr = FCOL[oc] * (tint ? tr : 1), fg = FCOL[oc + 1] * (tint ? tg : 1), fb = FCOL[oc + 2] * (tint ? tb : 1);
          const sh = f === 3 ? 0.8 : 1;
          const ao = [0, 0, 0, 0], vs = [];
          for (let q = 0; q < 4; q++) {
            const [a, b] = CORN[q];
            let A = 3;
            if (buf !== L.flame) {
              const s1 = OPAQUE[get(nx + a * F.R[0], ny + a * F.R[1], nz + a * F.R[2])];
              const s2 = OPAQUE[get(nx + b * F.U[0], ny + b * F.U[1], nz + b * F.U[2])];
              const c = OPAQUE[get(nx + a * F.R[0] + b * F.U[0], ny + a * F.R[1] + b * F.U[1], nz + a * F.R[2] + b * F.U[2])];
              A = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
            }
            ao[q] = A;
            const br = AOV[A] * cv * sh;
            const px = x + 0.5 + 0.5 * (F.n[0] + a * F.R[0] + b * F.U[0]);
            const py = y + 0.5 + 0.5 * (F.n[1] + a * F.R[1] + b * F.U[1]);
            const pz = z + 0.5 + 0.5 * (F.n[2] + a * F.R[2] + b * F.U[2]);
            vs.push(buf.vert(px, py, pz, F.n[0], F.n[1], F.n[2], a < 0 ? u0 : u1, b < 0 ? v0 : v1, br * fr, br * fg, br * fb));
          }
          buf.quad(vs[0], vs[1], vs[2], vs[3], ao[0] + ao[2] < ao[1] + ao[3]);
        }
      } else if (shape === 'cross') {
        const buf = L.plant;
        const grid = d.grid;
        const h1 = hash(x, y, z, seed + 1), h2 = hash(x, y, z, seed + 2), h3 = hash(x, y, z, seed + 3);
        const ox = grid ? 0 : (h1 - 0.5) * 0.36, oz = grid ? 0 : (h2 - 0.5) * 0.36;
        const s = grid ? 1 : 0.82 + h3 * 0.32;
        const w = (d.wide ? 0.62 : 0.46) * s, h = d.h * s;
        const o = (id * 6 + 2) * 4;
        const u0 = FUV[o], v0 = FUV[o + 1], u1 = FUV[o + 2], v1 = FUV[o + 3];
        const vTop = v0 + (v1 - v0) * Math.min(1, d.h);
        const cv = cover(x, y, z) * (0.94 + h3 * 0.1);
        let tr = 1, tg = 1, tb = 1;
        if (d.tint) { tr = W.tint[k * 3]; tg = W.tint[k * 3 + 1]; tb = W.tint[k * 3 + 2]; }
        const cx0 = x + 0.5 + ox, cz0 = z + 0.5 + oz;
        // auf der weichen Fläche stehen, nicht auf der (unsichtbaren) Blockkante
        const by = sK[k] === 1 && y === sY[k] ? W.heightAt(cx0, cz0) - 0.04 : y;
        const rot = grid ? 0 : h1 * Math.PI;
        for (let q = 0; q < 2; q++) {
          const ang = rot + Math.PI / 4 + q * Math.PI / 2;
          const dx = Math.cos(ang) * w, dz = Math.sin(ang) * w;
          const c0 = cv * 0.82, c1 = cv;
          const a = buf.vert(cx0 - dx, by, cz0 - dz, 0, 1, 0, u0, v0, c0 * tr, c0 * tg, c0 * tb, 0);
          const b = buf.vert(cx0 + dx, by, cz0 + dz, 0, 1, 0, u1, v0, c0 * tr, c0 * tg, c0 * tb, 0);
          const c = buf.vert(cx0 + dx, by + h, cz0 + dz, 0, 1, 0, u1, vTop, c1 * tr, c1 * tg, c1 * tb, 255);
          const e = buf.vert(cx0 - dx, by + h, cz0 - dz, 0, 1, 0, u0, vTop, c1 * tr, c1 * tg, c1 * tb, 255);
          buf.quad(a, b, c, e, false);
        }
      } else if (shape === 'flat') {
        const buf = L.plant;
        const below = get(x, y - 1, z);
        const onSkin = sK[k] === 1 && y === sY[k];
        const o = (id * 6 + 2) * 4;
        const uv = [[FUV[o], FUV[o + 1]], [FUV[o + 2], FUV[o + 1]], [FUV[o + 2], FUV[o + 3]], [FUV[o], FUV[o + 3]]];
        const r = Math.floor(hash(x, y, z, seed) * 4);
        const cv = cover(x, y, z);
        const P = [[x, z + 1], [x + 1, z + 1], [x + 1, z], [x, z]];
        const vs = P.map((p, q) => {
          const yy = below === B.WATER ? y - 0.115 : onSkin ? CH(p[0], p[1]) + 0.04 : y + 0.03;
          return buf.vert(p[0], yy, p[1], 0, 1, 0, uv[(q + r) % 4][0], uv[(q + r) % 4][1], cv, cv, cv, 0);
        });
        buf.quad(vs[0], vs[1], vs[2], vs[3], false);
      } else if (shape === 'boxes') {
        const buf = d.layer === 'flame' ? L.flame : L.opaque;
        const bright = buf === L.flame ? 1 : cover(x, y + 1, z);
        const faceUV = f => { const o = (id * 6 + f) * 4; return [FUV[o], FUV[o + 1], FUV[o + 2], FUV[o + 3]]; };
        const faceCol = f => { const o = (id * 6 + f) * 3; return [FCOL[o], FCOL[o + 1], FCOL[o + 2]]; };
        for (const bx of d.boxes) box(buf, x, y, z, bx, faceUV, bright, true, faceCol);
      } else if (shape === 'fence') {
        const buf = L.opaque;
        const bright = cover(x, y + 1, z);
        const faceUV = f => { const o = (id * 6 + f) * 4; return [FUV[o], FUV[o + 1], FUV[o + 2], FUV[o + 3]]; };
        const faceCol = f => { const o = (id * 6 + f) * 3; return [FCOL[o], FCOL[o + 1], FCOL[o + 2]]; };
        box(buf, x, y, z, [0.36, 0, 0.36, 0.64, 1.08, 0.64], faceUV, bright, true, faceCol);
        const con = (nx, nz) => { const n = get(nx, y, nz); return DEFS[n].shape === 'fence' || (OPAQUE[n] && !TREE[n]); };
        for (const [hy0, hy1] of [[0.38, 0.52], [0.72, 0.86]]) {
          if (con(x + 1, z)) box(buf, x, y, z, [0.64, hy0, 0.44, 1, hy1, 0.56], faceUV, bright, false, faceCol);
          if (con(x - 1, z)) box(buf, x, y, z, [0, hy0, 0.44, 0.36, hy1, 0.56], faceUV, bright, false, faceCol);
          if (con(x, z + 1)) box(buf, x, y, z, [0.44, hy0, 0.64, 0.56, hy1, 1], faceUV, bright, false, faceCol);
          if (con(x, z - 1)) box(buf, x, y, z, [0.44, hy0, 0, 0.56, hy1, 0.36], faceUV, bright, false, faceCol);
        }
      } else if (shape === 'torch') {
        box(L.opaque, x, y, z, [0.44, 0, 0.44, 0.56, 0.62, 0.56], () => EXTRA.torch, cover(x, y + 1, z), true);
        box(L.flame, x, y, z, [0.4, 0.6, 0.4, 0.6, 0.84, 0.6], () => EXTRA.flame, 1);
      } else if (shape === 'water') {
        const buf = L.water;
        const above = get(x, y + 1, z);
        const top = above !== B.WATER;
        const hTop = top ? 0.875 : 1;
        const depth = Math.min(1, Math.max(0, (y + hTop - sY[k]) / 4.5));
        const r = WC.shallow[0] + (WC.deep[0] - WC.shallow[0]) * depth, g = WC.shallow[1] + (WC.deep[1] - WC.shallow[1]) * depth, b = WC.shallow[2] + (WC.deep[2] - WC.shallow[2]) * depth;
        if (top && !OPAQUE[above]) {
          // Farbe je Ecke aus der Tiefe über dem weichen Grund: sanfter Verlauf statt Kästchen
          const vs = [[x, z + 1], [x + 1, z + 1], [x + 1, z], [x, z]].map(p => {
            const d = Math.min(1, Math.max(0, (y + hTop - CH(p[0], p[1])) / 4.5)), e = d * (2 - d);
            return buf.vert(p[0], y + hTop, p[1], 0, 1, 0, p[0] * 0.09, p[1] * 0.09, WC.shallow[0] + (WC.deep[0] - WC.shallow[0]) * e, WC.shallow[1] + (WC.deep[1] - WC.shallow[1]) * e, WC.shallow[2] + (WC.deep[2] - WC.shallow[2]) * e, 0);
          });
          buf.quad(vs[0], vs[1], vs[2], vs[3], false);
        }
        // Seiten nur dort, wo das Wasser wirklich hinunterfällt (Wasserfall), nicht am Ufer
        for (const f of [0, 1, 4, 5]) {
          const F = FACES[f], nx = x + F.n[0], nz = z + F.n[2], n = get(nx, y, nz);
          if (n === B.WATER || OPAQUE[n] || SOLID[n]) continue;
          const nk = colK(nx, nz);
          if (nk < 0 || (sK[nk] && sY[nk] > y + 0.2) || wTop[nk] >= y + hTop - 0.01) continue;
          const vs = [];
          for (let q = 0; q < 4; q++) {
            const [a, bb] = CORN[q];
            const px = x + 0.5 + 0.5 * (F.n[0] + a * F.R[0]), pz = z + 0.5 + 0.5 * (F.n[2] + a * F.R[2]);
            const py = y + (bb > 0 ? hTop : 0);
            vs.push(buf.vert(px, py, pz, F.n[0], 0, F.n[2], (px + pz) * 0.09, py * 0.09, r * 1.08, g * 1.08, b * 1.05, 255));
          }
          buf.quad(vs[0], vs[1], vs[2], vs[3], false);
        }
      }
    }
    return { opaque: L.opaque.out(), plant: L.plant.out(), water: L.water.out(), flame: L.flame.out() };
  }

  // Dachziegel als Schräge: Richtung, in die das Dach abfällt, aus den Nachbarn ablesen.
  // Gibt false zurück, wenn der Block flach bleibt (dann normal als Würfel zeichnen).
  const SIDES = [[0, 1, 0], [1, -1, 0], [4, 0, 1], [5, 0, -1]];   // [Seite, dx, dz]
  function roofBlock(L, x, y, z, id, get, cover, culls) {
    const { ROOF, OPAQUE } = OW.BL;
    const down = [];
    for (const [f, dx, dz] of SIDES) {
      const n = get(x + dx, y, z + dz);
      if (ROOF[n] || OPAQUE[n]) continue;
      if (ROOF[get(x + dx, y - 1, z + dz)] || ROOF[get(x - dx, y + 1, z - dz)]) down.push([dx, dz]);
    }
    if (!down.length) return false;
    const buf = L.opaque;
    // Höhe der vier oberen Ecken (00, 10, 11, 01): tief, wenn die Ecke an einer abfallenden Seite liegt
    const CP = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const low = CP.map(([cx, cz]) => down.some(([dx, dz]) => (dx > 0 && cx === 1) || (dx < 0 && cx === 0) || (dz > 0 && cz === 1) || (dz < 0 && cz === 0)));
    const ch = low.map(l => l ? 0 : 1);
    const opposite = down.some(([dx, dz]) => down.some(([ex, ez]) => ex === -dx && ez === -dz));
    const center = opposite ? 0.55 : (ch[0] + ch[1] + ch[2] + ch[3]) / 4;
    const o = (id * 6 + 2) * 3, oS = (id * 6 + 0) * 3;
    const col = [FCOL[o], FCOL[o + 1], FCOL[o + 2]], side = [FCOL[oS], FCOL[oS + 1], FCOL[oS + 2]];
    const cv = cover(x, y + 1, z);
    const under = get(x, y - 1, z);
    if (OPAQUE[under] && !ROOF[under]) side[0] = WALLCOL[under * 3], side[1] = WALLCOL[under * 3 + 1], side[2] = WALLCOL[under * 3 + 2];
    // Firstziegel (fällt nach zwei Gegenseiten ab): echter First statt kleiner Pyramide
    const has = (dx, dz) => down.some(d => d[0] === dx && d[1] === dz);
    const rX = has(0, 1) && has(0, -1) && !has(1, 0) && !has(-1, 0), rZ = has(1, 0) && has(-1, 0) && !has(0, 1) && !has(0, -1);
    if (rX || rZ) {
      const face = (pts, n, c) => {
        const vs = pts.map(p => buf.vert(p[0], p[1], p[2], n[0], n[1], n[2], WUV[0], WUV[1], c[0], c[1], c[2]));
        for (let i = 1; i < pts.length - 1; i++) {
          const a = pts[0], b = pts[i], d = pts[i + 1];
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
          const dot = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
          if (dot >= 0) buf.tri(vs[0], vs[i], vs[i + 1]); else buf.tri(vs[0], vs[i + 1], vs[i]);
        }
      };
      const S = 0.7071, H = 0.5, br = cv * (0.9 + 0.1 * S), c = [col[0] * br, col[1] * br, col[2] * br];
      // in lokalen Koordinaten (a = entlang des Firsts, b = quer), dann in Welt umsetzen
      const P = rX ? (a, h, b) => [x + a, y + h, z + b] : (a, h, b) => [x + b, y + h, z + a];
      const N = rX ? (na, nh, nb) => [na, nh, nb] : (na, nh, nb) => [nb, nh, na];
      face([P(0, 0, 0), P(1, 0, 0), P(1, H, 0.5), P(0, H, 0.5)], N(0, S, -S), c);
      face([P(0, 0, 1), P(1, 0, 1), P(1, H, 0.5), P(0, H, 0.5)], N(0, S, S), c);
      for (const e of [0, 1]) {
        const nn = N(e ? 1 : -1, 0, 0), nb = get(x + nn[0], y, z + nn[2]);
        if (culls(id, nb)) continue;
        const sb = cover(x + nn[0], y, z + nn[2]) * 0.92;
        face([P(e, 0, 0), P(e, 0, 1), P(e, H, 0.5)], nn, [side[0] * sb, side[1] * sb, side[2] * sb]);
      }
      if (!OPAQUE[under]) face([P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)], [0, -1, 0], [side[0] * 0.62, side[1] * 0.62, side[2] * 0.62]);
      return true;
    }
    // Dachfläche als Fächer um die Mitte (flache Dreiecke, jede Seite mit eigener Neigung)
    const cxp = x + 0.5, czp = z + 0.5, cyp = y + center;
    for (let q = 0; q < 4; q++) {
      const A = CP[q], Bq = CP[(q + 1) % 4];
      const ax = x + A[0], az = z + A[1], ay = y + ch[q], bx = x + Bq[0], bz = z + Bq[1], by = y + ch[(q + 1) % 4];
      // Normale: (B − A) × (C − A), nach oben gedreht
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cxp - ax, vy = cyp - ay, vz = czp - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const br = cv * (0.9 + 0.1 * ny);
      const a = buf.vert(ax, ay, az, nx, ny, nz, WUV[0], WUV[1], col[0] * br, col[1] * br, col[2] * br);
      const b = buf.vert(bx, by, bz, nx, ny, nz, WUV[0], WUV[1], col[0] * br, col[1] * br, col[2] * br);
      const c = buf.vert(cxp, cyp, czp, nx, ny, nz, WUV[0], WUV[1], col[0] * br, col[1] * br, col[2] * br);
      // Ecken 00→10→11→01 laufen von oben gesehen im Uhrzeigersinn: Reihenfolge so, dass die Fläche nach oben zeigt
      buf.tri(a, c, b);
    }
    // Seiten: Trapez/Dreieck bis zur Höhe der Ecken dieser Seite. Steht darunter eine Wand (Giebel),
    // bekommt das Dreieck deren Farbe (oben gesetzt): so wird der Giebel eine glatte Fläche statt einer Treppe.
    const sideDef = [[0, [2, 1]], [1, [0, 3]], [4, [3, 2]], [5, [1, 0]]];   // Seite → Ecken, so dass die Fläche nach außen zeigt
    for (const [f, [ia, ib]] of sideDef) {
      const F = FACES[f];
      const n = get(x + F.n[0], y, z + F.n[2]);
      if (culls(id, n)) continue;
      const ha = ch[ia], hb = ch[ib];
      if (!ha && !hb) continue;
      const A = CP[ia], Bq = CP[ib];
      const br = cover(x + F.n[0], y, z + F.n[2]) * 0.92;
      const v0 = buf.vert(x + A[0], y, z + A[1], F.n[0], 0, F.n[2], WUV[0], WUV[1], side[0] * br, side[1] * br, side[2] * br);
      const v1 = buf.vert(x + Bq[0], y, z + Bq[1], F.n[0], 0, F.n[2], WUV[0], WUV[1], side[0] * br, side[1] * br, side[2] * br);
      const v2 = buf.vert(x + Bq[0], y + hb, z + Bq[1], F.n[0], 0, F.n[2], WUV[0], WUV[1], side[0] * br, side[1] * br, side[2] * br);
      const v3 = buf.vert(x + A[0], y + ha, z + A[1], F.n[0], 0, F.n[2], WUV[0], WUV[1], side[0] * br, side[1] * br, side[2] * br);
      buf.quad(v0, v1, v2, v3, false);
    }
    // Unterseite
    if (!OPAQUE[under]) {
      const br = 0.62;
      const P = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]];
      const vs = P.map(p => buf.vert(p[0], y, p[1], 0, -1, 0, WUV[0], WUV[1], side[0] * br, side[1] * br, side[2] * br));
      buf.quad(vs[0], vs[1], vs[2], vs[3], false);
    }
    return true;
  }

  // einzelne Quader für bewegliche Dinge (Türen, Truhen, Holzstapel) mit Atlas-Texturen
  function boxGeometry(tex, w, h, d, tiles, origin = [0.5, 0, 0.5]) {
    const buf = new Buf();
    const uvOf = f => tex.uv(typeof tiles === 'string' ? tiles : f === 2 ? tiles.top : f === 3 ? (tiles.bottom || tiles.top) : (f === 4 && tiles.front) ? tiles.front : tiles.side);
    const bx = [0, 0, 0, 1, 1, 1];
    box(buf, 0, 0, 0, bx, uvOf, 1, false);
    const o = buf.out();
    for (let i = 0; i < o.pos.length; i += 3) {
      o.pos[i] = (o.pos[i] - origin[0]) * w; o.pos[i + 1] = (o.pos[i + 1] - origin[1]) * h; o.pos[i + 2] = (o.pos[i + 2] - origin[2]) * d;
    }
    return toGeometry(o);
  }

  function toGeometry(o, extraName) {
    const T = THREE;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(o.pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(o.nrm, 3, true));
    g.setAttribute('uv', new T.BufferAttribute(o.uv, 2));
    g.setAttribute('color', new T.BufferAttribute(o.col, 3, true));
    if (o.x && extraName) g.setAttribute(extraName, new T.BufferAttribute(o.x, 1, true));
    g.setIndex(new T.BufferAttribute(o.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  OW.Mesher = { init, buildChunk, toGeometry, boxGeometry };
})(window.OW = window.OW || {});
