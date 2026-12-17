/* Kingdoms Open World – Bewohner und Tiere.
   NPCs folgen einem Tagesablauf: tagsüber Arbeit (Schmied hämmert, Bauern ernten, Händler stehen am Stand),
   abends ins Gasthaus, nachts nach Hause. Wachen patrouillieren. Wege findet ein A*-Suchlauf über ein Laufraster.
   Weit entfernte Figuren werden versteckt und seltener berechnet (Detailstufen). */
(function (OW) {
  'use strict';

  // Laufraster: Höhe, auf der man in jeder Säule steht (−1 = nicht begehbar)
  class WalkGrid {
    constructor(world, gen) {
      const { SX, SZ } = world;
      this.SX = SX; this.SZ = SZ; this.world = world;
      this.y = new Int16Array(SX * SZ).fill(-1);
      const SOL = OW.BL.SOLID, D = world.data, SY = world.SY, SXZ = SX * SZ;
      for (let z = 1; z < SZ - 1; z++) for (let x = 1; x < SX - 1; x++) {
        const k = z * SX + x, h = gen.H[k];
        if (h < 1 || h >= SY - 3) continue;
        const b = D[h * SXZ + k];
        if (!SOL[b] || b === OW.B.WATER) continue;
        if (SOL[D[(h + 1) * SXZ + k]] || SOL[D[(h + 2) * SXZ + k]]) continue;
        if (D[(h + 1) * SXZ + k] === OW.B.WATER) continue;
        this.y[k] = h + 1;
      }
      const N = SX * SZ;
      this.g = new Float32Array(N); this.came = new Int32Array(N); this.stamp = new Uint32Array(N); this.closed = new Uint32Array(N); this.run = 0;
    }
    ok(x, z) { return x > 0 && z > 0 && x < this.SX - 1 && z < this.SZ - 1 && this.y[z * this.SX + x] >= 0; }
    at(x, z) { x = Math.floor(x); z = Math.floor(z); return this.ok(x, z) ? this.y[z * this.SX + x] : -1; }
    nearest(x, z, r = 4) {
      x = Math.floor(x); z = Math.floor(z);
      if (this.ok(x, z)) return [x, z];
      for (let d = 1; d <= r; d++) for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === d && this.ok(x + dx, z + dz)) return [x + dx, z + dz];
      return null;
    }
    path(sx, sz, tx, tz, maxN = 14000) {
      const s = this.nearest(sx, sz), t = this.nearest(tx, tz);
      if (!s || !t) return null;
      const SX = this.SX, start = s[1] * SX + s[0], goal = t[1] * SX + t[0];
      if (start === goal) return [{ x: t[0] + 0.5, z: t[1] + 0.5 }];
      const run = ++this.run, g = this.g, came = this.came, stamp = this.stamp, closed = this.closed, Y = this.y;
      const heap = [], hf = [];
      const push = (k, f) => { heap.push(k); hf.push(f); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p; } };
      const pop = () => {
        const top = heap[0], last = heap.pop(), lf = hf.pop();
        if (heap.length) { heap[0] = last; hf[0] = lf; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m; } }
        return top;
      };
      const H = k => { const dx = Math.abs(k % SX - t[0]), dz = Math.abs(Math.floor(k / SX) - t[1]); return Math.max(dx, dz) + 0.41 * Math.min(dx, dz); };
      g[start] = 0; stamp[start] = run; came[start] = -1; push(start, H(start));
      let n = 0, found = false;
      while (heap.length && n++ < maxN) {
        const k = pop();
        if (closed[k] === run) continue;
        closed[k] = run;
        if (k === goal) { found = true; break; }
        const x = k % SX, z = (k - x) / SX, yk = Y[k];
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = x + dx, nz = z + dz;
          if (!this.ok(nx, nz)) continue;
          const nk = nz * SX + nx;
          if (Math.abs(Y[nk] - yk) > 1) continue;
          if (dx && dz && (!this.ok(x + dx, z) || !this.ok(x, z + dz) || Math.abs(Y[z * SX + x + dx] - yk) > 1 || Math.abs(Y[(z + dz) * SX + x] - yk) > 1)) continue;
          const cost = g[k] + (dx && dz ? 1.414 : 1) + (Y[nk] !== yk ? 0.5 : 0);
          if (stamp[nk] !== run || cost < g[nk]) { stamp[nk] = run; g[nk] = cost; came[nk] = k; push(nk, cost + H(nk)); }
        }
      }
      if (!found) return null;
      const out = [];
      for (let k = goal; k !== -1; k = came[k]) out.push({ x: k % SX + 0.5, z: Math.floor(k / SX) + 0.5 });
      out.reverse();
      // Zwischenpunkte auf geraden Strecken weglassen
      const simp = [out[0]];
      for (let i = 1; i < out.length - 1; i++) {
        const a = simp[simp.length - 1], b = out[i + 1];
        if (!this.line(a, b)) simp.push(out[i]);
      }
      simp.push(out[out.length - 1]);
      return simp;
    }
    line(a, b) {
      const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d * 3);
      let py = this.at(a.x, a.z);
      for (let i = 1; i <= n; i++) {
        const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
        for (const [ox, oz] of [[0.28, 0.28], [-0.28, 0.28], [0.28, -0.28], [-0.28, -0.28]]) { if (this.at(x + ox, z + oz) < 0) return false; }
        const y = this.at(x, z);
        if (y < 0 || Math.abs(y - py) > 1) return false;
        py = y;
      }
      return true;
    }
  }

  const ROLE_SPEED = { child: 2.5, guard: 1.6, captain: 1.5, farmer: 1.5, villager: 1.5, merchant: 1.4, elder: 1.1, hermit: 1.1 };

  class NPC {
    constructor(def, fig, sys, i) {
      this.def = def; this.fig = fig; this.sys = sys; this.i = i;
      this.name = def.name; this.title = def.title; this.role = def.role;
      const p = this.spawnPoint();
      this.pos = new THREE.Vector3(p.x, sys.grid.at(p.x, p.z) > 0 ? sys.grid.at(p.x, p.z) : sys.world.ground(p.x, p.z), p.z);
      if (def.y) this.pos.y = def.y;
      this.yaw = Math.random() * 6.28; this.path = null; this.goal = null; this.wait = Math.random() * 3; this.hidden = false;
      this.talking = false; this.think = Math.random() * 2; this.speed = 0; this.patrolI = 0; this.lastGoalKey = '';
      this.marker = null; this.far = false;
      fig.root.position.copy(this.pos);
    }
    spawnPoint() {
      const d = this.def;
      if (d.work) return d.work;
      if (d.patrol) return d.patrol[0];
      if (d.anchor) return { x: d.anchor.x + (Math.random() - 0.5) * 10, z: d.anchor.z + (Math.random() - 0.5) * 10 };
      const v = this.sys.gen.village;
      return { x: v.x + (Math.random() - 0.5) * 16, z: v.z + (Math.random() - 0.5) * 16 };
    }
    // Wohin will diese Figur gerade?
    goalFor(hour) {
      const d = this.def, S = this.sys, v = S.gen.village;
      const night = hour >= 22 || hour < 6, evening = hour >= 19 && hour < 22;
      const homeIn = d.home && d.home.inside;
      if (d.y) return { x: d.work.x, z: d.work.z, act: d.act === 'stand' ? 'idle' : d.act, key: 'work' };
      // Bürger eines fremden Reichs: bleiben in ihrem Dorf, verstecken sich bei Krieg und nachts
      if (d.kingdom) {
        const war = S.kwar && S.kwar[d.kingdom];
        if ((war || night) && homeIn) return { x: homeIn.x, z: homeIn.z, act: 'idle', key: 'sleep', hide: true };
        if (this.wanderGoal && S.time < this.wanderUntil) return this.wanderGoal;
        const a = d.anchor, opts = [];
        for (let i = 0; i < 3; i++) opts.push({ x: a.x + Math.cos(this.i * 1.3 + i * 2.1) * (3 + i * 3), z: a.z + Math.sin(this.i * 1.7 + i * 2.1) * (3 + i * 3) });
        if (d.home && d.home.front) opts.push(d.home.front);
        const o = opts[Math.floor(Math.random() * opts.length)];
        this.wanderGoal = { x: o.x + (Math.random() - 0.5) * 2, z: o.z + (Math.random() - 0.5) * 2, act: Math.random() < 0.4 ? 'talk' : 'idle', key: 'wander' + Math.random() };
        this.wanderUntil = S.time + 10 + Math.random() * 18;
        return this.wanderGoal;
      }
      if (d.guard) {
        if (d.patrol) { const p = d.patrol[this.patrolI % d.patrol.length]; return { x: p.x, z: p.z, act: 'idle', key: 'patrol' + this.patrolI, patrol: true, stay: 4 + Math.random() * 6 }; }
        return { x: d.work.x, z: d.work.z, act: 'idle', key: 'post', face: d.face };
      }
      if (night && homeIn && d.role !== 'lord' && d.role !== 'innkeeper') return { x: homeIn.x, z: homeIn.z, act: 'idle', key: 'sleep', hide: true };
      // bei Regen bleiben Kinder und Bürger lieber drinnen
      if (S.rain && homeIn && (d.role === 'villager' || d.role === 'child') && this.i % 3) return { x: homeIn.x, z: homeIn.z, act: 'idle', key: 'rain', hide: true };
      if (evening && S.tavern && ['villager', 'farmer', 'smith', 'miner', 'merchant', 'fisher', 'elder'].includes(d.role)) {
        const seats = S.tavern.seats || [], k = this.i % (seats.length + 3);
        if (k < seats.length) return { x: seats[k].x, z: seats[k].z, act: 'sit', key: 'tavern' };
        const b = S.tavern.spot || S.tavern.inside;
        return { x: b.x + (k - seats.length - 1) * 1.2, z: b.z, act: 'talk', key: 'tavern' };
      }
      if (d.work && d.act !== 'wander') {
        if (d.act === 'farm' && d.field) {
          const f = d.field, t = Math.floor(S.time / 9 + this.i) % 4;
          const x = f.x0 + 1.5 + ((f.x1 - f.x0 - 2) * [0.1, 0.4, 0.7, 0.9][t]);
          return { x, z: f.z0 - 1.2 + (t % 2 ? f.z1 - f.z0 + 2.4 : 0), act: 'farm', key: 'farm' + t };
        }
        return { x: d.work.x, z: d.work.z, act: d.act === 'stand' ? 'idle' : d.act, key: 'work' };
      }
      // Umherschlendern: Platz, Brunnen, Marktstände, eigene Haustür
      if (this.wanderGoal && S.time < this.wanderUntil) return this.wanderGoal;
      const opts = [];
      for (let i = 0; i < 4; i++) opts.push({ x: v.x + Math.cos(this.i + i * 1.7) * (4 + i * 2), z: v.z + Math.sin(this.i * 2 + i) * (4 + i * 2) });
      if (d.home && d.home.front) opts.push(d.home.front);
      for (const st of S.gen.blds.stalls || []) opts.push({ x: st.inside.x, z: st.inside.z + 2 });
      const roadPt = S.randomRoadPoint();
      if (roadPt) opts.push(roadPt);
      const o = opts[Math.floor(Math.random() * opts.length)];
      this.wanderGoal = { x: o.x + (Math.random() - 0.5) * 2, z: o.z + (Math.random() - 0.5) * 2, act: d.child ? 'idle' : Math.random() < 0.4 ? 'talk' : 'idle', key: 'wander' + Math.random() };
      this.wanderUntil = S.time + 12 + Math.random() * 20;
      return this.wanderGoal;
    }
    update(dt, hour, player) {
      const S = this.sys, fig = this.fig;
      const dp = Math.hypot(this.pos.x - player.pos.x, this.pos.z - player.pos.z);
      this.dist = dp;
      this.far = dp > S.lodDist;
      // weit weg: seltener rechnen
      if (this.far) { this.slow = (this.slow || 0) + dt; if (this.slow < 0.5) return; dt = this.slow; this.slow = 0; }
      if (this.talking) {
        this.yaw = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
        fig.setAction('talk');
        this.animate(dt, 0);
        return;
      }
      this.think -= dt;
      if (this.think <= 0) {
        this.think = 1.5 + Math.random();
        const g = this.goalFor(hour);
        if (!this.goal || g.key !== this.goal.key) {
          this.goal = g; this.path = null; this.arrived = false;
          if (this.hidden && !g.hide) { this.hidden = false; const f = this.def.home && this.def.home.front; if (f) { this.pos.set(f.x, S.grid.at(f.x, f.z), f.z); } }
        }
      }
      const g = this.goal;
      let speed = 0;
      if (g && !this.hidden) {
        const dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 0.6 && !this.arrived) {
          if (!this.path) {
            this.path = S.grid.path(this.pos.x, this.pos.z, g.x, g.z) || [];
            if (!this.path.length) { this.arrived = true; }
          }
          const next = this.path[0];
          if (next) {
            const nx = next.x - this.pos.x, nz = next.z - this.pos.z, nd = Math.hypot(nx, nz);
            if (nd < 0.35) this.path.shift();
            else {
              speed = ROLE_SPEED[this.role] || 1.4;
              if (g.patrol) speed = 1.5;
              const st = Math.min(nd, speed * dt);
              this.pos.x += nx / nd * st; this.pos.z += nz / nd * st;
              this.yaw = Math.atan2(nx, nz);
              S.touchDoor(this.pos.x, this.pos.z);
            }
          } else this.arrived = true;
          if (this.path && !this.path.length) this.arrived = true;
          if (fig.action !== 'idle' && fig.action !== 'wave') fig.setAction('idle');
        } else {
          this.arrived = true;
          if (g.hide) { this.hidden = true; }
          else {
            if (g.act && g.act !== 'idle') fig.setAction(g.act);
            else if (fig.action !== 'wave') fig.setAction('idle');
            if ((g.act === 'fish' || g.act === 'hammer' || g.act === 'sit') && this.faceYaw != null) this.yaw = this.faceYaw != null ? this.faceYaw : this.yaw;
            if (g.patrol) { this.waitT = (this.waitT || 0) + dt; if (this.waitT > (g.stay || 5)) { this.waitT = 0; this.patrolI++; this.think = 0; } }
            // Spieler in der Nähe: hinschauen und manchmal winken
            if (dp < 5 && !player.frozen) {
              const want = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
              if (g.act === 'idle' || !g.act) this.yaw = want;
              if (!this.waved && dp < 4) { this.waved = true; if (Math.random() < 0.5) fig.setAction('wave', 1.4); S.onGreet(this); }
            } else if (dp > 9) this.waved = false;
          }
        }
        const gy = S.grid.at(this.pos.x, this.pos.z);
        if (gy > 0 && !this.def.y) this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-dt * 12));
      }
      this.animate(dt, speed);
    }
    animate(dt, speed) {
      const fig = this.fig;
      fig.root.visible = !this.hidden && this.dist < this.sys.viewDist;
      fig.root.position.copy(this.pos);
      if (!this.def.y) fig.root.position.y = this.sys.world.visualY(this.pos.x, this.pos.y, this.pos.z);
      if (!fig.root.visible || this.far) return;
      fig.update(dt, { speed, grounded: true, vy: 0, yaw: this.yaw, lookAround: speed < 0.1 });
    }
  }

  class Animal {
    constructor(def, fig, sys) {
      this.def = def; this.fig = fig; this.sys = sys; this.kind = def.kind;
      this.pos = new THREE.Vector3(def.x, 0, def.z);
      const n = sys.grid.nearest(def.x, def.z, 8);
      if (n) this.pos.set(n[0] + 0.5, sys.grid.at(n[0] + 0.5, n[1] + 0.5), n[1] + 0.5);
      this.yaw = Math.random() * 6.28; this.target = null; this.wait = Math.random() * 4; this.speed = 0;
      this.spec = OW.Character.ANIMALS[def.kind];
    }
    update(dt, player) {
      const S = this.sys, fig = this.fig, A = this.spec;
      const dp = Math.hypot(this.pos.x - player.pos.x, this.pos.z - player.pos.z);
      this.dist = dp;
      if (dp > S.lodDist) { fig.root.visible = false; return; }
      let speed = 0;
      // Hund folgt dem Spieler, Hühner und Hasen flüchten vor Rennenden
      if (this.kind === 'dog' && dp < 14 && dp > 2.6) { this.target = { x: player.pos.x - Math.sin(player.yaw) * 1.5, z: player.pos.z - Math.cos(player.yaw) * 1.5 }; this.run = dp > 5; }
      else if ((this.kind === 'chicken' || this.kind === 'rabbit' || this.kind === 'deer') && dp < (this.kind === 'deer' ? 9 : 3.5) && (player.speed > 5 || this.kind === 'deer')) {
        const ax = this.pos.x - player.pos.x, az = this.pos.z - player.pos.z, al = Math.hypot(ax, az) || 1;
        this.target = { x: this.pos.x + ax / al * 5, z: this.pos.z + az / al * 5 }; this.run = true; this.wait = 0;
      }
      if (!this.target) {
        this.wait -= dt;
        if (this.wait <= 0) {
          const z = this.def.zone, a = Math.random() * 6.28, r = Math.random() * (z ? z.r : 8);
          this.target = { x: (z ? z.x : this.pos.x) + Math.cos(a) * r, z: (z ? z.z : this.pos.z) + Math.sin(a) * r };
          this.run = false;
        }
        if (this.kind === 'sheep' || this.kind === 'cow' || this.kind === 'deer') fig.setAction(this.wait > 1.5 && Math.sin(this.wait * 0.7 + this.pos.x) > 0 ? 'graze' : 'idle');
      } else {
        const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.4) { this.target = null; this.wait = 2 + Math.random() * 6; }
        else {
          speed = A.speed * (this.run ? 2.2 : 0.6);
          if (this.kind === 'dog') speed = this.run ? 5.5 : 2.2;
          const st = Math.min(d, speed * dt), nx = this.pos.x + dx / d * st, nz = this.pos.z + dz / d * st;
          const ny = S.grid.at(nx, nz), cy = S.grid.at(this.pos.x, this.pos.z);
          if (ny > 0 && Math.abs(ny - cy) <= 1) { this.pos.x = nx; this.pos.z = nz; this.yaw = Math.atan2(dx, dz); }
          else { this.target = null; this.wait = 0.5; speed = 0; }
        }
        fig.setAction(this.kind === 'dog' && dp < 4 ? 'wag' : 'idle');
      }
      if (this.kind === 'dog' && dp <= 2.6) fig.setAction('wag');
      const gy = S.grid.at(this.pos.x, this.pos.z);
      if (gy > 0) this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-dt * 12));
      fig.root.visible = dp < S.viewDist;
      fig.root.position.copy(this.pos);
      fig.root.position.y = S.world.visualY(this.pos.x, this.pos.y, this.pos.z);
      fig.update(dt, { speed, yaw: this.yaw });
    }
  }

  class Population {
    constructor(world, gen, scene, opts) {
      this.world = world; this.gen = gen; this.scene = scene;
      this.grid = new WalkGrid(world, gen);
      this.time = 0;
      this.lodDist = opts.lodDist || 70; this.viewDist = opts.viewDist || 90;
      this.tavern = gen.blds.tavern || null;
      this.onGreet = opts.onGreet || (() => {});
      this.touchDoor = opts.touchDoor || (() => {});
      const r = OW.Noise.rng(gen.seed + 99);
      this.npcs = gen.ent.npcs.map((d, i) => {
        const fig = OW.Character.createHuman(d.role, r, d.color || opts.realmColor, { female: d.female, crown: d.crown });
        scene.add(fig.root);
        const n = new NPC(d, fig, this, i);
        if (d.role === 'fisher' && gen.blds.dock) { const dk = gen.blds.dock; n.faceYaw = Math.atan2(dk.end.x - dk.start.x, dk.end.z - dk.start.z); }
        if (d.role === 'smith' && gen.blds.smithy) n.faceYaw = Math.atan2(gen.blds.smithy.anvil.x - gen.blds.smithy.spot.x, gen.blds.smithy.anvil.z - gen.blds.smithy.spot.z) || 0;
        if (d.role === 'lord' && gen.blds.castle) { n.faceYaw = gen.blds.castle.facing === 2 ? 0 : Math.PI; n.def.act = 'sit'; }
        return n;
      });
      this.animals = gen.ent.animals.map(d => { const fig = OW.Character.createAnimal(d.kind); scene.add(fig.root); return new Animal(d, fig, this); });
      // Wegpunkte zum Umherschlendern: Straßen im Dorf
      this.roadPts = [];
      const v = gen.village;
      for (let i = 0; i < 400 && this.roadPts.length < 60; i++) {
        const x = v.x + (Math.random() - 0.5) * v.r * 1.6, z = v.z + (Math.random() - 0.5) * v.r * 1.6;
        const b = world.surfaceBlock(x, z, this.grid.at(x, z));
        if (this.grid.at(x, z) > 0 && (b === OW.B.PATH || b === OW.B.PLAZA)) this.roadPts.push({ x, z });
      }
    }
    randomRoadPoint() { return this.roadPts.length ? this.roadPts[Math.floor(Math.random() * this.roadPts.length)] : null; }
    update(dt, hour, player) {
      this.time += dt;
      for (const n of this.npcs) n.update(dt, hour, player);
      for (const a of this.animals) a.update(dt, player);
      // niemand läuft durch den Spieler hindurch
      for (const n of this.npcs) {
        if (n.hidden || n.dist > 2) continue;
        const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.75 && d > 0.001 && Math.abs(player.pos.y - n.pos.y) < 1.5) { player.vel.x += dx / d * (0.75 - d) * 20; player.vel.z += dz / d * (0.75 - d) * 20; }
      }
    }
    nearestNPC(p, r = 2.6) {
      let best = null, bd = r;
      for (const n of this.npcs) { if (n.hidden) continue; const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z); if (d < bd && Math.abs(n.pos.y - p.y) < 2) { bd = d; best = n; } }
      return best;
    }
    find(role) { return this.npcs.find(n => n.role === role && !n.def.kingdom); }
    dispose() { for (const n of [...this.npcs, ...this.animals]) { this.scene.remove(n.fig.root); n.fig.dispose(); } }
  }

  OW.Population = Population; OW.WalkGrid = WalkGrid;
})(window.OW = window.OW || {});
