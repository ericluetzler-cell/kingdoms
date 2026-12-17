/* Kingdoms Open World – Figuren und Tiere.
   Jede Figur ist ein einziges Netz aus Quadern mit „Knochen“ (Skinning): ein Draw-Call pro Figur.
   Animationen werden live berechnet: Laufen, Sprinten, Springen, Stehen, Reden, Hämmern, Ernten, Angeln, Winken, Sitzen. */
(function (OW) {
  'use strict';
  const C = h => new THREE.Color(h);
  let MAT = null, BLOB = null;
  const mat = () => MAT || (MAT = new THREE.MeshLambertMaterial({ vertexColors: true }));
  function blobGeo() {
    if (BLOB) return BLOB;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    BLOB = { geo, mat: new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) };
    return BLOB;
  }

  // sammelt Quader samt Farbe und Knochen und baut daraus ein SkinnedMesh
  class Kit {
    constructor() { this.p = []; this.n = []; this.c = []; this.si = []; this.sw = []; this.i = []; this.v = 0; }
    // Quader mit abgeschrägten Kanten: wirkt wie eine runde Spielfigur, nicht wie ein Block
    box(x0, y0, z0, x1, y1, z1, color, bone, shade = true) {
      const col = typeof color === 'string' ? C(color) : color;
      const lo = [x0, y0, z0], hi = [x1, y1, z1];
      const b = Math.min(0.045, 0.2 * Math.min(x1 - x0, y1 - y0, z1 - z0));
      const self = this;
      const vert = (p, n) => {
        const s = shade ? (n[1] > 0.5 ? 1.06 : n[1] < -0.5 ? 0.72 : 0.95) : 1;
        self.p.push(p[0], p[1], p[2]); self.n.push(n[0], n[1], n[2]); self.c.push(col.r * s, col.g * s, col.b * s);
        self.si.push(bone, 0, 0, 0); self.sw.push(1, 0, 0, 0);
        return self.v++;
      };
      const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
      // Dreieck mit gewünschter Außenrichtung (Reihenfolge wird passend gedreht)
      const tri = (a, bb, c, n) => {
        const u = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
        const ia = vert(a, n), ib = vert(ok ? bb : c, n), ic = vert(ok ? c : bb, n);
        self.i.push(ia, ib, ic);
      };
      const quad = (a, bb, c, d, n) => { tri(a, bb, c, n); tri(a, c, d, n); };
      const pl = (ax, s) => s > 0 ? hi[ax] : lo[ax];
      const ins = (ax, s) => s > 0 ? hi[ax] - b : lo[ax] + b;
      const P = (ax, val, o) => { const p = [0, 0, 0]; p[ax] = val; for (const [k, v] of o) p[k] = v; return p; };
      // Flächen
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const [a1, a2] = [0, 1, 2].filter(k => k !== ax);
        const n = [0, 0, 0]; n[ax] = s;
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => P(ax, pl(ax, s), [[a1, ins(a1, u)], [a2, ins(a2, w)]]));
        quad(c[0], c[1], c[2], c[3], n);
      }
      // Kanten
      for (let a1 = 0; a1 < 3; a1++) for (let a2 = a1 + 1; a2 < 3; a2++) {
        const a3 = 3 - a1 - a2;
        for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
          const n = [0, 0, 0]; n[a1] = s1; n[a2] = s2;
          const nn = norm(n);
          const q = [lo[a3] + b, hi[a3] - b].map(t3 => [
            P(a1, pl(a1, s1), [[a2, ins(a2, s2)], [a3, t3]]),
            P(a2, pl(a2, s2), [[a1, ins(a1, s1)], [a3, t3]]),
          ]);
          quad(q[0][0], q[1][0], q[1][1], q[0][1], nn);
        }
      }
      // Ecken
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const S = [sx, sy, sz];
        const pts = [0, 1, 2].map(ax => { const p = [0, 0, 0]; for (let k = 0; k < 3; k++) p[k] = k === ax ? pl(k, S[k]) : ins(k, S[k]); return p; });
        tri(pts[0], pts[1], pts[2], norm(S));
      }
    }
    // gedrehter Quader: Länge entlang einer beliebigen Richtung (Speer, Äste, Flügelknochen)
    obox(cx, cy, cz, dir, len, w, h, color, bone, from = 0) {
      const v0 = this.v;
      this.box(-w / 2, -h / 2, from, w / 2, h / 2, from + len, color, bone);
      const d = new THREE.Vector3(...dir).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
      const p = new THREE.Vector3();
      for (let i = v0; i < this.v; i++) {
        p.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]).applyQuaternion(q);
        this.p[i * 3] = p.x + cx; this.p[i * 3 + 1] = p.y + cy; this.p[i * 3 + 2] = p.z + cz;
        p.set(this.n[i * 3], this.n[i * 3 + 1], this.n[i * 3 + 2]).applyQuaternion(q);
        this.n[i * 3] = p.x; this.n[i * 3 + 1] = p.y; this.n[i * 3 + 2] = p.z;
      }
    }
    // Quader um einen Mittelpunkt
    cbox(cx, cy, cz, w, h, d, color, bone, shade) { this.box(cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2, color, bone, shade); }
    build(boneDefs) {
      const T = THREE;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4));
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.sw, 4));
      g.setIndex(this.i);
      g.computeBoundingSphere();
      g.boundingSphere.radius += 0.6;
      const bones = boneDefs.map(() => new T.Bone());
      boneDefs.forEach(([parent, x, y, z], i) => { bones[i].position.set(x, y, z); if (parent >= 0) bones[parent].add(bones[i]); });
      const mesh = new T.SkinnedMesh(g, mat());
      mesh.add(bones[0]);
      mesh.bind(new T.Skeleton(bones));
      mesh.castShadow = true; mesh.receiveShadow = true;
      return { mesh, bones };
    }
  }

  const SKIN = ['#f1c9a5', '#e0ac85', '#c68a62', '#8d5a3b', '#f5d6b8'];
  const HAIR = ['#3a2616', '#6b4423', '#a8742a', '#d9b25a', '#2a2a2a', '#8a8a8a', '#b04a2a', '#e8e2d0'];
  const CLOTH = ['#5a7a9a', '#8a5a3a', '#6a8a4a', '#9a4a3a', '#7a6a9a', '#b89a5a', '#4a6a6a', '#a07848', '#6e5a8a', '#c0a878'];

  // Bind-Pose-Maße (in Blöcken). Vorwärts = +z, rechte Hand bei −x.
  function human(o) {
    const k = new Kit();
    const s = o.child ? 0.66 : 1;
    const legH = 0.7 * s, bodyH = 0.62 * s, headS = (o.child ? 0.46 : 0.5), armL = 0.62 * s;
    const hip = legH, neck = hip + bodyH, sh = neck - 0.07 * s;
    const bw = 0.56 * s, bd = 0.32 * s;
    // Knochen: 0 Wurzel, 1 Körper, 2 Kopf, 3 linker Arm, 4 rechter Arm, 5 linkes Bein, 6 rechtes Bein, 7 Umhang
    const bones = [[-1, 0, 0, 0], [0, 0, hip, 0], [1, 0, neck - hip, 0], [1, bw / 2 + 0.1 * s, sh - hip, 0], [1, -(bw / 2 + 0.1 * s), sh - hip, 0], [0, 0.13 * s, hip, 0], [0, -0.13 * s, hip, 0], [1, 0, neck - hip - 0.02, -bd / 2 - 0.02]];
    if (!o.ownGear) {
      if (o.armor === 'chain') { o.sleeve = '#8e939b'; o.shirt = o.tabard ? '#8e939b' : (o.shirt || '#8e939b'); o.gloves = o.gloves || '#5a4a3a'; }
      if (o.armor === 'plate') { o.sleeve = '#b9bec6'; o.shirt = '#b9bec6'; o.pants = '#9aa0a8'; o.boots = '#7d838c'; o.gloves = '#9aa0a8'; }
      if (o.armor === 'leather') { o.sleeve = o.sleeve || '#7a5434'; o.shirt = o.tabard ? o.shirt : '#8a6040'; }
    }
    const skin = o.skin, shirt = o.shirt, pants = o.pants, boots = o.boots || '#4a3020';
    // Beine
    for (const [sx, b] of [[0.13, 5], [-0.13, 6]]) {
      k.box(sx * s - 0.12 * s, 0.14 * s, -0.13 * s, sx * s + 0.12 * s, hip, 0.13 * s, pants, b);
      k.box(sx * s - 0.125 * s, 0, -0.14 * s, sx * s + 0.125 * s, 0.16 * s, 0.15 * s, boots, b);
    }
    // Körper
    k.box(-bw / 2, hip, -bd / 2, bw / 2, neck, bd / 2, shirt, 1);
    k.box(-bw / 2 - 0.005, hip + 0.06 * s, -bd / 2 - 0.005, bw / 2 + 0.005, hip + 0.14 * s, bd / 2 + 0.005, o.belt || '#3a2a1a', 1);
    if (o.apron) k.box(-bw / 2 + 0.06, hip - 0.12 * s, bd / 2, bw / 2 - 0.06, neck - 0.12 * s, bd / 2 + 0.03, o.apron, 1);
    if (o.tabard) { k.box(-bw / 2 + 0.07, hip - 0.16 * s, bd / 2, bw / 2 - 0.07, neck - 0.04, bd / 2 + 0.025, o.tabard, 1); k.box(-bw / 2 + 0.07, hip - 0.16 * s, -bd / 2 - 0.025, bw / 2 - 0.07, neck - 0.04, -bd / 2, o.tabard, 1); }
    if (o.robe) k.box(-bw / 2 - 0.02, 0.12, -bd / 2 - 0.02, bw / 2 + 0.02, hip + 0.1, bd / 2 + 0.02, o.robe, 1);
    // Arme
    for (const [sx, b] of [[1, 3], [-1, 4]]) {
      const ax = sx * (bw / 2 + 0.1 * s);
      k.box(ax - 0.1 * s, sh - armL + 0.14 * s, -0.12 * s, ax + 0.1 * s, sh + 0.06 * s, 0.12 * s, o.sleeve || shirt, b);
      k.box(ax - 0.095 * s, sh - armL, -0.115 * s, ax + 0.095 * s, sh - armL + 0.15 * s, 0.115 * s, o.gloves || skin, b);
    }
    // Kopf
    const hs = headS, hy = neck;
    k.box(-hs / 2, hy, -hs / 2, hs / 2, hy + hs, hs / 2, skin, 2);
    const fz = hs / 2 + 0.005;
    // Augen
    for (const ex of [0.11, -0.11]) {
      k.box(ex - 0.055, hy + hs * 0.48, fz - 0.01, ex + 0.055, hy + hs * 0.6, fz + 0.01, '#f4f0e8', 2, false);
      k.box(ex - 0.03 + (ex > 0 ? -0.01 : 0.01), hy + hs * 0.48, fz, ex + 0.03 + (ex > 0 ? -0.01 : 0.01), hy + hs * 0.6, fz + 0.015, o.eyes || '#2a3a5a', 2, false);
      k.box(ex - 0.06, hy + hs * 0.64, fz - 0.01, ex + 0.06, hy + hs * 0.68, fz + 0.015, o.hair, 2, false);
    }
    k.box(-0.04, hy + hs * 0.36, fz - 0.01, 0.04, hy + hs * 0.48, fz + 0.05, o.nose || skin, 2);
    if (o.beard) k.box(-hs / 2 + 0.03, hy - 0.06, fz - 0.06, hs / 2 - 0.03, hy + hs * 0.34, fz + 0.03, o.hair, 2);
    else k.box(-0.07, hy + hs * 0.22, fz - 0.01, 0.07, hy + hs * 0.26, fz + 0.012, '#8a4a3a', 2, false);
    // Haare
    if (o.hairStyle !== 'bald') {
      k.box(-hs / 2 - 0.02, hy + hs * 0.78, -hs / 2 - 0.02, hs / 2 + 0.02, hy + hs + 0.04, hs / 2 + 0.02, o.hair, 2);
      k.box(-hs / 2 - 0.02, hy + hs * (o.hairStyle === 'long' ? 0.0 : 0.35), -hs / 2 - 0.03, hs / 2 + 0.02, hy + hs * 0.8, -hs / 2 + 0.06, o.hair, 2);
      k.box(-hs / 2 - 0.025, hy + hs * 0.5, -hs / 2, -hs / 2 + 0.03, hy + hs * 0.8, hs / 2 - 0.12, o.hair, 2);
      k.box(hs / 2 - 0.03, hy + hs * 0.5, -hs / 2, hs / 2 + 0.025, hy + hs * 0.8, hs / 2 - 0.12, o.hair, 2);
      if (o.hairStyle === 'long') { k.box(-hs / 2 - 0.025, hy - 0.1, -hs / 2, -hs / 2 + 0.03, hy + hs * 0.5, hs / 2 - 0.2, o.hair, 2); k.box(hs / 2 - 0.03, hy - 0.1, -hs / 2, hs / 2 + 0.025, hy + hs * 0.5, hs / 2 - 0.2, o.hair, 2); }
    }
    if (o.ears) for (const sx of [1, -1]) k.obox(sx * (hs / 2 + 0.02), hy + hs * 0.55, 0, [sx, 0.35, -0.2], 0.3, 0.06, 0.14, skin, 2);
    if (o.tusks) for (const sx of [0.12, -0.12]) k.box(sx - 0.03, hy + hs * 0.14, fz - 0.02, sx + 0.03, hy + hs * 0.36, fz + 0.04, '#efe8d4', 2);
    if (o.ribs) for (let i = 0; i < 3; i++) k.box(-bw / 2 + 0.06, hip + 0.18 + i * 0.13, bd / 2, bw / 2 - 0.06, hip + 0.23 + i * 0.13, bd / 2 + 0.015, '#4a4438', 1, false);
    if (o.armor === 'plate') for (const [sx, b] of [[1, 3], [-1, 4]]) { const ax = sx * (bw / 2 + 0.1 * s); k.box(ax - 0.14 * s, sh - 0.06 * s, -0.16 * s, ax + 0.14 * s, sh + 0.12 * s, 0.16 * s, o.pauldron || '#cfd4db', b); }
    if (o.armor === 'chain' || o.armor === 'plate') k.box(-bw / 2 - 0.01, neck - 0.1, -bd / 2 - 0.01, bw / 2 + 0.01, neck + 0.02, bd / 2 + 0.01, o.pauldron || (o.armor === 'plate' ? '#cfd4db' : '#9aa0a8'), 1);
    // Stiefelschäfte und Kniekacheln aus Metall
    if (o.greaves) for (const [sx, b] of [[0.13, 5], [-0.13, 6]]) k.box(sx * s - 0.135 * s, 0.3 * s, 0.09 * s, sx * s + 0.135 * s, 0.42 * s, 0.15 * s, o.greaves, b);
    // Kopfbedeckung
    const top = hy + hs + 0.04;
    if (o.hat === 'crown') {
      k.box(-hs / 2 + 0.02, top - 0.02, -hs / 2 + 0.02, hs / 2 - 0.02, top + 0.1, hs / 2 - 0.02, '#e8b64c', 2);
      for (const [cx, cz] of [[-0.18, 0.18], [0, 0.2], [0.18, 0.18], [-0.18, -0.18], [0.18, -0.18], [0.2, 0], [-0.2, 0]]) k.box(cx - 0.04, top + 0.1, cz - 0.04, cx + 0.04, top + 0.2, cz + 0.04, '#ffd36a', 2);
      k.box(-0.035, top + 0.02, hs / 2 - 0.03, 0.035, top + 0.09, hs / 2 - 0.01, '#d23a3a', 2, false);
    } else if (o.hat === 'helmet') {
      k.box(-hs / 2 - 0.04, hy + hs * 0.55, -hs / 2 - 0.04, hs / 2 + 0.04, top + 0.06, hs / 2 + 0.04, o.helmCol || '#9aa0a8', 2);
      k.box(-0.035, hy + hs * 0.28, fz + 0.02, 0.035, hy + hs * 0.66, fz + 0.06, o.helmCol || '#9aa0a8', 2);
      k.box(-0.05, top + 0.06, -0.12, 0.05, top + 0.14, 0.12, o.accent || '#c33', 2);
    } else if (o.hat === 'greathelm') {
      k.box(-hs / 2 - 0.05, hy - 0.03, -hs / 2 - 0.05, hs / 2 + 0.05, top + 0.04, hs / 2 + 0.05, o.helmCol || '#c3c8cf', 2);
      k.box(-hs / 2 - 0.04, hy + hs * 0.5, fz + 0.04, hs / 2 + 0.04, hy + hs * 0.58, fz + 0.06, '#2a2c30', 2, false);
      k.box(-0.025, hy + hs * 0.12, fz + 0.04, 0.025, hy + hs * 0.5, fz + 0.065, '#9aa0a8', 2);
      k.box(-0.045, top + 0.04, -0.2, 0.045, top + 0.22, 0.14, o.accent || '#c33', 2);
    } else if (o.hat === 'kettle') {
      k.box(-hs / 2 - 0.12, top - 0.14, -hs / 2 - 0.12, hs / 2 + 0.12, top - 0.09, hs / 2 + 0.12, o.helmCol || '#8e939b', 2);
      k.box(-hs / 2 - 0.03, top - 0.12, -hs / 2 - 0.03, hs / 2 + 0.03, top + 0.07, hs / 2 + 0.03, o.helmCol || '#9aa0a8', 2);
    } else if (o.hat === 'horns') {
      k.box(-hs / 2 - 0.04, hy + hs * 0.62, -hs / 2 - 0.04, hs / 2 + 0.04, top + 0.05, hs / 2 + 0.04, o.helmCol || '#7a7c82', 2);
      for (const sx of [1, -1]) k.obox(sx * (hs / 2 + 0.02), top - 0.08, 0, [sx, 0.9, 0.1], 0.34, 0.07, 0.07, '#efe8d4', 2);
    } else if (o.hat === 'hood') {
      k.box(-hs / 2 - 0.05, hy + hs * 0.3, -hs / 2 - 0.05, hs / 2 + 0.05, top + 0.05, hs / 2 - 0.05, o.hood, 2);
      k.box(-hs / 2 - 0.05, top - 0.02, hs / 2 - 0.06, hs / 2 + 0.05, top + 0.05, hs / 2 + 0.04, o.hood, 2);
    } else if (o.hat === 'straw') {
      k.box(-0.42, top - 0.04, -0.42, 0.42, top, 0.42, '#d8b85a', 2);
      k.box(-0.22, top, -0.22, 0.22, top + 0.16, 0.22, '#c8a448', 2);
    } else if (o.hat === 'cap') {
      k.box(-hs / 2 - 0.02, top - 0.06, -hs / 2 - 0.02, hs / 2 + 0.02, top + 0.08, hs / 2 + 0.02, o.capColor || '#8a3a3a', 2);
    } else if (o.hat === 'kerchief') {
      k.box(-hs / 2 - 0.03, hy + hs * 0.7, -hs / 2 - 0.03, hs / 2 + 0.03, top + 0.02, hs / 2 + 0.03, o.capColor || '#d8cfb8', 2);
    }
    // Umhang
    if (o.cape) {
      const cy = neck - 0.02, cz = -bd / 2 - 0.02;
      k.box(-bw / 2 - 0.02, cy - bodyH - 0.45 * s, cz - 0.05, bw / 2 + 0.02, cy + 0.02, cz, o.cape, 7);
      k.box(-bw / 2 - 0.04, cy - 0.03, cz - 0.06, bw / 2 + 0.04, cy + 0.06, cz + bd + 0.06, o.capeTrim || '#e8e2d0', 7);
    }
    // Werkzeug in der rechten Hand
    const hx = -(bw / 2 + 0.1 * s), hy2 = sh - armL + 0.06;
    const tool = o.tool;
    if (tool === 'sword') { k.box(hx - 0.03, hy2 - 0.05, 0.0, hx + 0.03, hy2 + 0.04, 0.75, '#c8ccd2', 4); k.box(hx - 0.1, hy2 - 0.04, 0.02, hx + 0.1, hy2 + 0.03, 0.08, '#e8b64c', 4); }
    else if (tool === 'hammer') { k.box(hx - 0.025, hy2 - 0.03, -0.02, hx + 0.025, hy2 + 0.03, 0.55, '#6b4a2b', 4); k.box(hx - 0.09, hy2 - 0.07, 0.45, hx + 0.09, hy2 + 0.07, 0.62, '#4a4c52', 4); }
    else if (tool === 'spear') { k.box(hx - 0.025, hy2 - 0.9, -0.025, hx + 0.025, hy2 + 1.0, 0.025, '#6b4a2b', 4); k.box(hx - 0.05, hy2 + 1.0, -0.03, hx + 0.05, hy2 + 1.22, 0.03, '#c8ccd2', 4); }
    else if (tool === 'pitchfork' || tool === 'hoe') { k.box(hx - 0.025, hy2 - 0.7, -0.025, hx + 0.025, hy2 + 0.85, 0.025, '#8a6a42', 4); k.box(hx - 0.12, hy2 + 0.85, -0.02, hx + 0.12, hy2 + 0.9, 0.02, '#7a7c82', 4); if (tool === 'pitchfork') for (const dx of [-0.1, 0, 0.1]) k.box(hx + dx - 0.015, hy2 + 0.9, -0.015, hx + dx + 0.015, hy2 + 1.12, 0.015, '#7a7c82', 4); }
    else if (tool === 'staff') { k.box(hx - 0.03, hy2 - 0.8, -0.03, hx + 0.03, hy2 + 0.9, 0.03, '#7a5a3a', 4); k.box(hx - 0.07, hy2 + 0.9, -0.07, hx + 0.07, hy2 + 1.04, 0.07, '#7fd0ff', 4); }
    else if (tool === 'rod') { k.box(hx - 0.02, hy2 - 0.02, 0, hx + 0.02, hy2 + 0.02, 1.4, '#8a6a42', 4); }
    else if (tool === 'pick') { k.box(hx - 0.025, hy2 - 0.03, -0.02, hx + 0.025, hy2 + 0.03, 0.6, '#6b4a2b', 4); k.box(hx - 0.04, hy2 - 0.22, 0.52, hx + 0.04, hy2 + 0.22, 0.6, '#7a7c82', 4); }
    else if (tool === 'basket') { k.box(hx - 0.14, hy2 - 0.2, -0.12, hx + 0.14, hy2 + 0.02, 0.16, '#b08a50', 4); }
    else if (tool === 'book') { k.box(hx - 0.12, hy2 - 0.02, 0.02, hx + 0.12, hy2 + 0.16, 0.08, '#7a2a2a', 4); }
    else if (tool === 'mug') { k.box(hx - 0.07, hy2 - 0.02, 0.0, hx + 0.07, hy2 + 0.16, 0.12, '#9a7a4a', 4); }
    // Schwert auf dem Rücken (Spieler)
    if (o.backSword) { k.box(0.12, hip - 0.15, -bd / 2 - 0.12, 0.18, neck + 0.18, -bd / 2 - 0.08, '#c8ccd2', 1); k.box(0.04, neck - 0.02, -bd / 2 - 0.13, 0.26, neck + 0.04, -bd / 2 - 0.07, '#e8b64c', 1); }
    const built = k.build(bones);
    built.height = neck + hs + 0.05;
    built.hand = -armL + 0.07;      // Griffpunkt im Arm-Knochen (Waffen hängen dort)
    return built;
  }

  // ---------- Waffen (eigene kleine Netze, an der Hand befestigt; Griff im Ursprung, Klinge entlang +z) ----------
  const STEEL = '#cdd2d9', DARKSTEEL = '#8e939b', WOOD = '#7a5634', GRIP = '#4a3020', GOLD = '#e8b64c';
  const WGEO = {};
  function wgeo(kind, color) {
    const key = kind + (color || '');
    if (WGEO[key]) return WGEO[key];
    const k = new Kit(), c = color || '#c33';
    switch (kind) {
      case 'shortsword': k.box(-0.03, -0.03, -0.16, 0.03, 0.03, 0.02, GRIP, 0); k.box(-0.13, -0.035, 0.02, 0.13, 0.035, 0.07, GOLD, 0); k.box(-0.045, -0.015, 0.07, 0.045, 0.015, 0.66, STEEL, 0); k.box(-0.025, -0.012, 0.66, 0.025, 0.012, 0.72, STEEL, 0); k.box(-0.045, -0.045, -0.22, 0.045, 0.045, -0.15, GOLD, 0); break;
      case 'longsword': k.box(-0.03, -0.03, -0.24, 0.03, 0.03, 0.02, GRIP, 0); k.box(-0.18, -0.04, 0.02, 0.18, 0.04, 0.08, GOLD, 0); k.box(-0.05, -0.016, 0.08, 0.05, 0.016, 0.92, STEEL, 0); k.box(-0.028, -0.012, 0.92, 0.028, 0.012, 1.0, STEEL, 0); k.box(-0.05, -0.05, -0.31, 0.05, 0.05, -0.23, GOLD, 0); break;
      case 'greatsword': k.box(-0.035, -0.035, -0.42, 0.035, 0.035, 0.02, GRIP, 0); k.box(-0.26, -0.05, 0.02, 0.26, 0.05, 0.1, DARKSTEEL, 0); k.box(-0.07, -0.02, 0.1, 0.07, 0.02, 1.3, STEEL, 0); k.box(-0.035, -0.015, 1.3, 0.035, 0.015, 1.4, STEEL, 0); k.box(-0.06, -0.06, -0.5, 0.06, 0.06, -0.41, DARKSTEEL, 0); break;
      case 'axe': k.box(-0.03, -0.03, -0.2, 0.03, 0.03, 0.78, WOOD, 0); k.box(-0.025, -0.02, 0.5, 0.025, 0.3, 0.76, STEEL, 0); k.box(-0.02, 0.28, 0.44, 0.02, 0.34, 0.82, STEEL, 0); k.box(-0.03, -0.1, 0.58, 0.03, 0.0, 0.68, DARKSTEEL, 0); break;
      case 'spear': k.box(-0.028, -0.028, -0.9, 0.028, 0.028, 1.3, WOOD, 0); k.box(-0.05, -0.02, 1.3, 0.05, 0.02, 1.55, STEEL, 0); k.box(-0.022, -0.012, 1.55, 0.022, 0.012, 1.62, STEEL, 0); k.box(-0.045, -0.045, 1.22, 0.045, 0.045, 1.3, c, 0); break;
      case 'dagger': k.box(-0.025, -0.025, -0.1, 0.025, 0.025, 0.02, GRIP, 0); k.box(-0.08, -0.03, 0.02, 0.08, 0.03, 0.05, DARKSTEEL, 0); k.box(-0.035, -0.012, 0.05, 0.035, 0.012, 0.36, STEEL, 0); break;
      case 'club': k.box(-0.06, -0.06, -0.15, 0.06, 0.06, 0.5, '#6b4a2b', 0); k.box(-0.13, -0.13, 0.45, 0.13, 0.13, 1.15, '#7a5634', 0); for (const [x, y, z] of [[0.13, 0, 0.7], [-0.13, 0.05, 0.9], [0, 0.13, 1.0], [0.05, -0.13, 0.8]]) k.cbox(x, y, z, 0.06, 0.06, 0.06, '#c8c2b4', 0); break;
      case 'bow': {
        // Bogen steht im Arm-Raum quer (z = oben, wenn der Arm nach vorn zeigt); Sehne zum Schützen hin
        const segs = [[-0.62, -0.38, 0.12], [-0.38, -0.12, 0.05], [-0.12, 0.12, 0.02], [0.12, 0.38, 0.05], [0.38, 0.62, 0.12]];
        for (const [z0, z1, b] of segs) k.box(-0.03, -b - 0.035, z0, 0.03, -b + 0.035, z1, z0 === -0.12 ? GRIP : '#8a5a2e', 0);
        k.box(-0.008, 0.06, -0.6, 0.008, 0.075, 0.6, '#efe8d4', 0, false);
        break;
      }
      case 'xbow': {
        // Armbrust: Schaft entlang des Arms nach vorn (−y im Arm-Raum), Bügel quer
        k.box(-0.05, -0.72, -0.05, 0.05, 0.16, 0.05, WOOD, 0);
        k.box(-0.42, -0.7, -0.03, 0.42, -0.62, 0.03, DARKSTEEL, 0);
        k.box(-0.45, -0.7, -0.035, -0.38, -0.6, 0.035, DARKSTEEL, 0); k.box(0.38, -0.7, -0.035, 0.45, -0.6, 0.035, DARKSTEEL, 0);
        k.box(-0.4, -0.6, -0.008, 0.4, -0.585, 0.008, '#efe8d4', 0, false);
        k.box(-0.02, 0.0, -0.09, 0.02, 0.08, -0.04, DARKSTEEL, 0);
        break;
      }
      case 'shield': case 'ironshield': {
        // Wappenschild, Fläche zeigt im Arm-Raum schräg nach vorn
        const rim = kind === 'ironshield' ? '#9aa0a8' : '#6b4a2b';
        k.box(-0.3, -0.04, -0.34, 0.3, 0.02, 0.3, rim, 0);
        k.box(-0.26, 0.015, -0.3, 0.26, 0.035, 0.26, c, 0);
        k.box(-0.18, -0.04, -0.46, 0.18, 0.02, -0.3, rim, 0);
        k.box(-0.15, 0.015, -0.43, 0.15, 0.035, -0.3, c, 0);
        k.box(-0.05, 0.03, -0.2, 0.05, 0.05, 0.12, '#f1ebdd', 0, false); k.box(-0.15, 0.03, -0.02, 0.15, 0.05, 0.06, '#f1ebdd', 0, false);
        break;
      }
      case 'arrow': k.box(-0.012, -0.012, -0.36, 0.012, 0.012, 0.3, '#c8a06a', 0); k.box(-0.025, -0.025, 0.3, 0.025, 0.025, 0.4, DARKSTEEL, 0); k.box(-0.04, -0.004, -0.36, 0.04, 0.004, -0.24, '#f1ebdd', 0, false); k.box(-0.004, -0.04, -0.36, 0.004, 0.04, -0.24, '#f1ebdd', 0, false); break;
      case 'bolt': k.box(-0.018, -0.018, -0.2, 0.018, 0.018, 0.2, '#6b4a2b', 0); k.box(-0.03, -0.03, 0.2, 0.03, 0.03, 0.29, DARKSTEEL, 0); k.box(-0.035, -0.004, -0.2, 0.035, 0.004, -0.12, '#c33', 0, false); break;
      case 'boulder': k.cbox(0, 0, 0, 0.7, 0.6, 0.7, '#8e8a82', 0); k.cbox(0.1, 0.12, 0.05, 0.5, 0.5, 0.55, '#9a968e', 0); break;
      default: k.box(-0.03, -0.03, 0, 0.03, 0.03, 0.6, STEEL, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(k.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3));
    g.setIndex(k.i);
    g.computeBoundingSphere();
    return (WGEO[key] = g);
  }
  // Griff-Neigung je Waffe (Drehung um x im Arm-Raum): Klinge zeigt schräg vor und entlang des Arms
  const GRIP_TILT = { shortsword: 1.15, longsword: 1.15, greatsword: 1.15, axe: 1.1, dagger: 1.2, club: 1.1, spear: 1.35 };
  function weaponMesh(kind, color) {
    const m = new THREE.Mesh(wgeo(kind, color), mat());
    m.castShadow = true;
    return m;
  }
  // Tiere: Körper, Kopf, vier (oder zwei) Beine, Schwanz
  const ANIMALS = {
    chicken: { body: [0.3, 0.28, 0.42], legH: 0.18, legW: 0.05, head: [0.2, 0.24, 0.18], col: '#f2efe6', leg: '#e8a83a', headCol: '#f2efe6', biped: true, extra: 'chicken', speed: 1.4 },
    sheep: { body: [0.62, 0.56, 0.95], legH: 0.42, legW: 0.15, head: [0.3, 0.32, 0.34], col: '#ecebe4', leg: '#5a4a3e', headCol: '#d9cbb8', extra: 'wool', speed: 1.2 },
    cow: { body: [0.72, 0.66, 1.25], legH: 0.5, legW: 0.18, head: [0.42, 0.42, 0.42], col: '#6a4a32', leg: '#4a3424', headCol: '#6a4a32', extra: 'cow', speed: 1.1 },
    pig: { body: [0.6, 0.5, 0.9], legH: 0.28, legW: 0.16, head: [0.42, 0.38, 0.36], col: '#e8a0a0', leg: '#d88a8a', headCol: '#e8a0a0', extra: 'pig', speed: 1.3 },
    deer: { body: [0.46, 0.5, 0.98], legH: 0.75, legW: 0.11, head: [0.26, 0.3, 0.36], col: '#a8743e', leg: '#8a5a2e', headCol: '#a8743e', extra: 'deer', speed: 3.6, neck: 0.4 },
    rabbit: { body: [0.24, 0.24, 0.36], legH: 0.1, legW: 0.07, head: [0.2, 0.2, 0.2], col: '#9a8a7a', leg: '#8a7a6a', headCol: '#9a8a7a', extra: 'rabbit', speed: 2.6, hop: true },
    dog: { body: [0.32, 0.36, 0.72], legH: 0.34, legW: 0.1, head: [0.28, 0.28, 0.3], col: '#a8743e', leg: '#8a5a2e', headCol: '#a8743e', extra: 'dog', speed: 3.2 },
    wolf: { body: [0.4, 0.45, 0.9], legH: 0.45, legW: 0.12, head: [0.32, 0.32, 0.36], col: '#7a7c82', leg: '#5a5c62', headCol: '#7a7c82', extra: 'dog', speed: 3 },
  };
  function animal(kind) {
    const A = ANIMALS[kind], k = new Kit();
    const [bw, bh, bd] = A.body, lh = A.legH, lw = A.legW;
    const by = lh + bh / 2;
    const nk = A.neck || 0;
    const headY = by + bh * 0.25 + nk, headZ = bd / 2 + A.head[2] * 0.35;
    // Knochen: 0 Wurzel, 1 Körper, 2 Kopf, 3–6 Beine (VL, VR, HL, HR), 7 Schwanz
    const bones = [[-1, 0, 0, 0], [0, 0, by, 0], [1, 0, headY - by, headZ - 0.05], [0, bw / 2 - lw / 2, lh, bd / 2 - lw], [0, -bw / 2 + lw / 2, lh, bd / 2 - lw], [0, bw / 2 - lw / 2, lh, -bd / 2 + lw], [0, -bw / 2 + lw / 2, lh, -bd / 2 + lw], [1, 0, bh * 0.2, -bd / 2]];
    k.cbox(0, by, 0, bw, bh, bd, A.col, 1);
    if (A.extra === 'cow') { k.cbox(0.12, by + 0.1, 0.2, bw * 0.4 + 0.02, bh * 0.5, bd * 0.3, '#f0ece4', 1); k.cbox(-0.1, by - 0.05, -0.3, bw * 0.5 + 0.02, bh * 0.45, bd * 0.25, '#f0ece4', 1); }
    if (nk) k.cbox(0, by + bh * 0.25 + nk / 2, bd / 2 - 0.08, 0.16, nk + 0.1, 0.18, A.col, 2);
    const [hw, hh, hd] = A.head;
    k.cbox(0, headY, headZ, hw, hh, hd, A.headCol, 2);
    const fz = headZ + hd / 2;
    for (const ex of [hw * 0.3, -hw * 0.3]) k.box(ex - 0.03, headY + hh * 0.05, fz - 0.01, ex + 0.03, headY + hh * 0.22, fz + 0.01, '#1a1a1a', 2, false);
    if (A.extra === 'chicken') { k.cbox(0, headY - 0.02, fz + 0.04, 0.08, 0.06, 0.1, '#e8a83a', 2); k.cbox(0, headY + hh / 2 + 0.04, headZ + 0.02, 0.04, 0.08, 0.12, '#d23a3a', 2); k.cbox(0, headY - 0.1, fz, 0.05, 0.07, 0.04, '#d23a3a', 2); }
    if (A.extra === 'pig') k.cbox(0, headY - 0.04, fz + 0.03, 0.18, 0.12, 0.06, '#d88080', 2);
    if (A.extra === 'cow') { k.cbox(0, headY - 0.1, fz + 0.03, 0.3, 0.16, 0.06, '#e8c8b0', 2); for (const s of [1, -1]) k.cbox(s * (hw / 2 + 0.06), headY + hh / 2 - 0.02, headZ, 0.12, 0.06, 0.06, '#e8e2d0', 2); }
    if (A.extra === 'deer') for (const s of [1, -1]) { k.cbox(s * 0.1, headY + hh / 2 + 0.15, headZ - 0.05, 0.04, 0.3, 0.04, '#e0d0b0', 2); k.cbox(s * 0.16, headY + hh / 2 + 0.25, headZ, 0.14, 0.04, 0.04, '#e0d0b0', 2); }
    if (A.extra === 'rabbit') for (const s of [1, -1]) k.cbox(s * 0.05, headY + hh / 2 + 0.1, headZ - 0.04, 0.05, 0.22, 0.04, A.headCol, 2);
    if (A.extra === 'dog') { k.cbox(0, headY - 0.05, fz + 0.06, 0.14, 0.12, 0.12, A.headCol, 2); k.cbox(0, headY - 0.03, fz + 0.12, 0.06, 0.05, 0.02, '#1a1a1a', 2); for (const s of [1, -1]) k.cbox(s * 0.1, headY + hh / 2 + 0.05, headZ - 0.06, 0.08, 0.12, 0.05, A.leg, 2); }
    if (A.extra === 'wool') k.cbox(0, headY + hh / 2, headZ - 0.02, hw + 0.04, 0.1, hd * 0.7, A.col, 2);
    const legs = A.biped ? [[bw * 0.2, 3], [-bw * 0.2, 4]] : null;
    if (legs) for (const [lx, b] of legs) k.box(lx - lw / 2, 0, -lw / 2, lx + lw / 2, lh, lw / 2, A.leg, b);
    else [[bw / 2 - lw / 2, bd / 2 - lw, 3], [-bw / 2 + lw / 2, bd / 2 - lw, 4], [bw / 2 - lw / 2, -bd / 2 + lw, 5], [-bw / 2 + lw / 2, -bd / 2 + lw, 6]].forEach(([lx, lz, b]) => k.box(lx - lw / 2, 0, lz - lw / 2, lx + lw / 2, lh + 0.04, lz + lw / 2, A.leg, b));
    if (A.biped) bones[3] = [0, bw * 0.2, lh, 0], bones[4] = [0, -bw * 0.2, lh, 0];
    if (kind === 'sheep' || kind === 'cow' || kind === 'pig' || kind === 'dog' || kind === 'wolf' || kind === 'deer') k.cbox(0, by + bh * 0.2 - 0.12, -bd / 2 - 0.04, 0.08, kind === 'dog' || kind === 'wolf' ? 0.08 : 0.25, kind === 'dog' || kind === 'wolf' ? 0.35 : 0.06, A.col, 7);
    const built = k.build(bones);
    built.height = headY + hh;
    built.spec = A;
    return built;
  }

  const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

  // Figur mit Animationszustand
  class Figure {
    constructor(built, kind) {
      this.kind = kind;
      this.root = new THREE.Group();
      this.root.add(built.mesh);
      this.mesh = built.mesh; this.bones = built.bones; this.height = built.height; this.spec = built.spec;
      const b = blobGeo();
      this.blob = new THREE.Mesh(b.geo, b.mat);
      this.blob.scale.setScalar(kind === 'human' ? 0.9 : Math.max(0.5, (built.spec ? built.spec.body[2] : 1) * 1.1));
      this.blob.renderOrder = 1;
      this.root.add(this.blob);
      this.phase = Math.random() * 10; this.t = Math.random() * 10;
      this.yaw = 0; this.rot = this.bones.map(() => new THREE.Euler());
      this.bob = 0; this.action = 'idle'; this.actionT = 0;
      this.look = 0;
    }
    setAction(a, dur = 0) { if (this.action !== a) { this.action = a; this.actionT = 0; } this.actionDur = dur; }
    // Kampfaktion neu starten (auch wenn dieselbe noch läuft)
    play(a, dur) { this.action = a; this.actionT = 0; this.actionDur = dur; }
    // Waffe in die rechte Hand, Schild oder Bogen in die linke
    equip(right, left, color) {
      for (const m of this.gear || []) { m.parent && m.parent.remove(m); }
      this.gear = [];
      this.weapon = right || null; this.offhand = left || null;
      if (this.kind !== 'human') return;
      const hand = this.handY != null ? this.handY : -0.55;
      if (right && right !== 'bow') {
        const m = weaponMesh(right, color);
        m.position.set(0, hand, 0.0);
        if (right !== 'xbow') m.rotation.x = GRIP_TILT[right] || 1.15;
        this.bones[4].add(m); this.gear.push(m);
      }
      if (left) {
        const m = weaponMesh(left, color);
        if (left === 'bow') { m.position.set(0, hand, 0); }
        else { m.position.set(0.05, hand + 0.22, 0.13); m.rotation.set(2.214, Math.PI, 0); }
        this.bones[3].add(m); this.gear.push(m);
      }
    }

    // motion: { speed, grounded, vy, sprint, yaw, groundOffset }
    update(dt, m) {
      this.t += dt; this.actionT += dt;
      if (this.actionDur && this.actionT > this.actionDur) { this.action = 'idle'; this.actionDur = 0; }
      const fight = CMB[this.action];
      const k = 1 - Math.exp(-dt * (fight ? 26 : 14));
      this.yaw = lerpA(this.yaw, m.yaw, 1 - Math.exp(-dt * (m.turnFast ? 24 : 12)));
      this.root.rotation.y = this.yaw;
      const B = this.bones;
      const tgt = B.map(() => [0, 0, 0]);
      let lift = 0, lean = 0;
      const sp = m.speed || 0;
      if (this.kind === 'human') {
        this.phase += sp * dt * 2.7;
        const amp = Math.min(1, sp / 4.2) * (m.sprint ? 0.95 : 0.72);
        const s = Math.sin(this.phase);
        if (!m.grounded) {
          const up = m.vy > 0;
          tgt[5] = [up ? -0.7 : -0.3, 0, 0]; tgt[6] = [up ? 0.35 : -0.1, 0, 0];
          tgt[3] = [-0.5, 0, 0.5]; tgt[4] = [-0.5, 0, -0.5];
          lean = 0.08;
        } else if (sp > 0.3) {
          tgt[5] = [s * amp, 0, 0]; tgt[6] = [-s * amp, 0, 0];
          tgt[3] = [-s * amp * 0.85, 0, 0.06]; tgt[4] = [s * amp * 0.85, 0, -0.06];
          lift = Math.abs(Math.cos(this.phase)) * 0.07 * amp;
          lean = m.sprint ? 0.2 : 0.06 * amp;
          tgt[2] = [-lean * 0.6, 0, 0];
        } else {
          const br = Math.sin(this.t * 1.6) * 0.03;
          tgt[3] = [br, 0, 0.06]; tgt[4] = [-br, 0, -0.06];
          tgt[2] = [Math.sin(this.t * 0.5) * 0.04, Math.sin(this.t * 0.3) * 0.25 * (m.lookAround ? 1 : 0.4) + (this.look || 0), 0];
          lift = Math.sin(this.t * 1.6) * 0.008;
        }
        // Tätigkeiten überlagern die Grundhaltung
        const a = this.action, at = this.actionT;
        if (a === 'hammer') { const c = (at * 1.6) % 1; tgt[4] = [c < 0.6 ? -2.4 + c * 1.2 : -1.68 + (c - 0.6) * 4, 0, -0.1]; tgt[3] = [-0.6, 0, 0.1]; lean = 0.15; }
        else if (a === 'farm') { const c = Math.sin(at * 3.5); tgt[3] = [-1.0 - c * 0.4, 0, 0]; tgt[4] = [-1.0 - c * 0.4, 0, 0]; lean = 0.32; tgt[2] = [0.3, 0, 0]; }
        else if (a === 'fish') { tgt[3] = [-1.0, 0, 0.2]; tgt[4] = [-1.15 + Math.sin(at * 0.8) * 0.05, 0, -0.1]; }
        else if (a === 'talk') { tgt[4] = [-0.45 + Math.sin(at * 3.2) * 0.25, 0, -0.15]; tgt[2] = [Math.sin(at * 4) * 0.06, this.look || 0, 0]; }
        else if (a === 'wave') { tgt[4] = [0, 0, -2.5 + Math.sin(at * 11) * 0.3]; }
        else if (a === 'collect') { const c = Math.min(1, at / 0.25) * (at > 0.55 ? Math.max(0, 1 - (at - 0.55) / 0.25) : 1); lean = 0.55 * c; tgt[4] = [-1.3 * c, 0, -0.1]; tgt[3] = [-0.6 * c, 0, 0.1]; }
        else if (a === 'open') { const c = Math.min(1, at / 0.2); tgt[4] = [-1.4 * c, 0, -0.1]; }
        else if (a === 'sit') { tgt[5] = [-1.45, 0, 0.05]; tgt[6] = [-1.45, 0, -0.05]; lift = -0.18; tgt[3] = [-0.2, 0, 0.1]; tgt[4] = [-0.2, 0, -0.1]; }
        else if (a === 'cheer') { tgt[3] = [0, 0, 2.6 + Math.sin(at * 9) * 0.2]; tgt[4] = [0, 0, -2.6 - Math.sin(at * 9) * 0.2]; lift += Math.abs(Math.sin(at * 6)) * 0.12; }
        else if (a === 'swim') { tgt[3] = [-2.6 + Math.sin(this.t * 4) * 0.6, 0, 0.3]; tgt[4] = [-2.6 - Math.sin(this.t * 4) * 0.6, 0, -0.3]; tgt[5] = [Math.sin(this.t * 6) * 0.4, 0, 0]; tgt[6] = [-Math.sin(this.t * 6) * 0.4, 0, 0]; lean = 0.6; }
        tgt[1] = [lean, 0, 0];
        // Kampfhaltung und Angriffe
        if (this.weapon && (m.stance || fight)) lift += this.combatPose(tgt, sp);
        if (B[7]) tgt[7] = [Math.min(0.9, 0.1 + sp * 0.09 + (m.grounded ? 0 : 0.4)) + Math.sin(this.t * 3) * 0.03, 0, 0];
      } else {
        const A = this.spec;
        this.phase += sp * dt * (A.hop ? 3.5 : 5.5) / Math.max(0.4, A.legH * 2.2);
        const s = Math.sin(this.phase), amp = Math.min(0.75, sp * 0.45);
        if (A.biped) { tgt[3] = [s * amp, 0, 0]; tgt[4] = [-s * amp, 0, 0]; }
        else { tgt[3] = [s * amp, 0, 0]; tgt[6] = [s * amp, 0, 0]; tgt[4] = [-s * amp, 0, 0]; tgt[5] = [-s * amp, 0, 0]; }
        if (A.hop && sp > 0.2) lift = Math.abs(s) * 0.25;
        else lift = Math.abs(Math.cos(this.phase)) * 0.03 * amp;
        if (this.action === 'graze') tgt[2] = [0.9 + Math.sin(this.t * 2) * 0.08, 0, 0];
        else if (A.biped && sp < 0.2) tgt[2] = [Math.max(0, Math.sin(this.t * 2.3)) * 0.7, 0, 0];
        else tgt[2] = [Math.sin(this.t * 0.7) * 0.1, Math.sin(this.t * 0.4) * 0.3, 0];
        if (B[7]) tgt[7] = [0.3, Math.sin(this.t * (this.action === 'wag' ? 14 : 3)) * (this.action === 'wag' ? 0.7 : 0.15), 0];
        // Tiere im Kampf: zuschnappen, zucken
        const at = this.actionT, p = this.actionDur ? Math.min(1, at / this.actionDur) : 0;
        if (this.action === 'bite') { const s1 = p < 0.4 ? p / 0.4 : Math.max(0, 1 - (p - 0.4) / 0.6); tgt[2] = [-0.5 + s1 * 1.1, 0, 0]; tgt[1] = [-0.25 + s1 * 0.45, 0, 0]; tgt[3] = [-s1 * 0.8, 0, 0]; tgt[4] = [-s1 * 0.8, 0, 0]; lift += s1 * 0.15; }
        else if (this.action === 'growl') { tgt[2] = [0.35, 0, 0]; tgt[1] = [0.15, 0, 0]; }
        else if (this.action === 'hurt') { tgt[1] = [-0.3, 0, 0.2]; tgt[2] = [-0.4, 0, 0]; }
      }
      // Ausweichrolle, Treffer, Tod (ganze Figur)
      let rx = 0, rz = 0;
      if (this.action === 'roll') { const p = Math.min(1, this.actionT / this.actionDur); rx = p * Math.PI * 2; lift += Math.sin(p * Math.PI) * 0.35; tgt[5] = [-1.6, 0, 0]; tgt[6] = [-1.6, 0, 0]; tgt[3] = [-1.2, 0, 0.3]; tgt[4] = [-1.2, 0, -0.3]; tgt[2] = [0.5, 0, 0]; }
      if (this.action === 'die') { const p = Math.min(1, this.actionT / 0.55); const e = p * p; if (this.kind === 'human') rx = -1.5 * e; else rz = 1.5 * e; lift += Math.sin(p * Math.PI) * 0.12; }
      B[0].rotation.x = rx; B[0].rotation.z = rz;
      if (this.action === 'roll') B[0].position.z = 0;
      for (let i = 1; i < B.length; i++) {
        const r = this.rot[i], t = tgt[i];
        r.x += (t[0] - r.x) * k; r.y += (t[1] - r.y) * k; r.z += (t[2] - r.z) * k;
        B[i].rotation.copy(r);
      }
      this.bob += (lift - this.bob) * k;
      B[0].position.y = this.bob + (m.stepOffset || 0);
      this.blob.position.y = 0.03 + (m.groundOffset || 0);
      this.blob.material.opacity = 1;
    }
    // Kampf-Posen für Menschen (Rückgabe: zusätzliches Anheben)
    combatPose(tgt, sp) {
      const a = this.action, at = this.actionT, dur = this.actionDur || 1, p = Math.min(1, at / dur), w = this.weapon;
      const ss = t => t * t * (3 - 2 * t);
      const mix = (A, Bv, t) => [A[0] + (Bv[0] - A[0]) * t, A[1] + (Bv[1] - A[1]) * t, A[2] + (Bv[2] - A[2]) * t];
      const shield = this.offhand === 'shield' || this.offhand === 'ironshield';
      const twoHand = w === 'greatsword' || w === 'club' || w === 'spear';
      const walking = sp > 0.3;
      // Grundhaltung mit gezogener Waffe
      if (w === 'bow') { tgt[3] = [-0.55, 0, 0.1]; tgt[4] = walking ? tgt[4] : [-0.2, 0, -0.1]; }
      else if (w === 'xbow') { tgt[4] = [-0.75, 0, -0.05]; tgt[3] = [-0.75, 0, -0.45]; }
      else {
        tgt[4] = [-0.95, 0, -0.12];
        if (twoHand) tgt[3] = [-0.95, 0, -0.55];
        else if (shield) tgt[3] = [-0.55, 0, -0.25];
      }
      let lift = 0;
      if (a === 'atk1' || a === 'atk2' || a === 'atk3') {
        // waagrechter Hieb (atk1 von rechts nach links, atk2 zurück, atk3 Stich)
        const wind = 0.32, hit = 0.55;
        const t1 = p < wind ? ss(p / wind) : 1, t2 = p < wind ? 0 : p < hit ? ss((p - wind) / (hit - wind)) : 1, t3 = p > 0.7 ? ss((p - 0.7) / 0.3) : 0;
        let A, Bv, bA, bB;
        if (a === 'atk1') { A = [-1.45, 0, -1.25]; Bv = [-1.3, 0, 0.75]; bA = -0.6; bB = 0.55; }
        else if (a === 'atk2') { A = [-1.3, 0, 0.8]; Bv = [-1.45, 0, -1.2]; bA = 0.5; bB = -0.6; }
        else { A = [-0.7, 0, -0.2]; Bv = [-1.65, 0, 0.05]; bA = -0.45; bB = 0.25; }
        const guard = tgt[4];
        let r = mix(mix(guard, A, t1), Bv, t2); r = mix(r, guard, t3);
        tgt[4] = r;
        tgt[1] = [0.1 + 0.15 * t2 * (1 - t3), (bA * t1 + (bB - bA) * t2) * (1 - t3), 0];
        if (twoHand) tgt[3] = [r[0] * 0.9, 0, r[2] - 0.5];
        tgt[5] = [-0.25 * t2 * (1 - t3), 0, 0]; tgt[6] = [0.3 * t2 * (1 - t3), 0, 0];
      } else if (a === 'windup') {
        // Ausholen (aufgeladener Angriff), zittert leicht, wenn voll
        const t = ss(Math.min(1, at / 0.35)), full = at > (this.chargeFull || 0.8);
        tgt[4] = mix(tgt[4], [-2.85 + (full ? Math.sin(this.t * 40) * 0.04 : 0), 0, -0.25], t);
        if (twoHand || !shield) tgt[3] = mix(tgt[3], [-2.6, 0, 0.35], t);
        tgt[1] = [-0.18 * t, -0.25 * t, 0]; tgt[2] = [0.15 * t, 0, 0];
        tgt[5] = [0.3 * t, 0, 0]; tgt[6] = [-0.35 * t, 0, 0];
      } else if (a === 'heavy') {
        // kräftiger Schlag von oben (auch Keule, Zweihänder)
        const t1 = p < 0.45 ? ss(p / 0.45) : 1, t2 = p < 0.45 ? 0 : p < 0.62 ? ss((p - 0.45) / 0.17) : 1, t3 = p > 0.8 ? ss((p - 0.8) / 0.2) : 0;
        const up = [-2.85, 0, -0.25], down = [-0.45, 0, 0.05];
        const r = mix(mix(mix(tgt[4], up, this.fromWindup ? 1 : t1), down, t2), tgt[4], t3);
        tgt[4] = r; if (twoHand || !shield) tgt[3] = [r[0] * 0.95, 0, 0.3 - 0.5 * t2];
        tgt[1] = [(-0.18 + 0.6 * t2) * (1 - t3), 0, 0]; tgt[2] = [0.1 + 0.25 * t2 * (1 - t3), 0, 0];
        tgt[5] = [-0.45 * t2 * (1 - t3), 0, 0]; tgt[6] = [0.45 * t2 * (1 - t3), 0, 0];
        lift -= 0.08 * t2 * (1 - t3);
      } else if (a === 'slam') {
        // Troll: beide Arme hoch und auf den Boden
        const t1 = p < 0.5 ? ss(p / 0.5) : 1, t2 = p < 0.5 ? 0 : p < 0.65 ? ss((p - 0.5) / 0.15) : 1, t3 = p > 0.85 ? ss((p - 0.85) / 0.15) : 0;
        const r = mix(mix([-3.0, 0, -0.1], [-0.3, 0, 0.1], t2), [-0.5, 0, 0], t3);
        tgt[4] = mix(tgt[4], r, t1); tgt[3] = [tgt[4][0], 0, -tgt[4][2]];
        tgt[1] = [(-0.25 + 0.75 * t2) * (1 - t3), 0, 0]; lift -= 0.12 * t2 * (1 - t3);
      } else if (a === 'block') {
        const t = ss(Math.min(1, at / 0.12));
        if (shield) { tgt[3] = mix(tgt[3], [-1.0, 0, -0.55], t); tgt[4] = mix(tgt[4], [-0.7, 0, -0.1], t); }
        else { tgt[4] = mix(tgt[4], [-1.55, 0, 0.95], t); if (twoHand) tgt[3] = mix(tgt[3], [-1.5, 0, -0.9], t); }
        tgt[1] = [0.12 * t, 0, 0];
        tgt[5] = [-0.2 * t, 0, 0]; tgt[6] = [0.25 * t, 0, 0];
        lift -= 0.05 * t;
      } else if (a === 'aim' || a === 'shoot') {
        const t = ss(Math.min(1, at / 0.18)), draw = a === 'shoot' ? Math.max(0, 1 - at / 0.12) : Math.min(1, this.draw || 0);
        if (w === 'bow') {
          tgt[3] = mix(tgt[3], [-1.57 - (this.aimPitch || 0), 0, -0.05], t);
          tgt[4] = mix(tgt[4], [-1.5 - (this.aimPitch || 0) + draw * 0.25, 0, 0.55 + draw * 0.1], t);
          tgt[1] = [0, 0.35 * t, 0]; tgt[2] = [-(this.aimPitch || 0) * 0.5, -0.3 * t, 0];
          if (a === 'shoot') tgt[3][0] += Math.max(0, 0.25 - at) * 0.8;
        } else {
          const rec = a === 'shoot' ? Math.max(0, 1 - at / 0.25) : 0;
          tgt[4] = mix(tgt[4], [-1.5 - (this.aimPitch || 0) + rec * 0.5, 0, -0.08], t);
          tgt[3] = mix(tgt[3], [-1.45 - (this.aimPitch || 0) + rec * 0.5, 0, -0.5], t);
          tgt[2] = [0.12 - (this.aimPitch || 0) * 0.5, 0, 0]; tgt[1] = [-0.05 * rec, 0, 0];
        }
      } else if (a === 'reload') {
        const c = Math.sin(p * Math.PI * 3);
        tgt[4] = [-0.35, 0, -0.05]; tgt[3] = [-0.85 - c * 0.35, 0, -0.35]; tgt[1] = [0.35, 0, 0]; tgt[2] = [0.35, 0, 0];
      } else if (a === 'hurt') {
        const t = Math.sin(Math.min(1, p) * Math.PI);
        tgt[1] = [-0.35 * t, 0.2 * t, 0]; tgt[2] = [-0.4 * t, 0, 0]; tgt[3] = [tgt[3][0] + 0.4 * t, 0, tgt[3][2] + 0.3 * t]; tgt[4] = [tgt[4][0] + 0.4 * t, 0, tgt[4][2] - 0.3 * t];
      } else if (a === 'stun') {
        tgt[1] = [0.3, Math.sin(this.t * 6) * 0.2, 0]; tgt[2] = [0.35, Math.sin(this.t * 5) * 0.4, 0]; tgt[4] = [-0.2, 0, -0.2]; tgt[3] = [-0.2, 0, 0.2];
      } else if (a === 'cheer') {
        tgt[4] = [-3.0, 0, -0.2];
      }
      return lift;
    }
    dispose() { this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); for (const m of this.gear || []) m.parent && m.parent.remove(m); }
  }
  // Aktionen, bei denen die Figur schneller in die Pose springt
  const CMB = { atk1: 1, atk2: 1, atk3: 1, windup: 1, heavy: 1, slam: 1, block: 1, aim: 1, shoot: 1, reload: 1, hurt: 1, stun: 1, roll: 1, die: 1, bite: 1 };

  function pick(a, r) { return a[Math.floor(r() * a.length)]; }

  // Aussehen nach Rolle (mit Zufall für Abwechslung)
  // angelegte Rüstung des Spielers sichtbar machen: Farben je Material oder Set, Helm statt Krone
  const GEAR_COL = {
    leather: { main: '#8a6040', dark: '#5e3e24', helm: '#6e4a2c' },
    chain: { main: '#8e939b', dark: '#6b7079', helm: '#9aa0a8' },
    plate: { main: '#b9bec6', dark: '#8d939c', helm: '#c3c8cf' },
  };
  function wearGear(L, G, realmColor) {
    L.ownGear = true;
    const S = OW.Items && OW.Items.SETS;
    const colOf = g => { const set = g.set && S && S[g.set]; const c = GEAR_COL[g.mat] || GEAR_COL.leather; return set ? { main: set.col, dark: set.trim, helm: set.col, hat: set.hat } : c; };
    if (G.chest) {
      const c = colOf(G.chest);
      L.shirt = c.main; L.sleeve = G.chest.mat === 'leather' ? c.dark : c.main; L.armor = G.chest.mat;
      if (G.chest.mat !== 'leather') { L.tabard = G.chest.set ? null : realmColor; L.pauldron = G.chest.set ? c.dark : null; }
      if (G.chest.mat === 'leather') L.belt = '#3a2614';
    }
    if (G.legs) { const c = colOf(G.legs); L.pants = G.legs.mat === 'leather' ? c.dark : c.main; if (G.legs.mat === 'plate') L.greaves = c.dark; }
    if (G.feet) { const c = colOf(G.feet); L.boots = G.feet.mat === 'leather' ? '#3a2616' : c.dark; }
    if (G.hands) { const c = colOf(G.hands); L.gloves = G.hands.mat === 'leather' ? c.dark : c.main; }
    if (G.head) {
      const c = colOf(G.head);
      L.hat = c.hat || (G.head.mat === 'leather' ? 'hood' : G.head.mat === 'chain' ? 'helmet' : 'greathelm');
      L.hood = c.main; L.helmCol = c.helm; L.accent = G.head.set ? c.dark : realmColor;
    }
  }
  function look(role, r, realmColor, o = {}) {
    const female = o.female != null ? o.female : r() < 0.45;
    const L = {
      skin: pick(SKIN, r), hair: pick(HAIR, r), shirt: pick(CLOTH, r), pants: pick(['#4a3a2a', '#3a4a5a', '#5a4a3a', '#4a4a4a', '#6a5a42'], r),
      hairStyle: female ? 'long' : r() < 0.15 ? 'bald' : 'short', beard: !female && r() < 0.35,
    };
    if (female) L.robe = L.shirt;
    switch (role) {
      case 'player': Object.assign(L, { skin: o.skin || SKIN[0], hair: '#6b4423', shirt: realmColor, sleeve: '#e8e2d0', pants: '#3a3a4a', hat: 'crown', cape: realmColor, capeTrim: '#f1ebdd', beard: false, hairStyle: 'short', belt: '#6b4a2b', backSword: !!o.sword, robe: null, tabard: null, female: o.female }); if (o.female) { L.hairStyle = 'long'; L.hair = '#8a5a2e'; } if (o.gear) wearGear(L, o.gear, realmColor); break;
      case 'lord': Object.assign(L, { shirt: realmColor, hat: 'crown', cape: realmColor, capeTrim: '#f1ebdd', tool: 'staff', robe: null, beard: !female }); break;
      case 'guard': case 'captain': Object.assign(L, { shirt: '#7a7c82', sleeve: '#7a7c82', tabard: realmColor, hat: 'helmet', accent: realmColor, tool: 'spear', robe: null, hairStyle: 'short' }); if (role === 'captain') { L.tool = 'sword'; L.cape = realmColor; } break;
      case 'smith': Object.assign(L, { shirt: '#6a5a4a', apron: '#3a2a1e', tool: 'hammer', beard: true, robe: null, hairStyle: 'short', gloves: '#4a3424' }); break;
      case 'farmer': Object.assign(L, { shirt: pick(['#b89a5a', '#8a9a5a', '#a07848'], r), hat: 'straw', tool: r() < 0.5 ? 'pitchfork' : 'hoe' }); break;
      case 'innkeeper': Object.assign(L, { apron: '#efe8d8', tool: 'mug', hat: 'kerchief' }); break;
      case 'healer': Object.assign(L, { shirt: '#e8e2d0', robe: '#e8e2d0', hat: 'hood', hood: '#6a8a6a', tool: 'book' }); break;
      case 'merchant': Object.assign(L, { shirt: pick(['#6e5a8a', '#4a6a6a', '#9a4a3a'], r), hat: 'cap', capColor: '#6e3a8a', tool: 'basket' }); break;
      case 'fisher': Object.assign(L, { shirt: '#4a6a7a', hat: 'cap', capColor: '#3a4a5a', tool: 'rod' }); break;
      case 'miner': Object.assign(L, { shirt: '#5a5040', hat: 'helmet', accent: '#e8b64c', tool: 'pick', beard: true, robe: null }); break;
      case 'elder': Object.assign(L, { hair: '#d8d8d0', beard: true, robe: '#5a4a6a', shirt: '#5a4a6a', hat: 'hood', hood: '#4a3a5a', tool: 'staff', hairStyle: 'short' }); break;
      case 'hermit': Object.assign(L, { hair: '#c8c8c0', beard: true, robe: '#6a5a42', shirt: '#6a5a42', hat: 'hood', hood: '#5a4a32', tool: 'staff' }); break;
      case 'scholar': Object.assign(L, { robe: '#3a4a6a', shirt: '#3a4a6a', tool: 'book' }); break;
      case 'child': Object.assign(L, { child: true, beard: false, robe: null }); break;
      // ---- Kämpfer ----
      case 'bandit': Object.assign(L, { shirt: pick(['#5a4a3a', '#4a4a3a', '#6a4a3a'], r), armor: 'leather', hat: 'hood', hood: pick(['#3a3a32', '#4a3a2a', '#2e3a2e'], r), pants: '#3a3024', robe: null, beard: !female || r() < 0.5, gloves: '#3a2a1a' }); break;
      case 'chief': Object.assign(L, { shirt: '#4a3a2a', armor: 'chain', hat: 'horns', cape: '#5a2a22', capeTrim: '#3a2a1a', robe: null, beard: true, hairStyle: 'long', hair: '#6b2a1a' }); break;
      case 'knight': Object.assign(L, { armor: 'plate', tabard: realmColor, hat: 'greathelm', accent: realmColor, cape: realmColor, capeTrim: '#e8e2d0', robe: null, beard: false }); break;
      case 'soldier': Object.assign(L, { armor: 'chain', tabard: realmColor, hat: 'helmet', accent: realmColor, robe: null, hairStyle: 'short' }); break;
      case 'archer': Object.assign(L, { armor: 'leather', tabard: realmColor, hat: 'hood', hood: realmColor, robe: null }); break;
      case 'xbowman': Object.assign(L, { armor: 'chain', tabard: realmColor, hat: 'kettle', robe: null }); break;
      case 'goblin': Object.assign(L, { skin: pick(['#7aa04a', '#6a9a44', '#8aa84e'], r), hair: '#2a2a1a', hairStyle: 'bald', ears: true, tusks: r() < 0.5, shirt: pick(['#6a5a3a', '#5a4a3a', '#7a5a3a'], r), pants: '#4a3a2a', robe: null, beard: false, eyes: '#c8301e', scale: 0.62, armor: null, tabard: null, nose: '#5a8a3a' }); break;
      case 'troll': Object.assign(L, { skin: pick(['#8a9a7a', '#7a8a72', '#94a07e'], r), hair: '#4a4a3a', hairStyle: 'bald', ears: true, tusks: true, shirt: '#6a5a42', pants: '#5a4a32', robe: null, beard: false, eyes: '#e8b64c', scale: 2.3, belt: '#3a2a1a', boots: '#6a7a62', nose: '#7a8a6a' }); break;
      case 'skeleton': Object.assign(L, { skin: '#e8e2d0', hair: '#e8e2d0', hairStyle: 'bald', shirt: '#cfc8b4', pants: '#cfc8b4', boots: '#bdb6a2', ribs: true, robe: null, beard: false, eyes: '#1a1a1a', armor: null, belt: '#5a4a3a', nose: '#cfc8b4' }); break;
      default: if (r() < 0.3) L.tool = pick(['basket', 'mug', null], r);
    }
    if (o.crown) L.hat = 'crown';
    return L;
  }

  function createHuman(role, rand, realmColor, o) {
    const L = look(role, rand, realmColor, o);
    const built = human(L);
    const f = new Figure(built, 'human');
    f.look = 0; f.L = L; f.handY = built.hand;
    if (L.scale && L.scale !== 1) { f.root.scale.setScalar(L.scale); f.height *= L.scale; f.scale = L.scale; } else f.scale = 1;
    return f;
  }
  function createAnimal(kind) { return new Figure(animal(kind), 'animal'); }

  OW.Character = { createHuman, createAnimal, ANIMALS, lerpA, weaponMesh, wgeo };
})(window.OW = window.OW || {});
