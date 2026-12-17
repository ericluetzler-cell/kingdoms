/* Kingdoms Open World – Bäume und Turmdächer im Kingdoms-Stil.
   Wie auf der Weltkarte: runde Laubkronen mit dunklerer Unterseite, Nadelbäume als gestufte Kegel,
   Palmen mit hängenden Wedeln; Burgtürme bekommen orange Kegeldächer.
   Gezeichnet wird mit Instanzen, gruppiert in Regionen (Sichtweite, Frustum-Culling). */
(function (OW) {
  'use strict';
  const REG = 40;
  const KIND = {
    oak: { trunk: '#6b4a2c', crown: ['#3f7a34', '#4a8a3a', '#56963f', '#447f36'] },
    apple: { trunk: '#6b4a2c', crown: ['#4a8a3a', '#56963f'] },
    bigoak: { trunk: '#5f4128', crown: ['#3a6f30', '#447f36', '#4a8a3a'] },
    autumn: { trunk: '#6b4a2c', crown: ['#d08a35', '#c96a2a', '#dba040', '#b8562a'] },
    birch: { trunk: '#ece5d6', crown: ['#7fae4a', '#8cbc58', '#74a644'] },
    pine: { trunk: '#5a3e26', crown: ['#35624b', '#2f5a3c', '#3c6b4f'] },
    snowpine: { trunk: '#5a3e26', crown: ['#35624b', '#2f5a3c'], snow: '#f1f4f6' },
    palm: { trunk: '#a07a50', crown: ['#5f9a3a', '#6aa84a', '#579236'] },
    dead: { trunk: '#76604c', crown: [] },
    cactus: { trunk: '#5f9c45', crown: ['#5f9c45'] },
    giant: { trunk: '#5f4128', crown: ['#3a6f30', '#447f36', '#4a8a3a', '#3f7a34'] },
  };

  // Grundformen (einmal gebaut). Die Farbe kommt pro Instanz, die Geometrie trägt nur hell/dunkel.
  function shadeBy(g, f) {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const v = f(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  let GEO = null;
  function geos() {
    if (GEO) return GEO;
    const T = THREE, H = OW.Noise.hash3;
    // Krone: Kugel mit kleinen Beulen (gleiche Position → gleiche Beule, keine Risse)
    const crown = new T.SphereGeometry(1, 9, 6);
    const p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const s = 1 + (H(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50), 91) - 0.5) * 0.2;
      p.setXYZ(i, x * s, y * s, z * s);
    }
    crown.computeVertexNormals();
    shadeBy(crown, (x, y) => 0.7 + 0.3 * OW.Noise.smooth(-0.75, 0.55, y));
    const trunk = new T.CylinderGeometry(0.72, 1, 1, 8, 1); trunk.translate(0, 0.5, 0);
    shadeBy(trunk, () => 1);
    const cone = new T.ConeGeometry(1, 1, 10, 1); cone.translate(0, 0.5, 0);
    shadeBy(cone, (x, y) => 0.72 + 0.28 * y);
    // Palmwedel: hängendes Blatt in +x-Richtung, beidseitig
    const pos = [], idx = [], L = 2.9, S = 6;
    for (let i = 0; i <= S; i++) {
      const s = i / S, w = 0.5 * Math.sin(Math.PI * Math.min(1, s * 1.15)) + 0.04;
      const x = s * L, y = L * (0.32 * s - 0.62 * s * s);
      pos.push(x, y + w * 0.25, -w, x, y + w * 0.25, w, x, y - 0.02, 0);
    }
    for (let i = 0; i < S; i++) {
      const a = i * 3, b = a + 3;
      idx.push(a, b, a + 2, a + 2, b, b + 2, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);   // oben
      idx.push(a, a + 2, b, a + 2, b + 2, b, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);   // unten
    }
    const frond = new T.BufferGeometry();
    frond.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); frond.setIndex(idx); frond.computeVertexNormals();
    shadeBy(frond, (x) => 0.8 + 0.2 * (1 - x / L));
    GEO = { crown, trunk, cone, frond };
    return GEO;
  }

  class Trees {
    constructor(world, gen, scene, quality) {
      const T = THREE;
      this.world = world; this.scene = scene; this.q = quality;
      const G = geos();
      this.mat = new T.MeshLambertMaterial({ vertexColors: true });
      world.hook(this.mat, 'ow-tree', { cut: true, clouds: true, inst: true });
      this.matSway = new T.MeshLambertMaterial({ vertexColors: true });
      world.hook(this.matSway, 'ow-crown', { cut: true, clouds: true, inst: true, crown: true });
      this.decoMat = new T.MeshLambertMaterial({ vertexColors: true });
      world.hook(this.decoMat, 'ow-deco', { cut: true, clouds: true });
      this.group = new T.Group(); scene.add(this.group);
      const regs = new Map();
      const reg = (x, z) => {
        const key = Math.floor(x / REG) + ',' + Math.floor(z / REG);
        if (!regs.has(key)) regs.set(key, { x: (Math.floor(x / REG) + 0.5) * REG, z: (Math.floor(z / REG) + 0.5) * REG, trunk: [], crown: [], cone: [], frond: [], cap: [] });
        return regs.get(key);
      };
      const m4 = new T.Matrix4(), q4 = new T.Quaternion(), up = new T.Vector3(0, 1, 0), col = new T.Color();
      const add = (list, px, py, pz, sx, sy, sz, rotY, color, bright = 1, quat = null) => {
        q4.copy(quat || q4.setFromAxisAngle(up, rotY));
        m4.compose(new T.Vector3(px, py, pz), quat ? quat : q4, new T.Vector3(sx, sy, sz));
        col.set(color).multiplyScalar(bright);
        list.push(m4.clone(), col.clone());
      };
      // schräger Zylinder von a nach b (Äste, Palmenstamm, Wurzeln)
      const limb = (list, a, b, r, color) => {
        const d = new T.Vector3().subVectors(b, a), len = d.length();
        const qq = new T.Quaternion().setFromUnitVectors(up, d.clone().normalize());
        add(list, a.x, a.y, a.z, r, len, r, 0, color, 1, qq);
      };

      for (const t of gen.ent.trees || []) {
        const K = KIND[t.type] || KIND.oak, R = reg(t.x, t.z);
        const ground = Math.min(t.y, world.heightAt(t.x, t.z)) - 0.45;
        const base = t.y - 1;                  // Höhenangaben der Kronen beziehen sich auf den Boden-Block
        const pickC = (i = 0) => K.crown[Math.floor(((t.k || 0.5) * 7 + i * 3) % K.crown.length)];
        const br = 0.92 + (t.t || 0.5) * 0.16;
        if (t.type === 'pine' || t.type === 'snowpine') {
          const [s0, top, rad] = t.cone;
          add(R.trunk, t.x, ground, t.z, 0.3, base + top - ground - 1, 0.3, 0, K.trunk);
          const H = top - s0;
          for (let i = 0; i < 3; i++) {
            const y0 = base + s0 + i * H * 0.27, h = H * (i === 2 ? 0.46 : 0.5), r = rad * (1 - i * 0.27);
            add(R.cone, t.x, y0, t.z, r, h, r, t.k * 6 + i, pickC(i), br * (1 + i * 0.04));
            if (K.snow) add(R.cone, t.x, y0 + h * 0.5, t.z, r * 0.6, h * 0.52, r * 0.6, t.k * 6 + i + 0.3, K.snow, 1);
          }
        } else if (t.type === 'palm') {
          const y1 = base + t.h * 0.6, topP = new T.Vector3(t.x + (t.lean || 0), base + t.h + 0.3, t.z);
          limb(R.trunk, new T.Vector3(t.x, ground, t.z), new T.Vector3(t.x, y1, t.z), 0.26, K.trunk);
          limb(R.trunk, new T.Vector3(t.x, y1 - 0.1, t.z), topP, 0.22, K.trunk);
          for (let i = 0; i < 7; i++) add(R.frond, topP.x, topP.y, topP.z, 1, 1, 1, i * 0.9 + t.k * 2, pickC(i), br);
          add(R.crown, topP.x, topP.y - 0.1, topP.z, 0.32, 0.3, 0.32, 0, '#7a5a32');
        } else if (t.type === 'cactus') {
          // runder Kaktus mit ein, zwei Armen
          const r = 0.34, top = base + t.h + 0.75, c = '#5f9c45';
          add(R.trunk, t.x, ground, t.z, r, top - ground, r * 1.05, 0, c, 1);
          add(R.cap, t.x, top, t.z, r * 0.74, r * 0.55, r * 0.74, 0, c, 1);
          if (t.h >= 2) for (let i = 0; i < (t.t > 0.5 ? 2 : 1); i++) {
            const a = t.k * 6.28 + i * Math.PI, dx = Math.cos(a), dz = Math.sin(a), ay = base + 0.9 + i * 0.5 + t.t * 0.4;
            limb(R.trunk, new T.Vector3(t.x, ay, t.z), new T.Vector3(t.x + dx * 0.8, ay, t.z + dz * 0.8), 0.2, c);
            const ex = t.x + dx * 0.8, ez = t.z + dz * 0.8, eTop = ay + 0.9;
            add(R.trunk, ex, ay - 0.2, ez, 0.2, eTop - ay + 0.2, 0.2, 0, c, 1);
            add(R.cap, ex, eTop, ez, 0.15, 0.12, 0.15, 0, c, 1);
          }
        } else if (t.type === 'dead') {
          const top = base + t.h + 0.4;
          add(R.trunk, t.x, ground, t.z, 0.24, top - ground, 0.24, t.k * 6, K.trunk);
          limb(R.trunk, new T.Vector3(t.x, top - 0.9, t.z), new T.Vector3(t.x + 1.3, top + 0.3, t.z + 0.2), 0.11, K.trunk);
          limb(R.trunk, new T.Vector3(t.x, top - 1.5, t.z), new T.Vector3(t.x - 1.1, top - 0.6, t.z - 0.4), 0.1, K.trunk);
        } else {
          const r = t.type === 'giant' ? t.w : t.type === 'bigoak' ? 0.46 : t.type === 'birch' ? 0.22 : 0.27 + (t.t || 0) * 0.06;
          const top = base + t.h + 0.6;
          add(R.trunk, t.x, ground, t.z, r, top - ground, r, t.k * 6, K.trunk);
          if (t.type === 'giant' || t.type === 'bigoak') {
            for (let i = 0; i < 4; i++) {
              const a = i * Math.PI / 2 + t.k, dx = Math.cos(a), dz = Math.sin(a);
              limb(R.trunk, new T.Vector3(t.x + dx * r * 0.4, ground + r * 1.1, t.z + dz * r * 0.4), new T.Vector3(t.x + dx * (r + 1.6), ground + 0.2, t.z + dz * (r + 1.6)), r * 0.34, K.trunk);
            }
          }
          t.crowns.forEach((c, i) => {
            add(R.crown, t.x + c[0], base + c[1], t.z + c[2], c[3], c[4], c[3] * (0.95 + ((t.k * 13 + i) % 1) * 0.1), t.k * 6 + i, pickC(i), br * (i ? 0.95 : 1));
            // kleine Zusatzbeulen oben, damit die Krone nicht wie eine Kugel wirkt
            if (c[3] > 2.0) for (let j = 0; j < 2; j++) {
              const a = t.k * 9 + j * 3.1, rr = c[3] * 0.55;
              add(R.crown, t.x + c[0] + Math.cos(a) * rr, base + c[1] + c[4] * 0.35, t.z + c[2] + Math.sin(a) * rr, c[3] * 0.52, c[4] * 0.55, c[3] * 0.52, a, pickC(i + j + 1), br * 1.04);
            }
          });
        }
      }

      this.regions = [];
      for (const R of regs.values()) {
        const g = new T.Group();
        for (const [kind, geo, mat] of [['trunk', G.trunk, this.mat], ['crown', G.crown, this.matSway], ['cone', G.cone, this.matSway], ['frond', G.frond, this.matSway], ['cap', G.crown, this.mat]]) {
          const list = R[kind];
          if (!list.length) continue;
          const n = list.length / 2;
          const im = new T.InstancedMesh(geo, mat, n);
          for (let i = 0; i < n; i++) { im.setMatrixAt(i, list[i * 2]); im.setColorAt(i, list[i * 2 + 1]); }
          im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.computeBoundingSphere();
          im.castShadow = true; im.receiveShadow = true;
          g.add(im);
        }
        this.group.add(g);
        this.regions.push({ g, x: R.x, z: R.z });
      }

      // Kegeldächer der Burgtürme (orange wie auf der Weltkarte) mit goldener Spitze
      for (const c of gen.ent.cones || []) {
        const geo = new T.ConeGeometry(c.r, c.h, 14, 1); geo.translate(0, c.h / 2, 0);
        const tint = new T.Color(c.color || '#e39a3b');
        shadeBy(geo, (x, y) => 0.78 + 0.22 * (y / c.h));
        const cc = geo.attributes.color;
        for (let i = 0; i < cc.count; i++) cc.setXYZ(i, cc.getX(i) * tint.r, cc.getY(i) * tint.g, cc.getZ(i) * tint.b);
        const m = new T.Mesh(geo, this.decoMat);
        m.position.set(c.x, c.y, c.z); m.castShadow = true; m.receiveShadow = true;
        const knob = new T.Mesh(shadeBy(new T.SphereGeometry(Math.max(0.22, c.r * 0.1), 10, 6), () => 1), this.decoMat);
        const kc = new T.Color('#e8b64c'), kcol = knob.geometry.attributes.color;
        for (let i = 0; i < kcol.count; i++) kcol.setXYZ(i, kc.r, kc.g, kc.b);
        knob.position.set(0, c.h, 0); m.add(knob);
        this.group.add(m);
      }
    }
    update(focus) {
      const vd = this.q.viewDist + 40;
      for (const r of this.regions) r.g.visible = Math.hypot(r.x - focus.x, r.z - focus.z) < vd + REG * 0.7;
    }
    dispose() {
      this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && o.geometry !== GEO.crown && o.geometry !== GEO.trunk && o.geometry !== GEO.cone && o.geometry !== GEO.frond) o.geometry.dispose(); });
      this.scene.remove(this.group);
      this.mat.dispose(); this.matSway.dispose(); this.decoMat.dispose();
    }
  }

  OW.Trees = Trees;
})(window.OW = window.OW || {});
