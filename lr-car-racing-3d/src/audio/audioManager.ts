/**
 * All sound is synthesised with WebAudio, so there are no audio files to license.
 * Every method is safe to call before the player has interacted with the page.
 */
import { clamp } from '../core/math';

export type Cue = 'click' | 'back' | 'buy' | 'error' | 'count' | 'go' | 'lap' | 'finish' | 'star' | 'reset';
export type MusicMode = 'off' | 'menu' | 'race';

export interface EngineState {
  /** 0..1 */
  rpm: number;
  throttle: number;
  nitro: boolean;
  /** m/s */
  speed: number;
  /** 0..1 tyre slide amount. */
  skid: number;
  offroad: boolean;
  kerb: boolean;
}

export interface RivalSound {
  distance: number;
  /** -1 left .. 1 right */
  pan: number;
  rpm: number;
  pitch: number;
}

interface EngineVoice {
  oscillators: OscillatorNode[];
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: StereoPannerNode | null;
}

interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const CHORDS = [
  [57, 60, 64], // A minor
  [53, 57, 60], // F
  [48, 52, 55], // C
  [55, 59, 62], // G
];

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class AudioManager {
  private ctx: AudioContext | null = null;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private engine: EngineVoice | null = null;
  private rivals: EngineVoice[] = [];
  private loops: Record<'skid' | 'wind' | 'nitro' | 'rumble', Loop> | null = null;
  private enginePitch = 1;
  private musicMode: MusicMode = 'off';
  private timer: number | null = null;
  private step = 0;
  private nextStepTime = 0;
  private volumes = { music: 0.55, sfx: 0.8 };
  private hidden = false;

  /** Must be called from a user gesture (browser autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.music.connect(limiter);
      this.sfx.connect(limiter);
      const length = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      this.setVolumes(this.volumes.music, this.volumes.sfx);
      this.startScheduler();
    }
    if (this.ctx.state === 'suspended' && !this.hidden) void this.ctx.resume();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  setVolumes(music: number, sfx: number): void {
    this.volumes = { music: clamp(music, 0, 1), sfx: clamp(sfx, 0, 1) };
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(this.volumes.music * 0.42, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(this.volumes.sfx, this.ctx.currentTime, 0.05);
  }

  private tone(
    out: AudioNode, type: OscillatorType, from: number, to: number, at: number, duration: number, level: number,
  ): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  private burst(
    out: AudioNode, type: BiquadFilterType, cutoff: number, at: number, duration: number, level: number,
  ): void {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, Math.random());
    source.stop(at + duration + 0.02);
  }

  cue(name: Cue): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const s = this.sfx;
    switch (name) {
      case 'click':
        this.tone(s, 'triangle', 620, 940, t, 0.07, 0.22);
        break;
      case 'back':
        this.tone(s, 'triangle', 520, 330, t, 0.09, 0.2);
        break;
      case 'buy':
        [72, 76, 79, 84].forEach((n, i) => this.tone(s, 'triangle', frequency(n), frequency(n), t + i * 0.07, 0.18, 0.22));
        break;
      case 'error':
        this.tone(s, 'square', 190, 140, t, 0.2, 0.14);
        break;
      case 'count':
        this.tone(s, 'square', 440, 440, t, 0.22, 0.2);
        break;
      case 'go':
        this.tone(s, 'square', 880, 880, t, 0.55, 0.24);
        this.tone(s, 'triangle', 1320, 1320, t, 0.55, 0.16);
        break;
      case 'lap':
        this.tone(s, 'sine', 880, 880, t, 0.16, 0.3);
        this.tone(s, 'sine', 1320, 1320, t + 0.11, 0.28, 0.28);
        break;
      case 'finish':
        [60, 64, 67, 72, 76].forEach((n, i) => this.tone(s, 'sawtooth', frequency(n), frequency(n), t + i * 0.1, 0.45, 0.12));
        break;
      case 'star':
        this.tone(s, 'sine', 1175, 1760, t, 0.28, 0.3);
        break;
      case 'reset':
        this.tone(s, 'sine', 300, 700, t, 0.25, 0.2);
        break;
    }
  }

  impact(strength: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const level = clamp(strength / 18, 0.12, 1);
    this.burst(this.sfx, 'lowpass', 1400, t, 0.28, level * 0.7);
    this.tone(this.sfx, 'sine', 140, 45, t, 0.22, level * 0.6);
  }

  nitroStart(): void {
    if (!this.ctx) return;
    this.burst(this.sfx, 'bandpass', 900, this.ctx.currentTime, 0.45, 0.6);
    this.tone(this.sfx, 'sawtooth', 120, 520, this.ctx.currentTime, 0.4, 0.14);
  }

  shift(): void {
    if (!this.ctx) return;
    this.burst(this.sfx, 'highpass', 2500, this.ctx.currentTime, 0.07, 0.09);
  }

  private voice(panned: boolean): EngineVoice {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const panner = panned ? ctx.createStereoPanner() : null;
    if (panner) filter.connect(gain).connect(panner).connect(this.sfx);
    else filter.connect(gain).connect(this.sfx);
    const parts: Array<[OscillatorType, number]> = [['sawtooth', 0.5], ['square', 0.32], ...(panned ? [] : ([['sawtooth', 0.18]] as Array<[OscillatorType, number]>))];
    const oscillators = parts.map(([type, level]) => {
      const osc = ctx.createOscillator();
      const mix = ctx.createGain();
      osc.type = type;
      osc.frequency.value = 60;
      mix.gain.value = level;
      osc.connect(mix).connect(filter);
      osc.start();
      return osc;
    });
    return { oscillators, filter, gain, panner };
  }

  private loop(type: BiquadFilterType, cutoff: number, q: number): Loop {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.sfx);
    source.start(0, Math.random());
    return { source, gain };
  }

  startRace(enginePitch: number): void {
    this.stopRace();
    if (!this.ctx) return;
    this.enginePitch = enginePitch;
    this.engine = this.voice(false);
    this.rivals = [this.voice(true), this.voice(true)];
    this.loops = {
      skid: this.loop('bandpass', 1500, 5),
      wind: this.loop('lowpass', 700, 0.7),
      nitro: this.loop('bandpass', 2400, 1.2),
      rumble: this.loop('lowpass', 190, 1),
    };
  }

  private drive(voice: EngineVoice, hz: number, cutoff: number, level: number): void {
    const t = this.ctx!.currentTime;
    const ratios = [1, 0.5, 1.505];
    voice.oscillators.forEach((osc, i) => osc.frequency.setTargetAtTime(hz * ratios[i]!, t, 0.035));
    voice.filter.frequency.setTargetAtTime(cutoff, t, 0.05);
    voice.gain.gain.setTargetAtTime(level, t, 0.05);
  }

  updateRace(state: EngineState, rivals: readonly RivalSound[]): void {
    if (!this.ctx || !this.engine || !this.loops) return;
    const t = this.ctx.currentTime;
    const hz = (34 + state.rpm * 178) * this.enginePitch * (state.nitro ? 1.07 : 1);
    this.drive(this.engine, hz, 350 + state.rpm * 1500 + state.throttle * 900, 0.085 + state.throttle * 0.085);
    this.rivals.forEach((voice, i) => {
      const rival = rivals[i];
      const level = rival ? clamp(1 - rival.distance / 55, 0, 1) ** 2 * 0.09 : 0;
      this.drive(voice, rival ? (34 + rival.rpm * 178) * rival.pitch : 60, 900, level);
      if (rival && voice.panner) voice.panner.pan.setTargetAtTime(clamp(rival.pan, -1, 1), t, 0.05);
    });
    const { skid, wind, nitro, rumble } = this.loops;
    skid.gain.gain.setTargetAtTime(state.offroad ? 0 : state.skid * 0.16, t, 0.04);
    wind.gain.gain.setTargetAtTime(clamp(state.speed / 80, 0, 1) ** 2 * 0.3, t, 0.1);
    nitro.gain.gain.setTargetAtTime(state.nitro ? 0.2 : 0, t, 0.05);
    const bumps = state.offroad ? 0.55 : state.kerb ? 0.3 : 0;
    rumble.gain.gain.setTargetAtTime(clamp(state.speed / 30, 0, 1) * bumps, t, 0.05);
  }

  /** Silences the car sounds without tearing them down (pause). */
  quietRace(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const voice of [this.engine, ...this.rivals]) voice?.gain.gain.setTargetAtTime(0, t, 0.03);
    if (this.loops) for (const loop of Object.values(this.loops)) loop.gain.gain.setTargetAtTime(0, t, 0.03);
  }

  stopRace(): void {
    for (const voice of [this.engine, ...this.rivals]) {
      voice?.oscillators.forEach((o) => o.stop());
      voice?.gain.disconnect();
    }
    if (this.loops) {
      for (const loop of Object.values(this.loops)) {
        loop.source.stop();
        loop.gain.disconnect();
      }
    }
    this.engine = null;
    this.rivals = [];
    this.loops = null;
  }

  setMusic(mode: MusicMode): void {
    if (mode === this.musicMode) return;
    this.musicMode = mode;
    this.step = 0;
    this.nextStepTime = this.ctx ? this.ctx.currentTime + 0.1 : 0;
  }

  private startScheduler(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.musicMode === 'off') return;
    const sixteenth = 60 / (this.musicMode === 'race' ? 126 : 96) / 4;
    // Skip ahead rather than playing a backlog after the tab was throttled.
    if (this.nextStepTime < ctx.currentTime - 0.1) this.nextStepTime = ctx.currentTime + 0.05;
    while (this.nextStepTime < ctx.currentTime + 0.18) {
      this.playStep(this.step, this.nextStepTime, sixteenth);
      this.step = (this.step + 1) % 64;
      this.nextStepTime += sixteenth;
    }
  }

  private playStep(step: number, at: number, sixteenth: number): void {
    const race = this.musicMode === 'race';
    const chord = CHORDS[Math.floor(step / 16) % CHORDS.length]!;
    const beat = step % 16;
    const out = this.music;
    if (beat === 0) for (const note of chord) this.tone(out, 'triangle', frequency(note), frequency(note), at, sixteenth * 15, 0.09);
    if (beat % 2 === 0) {
      const bass = chord[0]! - 24 + (beat % 8 === 6 ? 12 : 0);
      this.tone(out, 'sawtooth', frequency(bass), frequency(bass), at, sixteenth * 1.7, race ? 0.13 : 0.08);
    }
    if (race ? beat % 4 === 0 : beat % 8 === 0) this.tone(out, 'sine', 150, 42, at, 0.16, 0.55);
    if (beat % 8 === 4) this.burst(out, 'bandpass', 1800, at, 0.14, race ? 0.32 : 0.16);
    if (beat % (race ? 2 : 4) === 2) this.burst(out, 'highpass', 7500, at, 0.045, 0.14);
    const arpeggio = race ? beat % 2 === 0 : beat % 4 === 0;
    if (arpeggio) {
      const note = chord[(beat / 2) % 3 | 0]! + 12 + (beat >= 8 ? 12 : 0);
      this.tone(out, 'square', frequency(note), frequency(note), at, sixteenth * 1.2, race ? 0.035 : 0.022);
    }
  }
}
