// Fully procedural audio (WebAudio) — no external sound files, so no licensing concerns.
export class AudioSystem {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.musicOn = false;
    this.nextNoteTime = 0;
    this.step = 0;
    this.last = {};
    this.muted = false; // set by ads
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      this.musicBus.connect(lp);
      lp.connect(this.master);
      this.applyVolumes();
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.5, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (err) {
      console.warn('Audio unavailable', err);
      this.ctx = null;
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    const m = this.muted ? 0 : s.master;
    this.master.gain.setTargetAtTime(m, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfx, this.ctx.currentTime, 0.05);
    this.musicBus.gain.setTargetAtTime(s.music * 0.5, this.ctx.currentTime, 0.05);
  }

  setMuted(m) {
    this.muted = m;
    this.applyVolumes();
  }

  // Basic voice: oscillator with an ADSR-ish envelope.
  tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slide = 0, delay = 0, bus = null } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus || this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur, { vol = 0.2, freq = 1200, q = 1, type = 'bandpass', delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  throttle(name, ms) {
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < ms) return false;
    this.last[name] = now;
    return true;
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'click': this.tone(900, 0.05, { type: 'triangle', vol: 0.12 }); break;
      case 'hover': this.tone(1300, 0.03, { type: 'sine', vol: 0.04 }); break;
      case 'beep': this.tone(1760, 0.09, { type: 'square', vol: 0.07 }); break;
      case 'place':
        if (!this.throttle('place', 40)) return;
        this.tone(420 + Math.random() * 160, 0.07, { type: 'triangle', vol: 0.16, slide: -120 });
        this.noise(0.04, { vol: 0.06, freq: 2500 });
        break;
      case 'pickup': this.tone(300, 0.12, { type: 'triangle', vol: 0.2, slide: 220 }); this.noise(0.08, { vol: 0.08, freq: 800 }); break;
      case 'drop': this.tone(180, 0.15, { type: 'triangle', vol: 0.25, slide: -90 }); this.noise(0.1, { vol: 0.12, freq: 400 }); break;
      case 'cash':
        this.tone(1318, 0.12, { type: 'square', vol: 0.06 });
        this.tone(1760, 0.25, { type: 'square', vol: 0.06, delay: 0.08 });
        this.noise(0.18, { vol: 0.08, freq: 6000, q: 2, delay: 0.05 });
        break;
      case 'coin': this.tone(988, 0.08, { type: 'square', vol: 0.06 }); this.tone(1319, 0.2, { type: 'square', vol: 0.06, delay: 0.07 }); break;
      case 'error': this.tone(160, 0.18, { type: 'sawtooth', vol: 0.1 }); this.tone(120, 0.2, { type: 'sawtooth', vol: 0.08, delay: 0.08 }); break;
      case 'buy': this.tone(660, 0.08, { type: 'triangle', vol: 0.15 }); this.tone(990, 0.16, { type: 'triangle', vol: 0.15, delay: 0.07 }); break;
      case 'build':
        this.noise(0.15, { vol: 0.2, freq: 300 });
        this.tone(220, 0.2, { type: 'triangle', vol: 0.2, slide: 200, delay: 0.05 });
        this.tone(660, 0.25, { type: 'sine', vol: 0.12, delay: 0.2 });
        break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.16, delay: i * 0.1 })); break;
      case 'unlock': [784, 988, 1175].forEach((f, i) => this.tone(f, 0.22, { type: 'sine', vol: 0.15, delay: i * 0.08 })); break;
      case 'door': this.tone(880, 0.25, { type: 'sine', vol: 0.06 }); this.tone(660, 0.35, { type: 'sine', vol: 0.06, delay: 0.18 }); break;
      case 'truck': this.noise(0.5, { vol: 0.12, freq: 150, q: 0.5 }); this.tone(330, 0.15, { type: 'square', vol: 0.04, delay: 0.3 }); this.tone(330, 0.15, { type: 'square', vol: 0.04, delay: 0.5 }); break;
      case 'trash': this.noise(0.2, { vol: 0.15, freq: 1500, q: 0.7 }); break;
      case 'clean': this.noise(0.25, { vol: 0.1, freq: 3000, q: 0.5 }); this.tone(1200, 0.15, { type: 'sine', vol: 0.06, delay: 0.15, slide: 600 }); break;
      case 'angry': this.tone(300, 0.25, { type: 'sawtooth', vol: 0.05, slide: -150 }); break;
      case 'happy': this.tone(880, 0.1, { type: 'sine', vol: 0.06 }); this.tone(1175, 0.15, { type: 'sine', vol: 0.06, delay: 0.08 }); break;
      case 'notify': this.tone(740, 0.1, { type: 'sine', vol: 0.1 }); this.tone(988, 0.18, { type: 'sine', vol: 0.1, delay: 0.09 }); break;
      case 'elevator': this.tone(523, 0.4, { type: 'sine', vol: 0.12 }); this.tone(659, 0.5, { type: 'sine', vol: 0.12, delay: 0.25 }); break;
      case 'achievement': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.35, { type: 'square', vol: 0.05, delay: i * 0.09 })); break;
      case 'step': this.noise(0.05, { vol: 0.025, freq: 500, q: 0.8 }); break;
      default: break;
    }
  }

  // --- Generative background music: mellow store jazz-pop chords ---
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this._tick();
  }

  stopMusic() {
    this.musicOn = false;
    clearTimeout(this.musicTimer);
  }

  _tick() {
    if (!this.musicOn || !this.ctx) return;
    const beat = 60 / 92 / 2; // eighth notes at 92 BPM
    while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
      this._scheduleStep(this.step, this.nextNoteTime, beat);
      this.nextNoteTime += beat;
      this.step = (this.step + 1) % 64;
    }
    this.musicTimer = setTimeout(() => this._tick(), 60);
  }

  _scheduleStep(step, t, beat) {
    const chords = [
      [261.6, 329.6, 392.0, 493.9], // Cmaj7
      [220.0, 261.6, 329.6, 392.0], // Am7
      [174.6, 220.0, 261.6, 329.6], // Fmaj7
      [196.0, 246.9, 293.7, 349.2], // G7
    ];
    const bar = Math.floor(step / 16) % 4;
    const ch = chords[bar];
    const pos = step % 16;
    const voice = (f, d, type, vol, at) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(g);
      g.connect(this.musicBus);
      o.start(at);
      o.stop(at + d + 0.05);
    };
    if (pos === 0 || pos === 8) for (const f of ch) voice(f, beat * 7, 'sine', 0.035, t);
    if (pos % 4 === 0) voice(ch[0] / 2, beat * 3, 'triangle', 0.09, t);
    if (pos % 4 === 2 && Math.random() < 0.6) voice(ch[(pos / 2) % 4] * 2, beat * 1.5, 'triangle', 0.025, t);
    if ((pos === 6 || pos === 14) && Math.random() < 0.5) voice(ch[Math.floor(Math.random() * 4)] * 2, beat * 2, 'sine', 0.03, t);
  }
}
