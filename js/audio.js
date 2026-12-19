// Procedural Web Audio API construction ASMR sound synthesizer
(function () {
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.noiseBuf = null;
      this.lastPlay = {};
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }

    _canPlay(key, minMs) {
      if (!this.enabled || !this.ctx) return false;
      const now = performance.now();
      if (this.lastPlay[key] && now - this.lastPlay[key] < minMs) return false;
      this.lastPlay[key] = now;
      return true;
    }

    _envGain(val, start, attack, decay) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, val), start + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
      g.connect(this.ctx.destination);
      return g;
    }

    _noise(freq, q, type, start, duration, vol) {
      if (!this.noiseBuf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(freq, start);
      filter.Q.setValueAtTime(q, start);
      const g = this._envGain(vol, start, 0.004, duration);
      src.connect(filter);
      filter.connect(g);
      src.start(start);
      src.stop(start + duration + 0.05);
    }

    _tone(freqStart, freqEnd, type, start, duration, vol) {
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, start);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
      }
      const g = this._envGain(vol, start, 0.004, duration);
      osc.connect(g);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    }

    play(kind = "wood") {
      if (!this._canPlay(kind, kind === "pour" || kind === "gravel" ? 55 : 42)) return;
      const t = this.ctx.currentTime;
      const jitter = 0.92 + Math.random() * 0.16;

      switch (kind) {
        case "stake":
          this._tone(160 * jitter, 85 * jitter, "triangle", t, 0.09, 0.20);
          this._noise(900 * jitter, 2.2, "bandpass", t, 0.05, 0.12);
          break;
        case "dig":
          this._noise(360 * jitter, 1.0, "lowpass", t, 0.14, 0.20);
          this._tone(95 * jitter, 52, "sine", t, 0.11, 0.14);
          break;
        case "gravel":
          this._noise(2600 * jitter, 1.3, "bandpass", t, 0.09, 0.12);
          this._noise(1200 * jitter, 0.8, "highpass", t + 0.02, 0.08, 0.08);
          break;
        case "compact":
          this._tone(110 * jitter, 38, "triangle", t, 0.12, 0.28);
          this._noise(240, 1.4, "lowpass", t, 0.09, 0.18);
          break;
        case "sheet":
          this._noise(3400 * jitter, 0.9, "bandpass", t, 0.12, 0.08);
          break;
        case "rebar":
          this._tone(1480 * jitter, 1420 * jitter, "sine", t, 0.13, 0.09);
          this._tone(2320 * jitter, 2100 * jitter, "triangle", t, 0.07, 0.06);
          break;
        case "tie":
          this._tone(2900 * jitter, 1950 * jitter, "square", t, 0.035, 0.045);
          this._noise(4200 * jitter, 4, "bandpass", t, 0.04, 0.09);
          break;
        case "pipe":
          this._tone(290 * jitter, 190 * jitter, "sine", t, 0.09, 0.16);
          this._noise(700 * jitter, 3, "bandpass", t, 0.04, 0.07);
          break;
        case "pour":
          this._noise(480 * jitter, 1.2, "lowpass", t, 0.14, 0.14);
          this._tone(140 * jitter, 210 * jitter, "sine", t, 0.08, 0.05);
          break;
        case "formwork":
        case "panel":
          this._tone(210 * jitter, 105 * jitter, "triangle", t, 0.08, 0.18);
          this._noise(1200 * jitter, 2.0, "bandpass", t, 0.05, 0.10);
          break;
        case "bolt":
          this._tone(1100 * jitter, 820 * jitter, "square", t, 0.03, 0.06);
          this._tone(1550 * jitter, 1280 * jitter, "triangle", t + 0.045, 0.035, 0.055);
          break;
        case "nail":
          this._noise(2900 * jitter, 2.6, "bandpass", t, 0.03, 0.18);
          this._tone(340 * jitter, 130 * jitter, "triangle", t, 0.055, 0.16);
          break;
        case "wood":
          this._tone(185 * jitter, 98 * jitter, "triangle", t, 0.11, 0.22);
          this._tone(370 * jitter, 190 * jitter, "sine", t, 0.07, 0.09);
          this._noise(900 * jitter, 1.8, "bandpass", t, 0.04, 0.09);
          break;
        case "insulation":
          this._noise(1400 * jitter, 0.7, "bandpass", t, 0.11, 0.08);
          break;
        case "glass":
          this._tone(2100 * jitter, 2060 * jitter, "sine", t, 0.22, 0.08);
          this._tone(3450 * jitter, 3400 * jitter, "sine", t, 0.14, 0.045);
          break;
        case "tile":
          this._tone(960 * jitter, 640 * jitter, "triangle", t, 0.055, 0.13);
          this._noise(2200 * jitter, 3.0, "bandpass", t, 0.04, 0.10);
          break;
        case "wire":
          this._tone(880 * jitter, 1180 * jitter, "sine", t, 0.05, 0.06);
          break;
        case "pop":
          this._tone(420 * jitter, 680 * jitter, "sine", t, 0.08, 0.12);
          break;
        case "strip":
          this._tone(180 * jitter, 320 * jitter, "triangle", t, 0.08, 0.11);
          this._noise(1500 * jitter, 1.6, "bandpass", t, 0.06, 0.09);
          break;
        case "measure":
          this._tone(1760, 2093, "sine", t, 0.065, 0.075);
          break;
        case "inspect":
          this._tone(880, 1320, "triangle", t, 0.08, 0.07);
          break;
        case "paint":
          this._noise(3200 * jitter, 1.1, "bandpass", t, 0.14, 0.11);
          this._tone(540 * jitter, 760 * jitter, "sine", t, 0.05, 0.04);
          break;
        case "rotate":
          this._tone(520 * jitter, 420 * jitter, "triangle", t, 0.04, 0.09);
          break;
        case "place_decor":
          this._tone(210 * jitter, 115 * jitter, "triangle", t, 0.09, 0.16);
          this._tone(440 * jitter, 660 * jitter, "sine", t + 0.02, 0.08, 0.06);
          break;
        case "ratchet":
          this._tone(1650 * jitter, 980 * jitter, "square", t, 0.025, 0.045);
          this._noise(3600 * jitter, 4, "bandpass", t, 0.02, 0.08);
          break;
        case "saw":
          this._noise(1900 * jitter, 1.5, "bandpass", t, 0.085, 0.12);
          this._tone(180 * jitter, 150 * jitter, "sawtooth", t, 0.06, 0.035);
          break;
        case "bubble":
          this._tone(340 * jitter, 720 * jitter, "sine", t, 0.06, 0.085);
          break;
        case "level_lock":
          this._tone(784, 784, "triangle", t, 0.12, 0.11);
          this._tone(1046.5, 1046.5, "sine", t + 0.07, 0.22, 0.10);
          break;
        case "sub_complete":
          if (!this._canPlay("chime", 120)) return;
          [523.25, 659.25, 783.99].forEach((f, i) => {
            this._tone(f, f, "triangle", t + i * 0.065, 0.26, 0.11);
          });
          break;
        case "stage_complete":
          [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => {
            this._tone(f, f, "triangle", t + i * 0.075, 0.42, 0.115);
            this._tone(f * 2, f * 2, "sine", t + i * 0.075, 0.24, 0.04);
          });
          break;
        case "grand_complete":
          // Celebratory Japanese pentatonic arpeggio
          [392.0, 440.0, 523.25, 659.25, 783.99, 880.0, 1046.5, 1318.5].forEach((f, i) => {
            this._tone(f, f, "triangle", t + i * 0.09, 0.72, 0.12);
            this._tone(f * 1.5, f * 1.5, "sine", t + i * 0.09, 0.40, 0.03);
          });
          break;
        default:
          this._tone(320 * jitter, 190 * jitter, "triangle", t, 0.08, 0.13);
      }
    }
  }

  window.soundFX = new SoundFX();
})();
