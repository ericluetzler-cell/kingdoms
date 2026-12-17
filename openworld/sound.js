/* Kingdoms Open World – Geräusche, komplett im Browser erzeugt (keine Audiodateien).
   Schritte klingen je nach Boden anders (Gras, Stein, Holz, Sand, Schnee). Dazu Vögel am Tag, Grillen in der Nacht,
   Rauschen von Wasser in der Nähe, Wind auf den Bergen und Knistern am Feuer.
   Folgt dem Geräusche-Schalter von Kingdoms. Die Musik kommt aus Kingdoms selbst (audio.js). */
(function (OW) {
  'use strict';

  class SoundFX {
    constructor() {
      this.on = window.Sound ? Sound.sfx : true;
      this.ctx = null; this.amb = {};
    }
    ensure() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; this.master.connect(c.destination);
      // Rauschpuffer für Schritte, Wind und Wasser
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }
      this.noise = buf;
      // Dauerschleifen für Umgebung
      const loop = (type, f, q) => {
        const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.5 + Math.random() * 0.2;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0;
        s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
        return { g, fl };
      };
      this.amb.water = loop('bandpass', 900, 0.6);
      this.amb.wind = loop('lowpass', 420, 0.8);
      this.amb.fire = loop('highpass', 2600, 0.5);
      this.amb.rain = loop('bandpass', 2400, 0.35);
      this.amb.rumble = loop('lowpass', 260, 0.7);
      this.birdT = 1; this.crickT = 0; this.fireT = 0;
      return c;
    }
    toggle() {
      this.on = !this.on;
      if (window.Sound && Sound.sfx !== this.on) Sound.toggleSfx();
      if (this.master) this.master.gain.value = this.on ? 0.8 : 0;
    }
    env(g, t, a, peak, d) { peak = Math.max(0.0002, peak * (this.vm == null ? 1 : this.vm)); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    burst(t, dur, type, freq, vol, q = 1, rate = 1) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); this.env(g, t, 0.004, vol, dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 1.5, dur + 0.05);
    }
    tone(t, f0, f1, dur, vol, type = 'sine') {
      const c = this.ctx, o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = c.createGain(); this.env(g, t, 0.01, vol, dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    }
    play(name, surface, pos) {
      if (!this.on || !this.ensure()) return;
      const t = this.ctx.currentTime + 0.005, r = Math.random;
      // Geräusche in der Welt werden mit der Entfernung leiser
      this.vm = 1;
      if (pos && this.ear) { const d = Math.hypot(pos.x - this.ear.x, pos.z - this.ear.z); if (d > 55) return; this.vm = Math.max(0.05, 1 - d / 55); }
      switch (name) {
        // ---------- Kampf ----------
        case 'swing': this.burst(t, 0.16, 'bandpass', 900 + r() * 500, 0.32, 1.6, 1.4); break;
        case 'swingHeavy': this.burst(t, 0.3, 'bandpass', 520 + r() * 200, 0.42, 1.3, 0.9); this.tone(t, 160, 70, 0.25, 0.05, 'sawtooth'); break;
        case 'whiff': this.burst(t + 0.05, 0.08, 'highpass', 2600, 0.06); break;
        case 'hit': this.burst(t, 0.12, 'lowpass', 900, 0.55); this.tone(t, 180, 70, 0.12, 0.2, 'triangle'); break;
        case 'hitArmor': this.tone(t, 1900 + r() * 400, 1300, 0.22, 0.12, 'square'); this.tone(t, 2900 + r() * 300, 2400, 0.18, 0.06, 'triangle'); this.burst(t, 0.1, 'bandpass', 3000, 0.35, 2); break;
        case 'hurt': this.burst(t, 0.15, 'lowpass', 700, 0.6); this.tone(t, 240, 120, 0.2, 0.14, 'sawtooth'); break;
        case 'block': this.tone(t, 900, 600, 0.14, 0.12, 'square'); this.burst(t, 0.16, 'bandpass', 1400, 0.4, 1.5); this.tone(t, 140, 90, 0.12, 0.2, 'triangle'); break;
        case 'parry': this.tone(t, 2400, 2200, 0.5, 0.14, 'triangle'); this.tone(t, 3600, 3300, 0.4, 0.07, 'sine'); this.burst(t, 0.08, 'highpass', 4000, 0.4); break;
        case 'guardbreak': this.tone(t, 300, 80, 0.4, 0.2, 'sawtooth'); this.burst(t, 0.3, 'lowpass', 500, 0.6); break;
        case 'dodge': this.burst(t, 0.22, 'lowpass', 600, 0.22, 0.8, 0.8); break;
        case 'charge': this.tone(t, 180, 420, 0.75, 0.05, 'sawtooth'); break;
        case 'draw': this.tone(t, 300, 520, 0.5, 0.035, 'triangle'); this.burst(t, 0.4, 'bandpass', 2200, 0.05, 4); break;
        case 'bow': this.tone(t, 220, 90, 0.18, 0.18, 'triangle'); this.burst(t, 0.12, 'highpass', 2400, 0.2); break;
        case 'xbow': this.tone(t, 160, 60, 0.12, 0.3, 'square'); this.burst(t, 0.18, 'bandpass', 1600, 0.5, 1.2); break;
        case 'reload': for (let k = 0; k < 5; k++) this.tone(t + k * 0.22, 900 + k * 80, 0, 0.04, 0.06, 'square'); break;
        case 'loaded': this.tone(t, 700, 500, 0.08, 0.14, 'square'); this.burst(t, 0.06, 'highpass', 3000, 0.2); break;
        case 'thunk': this.tone(t, 220, 120, 0.08, 0.14, 'triangle'); this.burst(t, 0.06, 'lowpass', 900, 0.2); break;
        case 'die': this.tone(t, 220, 90, 0.5, 0.12, 'sawtooth'); this.burst(t + 0.25, 0.25, 'lowpass', 300, 0.5); break;
        case 'fall': this.tone(t, 300, 60, 1.2, 0.12, 'sawtooth'); this.burst(t + 0.4, 0.4, 'lowpass', 250, 0.6); break;
        case 'bones': for (let k = 0; k < 6; k++) this.tone(t + k * 0.05 + r() * 0.03, 1200 + r() * 900, 0, 0.04, 0.08, 'square'); break;
        case 'coin': this.tone(t, 1800, 0, 0.08, 0.08, 'square'); this.tone(t + 0.06, 2400, 0, 0.16, 0.07, 'square'); break;
        case 'equip': this.burst(t, 0.1, 'bandpass', 2600, 0.25, 3); this.tone(t + 0.05, 1200, 900, 0.1, 0.06, 'square'); break;
        case 'tired': this.tone(t, 260, 180, 0.3, 0.06, 'triangle'); break;
        case 'slam': this.tone(t, 90, 35, 0.6, 0.45, 'sine'); this.burst(t, 0.5, 'lowpass', 300, 0.8); break;
        case 'roar': this.tone(t, 110, 70, 1.3, 0.22, 'sawtooth'); this.tone(t, 165, 90, 1.2, 0.12, 'square'); this.burst(t, 1.2, 'lowpass', 500, 0.4, 0.7, 0.6); break;
        case 'growl': this.tone(t, 120, 90, 0.5, 0.1, 'sawtooth'); this.burst(t, 0.4, 'lowpass', 400, 0.15, 1, 0.6); break;
        case 'howl': this.tone(t, 420, 680, 0.6, 0.08, 'sine'); this.tone(t + 0.6, 680, 520, 1.2, 0.08, 'sine'); break;
        case 'shout': for (let k = 0; k < 2; k++) this.tone(t + k * 0.14, 260 + r() * 80, 200, 0.12, 0.08, 'sawtooth'); break;
        case 'goblin': for (let k = 0; k < 3; k++) this.tone(t + k * 0.08, 700 + r() * 300, 500, 0.07, 0.06, 'square'); break;
        case 'horn': this.tone(t, 196, 196, 1.4, 0.16, 'sawtooth'); this.tone(t, 294, 294, 1.4, 0.06, 'triangle'); break;
        case 'fire': this.burst(t, 0.7, 'lowpass', 900, 0.4, 0.7, 0.7); this.burst(t, 0.6, 'highpass', 2800, 0.12); break;
        case 'flap': this.burst(t, 0.3, 'lowpass', 260, 0.5, 0.8, 0.6); break;
        case 'warn': this.tone(t, 880, 0, 0.1, 0.06, 'square'); break;
        case 'levelup': [0, 4, 7, 12].forEach((n, k) => this.tone(t + k * 0.08, 523 * Math.pow(2, n / 12), 0, 0.4, 0.08, 'triangle')); break;
        case 'step': {
          const S = { grass: ['lowpass', 900, 0.16, 0.09], stone: ['bandpass', 1800, 0.13, 0.05], wood: ['bandpass', 600, 0.2, 0.07], sand: ['highpass', 1500, 0.1, 0.08], snow: ['lowpass', 1300, 0.2, 0.12], water: ['bandpass', 1200, 0.15, 0.12] }[surface || 'grass'] || ['lowpass', 900, 0.16, 0.09];
          this.burst(t, S[3], S[0], S[1] * (0.85 + r() * 0.3), S[2], 1.2, 0.8 + r() * 0.4);
          if (surface === 'wood') this.tone(t, 140 + r() * 30, 90, 0.07, 0.05, 'triangle');
          break;
        }
        case 'jump': this.burst(t, 0.08, 'lowpass', 700, 0.12); break;
        case 'land': this.burst(t, 0.14, 'lowpass', 400, 0.3); break;
        case 'splash': this.burst(t, 0.5, 'bandpass', 1100, 0.35, 0.8); this.burst(t + 0.05, 0.4, 'highpass', 2500, 0.15); break;
        case 'swim': this.burst(t, 0.35, 'bandpass', 800 + r() * 300, 0.12, 0.7); break;
        case 'pick': [0, 0.07].forEach((d, k) => this.tone(t + d, 660 * (k ? 1.5 : 1), 0, 0.18, 0.12, 'triangle')); break;
        case 'wood': this.tone(t, 220, 140, 0.1, 0.18, 'triangle'); this.burst(t, 0.1, 'bandpass', 700, 0.2); this.tone(t + 0.12, 660, 0, 0.15, 0.08, 'triangle'); break;
        case 'ore': this.tone(t, 1500, 1200, 0.18, 0.12, 'square'); this.burst(t, 0.12, 'highpass', 3000, 0.2); this.tone(t + 0.02, 2400, 0, 0.3, 0.05); break;
        case 'chest': this.tone(t, 180, 120, 0.25, 0.1, 'sawtooth'); [0, 4, 7, 12].forEach((n, k) => this.tone(t + 0.25 + k * 0.08, 523 * Math.pow(2, n / 12), 0, 0.4, 0.09, 'triangle')); break;
        case 'door': this.tone(t, 300 + r() * 40, 220, 0.35, 0.04, 'sawtooth'); this.burst(t + 0.3, 0.08, 'lowpass', 300, 0.15); break;
        case 'quest': [0, 7, 12].forEach((n, k) => this.tone(t + k * 0.1, 392 * Math.pow(2, n / 12), 0, 0.5, 0.1, 'triangle')); break;
        case 'done': [0, 4, 7, 12, 16].forEach((n, k) => this.tone(t + k * 0.09, 440 * Math.pow(2, n / 12), 0, 0.6, 0.09, 'triangle')); break;
        case 'discover': [0, 5, 9, 14].forEach((n, k) => this.tone(t + k * 0.12, 349 * Math.pow(2, n / 12), 0, 0.9, 0.08, 'sine')); break;
        case 'blip': this.tone(t, 880, 0, 0.05, 0.04, 'square'); break;
        case 'talk': for (let k = 0; k < 3; k++) this.tone(t + k * 0.07, 300 + r() * 200, 0, 0.06, 0.04, 'triangle'); break;
        case 'click': this.tone(t, 700, 0, 0.04, 0.05, 'triangle'); break;
        case 'thunder': this.burst(t, 0.25, 'lowpass', 900, 0.5, 0.7, 0.6); this.burst(t + 0.15, 2.6, 'lowpass', 160, 0.9, 0.8, 0.4); this.burst(t + 0.9, 1.8, 'lowpass', 110, 0.6, 0.8, 0.35); break;
        case 'anvil': for (let i = 0; i < 3; i++) { const u = t + i * 0.22; this.tone(u, 2300 + r() * 200, 1900, 0.5, 0.11, 'triangle'); this.tone(u, 3450, 3300, 0.35, 0.05, 'sine'); this.burst(u, 0.05, 'highpass', 3500, 0.3, 1); } break;
        case 'drink': for (let k = 0; k < 4; k++) this.tone(t + k * 0.12, 300 + k * 40, 200, 0.1, 0.06); break;
        case 'eat': for (let k = 0; k < 3; k++) this.burst(t + k * 0.13, 0.07, 'bandpass', 2200, 0.15, 2); break;
        case 'well': this.burst(t, 0.8, 'bandpass', 700, 0.2, 0.6); this.tone(t + 0.4, 500, 300, 0.4, 0.05); break;
      }
    }
    // jede Sekunde ein paar Mal: Umgebung nach Lage einstellen
    ambient(dt, s) {
      if (!this.ctx || !this.on) return;
      const c = this.ctx, t = c.currentTime, A = this.amb;
      A.water.g.gain.setTargetAtTime(s.water * 0.22, t, 0.5);
      A.wind.g.gain.setTargetAtTime(0.03 + s.height * 0.16 + (s.windy || 0) * 0.1, t, 1);
      A.rain.g.gain.setTargetAtTime((s.rain || 0) * 0.3, t, 1.2);
      A.rumble.g.gain.setTargetAtTime((s.rain || 0) * 0.1, t, 1.2);
      A.fire.g.gain.setTargetAtTime(s.fire * 0.05, t, 0.3);
      if (s.fire > 0.05) { this.fireT -= dt; if (this.fireT <= 0) { this.fireT = 0.05 + Math.random() * 0.25; this.burst(t, 0.03, 'highpass', 3000 + Math.random() * 2000, s.fire * 0.25, 1); } }
      // Vögel am Tag (nicht in Höhlen, nicht drinnen)
      this.birdT -= dt;
      if (this.birdT <= 0) {
        this.birdT = 1.5 + Math.random() * 5;
        if (s.day > 0.3 && !s.indoor && !s.cave && s.trees > 0.05) {
          const f = 2000 + Math.random() * 1800, n = 2 + Math.floor(Math.random() * 4), v = 0.025 + s.trees * 0.03;
          for (let k = 0; k < n; k++) this.tone(t + k * 0.11, f * (1 + (k % 2) * 0.12), f * 1.25, 0.08, v);
        }
      }
      // Grillen in der Nacht
      this.crickT -= dt;
      if (this.crickT <= 0) {
        this.crickT = 0.6 + Math.random() * 1.2;
        if (s.night > 0.5 && !s.indoor && !s.cave) for (let k = 0; k < 3; k++) this.tone(t + k * 0.06, 4300, 0, 0.035, 0.012 * s.night, 'square');
      }
    }
    dispose() { if (this.ctx) { this.ctx.close(); this.ctx = null; } }
  }

  OW.SoundFX = SoundFX;
})(window.OW = window.OW || {});
