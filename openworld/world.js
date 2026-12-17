/* Kingdoms Open World – die Welt im Speicher und auf dem Bildschirm.
   Hält das Blockraster, beantwortet Fragen wie „Ist hier Boden?“ für Spielfigur und NPCs
   und verwaltet die Chunk-Netze samt Detailstufen (Pflanzen nur in der Nähe, Neubau geänderter Chunks). */
(function (OW) {
  'use strict';

  class World {
    constructor(gen) {
      Object.assign(this, { SX: gen.SX, SY: gen.SY, SZ: gen.SZ, CS: 32, seed: gen.seed, data: gen.data, WL: gen.WL });
      this.gen = gen;
      this.tint = gen.tint;
      const N = this.SX * this.SZ;
      this.top = new Int16Array(N); this.roofTop = new Int16Array(N); this.leafTop = new Int16Array(N);
      // weiche Geländefläche: Bodenhöhe je Säule (sY), Art (sK: 0 keine, 1 weich, 2 fester Belag/Bauwerk), Wasserspiegel (wTop)
      this.sY = new Int16Array(N); this.sK = new Uint8Array(N); this.wTop = new Float32Array(N);
      this.ch = new Float32Array((this.SX + 1) * (this.SZ + 1));
      for (let z = 0; z < this.SZ; z++) for (let x = 0; x < this.SX; x++) this.column(x, z, true);
      for (let j = 0; j <= this.SZ; j++) for (let i = 0; i <= this.SX; i++) this.ch[j * (this.SX + 1) + i] = this.cornerH(i, j);
      this.blockers = new Set();       // geschlossene Türen
      this.chunks = [];
      this.dirty = new Set();
      this.NCX = Math.ceil(this.SX / this.CS); this.NCZ = Math.ceil(this.SZ / this.CS);
    }
    idx(x, y, z) { return (y * this.SZ + z) * this.SX + x; }
    inside(x, y, z) { return x >= 0 && z >= 0 && y >= 0 && x < this.SX && z < this.SZ && y < this.SY; }
    get(x, y, z) { return this.inside(x, y, z) ? this.data[(y * this.SZ + z) * this.SX + x] : 0; }
    column(x, z, noCorners) {
      const { OPAQUE, SOLID, NAT, PIN, TREE } = OW.BL, D = OW.BLOCKS, WATER = OW.B.WATER;
      let top = 0, roof = -1, leaf = -1;
      for (let y = this.SY - 1; y >= 0; y--) {
        const id = this.data[(y * this.SZ + z) * this.SX + x];
        if (!id) continue;
        if (!top) top = y;
        if (OPAQUE[id]) {
          if (D[id].leaves) { if (leaf < 0) leaf = y; } else { roof = y; break; }
        }
      }
      const k = z * this.SX + x;
      this.top[k] = top; this.roofTop[k] = roof; this.leafTop[k] = leaf;
      // Boden suchen: Pflanzen, Bäume und Wasser überspringen, unter Bauwerken weiter bis zum Grund
      let sy = 0, sk = 0, wt = -1, covered = false;
      for (let y = this.SY - 1; y >= 0; y--) {
        const id = this.data[(y * this.SZ + z) * this.SX + x];
        if (!id || TREE[id]) continue;
        if (id === WATER) { if (!covered && wt < 0) wt = y + 0.875; continue; }
        if (!SOLID[id]) continue;
        if (NAT[id]) { sy = y + 1; sk = covered ? 2 : 1; break; }
        if (PIN[id] && !covered) { sy = y + 1; sk = 2; break; }
        covered = true;
      }
      this.sY[k] = sy; this.sK[k] = sk; this.wTop[k] = wt;
      if (!noCorners) for (let j = z; j <= z + 1; j++) for (let i = x; i <= x + 1; i++) this.ch[j * (this.SX + 1) + i] = this.cornerH(i, j);
    }
    // Höhe einer Gitterecke: an Bauwerken und Belägen genau deren Höhe, sonst Mittel der weichen Nachbarsäulen
    cornerH(i, j) {
      let sum = 0, n = 0, pin = -1;
      for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
        const x = i + dx, z = j + dz;
        if (x < 0 || z < 0 || x >= this.SX || z >= this.SZ) continue;
        const k = z * this.SX + x, kind = this.sK[k];
        if (kind === 2) { if (this.sY[k] > pin) pin = this.sY[k]; } else if (kind === 1) { sum += this.sY[k]; n++; }
      }
      return pin >= 0 ? pin : n ? sum / n : 0;
    }
    // genaue Höhe der gezeichneten Geländefläche (gleiche Dreiecksteilung wie im Mesher)
    heightAt(x, z) {
      const SX = this.SX, SZ = this.SZ, CW = SX + 1;
      let i = Math.floor(x), j = Math.floor(z);
      if (i < 0) i = 0; if (j < 0) j = 0; if (i > SX - 1) i = SX - 1; if (j > SZ - 1) j = SZ - 1;
      const fx = Math.min(1, Math.max(0, x - i)), fz = Math.min(1, Math.max(0, z - j)), ch = this.ch;
      const h00 = ch[j * CW + i], h10 = ch[j * CW + i + 1], h01 = ch[(j + 1) * CW + i], h11 = ch[(j + 1) * CW + i + 1];
      if (Math.abs(h00 - h11) < Math.abs(h10 - h01)) return fx >= fz ? h00 + (h10 - h00) * fx + (h11 - h10) * fz : h00 + (h01 - h00) * fz + (h11 - h01) * fx;
      return fx + fz < 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
    }
    // wo eine Figur gezeichnet wird: auf weichem Boden folgt sie der Fläche, sonst steht sie auf dem Block
    visualY(x, y, z) {
      const xi = Math.floor(x), zi = Math.floor(z);
      if (xi < 0 || zi < 0 || xi >= this.SX || zi >= this.SZ) return y;
      const k = zi * this.SX + xi;
      if (this.sK[k] !== 1 || Math.abs(y - this.sY[k]) > 1.05) return y;
      const h = this.heightAt(x, z);
      return Math.abs(h - y) < 1.1 ? h : y;
    }
    set(x, y, z, id) {
      if (!this.inside(x, y, z)) return;
      this.data[this.idx(x, y, z)] = id;
      this.column(x, z);
      const cx = Math.floor(x / this.CS), cz = Math.floor(z / this.CS);
      this.dirty.add(cx + ',' + cz);
      const lx = x - cx * this.CS, lz = z - cz * this.CS;
      if (lx === 0 && cx > 0) this.dirty.add((cx - 1) + ',' + cz);
      if (lx === this.CS - 1 && cx < this.NCX - 1) this.dirty.add((cx + 1) + ',' + cz);
      if (lz === 0 && cz > 0) this.dirty.add(cx + ',' + (cz - 1));
      if (lz === this.CS - 1 && cz < this.NCZ - 1) this.dirty.add(cx + ',' + (cz + 1));
    }
    // Kollision: außerhalb der Welt ist eine unsichtbare Wand
    solid(x, y, z) {
      if (y < 0) return true;
      if (x < 0 || z < 0 || x >= this.SX || z >= this.SZ) return true;
      if (y >= this.SY) return false;
      if (this.blockers.size && this.blockers.has(x + ',' + y + ',' + z)) return true;
      return OW.BL.SOLID[this.data[(y * this.SZ + z) * this.SX + x]] === 1;
    }
    // Oberkante des Bodens unter (x, fromY, z)
    ground(x, z, fromY = this.SY - 1) {
      x = Math.floor(x); z = Math.floor(z);
      if (x < 0 || z < 0 || x >= this.SX || z >= this.SZ) return 0;
      const D = OW.BLOCKS;
      for (let y = Math.min(this.SY - 1, Math.floor(fromY)); y >= 0; y--) {
        const id = this.data[(y * this.SZ + z) * this.SX + x];
        if (OW.BL.SOLID[id] && !D[id].leaves) return y + 1;
        if (id === OW.B.WATER) return y + 0.875;
      }
      return 0;
    }
    surfaceBlock(x, z, fromY) {
      const y = Math.floor(this.ground(x, z, fromY) - 0.01);
      return this.get(Math.floor(x), y, Math.floor(z));
    }

    // ---------- Darstellung ----------
    createMaterials(tex, quality) {
      const T = THREE;
      const U = this.uniforms = {
        uTime: { value: 0 }, uCam: { value: new T.Vector3() }, uPlayer: { value: new T.Vector3() },
        uCutR: { value: 3.2 }, uIndoor: { value: 0 }, uCloud: { value: 0.18 }, uWind: { value: 1 },
      };
      const hook = (mat, key, opt) => {
        mat.customProgramCacheKey = () => key;
        mat.onBeforeCompile = sh => {
          Object.assign(sh.uniforms, U);
          sh.vertexShader = sh.vertexShader
            .replace('void main() {', `varying vec3 vWPos;\nuniform float uTime;\nuniform float uWind;\n${opt.sway ? 'attribute float sway;' : ''}${opt.flow ? 'attribute float flow;\nvarying float vFlow;' : ''}\nvoid main() {`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              ${opt.sway ? `{ vec4 w0 = modelMatrix * vec4(transformed, 1.0);
                float s = sway * uWind;
                transformed.x += (sin(uTime * 1.8 + w0.x * 0.55 + w0.z * 0.35) * 0.07 + sin(uTime * 4.1 + w0.z) * 0.02) * s;
                transformed.z += cos(uTime * 1.4 + w0.x * 0.45) * 0.05 * s; }` : ''}
              ${opt.flow ? `vFlow = flow;
                { vec4 w0 = modelMatrix * vec4(transformed, 1.0);
                  if (flow < 0.5) transformed.y += sin(uTime * 1.3 + w0.x * 0.7) * 0.035 + cos(uTime * 1.1 + w0.z * 0.6) * 0.035; }` : ''}`)
            .replace('#include <project_vertex>', opt.inst ? `#include <project_vertex>\nvWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;` : '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          if (opt.crown) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
            { vec3 ip = instanceMatrix[3].xyz; float s = max(0.0, position.y + 0.3) * 0.045 * uWind;
              transformed.x += sin(uTime * 1.1 + ip.x * 0.31 + ip.z * 0.17) * s; transformed.z += cos(uTime * 0.9 + ip.z * 0.29) * s * 0.8; }`);
          if (opt.flow) sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv += flow > 0.5 ? vec2(0.0, uTime * 0.55) : vec2(uTime * 0.018, uTime * 0.012);\n#endif');
          sh.fragmentShader = sh.fragmentShader
            .replace('void main() {', `varying vec3 vWPos;\nuniform vec3 uCam;\nuniform vec3 uPlayer;\nuniform float uCutR;\nuniform float uIndoor;\nuniform float uTime;\nuniform float uCloud;
              float owHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
              float owNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                return mix(mix(owHash(i), owHash(i + vec2(1, 0)), f.x), mix(owHash(i + vec2(0, 1)), owHash(i + vec2(1, 1)), f.x), f.y); }
              void main() {`)
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
              ${opt.inst ? `if (distance(vWPos, uCam) < 9.0) discard;   // Baum direkt vor der Kamera ausblenden` : ''}
              ${opt.cut ? `if (vWPos.y > uPlayer.y + 0.45) {
                vec3 cp = uPlayer + vec3(0.0, 0.9, 0.0) - uCam; float L = length(cp); vec3 dir = cp / max(L, 0.001);
                vec3 rel = vWPos - uCam; float t = dot(rel, dir);
                if (t > 0.0 && t < L - 0.7) {
                  float r = length(rel - dir * t);
                  float R = uCutR * t / L;
                  if (r < R * 0.8) discard;
                }
                if (uIndoor > 0.01 && vWPos.y > uPlayer.y + 2.35) {
                  float hd = length(vWPos.xz - uPlayer.xz);
                  if (hd < uIndoor * 13.0) discard;
                }
              }` : ''}`)
            .replace('#include <opaque_fragment>', `${opt.clouds ? `{ vec2 cq = vWPos.xz * 0.018 + vec2(uTime * 0.035, uTime * 0.017);
                float cl = owNoise(cq) * 0.65 + owNoise(cq * 2.3) * 0.35;
                outgoingLight *= 1.0 - smoothstep(0.5, 0.78, cl) * uCloud; }` : ''}
              #include <opaque_fragment>`);
          // Pflanzen: beide Seiten wie von oben beleuchtet (sonst wird die Rückseite schwarz)
          if (opt.up) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
        };
      };
      this.hook = hook;
      const opaque = new T.MeshLambertMaterial({ map: tex.atlas, vertexColors: true, emissive: new T.Color('#ffb860'), emissiveMap: tex.emissive, emissiveIntensity: 0 });
      hook(opaque, 'ow-opaque', { cut: true, clouds: true });
      const plant = new T.MeshLambertMaterial({ map: tex.atlas, vertexColors: true, alphaTest: 0.5, side: T.DoubleSide, emissive: new T.Color('#9ff0ff'), emissiveMap: tex.emissive, emissiveIntensity: 0.9 });
      hook(plant, 'ow-plant', { sway: true, cut: true, clouds: true, up: true });
      const water = new T.MeshPhongMaterial({ map: tex.water, vertexColors: true, transparent: true, opacity: 0.86, shininess: 60, specular: new T.Color('#cfe6f2'), depthWrite: false });
      hook(water, 'ow-water', { flow: true, clouds: true });
      const flame = new T.MeshBasicMaterial({ map: tex.atlas, vertexColors: true, toneMapped: false });
      hook(flame, 'ow-flame', {});
      this.mats = { opaque, plant, water, flame };
      this.quality = quality;
    }

    buildChunk(cx, cz) {
      const key = cx + ',' + cz;
      let ch = this.chunks.find(c => c.key === key);
      if (ch) { this.group.remove(ch.group); ch.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
      const out = OW.Mesher.buildChunk(this, cx, cz);
      const g = new THREE.Group();
      const meshes = {};
      for (const k of ['opaque', 'plant', 'water', 'flame']) {
        if (!out[k]) continue;
        const geo = OW.Mesher.toGeometry(out[k], k === 'plant' ? 'sway' : k === 'water' ? 'flow' : null);
        const m = new THREE.Mesh(geo, this.mats[k]);
        m.matrixAutoUpdate = false;
        if (k === 'opaque') { m.castShadow = true; m.receiveShadow = true; }
        if (k === 'plant' || k === 'water') m.receiveShadow = true;
        if (k === 'water') m.renderOrder = 2;
        if (k !== 'opaque') m.layers.set(1);   // ohne Umrisslinien, nach dem Umriss-Bild gezeichnet
        meshes[k] = m; g.add(m);
      }
      this.group.add(g);
      const rec = { key, cx, cz, group: g, meshes, x: (cx + 0.5) * this.CS, z: (cz + 0.5) * this.CS };
      if (ch) Object.assign(ch, rec); else this.chunks.push(rec);
    }

    async buildAll(scene, progress) {
      this.group = new THREE.Group();
      scene.add(this.group);
      const total = this.NCX * this.NCZ;
      let n = 0, last = performance.now();
      for (let cz = 0; cz < this.NCZ; cz++) for (let cx = 0; cx < this.NCX; cx++) {
        this.buildChunk(cx, cz);
        n++;
        if (performance.now() - last > 40) { progress(n / total); await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
      }
      progress(1);
    }

    // jedes Bild: Shader-Werte, Detailstufen, geänderte Chunks neu bauen
    update(dt, cam, focus) {
      const U = this.uniforms;
      U.uTime.value += dt;
      U.uCam.value.copy(cam.position);
      U.uPlayer.value.copy(focus);
      let n = 0;
      for (const key of this.dirty) {
        const [cx, cz] = key.split(',').map(Number);
        this.buildChunk(cx, cz);
        this.dirty.delete(key);
        if (++n >= 2) break;
      }
      const pd = this.quality.plantDist;
      for (const c of this.chunks) {
        const d = Math.hypot(c.x - focus.x, c.z - focus.z);
        if (c.meshes.plant) c.meshes.plant.visible = d < pd;
        c.group.visible = d < this.quality.viewDist + 30;
      }
    }

    dispose() {
      if (!this.group) return;
      this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      for (const m of Object.values(this.mats || {})) m.dispose();
      this.group.parent && this.group.parent.remove(this.group);
    }
  }

  OW.World = World;
})(window.OW = window.OW || {});
