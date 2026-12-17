/* Kingdoms Open World – Eingabe, Spielfigur und Kamera.
   WASD läuft relativ zur Kamera, Shift sprintet, Leertaste springt. Einzelne Stufen steigt die Figur von selbst hinauf
   (weich, ohne Ruckeln), im Wasser schwimmt sie. Die Kamera schaut schräg von oben (wie in Minecraft Dungeons),
   folgt weich und lässt sich mit der Maus drehen, neigen und mit dem Mausrad zoomen. */
(function (OW) {
  'use strict';
  const { clamp } = OW.Noise;

  class Input {
    constructor(el) {
      this.el = el; this.keys = new Set(); this.dx = 0; this.dy = 0; this.wheel = 0; this.pressed = new Set();
      this.locked = false; this.drag = null; this.sens = 1; this.invertY = false;
      this.mb = [false, false, false]; this.move = null; this.touchSprint = false;   // Maustasten gehalten, Joystick (Touch)
      this.onKey = e => {
        if (e.target && e.target.matches && e.target.matches('input, textarea')) return;
        const k = e.code;
        if (e.type === 'keydown') { if (!this.keys.has(k)) this.pressed.add(k); this.keys.add(k); }
        else this.keys.delete(k);
        if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
        e.stopPropagation();
      };
      this.onMove = e => {
        if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; }
        else if (this.drag) { this.dx += e.clientX - this.drag.x; this.dy += e.clientY - this.drag.y; this.drag = { x: e.clientX, y: e.clientY }; }
      };
      this.onDown = e => { if (e.pointerType === 'touch') return; if (e.button === 0) this.clicked = true; if (e.button < 3) this.mb[e.button] = true; if (!this.locked && e.button === 2) this.drag = { x: e.clientX, y: e.clientY }; };
      this.onUp = e => { this.drag = null; if (e && e.button < 3) this.mb[e.button] = false; };
      this.onWheel = e => { this.wheel += e.deltaY; e.preventDefault(); };
      this.onLock = () => { this.locked = document.pointerLockElement === el; };
      this.onBlur = () => { this.keys.clear(); this.mb.fill(false); };
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('keyup', this.onKey, true);
      window.addEventListener('mousemove', this.onMove);
      el.addEventListener('mousedown', this.onDown);
      window.addEventListener('mouseup', this.onUp);
      el.addEventListener('wheel', this.onWheel, { passive: false });
      el.addEventListener('contextmenu', e => e.preventDefault());
      document.addEventListener('pointerlockchange', this.onLock);
      window.addEventListener('blur', this.onBlur);
    }
    down(...codes) { return codes.some(c => this.keys.has(c)); }
    hit(code) { if (this.pressed.has(code)) { this.pressed.delete(code); return true; } return false; }
    endFrame() { this.dx = 0; this.dy = 0; this.wheel = 0; this.pressed.clear(); }
    lock() { if (!this.locked && this.el.requestPointerLock) { try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { const q = this.el.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* egal */ } }); } catch (e) { /* egal */ } } }
    unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
    dispose() {
      window.removeEventListener('keydown', this.onKey, true);
      window.removeEventListener('keyup', this.onKey, true);
      window.removeEventListener('mousemove', this.onMove);
      window.removeEventListener('mouseup', this.onUp);
      document.removeEventListener('pointerlockchange', this.onLock);
      window.removeEventListener('blur', this.onBlur);
      this.unlock();
    }
  }

  const R = 0.3, HGT = 1.75;

  class Player {
    constructor(world, fig, spawn) {
      this.world = world; this.fig = fig;
      this.pos = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
      this.vel = new THREE.Vector3();
      this.yaw = spawn.yaw || 0;
      this.grounded = false; this.swim = false; this.coyote = 0; this.stepOffset = 0;
      this.speed = 0; this.sprint = false; this.stepT = 0; this.landT = 0;
      this.frozen = false;
      this.events = [];
    }
    collides(x, y, z) {
      const W = this.world;
      const x0 = Math.floor(x - R), x1 = Math.floor(x + R - 1e-6), z0 = Math.floor(z - R), z1 = Math.floor(z + R - 1e-6);
      const y0 = Math.floor(y), y1 = Math.floor(y + HGT - 1e-6);
      for (let by = y0; by <= y1; by++) for (let bz = z0; bz <= z1; bz++) for (let bx = x0; bx <= x1; bx++) if (W.solid(bx, by, bz)) return true;
      return false;
    }
    noStepAt(x, y, z) {
      const W = this.world, NS = OW.BL.NOSTEP;
      const by = Math.floor(y);
      for (let bz = Math.floor(z - R); bz <= Math.floor(z + R - 1e-6); bz++) for (let bx = Math.floor(x - R); bx <= Math.floor(x + R - 1e-6); bx++) if (NS[W.get(bx, by, bz)]) return true;
      return false;
    }
    tryStep(nx, nz) {
      const y = this.pos.y;
      const target = Math.floor(y + 0.001) + 1;
      const rise = target - y;
      if (rise > (this.swim ? 1.3 : 1.05) || rise <= 0) return false;
      if (!this.grounded && !this.swim && this.vel.y < -6) return false;
      if (this.noStepAt(nx, y + 0.01, nz)) return false;
      if (this.collides(nx, target, nz) || this.collides(this.pos.x, target, this.pos.z)) return false;
      this.pos.y = target; this.stepOffset -= rise;
      if (this.vel.y < 0) this.vel.y = 0;
      return true;
    }

    update(dt, input, camYaw, ui) {
      const W = this.world;
      // steckt die Figur in einem Block fest (alter Spielstand, Ladefehler)? Dann zur nächsten freien Stelle
      if (this.collides(this.pos.x, this.pos.y, this.pos.z)) this.unstick();
      let f = 0, r = 0;
      if (!this.frozen) {
        if (input.down('KeyW', 'ArrowUp')) f += 1;
        if (input.down('KeyS', 'ArrowDown')) f -= 1;
        if (input.down('KeyD')) r += 1;
        if (input.down('KeyA')) r -= 1;
        if (input.move) { r += input.move.x; f -= input.move.y; }
      }
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      let mx = fx * f + rx * r, mz = fz * f + rz * r;
      const ml = Math.hypot(mx, mz);
      if (ml > 0) { mx /= ml; mz /= ml; }
      // Joystick: wenig auslenken = langsam gehen
      const analog = input.move && !this.frozen ? Math.max(0.3, Math.min(1, input.move.m * 1.25)) : 1;
      // Wasser?
      const feetBlock = W.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.5), Math.floor(this.pos.z));
      const wasSwim = this.swim;
      this.swim = feetBlock === OW.B.WATER && W.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.1), Math.floor(this.pos.z)) === OW.B.WATER;
      if (this.swim && !wasSwim) this.events.push('splash');
      this.sprint = !this.frozen && (input.down('ShiftLeft', 'ShiftRight') || input.touchSprint) && ml > 0 && !this.swim && !this.noSprint;
      const maxV = (this.swim ? 2.6 : this.sprint ? 7.6 : 4.4 * analog) * (this.speedMul || 1) * (this.moveMul || 1);
      const acc = this.grounded || this.swim ? 16 : 5;
      const k = 1 - Math.exp(-acc * dt);
      this.vel.x += (mx * maxV - this.vel.x) * k;
      this.vel.z += (mz * maxV - this.vel.z) * k;
      // Kampf: Ausweichrolle und Vorwärtsschritt im Schlag, Blick zum Gegner
      if (this.dash) { this.vel.x = this.dash.x; this.vel.z = this.dash.z; }
      if (this.yawLock != null) this.yaw = this.yawLock;
      else if (ml > 0) this.yaw = Math.atan2(mx, mz);

      // Springen (kurz nach dem Verlassen einer Kante geht es noch)
      this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
      if (!this.frozen && input.hit('Space')) this.jumpQ = 0.15;
      this.jumpQ = Math.max(0, (this.jumpQ || 0) - dt);
      const wasGrounded = this.grounded;
      let jumped = false;
      if (this.jumpQ > 0 && (this.coyote > 0 || this.swim)) {
        this.vel.y = this.swim ? 5.5 : 8.7; this.grounded = false; this.coyote = 0; this.jumpQ = 0; jumped = true;
        if (!this.swim) this.events.push('jump');
      }
      if (this.swim) {
        // Auftrieb: Kopf über Wasser halten
        let surf = Math.floor(this.pos.y);
        while (W.get(Math.floor(this.pos.x), surf + 1, Math.floor(this.pos.z)) === OW.B.WATER && surf < W.SY) surf++;
        const want = surf + 0.875 - 1.25;
        this.vel.y += ((want - this.pos.y) * 6 - this.vel.y) * Math.min(1, dt * 4);
      } else this.vel.y -= 26 * dt;
      this.vel.y = Math.max(this.vel.y, -30);

      // Bewegung Achse für Achse, mit Stufen
      const steps = Math.ceil(Math.max(Math.abs(this.vel.x), Math.abs(this.vel.z), Math.abs(this.vel.y)) * dt / 0.4) || 1;
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        let nx = this.pos.x + this.vel.x * sdt;
        if (!this.collides(nx, this.pos.y, this.pos.z)) this.pos.x = nx;
        else if (this.tryStep(nx, this.pos.z)) this.pos.x = nx;
        else this.vel.x = 0;
        let nz = this.pos.z + this.vel.z * sdt;
        if (!this.collides(this.pos.x, this.pos.y, nz)) this.pos.z = nz;
        else if (this.tryStep(this.pos.x, nz)) this.pos.z = nz;
        else this.vel.z = 0;
        const ny = this.pos.y + this.vel.y * sdt;
        if (!this.collides(this.pos.x, ny, this.pos.z)) { this.pos.y = ny; this.grounded = false; }
        else {
          if (this.vel.y < 0) {
            const land = Math.floor(ny) + 1;
            if (!this.grounded && this.vel.y < -9) this.events.push('land');
            this.pos.y = this.collides(this.pos.x, land, this.pos.z) ? this.pos.y : land;
            this.grounded = true;
          }
          this.vel.y = 0;
        }
      }
      // Bodenkontakt prüfen (für Rampen nach unten)
      if (this.grounded && !this.collides(this.pos.x, this.pos.y - 0.05, this.pos.z)) this.grounded = false;
      // eine Stufe hinunter: nicht fallen, sondern weitergehen (der Boden ist ja eine sanfte Schräge)
      if (wasGrounded && !this.grounded && !jumped && !this.swim && this.vel.y <= 0.01) {
        const y1 = Math.floor(this.pos.y + 0.01) - 1;
        if (this.pos.y - y1 <= 1.05 && !this.collides(this.pos.x, y1, this.pos.z) && this.collides(this.pos.x, y1 - 0.05, this.pos.z)) {
          this.stepOffset += this.pos.y - y1; this.pos.y = y1; this.vel.y = 0; this.grounded = true;
        }
      }
      if (this.pos.y < -10) { const g = W.ground(this.pos.x, this.pos.z); this.pos.y = g + 1; this.vel.set(0, 0, 0); }
      this.stepOffset *= Math.exp(-dt * 16);
      this.speed = Math.hypot(this.vel.x, this.vel.z);

      // Schritte zählen (für Geräusche)
      if (this.grounded && this.speed > 1) {
        this.stepT += dt * this.speed / (this.sprint ? 2.6 : 2.1);
        if (this.stepT > 1) { this.stepT -= 1; this.events.push('step'); }
      }
      if (this.swim && this.speed > 0.5) { this.stepT += dt * 0.9; if (this.stepT > 1) { this.stepT = 0; this.events.push('swim'); } }

      // auf weichem Boden steht die Figur genau auf der gezeichneten Fläche
      const vy = this.grounded && !this.swim ? W.visualY(this.pos.x, this.pos.y, this.pos.z) : this.pos.y;
      if (vy !== this.pos.y) this.stepOffset = 0;
      this.groundOff = (this.groundOff || 0) + ((vy - this.pos.y) - (this.groundOff || 0)) * (1 - Math.exp(-dt * (vy !== this.pos.y ? 30 : 10)));
      // Figur
      const fig = this.fig;
      fig.root.position.set(this.pos.x, this.pos.y + this.stepOffset + this.groundOff - (this.swim ? 0.25 : 0), this.pos.z);
      if (this.swim) fig.setAction('swim'); else if (fig.action === 'swim') fig.setAction('idle');
      fig.update(dt, { speed: this.speed, grounded: this.grounded || this.swim, vy: this.vel.y, sprint: this.sprint, yaw: this.yaw, lookAround: !this.stance, stance: this.stance, turnFast: this.yawLock != null });
      fig.blob.visible = !this.swim;
      if (fig.blob.visible) {
        const g0 = W.ground(this.pos.x, this.pos.z, this.pos.y + 0.2), g = W.visualY(this.pos.x, g0, this.pos.z);
        fig.blob.position.y = (g - this.pos.y) - this.stepOffset - this.groundOff + 0.03;
        fig.blob.visible = this.pos.y - g < 6;
      }
    }
    unstick() {
      const p = this.pos;
      for (let dy = 1; dy <= 4; dy++) if (!this.collides(p.x, Math.floor(p.y) + dy, p.z) && this.collides(p.x, Math.floor(p.y) + dy - 0.05, p.z)) { p.y = Math.floor(p.y) + dy; this.vel.set(0, 0, 0); return; }
      for (let r = 1; r <= 8; r++) for (let a = 0; a < 16; a++) {
        const x = Math.floor(p.x + Math.cos(a / 16 * Math.PI * 2) * r) + 0.5, z = Math.floor(p.z + Math.sin(a / 16 * Math.PI * 2) * r) + 0.5;
        const y = this.world.ground(x, z, p.y + 3);
        if (Math.abs(y - p.y) < 4 && !this.collides(x, y, z)) { p.set(x, y, z); this.vel.set(0, 0, 0); return; }
      }
    }
    get visualPos() { return new THREE.Vector3(this.pos.x, this.pos.y + this.stepOffset + (this.groundOff || 0), this.pos.z); }
  }

  class CamRig {
    constructor(cam) {
      this.cam = cam;
      this.yaw = 0; this.pitch = 0.9; this.dist = 21; this.want = 21;
      this.target = null;
      this.lead = new THREE.Vector3();
      // Kampf: aim = über die Schulter zielen (0..1), shake = Wackeln, big = großer Gegner (weiter raus), foe = Gegner mit ins Bild
      this.aim = 0; this.aiming = false; this.aimPitch = 0.08; this.shake = 0; this.big = 0; this.bigK = 0; this.foe = null; this.foeK = 0;
    }
    update(dt, input, focus, vel, world, indoor) {
      const sens = 0.0026 * (input.sens || 1) * (this.aiming ? 0.6 : 1);
      this.yaw -= input.dx * sens;
      if (this.aiming) this.aimPitch = clamp(this.aimPitch - input.dy * sens * (input.invertY ? -1 : 1), -0.55, 0.75);
      else this.pitch = clamp(this.pitch + input.dy * sens * (input.invertY ? -1 : 1), 0.32, 1.38);
      this.aim += ((this.aiming ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * 10));
      this.bigK += (this.big - this.bigK) * (1 - Math.exp(-dt * 2));
      if (input.down('ArrowLeft')) this.yaw += dt * 2;
      if (input.down('ArrowRight')) this.yaw -= dt * 2;
      if (input.wheel) this.want = clamp(this.want * Math.exp(input.wheel * 0.0011), 7, 36);
      // große Gegner (Troll, Drache): Kamera zieht von selbst weiter heraus
      const wantD = (indoor ? Math.min(this.want, 15) : this.want) * (1 + Math.max(0, this.bigK - 1) * 0.28);
      this.dist += (wantD - this.dist) * (1 - Math.exp(-dt * 6));
      const goal = focus.clone().add(new THREE.Vector3(0, 1.1, 0));
      // leicht vorausschauen in Laufrichtung
      this.lead.lerp(new THREE.Vector3(vel.x, 0, vel.z).multiplyScalar(0.22), 1 - Math.exp(-dt * 2.5));
      goal.add(this.lead);
      // im Kampf: Blick etwas zum Gegner hin, damit beide im Bild sind
      this.foeK += ((this.foe ? 1 : 0) - this.foeK) * (1 - Math.exp(-dt * 3));
      if (this.foe) this.foeP = this.foe.clone();
      if (this.foeP && this.foeK > 0.01) { const d = this.foeP.clone().sub(focus); d.y = 0; const l = d.length(); if (l < 30) goal.addScaledVector(d, Math.min(0.35, 4 / Math.max(l, 1)) * this.foeK * Math.min(1, l / 3)); }
      if (!this.target) this.target = goal.clone();
      const kx = 1 - Math.exp(-dt * 9), ky = 1 - Math.exp(-dt * 6);
      this.target.x += (goal.x - this.target.x) * kx; this.target.z += (goal.z - this.target.z) * kx; this.target.y += (goal.y - this.target.y) * ky;
      const cp = Math.cos(this.pitch);
      const pos = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist).add(this.target);
      // nicht unter den Boden (drinnen und in Höhlen bleibt die Kamera, wo sie ist – darüber wird ausgeblendet)
      if (!indoor) {
        // Hügel zwischen Figur und Kamera: Kamera so weit anheben, dass die Sichtlinie frei bleibt
        let need = 0;
        for (let f = 0.2; f <= 1.001; f += 0.1) {
          const x = this.target.x + (pos.x - this.target.x) * f, z = this.target.z + (pos.z - this.target.z) * f;
          const h = world.heightAt(x, z) + 1.2;
          const ly = this.target.y + (pos.y - this.target.y) * f;
          if (h > ly) need = Math.max(need, (h - this.target.y) / f - (pos.y - this.target.y));
        }
        this.lift = (this.lift || 0) + (need - (this.lift || 0)) * (1 - Math.exp(-dt * (need > (this.lift || 0) ? 8 : 2)));
        pos.y += this.lift;
        const g = world.ground(pos.x, pos.z) + 1.5; if (pos.y < g) pos.y = g;
      }
      let look = this.target;
      // Zielen: über die rechte Schulter, Blick in Richtung der Kamera
      if (this.aim > 0.01) {
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), cpA = Math.cos(this.aimPitch), spA = Math.sin(this.aimPitch);
        const sh = new THREE.Vector3(focus.x + Math.cos(this.yaw) * 1.05, focus.y + 1.85, focus.z - Math.sin(this.yaw) * 1.05);
        const d = new THREE.Vector3(fx * cpA, spA, fz * cpA);
        const ap = sh.clone().addScaledVector(d, -5.6);
        const al = sh.clone().addScaledVector(d, 30);
        const k = this.aim * this.aim * (3 - 2 * this.aim);
        pos.lerp(ap, k);
        look = this.target.clone().lerp(al, k);
      }
      if (this.shake > 0) { const s = this.shake * this.shake * 0.5; pos.x += (Math.random() - 0.5) * s; pos.y += (Math.random() - 0.5) * s; pos.z += (Math.random() - 0.5) * s; }
      this.cam.position.copy(pos);
      this.cam.lookAt(look);
    }
  }

  OW.Input = Input; OW.Player = Player; OW.CamRig = CamRig;
})(window.OW = window.OW || {});
