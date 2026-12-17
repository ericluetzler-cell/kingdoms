/* Kingdoms Open World – Dinge in der Welt: Türen, Truhen, Requisiten und alles, was man aufheben kann.
   Türen öffnen sich von selbst, wenn jemand davorsteht. Truhen klappen auf. Fahnen wehen, die Windmühle dreht sich.
   Jede Requisite ist zu einem einzigen Netz zusammengefügt (ein Draw-Call). */
(function (OW) {
  'use strict';
  const T = () => THREE;

  // Mehrere Quader zu einem Netz zusammenfügen
  function merge(parts) {
    let n = 0, ni = 0;
    for (const p of parts) { n += p.g.attributes.position.count; ni += p.g.index.count; }
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), idx = new Uint32Array(ni);
    let o = 0, oi = 0;
    for (const p of parts) {
      const g = p.g;
      if (p.m) g.applyMatrix4(p.m);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, I = g.index;
      const tint = p.c;
      for (let i = 0; i < P.count; i++) {
        pos[(o + i) * 3] = P.getX(i); pos[(o + i) * 3 + 1] = P.getY(i); pos[(o + i) * 3 + 2] = P.getZ(i);
        nrm[(o + i) * 3] = N.getX(i); nrm[(o + i) * 3 + 1] = N.getY(i); nrm[(o + i) * 3 + 2] = N.getZ(i);
        uv[(o + i) * 2] = U.getX(i); uv[(o + i) * 2 + 1] = U.getY(i);
        const s = 1;
        col[(o + i) * 3] = C.getX(i) * (tint ? tint.r : s); col[(o + i) * 3 + 1] = C.getY(i) * (tint ? tint.g : s); col[(o + i) * 3 + 2] = C.getZ(i) * (tint ? tint.b : s);
      }
      for (let i = 0; i < I.count; i++) idx[oi + i] = I.getX(i) + o;
      o += P.count; oi += I.count;
      g.dispose();
    }
    const g = new (T().BufferGeometry)();
    g.setAttribute('position', new (T().BufferAttribute)(pos, 3));
    g.setAttribute('normal', new (T().BufferAttribute)(nrm, 3));
    g.setAttribute('uv', new (T().BufferAttribute)(uv, 2));
    g.setAttribute('color', new (T().BufferAttribute)(col, 3));
    g.setIndex(new (T().BufferAttribute)(idx, 1));
    g.computeBoundingSphere();
    return g;
  }

  class Things {
    constructor(world, gen, scene, tex, realmColor) {
      this.world = world; this.gen = gen; this.scene = scene; this.tex = tex;
      this.group = new (T().Group)();
      scene.add(this.group);
      this.mat = world.mats.opaque;
      this.realm = new (T().Color)(realmColor);
      this.anim = [];
      this.doors = []; this.chests = []; this.props = [];
      this.buildDoors(); this.buildChests(); this.buildProps();
    }
    // Quader: Breite, Höhe, Tiefe, Kachel(n), Lage (x,y,z), Drehung um y, Färbung
    box(w, h, d, tiles, x = 0, y = 0, z = 0, ry = 0, color = null, rx = 0, rz = 0) {
      const g = OW.Mesher.boxGeometry(this.tex, w, h, d, tiles, [0.5, 0, 0.5]);
      const m = new (T().Matrix4)().compose(new (T().Vector3)(x, y, z), new (T().Quaternion)().setFromEuler(new (T().Euler)(rx, ry, rz)), new (T().Vector3)(1, 1, 1));
      return { g, m, c: color ? new (T().Color)(color) : null };
    }
    mesh(parts, x, y, z, ry = 0, shadow = true) {
      const m = new (T().Mesh)(merge(parts), this.mat);
      m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = shadow; m.receiveShadow = true;
      this.group.add(m);
      return m;
    }
    groundY(x, z, y) { return y && y > 0 ? y : this.world.ground(x, z); }

    // ---------- Türen ----------
    buildDoors() {
      for (const d of this.gen.ent.doors) {
        const [fx, fz] = OW.Structures.FACE[d.facing];
        // Scharnier an der linken Kante der Türöffnung, Tür liegt in der Wandebene
        const px = d.x + 0.5 + fx * 0.42, pz = d.z + 0.5 + fz * 0.42;
        const yaw = Math.atan2(fx, fz);
        const pivot = new (T().Group)();
        pivot.position.set(px, d.y, pz);
        pivot.rotation.y = yaw;
        const hinge = new (T().Group)();
        hinge.position.set(0.5, 0, 0);
        pivot.add(hinge);
        const g = merge([this.box(0.96, 1.96, 0.1, { side: 'door', top: 'planks', front: 'door' }, -0.48, 0, 0, 0), this.box(0.08, 0.08, 0.08, 'iron', -0.85, 0.95, 0.08)]);
        const m = new (T().Mesh)(g, this.mat);
        m.castShadow = true; m.receiveShadow = true;
        hinge.add(m);
        this.group.add(pivot);
        this.doors.push({ d, x: d.x + 0.5, z: d.z + 0.5, y: d.y, pivot, hinge, open: 0, want: 0, side: 1, fx, fz, t: 0 });
      }
    }
    touchDoor(x, z, y, who) {
      for (const dr of this.doors) {
        const dx = x - dr.x, dz = z - dr.z;
        if (Math.abs(dx) < 1.9 && Math.abs(dz) < 1.9 && (y == null || Math.abs(y - dr.y) < 2.2)) {
          if (dr.want === 0) {
            // nach innen oder außen aufschwingen, weg von der Person
            const out = dx * dr.fx + dz * dr.fz;
            dr.side = out > 0 ? -1 : 1;
            if (who === 'player') this.onDoor && this.onDoor(dr);
          }
          dr.want = 1; dr.t = who === 'player' ? 1.2 : 2.5;
        }
      }
    }

    // ---------- Truhen ----------
    buildChests() {
      for (const c of this.gen.ent.chests) {
        const yaw = Math.atan2(OW.Structures.FACE[c.facing][0], OW.Structures.FACE[c.facing][1]);
        const y = c.y;
        const base = this.mesh([this.box(0.84, 0.5, 0.64, { side: 'chest_side', top: 'chest_top', front: 'chest_side' })], c.x, y, c.z, yaw);
        const lidPivot = new (T().Group)();
        lidPivot.position.set(c.x, y + 0.5, c.z); lidPivot.rotation.y = yaw;
        const lidG = merge([this.box(0.86, 0.26, 0.66, { side: 'chest_side', top: 'chest_top' }, 0, 0, 0.33), this.box(0.14, 0.18, 0.06, 'gold', 0, -0.06, 0.68)]);
        const lid = new (T().Mesh)(lidG, this.mat); lid.castShadow = true;
        const hinge = new (T().Group)(); hinge.position.set(0, 0, -0.33); hinge.add(lid);
        lidPivot.add(hinge);
        this.group.add(lidPivot);
        this.chests.push({ c, x: c.x, y, z: c.z, base, hinge, open: 0, opened: false, loot: c.loot, poi: c.poi });
      }
    }
    openChest(ch) { ch.opened = true; }

    // ---------- Requisiten ----------
    buildProps() {
      const R = this.realm;
      for (const p of this.gen.ent.props) {
        const y = this.groundY(p.x, p.z, p.y);
        const yaw = p.facing != null ? Math.atan2(OW.Structures.FACE[p.facing][0], OW.Structures.FACE[p.facing][1]) : (p.rot || 0);
        let m = null;
        const rec = { p, x: p.x, y, z: p.z, gone: false };
        switch (p.type) {
          case 'board':
            m = this.mesh([this.box(0.14, 2.1, 0.14, 'log', -0.9, 0, 0), this.box(0.14, 2.1, 0.14, 'log', 0.9, 0, 0), this.box(2.0, 1.1, 0.1, 'planks', 0, 0.85, 0),
              this.box(0.5, 0.6, 0.02, 'cloth', -0.45, 1.05, 0.06), this.box(0.45, 0.5, 0.02, 'cloth', 0.35, 1.15, 0.06), this.box(0.4, 0.35, 0.02, 'cloth', 0.1, 0.92, 0.07),
              this.box(2.3, 0.12, 0.5, 'roof_red', 0, 2.05, 0)], p.x, y, p.z, yaw);
            rec.interact = 'board'; rec.label = 'Aushang lesen';
            break;
          case 'sign':
            m = this.mesh([this.box(0.9, 0.5, 0.08, 'sign', 0, 0, 0.02)], p.x, y, p.z, yaw);
            rec.interact = 'sign'; rec.label = 'Schild lesen'; rec.y = y - 0.8;
            break;
          case 'well':
            m = this.mesh([this.box(0.12, 1.9, 0.12, 'log', -1.05, 1, 0), this.box(0.12, 1.9, 0.12, 'log', 1.05, 1, 0), this.box(2.3, 0.1, 0.1, 'log', 0, 2.55, 0),
              this.box(1.4, 0.12, 1.4, 'roof_red', 0, 2.9, -0.4, 0, null, 0.6), this.box(1.4, 0.12, 1.4, 'roof_red', 0, 2.9, 0.4, 0, null, -0.6),
              this.box(0.02, 0.9, 0.02, 'cloth', 0, 1.6, 0), this.box(0.3, 0.3, 0.3, 'barrel', 0, 1.3, 0)], p.x, y, p.z, 0);
            rec.interact = 'well'; rec.label = 'Wasser schöpfen'; rec.y = y + 0.6;
            break;
          case 'flag': {
            const pole = this.mesh([this.box(0.08, p.big ? 4 : 3, 0.08, 'log', 0, 0, 0), this.box(0.16, 0.16, 0.16, 'gold', 0, p.big ? 4 : 3, 0)], p.x, y, p.z, 0);
            const w = p.big ? 2.2 : 1.5, h = p.big ? 1.3 : 0.95;
            const cloth = new (T().PlaneGeometry)(w, h, 8, 2);
            cloth.translate(w / 2 + 0.05, 0, 0);
            const fm = new (T().MeshLambertMaterial)({ color: p.color || R, side: T().DoubleSide });
            p.mat = fm;   // Königreiche färben ihre Fahnen bei einer Eroberung um
            const fl = new (T().Mesh)(cloth, fm);
            fl.position.set(p.x, y + (p.big ? 4 : 3) - h / 2 - 0.05, p.z);
            fl.rotation.y = (p.x * 13 + p.z * 7) % 6.28;
            fl.castShadow = true;
            this.group.add(fl);
            const base = cloth.attributes.position.array.slice();
            this.anim.push(t => {
              const a = cloth.attributes.position.array;
              for (let i = 0; i < a.length; i += 3) { const u = base[i] / w; a[i + 2] = Math.sin(t * 3.4 - base[i] * 2.4 + p.x) * 0.16 * u; a[i + 1] = base[i + 1] - u * u * 0.08 + Math.sin(t * 2 + base[i]) * 0.03 * u; }
              cloth.attributes.position.needsUpdate = true; cloth.computeVertexNormals();
            });
            m = pole;
            break;
          }
          case 'dummy':
            m = this.mesh([this.box(0.12, 1.9, 0.12, 'log', 0, 0, 0), this.box(0.9, 0.12, 0.12, 'log', 0, 1.35, 0), this.box(0.55, 0.7, 0.35, 'hay', 0, 0.85, 0), this.box(0.4, 0.4, 0.4, 'hay', 0, 1.55, 0)], p.x, y, p.z, yaw);
            break;
          case 'windmill': {
            const hub = new (T().Group)();
            hub.position.set(p.x, p.y, p.z); hub.rotation.y = yaw;
            const blades = [];
            const part = (w, h, d, tile, ox, oy, oz, r) => { const g = OW.Mesher.boxGeometry(this.tex, w, h, d, tile, [0.5, 0, 0.5]); g.translate(ox, oy, oz); g.rotateZ(r); return { g, m: null, c: null }; };
            for (let i = 0; i < 4; i++) {
              const r = i * Math.PI / 2;
              blades.push(part(0.2, 5.2, 0.08, 'log', 0, 0, 0, r));
              blades.push(part(0.9, 4.2, 0.04, 'cloth', 0.55, 1.0, 0.03, r));
            }
            const g = merge(blades);
            const bm = new (T().Mesh)(g, this.mat); bm.castShadow = true;
            bm.position.z = 0.85;
            const axle = new (T().Mesh)(merge([this.box(0.3, 0.3, 1.1, 'log', 0, -0.15, 0.4)]), this.mat);
            hub.add(bm); hub.add(axle);
            this.group.add(hub);
            this.anim.push(t => { bm.rotation.z = -t * 0.55; });
            m = axle;
            break;
          }
          case 'boat':
            m = this.mesh([this.box(1.2, 0.25, 3.2, 'dark_planks', 0, 0, 0), this.box(0.12, 0.45, 3.2, 'dark_planks', 0.6, 0.15, 0), this.box(0.12, 0.45, 3.2, 'dark_planks', -0.6, 0.15, 0),
              this.box(1.3, 0.45, 0.12, 'dark_planks', 0, 0.15, 1.6), this.box(1.3, 0.45, 0.12, 'dark_planks', 0, 0.15, -1.6), this.box(1.1, 0.1, 0.3, 'planks', 0, 0.32, 0.2)], p.x, p.y, p.z, yaw);
            this.anim.push(t => { m.position.y = p.y + Math.sin(t * 1.3 + p.x) * 0.05; m.rotation.z = Math.sin(t * 1.1) * 0.03; });
            break;
          case 'hay':
            m = this.mesh([this.box(1, 0.9, 1, { side: 'hay', top: 'hay_top' }, 0, 0, 0, yaw)], p.x, y, p.z, 0);
            break;
          case 'scarecrow':
            m = this.mesh([this.box(0.1, 2.2, 0.1, 'log', 0, 0, 0), this.box(1.3, 0.1, 0.1, 'log', 0, 1.55, 0), this.box(0.5, 0.7, 0.3, 'wool_red', 0, 1.1, 0), this.box(0.4, 0.4, 0.4, 'pumpkin', 0, 1.85, 0), this.box(0.7, 0.06, 0.7, 'hay', 0, 2.24, 0), this.box(0.36, 0.2, 0.36, 'hay', 0, 2.3, 0)], p.x, y, p.z, (p.x * 7) % 6);
            break;
          case 'campfire':
            m = this.mesh([this.box(0.9, 0.16, 0.16, 'log', 0, 0, 0, 0.5), this.box(0.9, 0.16, 0.16, 'log', 0, 0, 0, -0.6), this.box(0.9, 0.16, 0.16, 'log', 0, 0.1, 0, 1.6)], p.x, y, p.z, 0);
            {
              const fl = new (T().Mesh)(merge([this.box(0.26, 0.42, 0.26, 'flame', 0, 0.12, 0, 0.4), this.box(0.18, 0.3, 0.18, 'flame', 0.16, 0.12, 0.1, 0.9), this.box(0.16, 0.26, 0.16, 'flame', -0.14, 0.12, -0.1, 0.2)]), this.world.mats.flame);
              fl.position.set(p.x, y, p.z); this.group.add(fl);
              this.anim.push(t => { fl.scale.y = 0.85 + Math.sin(t * 13 + p.x) * 0.12; });
            }
            this.gen.ent.lights.push({ x: p.x, y: y + 0.6, z: p.z, kind: 'fire' });
            this.gen.ent.smokes.push({ x: p.x, y: y + 0.8, z: p.z });
            rec.interact = 'fire'; rec.label = 'Am Feuer rasten';
            break;
          case 'tent': {
            const c = p.color || '#a8875a';
            m = this.mesh([this.box(0.08, 1.75, 2.4, 'cloth', 0.56, 0, 0, 0, c, 0, 0.33), this.box(0.08, 1.75, 2.4, 'cloth', -0.56, 0, 0, 0, c, 0, -0.33),
              this.box(0.08, 1.66, 0.08, 'log', 0, 0, 1.24), this.box(0.08, 1.66, 0.08, 'log', 0, 0, -1.24), this.box(0.07, 0.07, 2.7, 'log', 0, 1.6, 0)], p.x, y, p.z, p.rot || 0);
            break;
          }
          case 'log':
            m = this.mesh([this.box(0.42, 0.42, 1.8, { side: 'log', top: 'log_top', front: 'log_top' }, 0, 0, 0), this.box(0.2, 0.06, 0.2, 'leaves', 0.1, 0.42, 0.4)], p.x, y, p.z, p.rot || 0);
            rec.interact = 'collect'; rec.label = 'Holz sammeln'; rec.item = 'wood'; rec.amount = p.amount || 2;
            break;
          case 'woodpile':
            m = this.mesh([0, 1, 2].flatMap(i => [this.box(1.2, 0.3, 0.3, { side: 'log', top: 'log', front: 'log_top' }, 0, i * 0.3, -0.3 + (i % 2) * 0.15, Math.PI / 2), this.box(1.2, 0.3, 0.3, { side: 'log', top: 'log', front: 'log_top' }, 0, i * 0.3, 0.32 - (i % 2) * 0.15, Math.PI / 2)]), p.x, y, p.z, 0);
            rec.interact = 'collect'; rec.label = 'Holz nehmen'; rec.item = 'wood'; rec.amount = p.amount || 2;
            break;
          case 'rock':
            m = this.mesh([this.box(0.9, 0.55, 0.8, 'cobble', 0, 0, 0, 0.3), this.box(0.5, 0.4, 0.5, 'stone', 0.2, 0.3, 0.1, 0.8)], p.x, y, p.z, p.rot || 0);
            rec.interact = 'collect'; rec.label = 'Steine sammeln'; rec.item = 'stone'; rec.amount = p.amount || 1;
            break;
          default:
            continue;
        }
        rec.mesh = m;
        this.props.push(rec);
      }
    }
    removeProp(rec) {
      rec.gone = true;
      if (rec.mesh) { this.group.remove(rec.mesh); rec.mesh.geometry.dispose(); }
    }

    update(dt, t, player) {
      for (const a of this.anim) a(t);
      for (const dr of this.doors) {
        if (dr.t > 0) { dr.t -= dt; if (dr.t <= 0) dr.want = 0; }
        const goal = dr.want * dr.side * 1.65;
        dr.open += (goal - dr.open) * (1 - Math.exp(-dt * 7));
        dr.hinge.rotation.y = dr.open;
      }
      for (const ch of this.chests) {
        const goal = ch.opened ? -1.75 : 0;
        ch.open += (goal - ch.open) * (1 - Math.exp(-dt * 6));
        ch.hinge.rotation.x = ch.open;
      }
      if (player) this.touchDoor(player.pos.x, player.pos.z, player.pos.y, 'player');
    }
    dispose() {
      this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== this.mat && o.material !== this.world.mats.flame) o.material.dispose(); });
      this.scene.remove(this.group);
    }
  }

  OW.Things = Things;
})(window.OW = window.OW || {});
