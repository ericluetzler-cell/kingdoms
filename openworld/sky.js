/* Kingdoms Open World – Himmel, Licht, Tageszeit und Wetter.
   Wetter je Region (siehe regions.js): klar, bewölkt, Regen, Gewitter mit Blitz und Donner, Nebel, Schnee.
   Es wechselt alle paar Minuten weich über; Wolken dämpfen Sonne und Farben, Nebel rückt näher, Wind biegt Pflanzen.
   Sonne und Mond wandern über den Himmel, Farben von Himmel, Nebel und Licht folgen der Tageszeit.
   Fackeln und Laternen leuchten nachts: Eine feste Anzahl Punktlichter wird immer den nächsten Lichtquellen
   zugeteilt (gleich viele Lichter = keine Shader-Neuberechnung, gute Leistung). Dazu Lichthöfe, Glühwürmchen und Rauch. */
(function (OW) {
  'use strict';
  const { clamp, smooth, lerp } = OW.Noise;

  const KEYS = {
    night: { top: '#0b1633', hor: '#24375e', fog: '#1a2440', sun: '#9fb4e8', sunI: 0.85, hemiS: '#5d73b0', hemiG: '#232331', hemiI: 1.05 },
    dusk: { top: '#36588f', hor: '#f29a5c', fog: '#b88470', sun: '#ffa25c', sunI: 1.5, hemiS: '#c4a6a6', hemiG: '#4a3a30', hemiI: 0.75 },
    day: { top: '#4a8ad6', hor: '#c4e2f4', fog: '#bcd6e6', sun: '#fff0d4', sunI: 2.7, hemiS: '#d4e8ff', hemiG: '#74603e', hemiI: 1.05 },
  };
  const col = h => new THREE.Color(h);
  // Wirkung jeder Wetterart: Wolken, Regen, Nebel, Schnee, Wind, Dunkelheit, Blitze
  const WX_FX = {
    clear: { cloud: 0, rain: 0, fog: 0, snow: 0, wind: 0, dark: 0, bolt: 0 },
    cloudy: { cloud: 0.62, rain: 0, fog: 0.12, snow: 0, wind: 0.3, dark: 0.22, bolt: 0 },
    rain: { cloud: 0.88, rain: 0.72, fog: 0.34, snow: 0, wind: 0.55, dark: 0.42, bolt: 0 },
    storm: { cloud: 1, rain: 1, fog: 0.42, snow: 0, wind: 1, dark: 0.62, bolt: 1 },
    fog: { cloud: 0.5, rain: 0, fog: 1, snow: 0, wind: 0.08, dark: 0.18, bolt: 0 },
    snow: { cloud: 0.72, rain: 0, fog: 0.42, snow: 1, wind: 0.4, dark: 0.26, bolt: 0 },
  };
  const WX_NAME = { clear: 'Klar', cloudy: 'Bewölkt', rain: 'Regen', storm: 'Gewitter', fog: 'Nebel', snow: 'Schnee' };

  class Sky {
    constructor(scene, world, quality) {
      const T = THREE;
      this.scene = scene; this.world = world; this.q = quality;
      this.time = 0.31;              // 0 = Mitternacht, 0.25 = Sonnenaufgang, 0.5 = Mittag
      this.dayLen = 16 * 60;         // Sekunden für einen ganzen Tag
      this.K = {};
      for (const [k, v] of Object.entries(KEYS)) this.K[k] = Object.fromEntries(Object.entries(v).map(([a, b]) => [a, typeof b === 'string' ? col(b) : b]));
      this.cur = { top: new T.Color(), hor: new T.Color(), fog: new T.Color(), sun: new T.Color(), hemiS: new T.Color(), hemiG: new T.Color() };

      // Sonne/Mond mit Schatten
      const sun = this.sun = new T.DirectionalLight('#ffffff', 2.5);
      sun.castShadow = quality.shadows > 0;
      sun.shadow.mapSize.set(quality.shadows || 1024, quality.shadows || 1024);
      const S = this.shadowR = 44;
      Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 300 });
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.045;
      sun.shadow.radius = 2;
      sun.layers.enableAll();
      scene.add(sun); scene.add(sun.target);
      this.hemi = new T.HemisphereLight('#ffffff', '#444444', 1);
      this.hemi.layers.enableAll();
      scene.add(this.hemi);

      scene.fog = new T.Fog('#bcd6e6', 60, 160);

      // Himmelskuppel
      this.domeU = {
        uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
        uMoon: { value: new T.Vector3(0, -1, 0) }, uStars: { value: 0 },
      };
      const dome = this.dome = new T.Mesh(new T.SphereGeometry(450, 32, 16), new T.ShaderMaterial({
        uniforms: this.domeU, side: T.BackSide, depthWrite: false, fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 uTop, uHor, uSun, uSunCol, uMoon; uniform float uStars; varying vec3 vDir;
          void main(){ vec3 d = normalize(vDir); float h = d.y;
            vec3 c = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
            c = mix(c, uHor * 0.2, smoothstep(0.0, -0.5, h));
            float s = max(dot(d, uSun), 0.0);
            c += uSunCol * (pow(s, 700.0) * 4.0 + pow(s, 14.0) * 0.32 + pow(s, 3.0) * 0.08);
            float m = max(dot(d, uMoon), 0.0);
            c += vec3(0.85, 0.9, 1.0) * (pow(m, 1400.0) * 2.5 + pow(m, 40.0) * 0.08) * uStars;
            vec3 p = floor(d * 260.0); float r = fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            c += vec3(step(0.9982, r) * uStars * smoothstep(0.02, 0.25, h) * (0.6 + 0.4 * fract(r * 91.7)));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }));
      dome.renderOrder = -10; dome.frustumCulled = false;
      scene.add(dome);

      // Lichtquellen der Welt (Fackeln, Laternen, Feuer)
      this.sources = (world.gen.ent.lights || []).map(l => Object.assign({ phase: Math.random() * 10 }, l));
      const NL = quality.lights;
      this.pool = [];
      for (let i = 0; i < NL; i++) { const p = new T.PointLight('#ffb35a', 0, 13, 1.6); p.castShadow = false; p.layers.enableAll(); scene.add(p); this.pool.push(p); }
      this.assignT = 0;
      this.extraLight = null;

      // Lichthöfe um Flammen
      const glowTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(0.25, 'rgba(255,170,80,.55)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
        const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
      })();
      this.glowTex = glowTex;
      const gp = new Float32Array(this.sources.length * 3), gs = new Float32Array(this.sources.length);
      this.sources.forEach((s, i) => { gp.set([s.x, s.y + (s.kind === 'torch' ? 0.25 : 0), s.z], i * 3); gs[i] = s.kind === 'fire' ? 4.5 : s.kind === 'torch' ? 2.4 : 2; });
      const gg = new T.BufferGeometry();
      gg.setAttribute('position', new T.BufferAttribute(gp, 3));
      gg.setAttribute('size', new T.BufferAttribute(gs, 1));
      this.glowU = { uTex: { value: glowTex }, uNight: { value: 0 }, uTime: { value: 0 }, uScale: { value: 300 } };
      this.glow = new T.Points(gg, new T.ShaderMaterial({
        uniforms: this.glowU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `attribute float size; uniform float uScale, uTime; varying float vF;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = 0.85 + 0.15 * sin(uTime * 9.0 + position.x * 3.0 + position.z);
            gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform sampler2D uTex; uniform float uNight; varying float vF;
          void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(t.rgb, t.a * (0.18 + uNight * 0.75) * vF); }`,
      }));
      this.glow.frustumCulled = false;
      this.glow.layers.set(1);
      if (this.sources.length) scene.add(this.glow);

      // Glühwürmchen (nachts) und Schneeflocken (Schneeland)
      const NF = quality.particles ? 140 : 0;
      this.flies = null;
      if (NF) {
        const fp = new Float32Array(NF * 3), ph = new Float32Array(NF);
        for (let i = 0; i < NF; i++) ph[i] = Math.random() * 100;
        const fg = new T.BufferGeometry();
        fg.setAttribute('position', new T.BufferAttribute(fp, 3)); fg.setAttribute('phase', new T.BufferAttribute(ph, 1));
        this.fliesU = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 300 } };
        this.flies = new T.Points(fg, new T.ShaderMaterial({
          uniforms: this.fliesU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
          vertexShader: `attribute float phase; uniform float uTime, uScale; varying float vA;
            void main(){ vec3 p = position + vec3(sin(uTime * 0.7 + phase) * 1.2, sin(uTime * 1.3 + phase * 2.0) * 0.5, cos(uTime * 0.6 + phase) * 1.2);
              vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = 0.5 + 0.5 * sin(uTime * 3.0 + phase * 7.0);
              gl_PointSize = 0.28 * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform float uNight; varying float vA;
            void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.85, 1.0, 0.45, (1.0 - smoothstep(0.1, 0.5, d)) * vA * uNight); }`,
        }));
        this.flies.frustumCulled = false;
        this.flies.layers.set(1);
        scene.add(this.flies);
        this.fliesAt = null;
      }
      // Wetter: Anteile der Region
      const wxKey = (world.gen.region && world.gen.region.wx) || ({ snow: 'snow', desert: 'desert', swamp: 'swamp', forest: 'forest', mountain: 'peaks' })[world.gen.biome] || 'mild';
      this.wxTable = (OW.Regions && OW.Regions.WX[wxKey]) || { clear: 1 };
      this.wxKind = 'clear'; this.wxT = 200; this.flash = 0; this.boltT = 6; this.cover = 0;
      this.wx = Object.assign({}, WX_FX.clear);
      this.onThunder = null;
      // Regen: Striche, die um die Kamera fallen
      {
        const NR = quality.particles ? 1600 : 600, rp = new Float32Array(NR * 3);
        for (let i = 0; i < NR; i++) rp.set([Math.random() * 50, Math.random() * 26, Math.random() * 50], i * 3);
        const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3));
        this.rainU = { uTime: { value: 0 }, uOrigin: { value: new T.Vector3() }, uScale: { value: 300 }, uA: { value: 0 }, uWind: { value: 0 } };
        this.rain = new T.Points(rg, new T.ShaderMaterial({
          uniforms: this.rainU, transparent: true, depthWrite: false,
          vertexShader: `uniform float uTime, uScale, uWind; uniform vec3 uOrigin; varying float vF;
            void main(){ vec3 p = position; p.y = mod(p.y - uTime * 17.0, 26.0); p.x += (26.0 - p.y) * uWind * 0.18;
              p.x = mod(p.x - uOrigin.x, 50.0) + uOrigin.x - 25.0; p.z = mod(p.z - uOrigin.z, 50.0) + uOrigin.z - 25.0; p.y += uOrigin.y - 9.0;
              vec4 mv = modelViewMatrix * vec4(p, 1.0); vF = clamp(1.0 - length(mv.xyz) / 34.0, 0.0, 1.0) * smoothstep(2.5, 7.0, -mv.z);
              gl_PointSize = clamp(1.15 * uScale / -mv.z, 2.0, 30.0); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform float uA, uWind; varying float vF;
            void main(){ vec2 q = gl_PointCoord - 0.5; float x = q.x + q.y * uWind * 0.12;
              float a = (1.0 - smoothstep(0.012, 0.045, abs(x))) * (1.0 - smoothstep(0.1, 0.5, abs(q.y)));
              if (a < 0.02) discard; gl_FragColor = vec4(0.78, 0.84, 0.92, a * uA * 0.6 * vF); }`,
        }));
        this.rain.frustumCulled = false; this.rain.layers.set(1); this.rain.visible = false;
        scene.add(this.rain);
      }
      this.snow = null;
      if (world.gen.biome === 'snow' || this.wxTable.snow) {
        const NS = quality.particles ? 900 : 400, sp = new Float32Array(NS * 3);
        for (let i = 0; i < NS; i++) sp.set([Math.random() * 60, Math.random() * 30, Math.random() * 60], i * 3);
        const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
        this.snowU = { uTime: { value: 0 }, uOrigin: { value: new T.Vector3() }, uScale: { value: 300 }, uA: { value: 0 } };
        this.snow = new T.Points(sg, new T.ShaderMaterial({
          uniforms: this.snowU, transparent: true, depthWrite: false,
          vertexShader: `uniform float uTime, uScale; uniform vec3 uOrigin;
            void main(){ vec3 p = position; p.y = mod(p.y - uTime * 1.6, 30.0); p.x += sin(uTime + position.z) * 0.8;
              p.x = mod(p.x - uOrigin.x, 60.0) + uOrigin.x - 30.0; p.z = mod(p.z - uOrigin.z, 60.0) + uOrigin.z - 30.0; p.y += uOrigin.y - 8.0;
              vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = 0.16 * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
          fragmentShader: 'uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, (1.0 - smoothstep(0.2, 0.5, d)) * 0.85 * uA); }',
        }));
        this.snow.frustumCulled = false;
        this.snow.layers.set(1);
        scene.add(this.snow);
      }

      // Rauch aus Schornsteinen
      this.smokes = (world.gen.ent.smokes || []).slice();
      const NSm = quality.particles ? 160 : 0;
      this.puffs = [];
      if (NSm && this.smokes.length) {
        const pp = new Float32Array(NSm * 3), ps = new Float32Array(NSm), pa = new Float32Array(NSm);
        const pg = new T.BufferGeometry();
        pg.setAttribute('position', new T.BufferAttribute(pp, 3)); pg.setAttribute('size', new T.BufferAttribute(ps, 1)); pg.setAttribute('alpha', new T.BufferAttribute(pa, 1));
        this.smokeU = { uScale: { value: 300 }, uLight: { value: new T.Color() } };
        this.smokePts = new T.Points(pg, new T.ShaderMaterial({
          uniforms: this.smokeU, transparent: true, depthWrite: false,
          vertexShader: `attribute float size; attribute float alpha; uniform float uScale; varying float vA;
            void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform vec3 uLight; varying float vA;
            void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); if (d > 0.5) discard; gl_FragColor = vec4(uLight * vec3(0.82, 0.82, 0.85), vA * (1.0 - smoothstep(0.25, 0.5, d))); }`,
        }));
        this.smokePts.frustumCulled = false;
        this.smokePts.layers.set(1);
        scene.add(this.smokePts);
        for (let i = 0; i < NSm; i++) this.puffs.push({ life: 0, max: 1, x: 0, y: -999, z: 0, vx: 0, vz: 0 });
        this.puffT = 0;
      }
    }

    // ---------- Wetter ----------
    pickWeather() {
      const T = this.wxTable, keys = Object.keys(T).filter(k => T[k] > 0 && WX_FX[k]);
      let sum = keys.reduce((a, k) => a + T[k], 0), r = Math.random() * sum;
      for (const k of keys) { r -= T[k]; if (r <= 0) return k; }
      return keys[0] || 'clear';
    }
    setWeather(st, snap = true) {
      let kind = st && st.kind && this.wxTable[st.kind] ? st.kind : st ? this.pickWeather() : 'clear';
      if (kind === 'rain' && this.world.gen.biome === 'snow') kind = 'snow';
      this.wxKind = kind; this.wxT = st && st.t > 5 && st.kind === kind ? st.t : 140 + Math.random() * 220;
      if (snap) Object.assign(this.wx, WX_FX[kind]);
    }
    weatherState() { return { kind: this.wxKind, t: Math.round(this.wxT) }; }
    wxIcon() { const k = this.wxKind; return k === 'clear' ? (this.night > 0.5 ? '🌙' : '☀️') : k === 'cloudy' ? '☁️' : k === 'rain' ? '🌧️' : k === 'storm' ? '⛈️' : k === 'fog' ? '🌫️' : '❄️'; }
    wxName() { return WX_NAME[this.wxKind] || ''; }
    updateWeather(dt) {
      if ((this.wxT -= dt) <= 0) this.setWeather({}, false);
      const tg = WX_FX[this.wxKind], w = this.wx, k = 1 - Math.exp(-dt / 9);
      for (const key of Object.keys(tg)) w[key] += (tg[key] - w[key]) * k;
      // Blitze bei Gewitter
      this.flash *= Math.exp(-dt * 6);
      if (w.bolt > 0.6) {
        this.boltT -= dt;
        if (this.boltT <= 0) {
          this.boltT = 5 + Math.random() * 13;
          this.flash = 1;
          this.flash2 = 0.25 + Math.random() * 0.2;   // zweites Aufflackern
          if (this.onThunder) this.onThunder(0.4 + Math.random() * 2.2);
        }
        if (this.flash2 > 0) { this.flash2 -= dt; if (this.flash2 <= 0) this.flash = Math.max(this.flash, 0.7); }
      }
    }

    get hour() { return (this.time * 24) % 24; }
    get clock() { const h = this.hour; return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0'); }

    update(dt, focus, cam, viewH) {
      const T = THREE;
      // nachts läuft die Zeit etwas schneller
      const nightish = this.night > 0.5 ? 1.8 : 1;
      this.time = (this.time + dt / this.dayLen * nightish) % 1;
      const a = (this.time - 0.25) * Math.PI * 2;
      const sunDir = new T.Vector3(Math.cos(a), Math.sin(a), 0.38).normalize();
      const e = sunDir.y;
      this.elev = e;
      // Farben mischen: Nacht → Dämmerung → Tag
      const K = this.K, c = this.cur;
      const tDusk = smooth(-0.2, 0.02, e), tDay = smooth(0.05, 0.38, e);
      const mixK = (k) => {
        const v1 = K.night[k], v2 = K.dusk[k], v3 = K.day[k];
        if (typeof v1 === 'number') return lerp(lerp(v1, v2, tDusk), v3, tDay);
        return c[k].copy(v1).lerp(v2, tDusk).lerp(v3, tDay);
      };
      for (const k of ['top', 'hor', 'fog', 'sun', 'hemiS', 'hemiG']) mixK(k);
      let sunI = mixK('sunI'), hemiI = mixK('hemiI');
      // Wetter: graue Wolkendecke, Nebel, Blitz
      this.updateWeather(dt);
      const wx = this.wx, lum = 0.18 + 0.82 * smooth(-0.15, 0.3, e);
      if (wx.cloud > 0.01 || wx.fog > 0.01) {
        const gt = this._gt || (this._gt = new T.Color()), sw = this.world.gen.biome === 'swamp';
        c.top.lerp(gt.setRGB(0.42 * lum, 0.46 * lum, 0.52 * lum), wx.cloud * 0.8);
        c.hor.lerp(gt.setRGB(0.6 * lum, 0.64 * lum, 0.68 * lum), wx.cloud * 0.6 + wx.fog * 0.3);
        c.fog.lerp(sw ? gt.setRGB(0.56 * lum, 0.62 * lum, 0.52 * lum) : gt.setRGB(0.62 * lum, 0.66 * lum, 0.7 * lum), Math.max(wx.cloud * 0.55, wx.fog * 0.85));
        sunI *= 1 - 0.72 * wx.cloud;
        hemiI *= 1 - 0.36 * wx.dark;
      }
      if (this.flash > 0.02) { const f = this.flash; const wt = this._wt || (this._wt = new T.Color('#dfe6ff')); c.top.lerp(wt, f * 0.55); c.hor.lerp(wt, f * 0.45); hemiI += f * 2.2; }
      // in Höhlen: Himmel und Nebel ins Dunkle (die weggeschnittene Decke wird zur schwarzen Leere)
      const ck = this.caveK || 0;
      if (ck > 0.001) { const dk = this._dark || (this._dark = new T.Color('#08090d')); c.top.lerp(dk, ck); c.hor.lerp(dk, ck); c.fog.lerp(dk, ck * 0.9); }
      this.night = 1 - smooth(-0.18, 0.08, e);
      this.day = smooth(0.0, 0.3, e);

      // Licht kommt nachts vom Mond (gegenüber)
      const lightDir = e > -0.06 ? sunDir.clone() : new T.Vector3(-sunDir.x, -sunDir.y, 0.3).normalize();
      if (lightDir.y < 0.18) lightDir.y = 0.18, lightDir.normalize();
      const sun = this.sun;
      sun.color.copy(c.sun);
      // Übergang ohne Sprung: in der Dämmerung kurz dunkel
      const fade = smooth(0.0, 0.08, Math.abs(e + 0.03));
      sun.intensity = sunI * (e > -0.06 ? 1 : 0.9) * (0.25 + 0.75 * fade);
      this.hemi.color.copy(c.hemiS); this.hemi.groundColor.copy(c.hemiG); this.hemi.intensity = hemiI;

      // Schattenkamera folgt der Figur, auf Texelraster eingerastet (kein Flimmern)
      const size = sun.shadow.mapSize.x, texel = this.shadowR * 2 / size;
      const m = new T.Matrix4().lookAt(new T.Vector3(), lightDir.clone().negate(), new T.Vector3(0, 1, 0));
      const inv = m.clone().invert();
      const p = focus.clone().applyMatrix4(inv);
      p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel;
      p.applyMatrix4(m);
      sun.target.position.copy(p);
      sun.position.copy(p).addScaledVector(lightDir, 120);
      sun.target.updateMatrixWorld();

      const scene = this.scene;
      scene.fog.color.copy(c.fog);
      const fk = this.wx.fog;
      const fogNear = (this.q.viewDist * 0.45 + viewH * 0.4) * (1 - 0.8 * fk), fogFar = Math.max(30, (this.q.viewDist + viewH * 0.8) * (1 - 0.64 * fk));
      scene.fog.near = fogNear; scene.fog.far = fogFar;
      this.dome.position.copy(cam.position);
      const U = this.domeU;
      U.uTop.value.copy(c.top); U.uHor.value.copy(c.hor); U.uSun.value.copy(sunDir); U.uSunCol.value.copy(c.sun).multiplyScalar(smooth(-0.12, 0.05, e) * (1 - 0.92 * this.wx.cloud));
      U.uMoon.value.set(-sunDir.x, -sunDir.y, -0.2).normalize(); U.uStars.value = this.night * (1 - this.wx.cloud);

      // Fenster leuchten nachts
      this.exposure = (1.05 + this.night * 0.3) * (1 - 0.2 * this.wx.dark);
      const W = this.world.mats;
      W.opaque.emissiveIntensity = Math.max(this.night, this.wx.dark * 0.6) * 1.4;
      this.world.uniforms.uCloud.value = (0.2 + 0.25 * this.wx.cloud) * this.day;
      this.world.uniforms.uWind.value = 1 + this.wx.wind * 1.7;

      // Punktlichter den nächsten Lichtquellen zuteilen
      this.assignT -= dt;
      if (this.assignT <= 0) {
        this.assignT = 0.25;
        const fx = focus.x, fz = focus.z, fy = focus.y;
        const list = [];
        for (const s of this.sources) {
          const d = Math.abs(s.x - fx) + Math.abs(s.z - fz) + Math.abs(s.y - fy) * 0.5;
          if (d < 38) list.push([d, s]);
        }
        list.sort((a, b) => a[0] - b[0]);
        this.active = list.slice(0, this.pool.length).map(x => x[1]);
      }
      const t = this.world.uniforms.uTime.value;
      const lit = Math.max(this.night, 0.0);
      this.pool.forEach((pl, i) => {
        const s = this.active && this.active[i];
        if (!s) { pl.intensity = 0; return; }
        pl.position.set(s.x, s.y + 0.2, s.z);
        const fl = 0.86 + Math.sin(t * 11 + s.phase) * 0.07 + Math.sin(t * 23 + s.phase * 3) * 0.05;
        const indoor = s.kind === 'lantern' || s.kind === 'candle';
        const base = s.kind === 'fire' ? 14 : s.kind === 'eerie' ? 8 : indoor ? 7 : 9;
        const on = indoor || s.kind === 'fire' || s.kind === 'eerie' ? 0.55 + lit * 0.45 : lit;
        pl.intensity = base * fl * on;
        pl.distance = s.kind === 'fire' ? 16 : 12;
        pl.color.set(s.kind === 'eerie' ? '#a070ff' : s.kind === 'candle' ? '#ffcc80' : '#ffb35a');
      });

      const pxScale = window.innerHeight / (2 * Math.tan(cam.fov * Math.PI / 360));
      this.glowU.uNight.value = this.night; this.glowU.uTime.value = t; this.glowU.uScale.value = pxScale;
      if (this.flies) {
        this.fliesU.uTime.value = t; this.fliesU.uNight.value = this.night * (this.world.gen.biome === 'desert' ? 0.3 : 1); this.fliesU.uScale.value = pxScale;
        if (!this.fliesAt || Math.hypot(this.fliesAt.x - focus.x, this.fliesAt.z - focus.z) > 25) {
          this.fliesAt = { x: focus.x, z: focus.z };
          const pa = this.flies.geometry.attributes.position;
          for (let i = 0; i < pa.count; i++) {
            const x = focus.x + (Math.random() - 0.5) * 70, z = focus.z + (Math.random() - 0.5) * 70;
            pa.setXYZ(i, x, this.world.ground(x, z) + 0.6 + Math.random() * 2.2, z);
          }
          pa.needsUpdate = true;
        }
      }
      const open = 1 - (this.cover || 0);
      if (this.snow) { this.snowU.uTime.value = t; this.snowU.uOrigin.value.copy(focus); this.snowU.uScale.value = pxScale; this.snowU.uA.value = this.wx.snow * open; this.snow.visible = this.wx.snow * open > 0.02; }
      if (this.rain) { const R = this.rainU; R.uTime.value = t; R.uOrigin.value.copy(focus); R.uScale.value = pxScale; R.uA.value = this.wx.rain * open; R.uWind.value = this.wx.wind; this.rain.visible = this.wx.rain * open > 0.02; }
      if (this.smokePts) this.updateSmoke(dt, focus, pxScale);
    }

    updateSmoke(dt, focus, pxScale) {
      this.smokeU.uScale.value = pxScale;
      this.smokeU.uLight.value.copy(this.hemi.color).multiplyScalar(0.35 + this.day * 0.55).add(new THREE.Color(0.1, 0.1, 0.12));
      const near = this.smokes.filter(s => Math.abs(s.x - focus.x) + Math.abs(s.z - focus.z) < 70);
      this.puffT -= dt;
      if (near.length && this.puffT <= 0) {
        this.puffT = 0.35 / near.length;
        const s = near[Math.floor(Math.random() * near.length)];
        const p = this.puffs.find(q => q.life <= 0);
        if (p) Object.assign(p, { life: 1, max: 5 + Math.random() * 3, x: s.x + (Math.random() - 0.5) * 0.3, y: s.y, z: s.z + (Math.random() - 0.5) * 0.3, vx: 0.25 + Math.random() * 0.2, vz: 0.1 });
      }
      const g = this.smokePts.geometry, P = g.attributes.position, Sz = g.attributes.size, A = g.attributes.alpha;
      this.puffs.forEach((p, i) => {
        if (p.life > 0) {
          p.life -= dt / p.max;
          p.x += p.vx * dt; p.z += p.vz * dt; p.y += 0.9 * dt;
          const age = 1 - p.life;
          P.setXYZ(i, p.x, p.y, p.z); Sz.setX(i, 0.5 + age * 2.4); A.setX(i, Math.min(1, age * 6) * p.life * 0.5);
        } else A.setX(i, 0);
      });
      P.needsUpdate = true; Sz.needsUpdate = true; A.needsUpdate = true;
    }

    dispose() {
      const s = this.scene;
      for (const o of [this.sun, this.sun.target, this.hemi, this.dome, this.glow, this.flies, this.snow, this.rain, this.smokePts, ...this.pool]) if (o) { s.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }
      if (this.sun.shadow && this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      this.glowTex.dispose();
      s.fog = null;
    }
  }

  OW.Sky = Sky;
})(window.OW = window.OW || {});
