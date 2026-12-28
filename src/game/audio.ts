// Procedural Web Audio API synthesizer for engine rumble, boost whine, wind/storm roar,
// fuel pickups, and collision impacts. Zero external files, zero 404s.

import type { RadioStationId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private boostOsc: OscillatorNode | null = null;
  private boostGain: GainNode | null = null;
  private radioStation: RadioStationId = 'off';
  private radioTimer = 0;
  private radioStep = 0;
  private muted = false;
  private started = false;

  unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.38;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine rumble (sawtooth + sub triangle through lowpass filter)
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 180;
      engFilter.Q.value = 3.2;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 52;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 26;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc = osc1;
      this.engineSubOsc = osc2;
      this.engineGain = engGain;
      this.engineFilter = engFilter;

      // Turbo boost whine
      const boostOsc = ctx.createOscillator();
      boostOsc.type = 'sine';
      boostOsc.frequency.value = 340;
      const boostGain = ctx.createGain();
      boostGain.gain.value = 0;
      boostOsc.connect(boostGain);
      boostGain.connect(master);
      boostOsc.start();
      this.boostOsc = boostOsc;
      this.boostGain = boostGain;

      // Desert wind & storm roar (looped white noise through bandpass filter)
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 1.4;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.05;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.windGain = windGain;
      this.windFilter = windFilter;
      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.38, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
    this.radioStep = 0;
    this.radioTimer = 0;
  }

  getRadioStation(): RadioStationId {
    return this.radioStation;
  }

  stepRadio(dt: number): void {
    if (!this.ctx || !this.masterGain || this.muted || this.radioStation === 'off') return;
    const stepInterval = this.radioStation === 'synthwave' ? 0.24 : 0.48;
    this.radioTimer -= dt;
    if (this.radioTimer > 0) return;
    this.radioTimer = stepInterval;

    const now = this.ctx.currentTime;
    if (this.radioStation === 'synthwave') {
      // Atmospheric retro outrun D-minor arpeggio + sub pulse
      const arp = [146.83, 220, 261.63, 293.66, 349.23, 293.66, 261.63, 220];
      const f = arp[this.radioStep % arp.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620 + (this.radioStep % 4) * 140, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.23);

      if (this.radioStep % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bass.type = 'triangle';
        bass.frequency.setValueAtTime(this.radioStep % 16 < 8 ? 73.42 : 65.41, now);
        bGain.gain.setValueAtTime(0.09, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        bass.connect(bGain);
        bGain.connect(this.masterGain);
        bass.start(now);
        bass.stop(now + 0.68);
      }
    } else {
      // Desert acoustic sparse E-minor/Phrygian dusty guitar plucks
      const melody = [164.81, 246.94, 196.0, 220.0, 174.61, 246.94, 196.0, 164.81];
      const f = melody[this.radioStep % melody.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    }
    this.radioStep++;
  }

  playShot(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.14]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(offset === 0 ? 280 : 420, now + offset);
      gain.gain.setValueAtTime(0.06, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.06);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    }
  }

  update(params: {
    active: boolean;
    speedRatio: number;
    boosting: boolean;
    stormProximity: number;
  }): void {
    if (!this.ctx || !this.started) return;
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.05);
      this.windGain?.gain.setTargetAtTime(0.03, now, 0.12);
      return;
    }

    const spd = Math.max(0, Math.min(1.4, params.speedRatio));
    const baseFreq = 46 + spd * 112 + (params.boosting ? 28 : 0);
    this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter?.frequency.setTargetAtTime(160 + spd * 540 + (params.boosting ? 280 : 0), now, 0.05);
    this.engineGain?.gain.setTargetAtTime(0.11 + spd * 0.14, now, 0.06);

    this.boostOsc?.frequency.setTargetAtTime(280 + spd * 420, now, 0.06);
    this.boostGain?.gain.setTargetAtTime(params.boosting ? 0.08 : 0, now, 0.04);

    const windVol = 0.05 + spd * 0.1 + params.stormProximity * 0.28;
    const windFreq = 260 + spd * 340 + params.stormProximity * 220;
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.1);
    this.windFilter?.frequency.setTargetAtTime(windFreq, now, 0.1);
  }

  playPickup(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.16, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.3);
    });
  }

  playImpact(intensity: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(110 + intensity * 40, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.18);
    gain.gain.setValueAtTime(0.22 * Math.min(1, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playVictory(): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [392, 493.88, 587.33, 783.99];
    chord.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.14, now + i * 0.08 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + 1.25);
    });
  }

  dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
