// Procedural Web Audio API synthesizer for:
//  - Off-road vehicle engine revs (car / taxi / boat / ship / plane / jet)
//  - Screeching tires on hard braking & high-speed drift
//  - Dynamic sandstorm wind gusts & ambience
//  - Crisp weapon-specific gunfire, reloads, explosions, footsteps, impacts & mission cues
//  - Post-apocalyptic in-game radio player with gritty distorted synth-rock,
//    synthwave, acoustic wasteland ballads, and broadcast commentary ticker + optional TTS voice.

import type { ActiveVehicleKind, RadioStationId, WeaponId } from './types';

const WASTELAND_BROADCASTS = [
  'DEADLINE 99.7 FM: "Storm front rolling south of Iron Canyon — keep your tanks topped off, drifters."',
  'WASTELAND DISPATCH: "Raider convoys spotted near Apex Depot. Watch the crossroad ridge."',
  'DEADLINE 99.7 FM: "Fuel trades high today. Bring back intact jerrycans if you want extra chrome."',
  'SIGNAL RELAY 4: "All clear over the eastern runway. Pilots report strong crosswinds at dusk."',
  'DEADLINE 99.7 FM: "This one goes out to every driver still running nitro on shredded rubber."',
  'OUTPOST WATCH: "If you hear sirens on the avenue, stay low and check your squad status."',
];

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount;
  const nSamples = 256;
  const buffer = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < nSamples; ++i) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private boostOsc: OscillatorNode | null = null;
  private boostGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private gritCurve: Float32Array<ArrayBuffer> | null = null;
  private radioStation: RadioStationId = 'off';
  private radioTimer = 0;
  private radioStep = 0;
  private broadcastTimer = 9;
  private broadcastIndex = 0;
  private currentBroadcastLine = '';
  private muted = false;
  private masterVol = 0.72;
  private sfxVol = 0.85;
  private engineVol = 0.68;
  private radioVol = 0.72;
  private started = false;
  private stepAccum = 0;
  private gustPhase = 0;

  unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVol * 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Shared white noise buffer for gunshots, explosions, screeching tires, static, wind & footsteps
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = noiseBuf;
      this.gritCurve = makeDistortionCurve(36);

      // Engine rumble (car / boat / ship / plane / jet)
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

      // Turbo / nitro / jet turbine whine
      const boostOsc = ctx.createOscillator();
      boostOsc.type = 'sawtooth';
      boostOsc.frequency.value = 340;
      const boostFilter = ctx.createBiquadFilter();
      boostFilter.type = 'bandpass';
      boostFilter.frequency.value = 680;
      const boostGain = ctx.createGain();
      boostGain.gain.value = 0;
      boostOsc.connect(boostFilter);
      boostFilter.connect(boostGain);
      boostGain.connect(master);
      boostOsc.start();
      this.boostOsc = boostOsc;
      this.boostGain = boostGain;

      // Tire screech layer (narrow bandpass noise driven by drift / hard braking)
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1480;
      tireFilter.Q.value = 8.5;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();
      this.tireFilter = tireFilter;
      this.tireGain = tireGain;

      // Dual-tone realistic car horn (F4 + A4 major third)
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 620;
      hornFilter.Q.value = 0.9;
      const h1 = ctx.createOscillator();
      h1.type = 'sawtooth';
      h1.frequency.value = 392;
      const h2 = ctx.createOscillator();
      h2.type = 'sawtooth';
      h2.frequency.value = 494;
      h1.connect(hornFilter);
      h2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);
      h1.start();
      h2.start();
      this.hornOsc1 = h1;
      this.hornOsc2 = h2;
      this.hornGain = hornGain;

      // Ambient sandstorm wind gusts
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 1.6;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.03;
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

  setVolumes(master: number, sfx: number, engine: number, radio?: number): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.engineVol = Math.max(0, Math.min(1, engine));
    if (radio !== undefined) {
      this.radioVol = Math.max(0, Math.min(1, radio));
    }
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVol * 0.45, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.masterVol * 0.45,
        this.ctx.currentTime,
        0.04
      );
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setHorn(active: boolean, isShip = false): void {
    if (!this.ctx || !this.hornGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (isShip) {
      this.hornOsc1?.frequency.setTargetAtTime(118, now, 0.02);
      this.hornOsc2?.frequency.setTargetAtTime(148, now, 0.02);
    } else {
      this.hornOsc1?.frequency.setTargetAtTime(392, now, 0.02);
      this.hornOsc2?.frequency.setTargetAtTime(494, now, 0.02);
    }
    this.hornGain.gain.setTargetAtTime(active ? 0.24 * this.sfxVol : 0, now, 0.02);
  }

  setRadioStation(station: RadioStationId): void {
    this.radioStation = station;
    this.radioStep = 0;
    this.radioTimer = 0;
    this.broadcastTimer = station === 'off' ? 99 : 2.2;
    if (station === 'off') {
      this.currentBroadcastLine = '';
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    } else {
      this.playRadioStaticBurst(0.18);
      this.currentBroadcastLine =
        station === 'wasteland_rock'
          ? 'TUNED: DEADLINE 99.7 FM — Gritty Synth-Rock'
          : station === 'synthwave'
          ? 'TUNED: OUTRUN 104.2 — Nightwave Signal'
          : 'TUNED: DUSTLINE AM — Acoustic Relay';
    }
  }

  getRadioStation(): RadioStationId {
    return this.radioStation;
  }

  getBroadcastLine(): string {
    return this.currentBroadcastLine;
  }

  private playRadioStaticBurst(duration = 0.22): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1850;
    filt.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06 * this.radioVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private triggerBroadcastCommentary(): void {
    const line = WASTELAND_BROADCASTS[this.broadcastIndex % WASTELAND_BROADCASTS.length];
    this.broadcastIndex++;
    this.currentBroadcastLine = line;
    this.playRadioStaticBurst(0.32);

    // Optional subtle Web Speech voice when browser permits (never fails if unavailable)
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      !this.muted &&
      this.radioVol > 0.15
    ) {
      try {
        window.speechSynthesis.cancel();
        const quoted = line.split('"')[1] ?? line;
        const utter = new SpeechSynthesisUtterance(quoted);
        utter.rate = 1.05;
        utter.pitch = 0.78;
        utter.volume = Math.min(0.45, this.radioVol * this.masterVol * 0.55);
        window.speechSynthesis.speak(utter);
      } catch {
        // Silent fallback: on-screen broadcast ticker still displays commentary
      }
    }
  }

  stepRadio(dt: number, driving = true): void {
    if (this.muted || this.radioStation === 'off' || this.radioVol <= 0.02) return;

    if (driving && this.radioStation === 'wasteland_rock') {
      this.broadcastTimer -= dt;
      if (this.broadcastTimer <= 0) {
        this.broadcastTimer = 18 + Math.random() * 6;
        this.triggerBroadcastCommentary();
      }
    }

    if (!this.ctx || !this.masterGain) return;
    const stepInterval =
      this.radioStation === 'wasteland_rock'
        ? 0.2
        : this.radioStation === 'synthwave'
        ? 0.24
        : 0.48;
    this.radioTimer -= dt;
    if (this.radioTimer > 0) return;
    this.radioTimer = stepInterval;

    const now = this.ctx.currentTime;
    const vol = this.radioVol * 0.7;

    if (this.radioStation === 'wasteland_rock') {
      // Gritty distorted Drop-D synth-rock riff + punchy kick/snare/hat groove
      const riff = [73.42, 73.42, 87.31, 73.42, 110.0, 98.0, 73.42, 65.41, 73.42, 73.42, 110.0, 116.54, 98.0, 87.31, 73.42, 55.0];
      const idx = this.radioStep % riff.length;
      const freq = riff[idx];

      // Distorted guitar/synth power-chord oscillator
      const osc = this.ctx.createOscillator();
      const osc5 = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc5.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc5.frequency.setValueAtTime(freq * 1.498, now);

      const shaper = this.ctx.createWaveShaper();
      if (this.gritCurve) shaper.curve = this.gritCurve;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(idx % 4 === 0 ? 1150 : 760, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.068 * vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(shaper);
      osc5.connect(shaper);
      shaper.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc5.start(now);
      osc.stop(now + 0.2);
      osc5.stop(now + 0.2);

      // Kick drum on steps 0, 4, 8, 10, 12
      if (idx === 0 || idx === 4 || idx === 8 || idx === 10 || idx === 12) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(128, now);
        kick.frequency.exponentialRampToValueAtTime(36, now + 0.11);
        kGain.gain.setValueAtTime(0.18 * vol, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        kick.connect(kGain);
        kGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.14);
      }

      // Snare hit on steps 4, 12
      if ((idx === 4 || idx === 12) && this.noiseBuf) {
        const sn = this.ctx.createBufferSource();
        sn.buffer = this.noiseBuf;
        const sf = this.ctx.createBiquadFilter();
        sf.type = 'highpass';
        sf.frequency.value = 1100;
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.09 * vol, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        sn.connect(sf);
        sf.connect(sg);
        sg.connect(this.masterGain);
        sn.start(now);
        sn.stop(now + 0.11);
      }
    } else if (this.radioStation === 'synthwave') {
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
      gain.gain.linearRampToValueAtTime(0.06 * vol, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      const melody = [164.81, 246.94, 196.0, 220.0, 174.61, 246.94, 196.0, 164.81];
      const f = melody[this.radioStep % melody.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08 * vol, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    }
    this.radioStep++;
  }

  // Crisp, punchy, audible gunshot tailored to real weapon type
  playShot(weaponId: WeaponId = 'm4a1', distant = false): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const distScale = distant ? 0.35 : 1.0;
    const vol = this.sfxVol * distScale;

    if (weaponId === 'knife') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(2200, now);
      filt.frequency.exponentialRampToValueAtTime(600, now + 0.1);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.12);
      return;
    }

    const isHeavy = weaponId === 'awm' || weaponId === 'benelli_m4' || weaponId === 'deagle' || weaponId === 'scar_h';
    const isSmg = weaponId === 'mp5';

    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(isHeavy ? 950 : isSmg ? 2400 : 1650, now);
    filt.Q.value = 0.7;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime((isHeavy ? 0.45 : 0.32) * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.24 : 0.12));
    crack.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.masterGain);
    crack.start(now);
    crack.stop(now + (isHeavy ? 0.26 : 0.13));

    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(isHeavy ? 185 : 240, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + (isHeavy ? 0.16 : 0.08));
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime((isHeavy ? 0.42 : 0.26) * vol, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.18 : 0.09));
    thump.connect(tGain);
    tGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + (isHeavy ? 0.19 : 0.1));
  }

  playExplosion(): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const vol = this.sfxVol;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(480, now);
    filt.frequency.exponentialRampToValueAtTime(75, now + 0.65);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.62 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.75);

    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, now);
    boom.frequency.exponentialRampToValueAtTime(24, now + 0.42);
    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(0.45 * vol, now);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    boom.connect(bGain);
    bGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.48);
  }

  playMissionCue(kind: 'start' | 'checkpoint' | 'complete'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const seq =
      kind === 'start'
        ? [330, 440, 554.37]
        : kind === 'checkpoint'
        ? [587.33, 783.99]
        : [392, 493.88, 587.33, 783.99, 987.77];
    seq.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.075);
      gain.gain.setValueAtTime(0.001, now + i * 0.075);
      gain.gain.linearRampToValueAtTime(0.15 * this.sfxVol, now + i * 0.075 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.3);
    });
  }

  playSirenTick(highTone: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || this.sfxVol <= 0.05) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(highTone ? 880 : 660, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.042 * this.sfxVol, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playFootstep(running: boolean, inWater: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = inWater ? 'bandpass' : 'lowpass';
    filt.frequency.setValueAtTime(inWater ? 920 : running ? 420 : 280, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime((running ? 0.16 : 0.1) * this.sfxVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (inWater ? 0.16 : 0.085));
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  tickFootsteps(dt: number, speed: number, grounded: boolean, inWater: boolean): void {
    if (!grounded || speed < 1.1) {
      this.stepAccum = 0;
      return;
    }
    const running = speed > 6.2;
    const interval = running ? 0.3 : 0.48;
    this.stepAccum += dt;
    if (this.stepAccum >= interval) {
      this.stepAccum = 0;
      this.playFootstep(running, inWater);
    }
  }

  playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.16]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(offset === 0 ? 320 : 520, now + offset);
      gain.gain.setValueAtTime(0.08 * this.sfxVol, now + offset);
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
    lateralSlip?: number;
    braking?: boolean;
    onRoad?: boolean;
    vehicleKind?: ActiveVehicleKind;
  }): void {
    if (!this.ctx || !this.started) return;
    const now = this.ctx.currentTime;
    const kind = params.vehicleKind ?? 'car';
    this.gustPhase += 0.032;
    const gust = 0.72 + Math.sin(this.gustPhase) * 0.28 + Math.sin(this.gustPhase * 2.3) * 0.14;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.boostGain?.gain.setTargetAtTime(0, now, 0.05);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
      const ambWind = (0.025 + params.stormProximity * 0.16) * gust;
      this.windGain?.gain.setTargetAtTime(ambWind * this.sfxVol, now, 0.12);
      this.windFilter?.frequency.setTargetAtTime(240 + params.stormProximity * 320 * gust, now, 0.14);
      return;
    }

    const spd = Math.max(0, Math.min(1.5, params.speedRatio));
    let baseFreq = 46 + spd * 116 + (params.boosting ? 32 : 0);
    let filtFreq = 160 + spd * 560 + (params.boosting ? 280 : 0);
    let engVol = (0.1 + spd * 0.15) * this.engineVol;
    let windVol = (0.03 + spd * 0.08 + params.stormProximity * 0.22) * gust;

    if (kind === 'ship') {
      baseFreq = 28 + spd * 38;
      filtFreq = 110 + spd * 180;
      engVol *= 1.1;
    } else if (kind === 'boat') {
      baseFreq = 58 + spd * 95;
      filtFreq = 240 + spd * 420;
    } else if (kind === 'plane') {
      baseFreq = 78 + spd * 145;
      filtFreq = 320 + spd * 680;
      windVol += 0.08;
    } else if (kind === 'jet') {
      baseFreq = 160 + spd * 310 + (params.boosting ? 140 : 0);
      filtFreq = 900 + spd * 1800;
      windVol += 0.18 + spd * 0.14;
      engVol *= 0.8;
    }

    this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter?.frequency.setTargetAtTime(filtFreq, now, 0.05);
    this.engineGain?.gain.setTargetAtTime(engVol, now, 0.06);

    const turbineActive = params.boosting || kind === 'jet';
    this.boostOsc?.frequency.setTargetAtTime(kind === 'jet' ? 420 + spd * 580 : 300 + spd * 420, now, 0.06);
    this.boostGain?.gain.setTargetAtTime(turbineActive ? 0.095 * this.engineVol : 0, now, 0.04);

    // Tire screech when drifting hard or braking hard on land
    const isLand = kind === 'car' || kind === 'taxi';
    const slipMag = Math.abs(params.lateralSlip ?? 0);
    const screech =
      isLand && spd > 0.18 && (slipMag > 3.2 || (params.braking && spd > 0.32))
        ? Math.min(1, (slipMag / 10 + (params.braking ? 0.45 : 0)) * (params.onRoad ? 1.0 : 0.48))
        : 0;
    this.tireFilter?.frequency.setTargetAtTime(
      (params.onRoad ? 1620 : 880) + screech * 420,
      now,
      0.04
    );
    this.tireGain?.gain.setTargetAtTime(screech * 0.11 * this.sfxVol, now, 0.04);

    const windFreq = 220 + spd * 300 + params.stormProximity * 260 * gust;
    this.windGain?.gain.setTargetAtTime(windVol * this.sfxVol, now, 0.1);
    this.windFilter?.frequency.setTargetAtTime(windFreq, now, 0.1);
  }

  playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.14 * this.sfxVol, now + idx * 0.05 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.25);
    });
  }

  playImpact(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(115 + intensity * 35, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);
    gain.gain.setValueAtTime(0.24 * this.sfxVol * Math.min(1, intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playUiClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    gain.gain.setValueAtTime(0.06 * this.sfxVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playVictory(): void {
    this.playMissionCue('complete');
  }

  dispose(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
