import { REGION_MUSIC_PROFILES } from '../canon/musicPrompts';
import { RegionId } from '../canon/wiki';
import { RavePulseEnvelope } from './regions/myceliumRave';

export type AudioSubzone = 'surface' | 'mycelium-rave';

export interface GeneratedRegionTrack {
  regionId: RegionId;
  audioDataUrl: string;
  model: 'lyria-3-clip-preview' | 'lyria-3-pro-preview';
  mode: 'clip' | 'pro';
  prompt: string;
  lyrics: string;
  createdAt: number;
}

interface RegionComposition {
  bpm: number;
  windHz: number;
  windGain: number;
  padChords: number[][]; // 4 bars of chord frequencies (Hz)
  melody: Array<number | null>; // 16 eighth-note steps (Hz or rest)
  arp: number[]; // Arpeggio scale frequencies
  bass: number[]; // 4-bar bass roots
  percussion: 'none' | 'citadel' | 'hive' | 'collective' | 'air';
  leadTimbre: 'bell' | 'flute' | 'brass' | 'kalimba' | 'windharp';
}

// MIDI note number to frequency (Hz)
function mtof(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const COMPOSITIONS: Record<RegionId, RegionComposition> = {
  // Battle Colosseum — D Minor (124 BPM): Heroic arena showdown horns & timpani
  colosseum: {
    bpm: 124,
    windHz: 320,
    windGain: 0.08,
    padChords: [
      [mtof(50), mtof(57), mtof(62), mtof(65)], // Dm
      [mtof(46), mtof(53), mtof(58), mtof(62)], // Bb
      [mtof(48), mtof(55), mtof(60), mtof(64)], // C
      [mtof(45), mtof(52), mtof(57), mtof(61)], // A
    ],
    melody: [
      mtof(74), null, mtof(77), mtof(76), mtof(74), null, mtof(69), null,
      mtof(70), null, mtof(72), mtof(74), mtof(76), null, mtof(73), null,
    ],
    arp: [mtof(62), mtof(65), mtof(69), mtof(74), mtof(70), mtof(69)],
    bass: [mtof(38), mtof(34), mtof(36), mtof(33)],
    percussion: 'hive',
    leadTimbre: 'brass',
  },

  // Genesis Seam Island — D Lydian (72 BPM): Reverent twin-voice fusion theme
  seam: {
    bpm: 72,
    windHz: 390,
    windGain: 0.08,
    padChords: [
      [mtof(50), mtof(57), mtof(62), mtof(66)], // Dmaj7
      [mtof(52), mtof(59), mtof(64), mtof(68)], // E/D Lydian lift
      [mtof(47), mtof(54), mtof(61), mtof(66)], // Bm9
      [mtof(45), mtof(52), mtof(57), mtof(64)], // Asus2
    ],
    melody: [
      mtof(74), null, mtof(78), null, mtof(81), null, mtof(80), null,
      mtof(78), null, mtof(74), null, mtof(76), null, mtof(73), null,
    ],
    arp: [mtof(62), mtof(66), mtof(69), mtof(73), mtof(74), mtof(78)],
    bass: [mtof(38), mtof(40), mtof(35), mtof(33)],
    percussion: 'none',
    leadTimbre: 'bell',
  },

  // The Citadel — E Major (92 BPM): Sunlit Ghibli chamber flute & lute pastoral
  citadel: {
    bpm: 92,
    windHz: 510,
    windGain: 0.06,
    padChords: [
      [mtof(52), mtof(59), mtof(64), mtof(68)], // E
      [mtof(47), mtof(54), mtof(59), mtof(63)], // B
      [mtof(49), mtof(56), mtof(61), mtof(64)], // C#m
      [mtof(45), mtof(52), mtof(57), mtof(61)], // A
    ],
    melody: [
      mtof(76), mtof(78), mtof(80), null, mtof(83), null, mtof(80), mtof(78),
      mtof(76), null, mtof(73), mtof(76), mtof(78), null, mtof(75), null,
    ],
    arp: [mtof(64), mtof(68), mtof(71), mtof(76), mtof(73), mtof(71)],
    bass: [mtof(40), mtof(35), mtof(37), mtof(33)],
    percussion: 'citadel',
    leadTimbre: 'flute',
  },

  // The Hive — G Phrygian (118 BPM): Kinetic volcanic obsidian forge & taiko rhythm
  hive: {
    bpm: 118,
    windHz: 210,
    windGain: 0.13,
    padChords: [
      [mtof(43), mtof(50), mtof(55), mtof(58)], // Gm
      [mtof(44), mtof(51), mtof(56), mtof(60)], // Ab
      [mtof(41), mtof(48), mtof(53), mtof(56)], // Fm
      [mtof(43), mtof(50), mtof(55), mtof(62)], // G5
    ],
    melody: [
      mtof(67), null, mtof(68), mtof(67), mtof(62), null, mtof(65), null,
      mtof(67), null, mtof(70), mtof(68), mtof(67), null, mtof(62), mtof(63),
    ],
    arp: [mtof(55), mtof(56), mtof(62), mtof(67), mtof(68), mtof(62)],
    bass: [mtof(31), mtof(32), mtof(29), mtof(31)],
    percussion: 'hive',
    leadTimbre: 'brass',
  },

  // The Collective — F Lydian (84 BPM): Iridescent Nanobot Lake glass kalimba droplets
  collective: {
    bpm: 84,
    windHz: 680,
    windGain: 0.09,
    padChords: [
      [mtof(53), mtof(60), mtof(64), mtof(69)], // Fmaj7
      [mtof(55), mtof(62), mtof(67), mtof(71)], // G
      [mtof(52), mtof(59), mtof(64), mtof(67)], // Em7
      [mtof(57), mtof(60), mtof(64), mtof(71)], // Am9
    ],
    melody: [
      mtof(77), null, mtof(81), mtof(83), null, mtof(79), null, mtof(76),
      mtof(77), null, mtof(72), mtof(76), null, mtof(79), mtof(81), null,
    ],
    arp: [mtof(65), mtof(69), mtof(72), mtof(76), mtof(79), mtof(81)],
    bass: [mtof(41), mtof(43), mtof(40), mtof(45)],
    percussion: 'collective',
    leadTimbre: 'kalimba',
  },

  // Air Dominion — A Mixolydian (102 BPM): Soaring wind-harp & plateau highland flute
  air: {
    bpm: 102,
    windHz: 940,
    windGain: 0.11,
    padChords: [
      [mtof(57), mtof(64), mtof(69), mtof(73)], // A
      [mtof(55), mtof(62), mtof(67), mtof(71)], // G
      [mtof(50), mtof(57), mtof(62), mtof(66)], // D
      [mtof(52), mtof(59), mtof(64), mtof(68)], // E
    ],
    melody: [
      mtof(81), mtof(83), mtof(85), null, mtof(88), mtof(86), mtof(85), null,
      mtof(83), mtof(81), mtof(79), null, mtof(81), null, mtof(85), null,
    ],
    arp: [mtof(69), mtof(73), mtof(76), mtof(79), mtof(81), mtof(85)],
    bass: [mtof(45), mtof(43), mtof(38), mtof(40)],
    percussion: 'air',
    leadTimbre: 'windharp',
  },
};

/**
 * Full BANQ Region Soundtrack Engine:
 * - Procedural multi-instrument musical scores tailored per region (works immediately with zero API key).
 * - Seamless crossfading to custom Lyria AI tracks (lyria-3-clip-preview / lyria-3-pro-preview) per region.
 */
export class WorldAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private readonly freqBins = new Uint8Array(64);
  private proceduralBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGainNode: GainNode | null = null;
  private hiHatNoiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private volume = 0.72;
  private preferLyria = true;
  private currentRegion: RegionId = 'colosseum';
  private subzone: AudioSubzone = 'surface';
  private lastRaveKickMs = 0;

  // Procedural sequencer state
  private seqTimer: number | null = null;
  private stepIndex = 0;
  private barIndex = 0;

  // Custom Lyria HTMLAudioElement players cached per region
  private readonly lyriaTracks = new Map<RegionId, GeneratedRegionTrack>();
  private readonly lyriaElements = new Map<RegionId, HTMLAudioElement>();
  private fadeTimer: number | null = null;

  private createImpulseResponse(ctx: AudioContext, duration = 2.4, decay = 2.8): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return impulse;
  }

  private initContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    master.connect(analyser);
    analyser.connect(ctx.destination);

    // Procedural soundtrack bus (ducked smoothly when a region's Lyria AI track plays)
    const procBus = ctx.createGain();
    procBus.gain.value = 1.0;
    procBus.connect(master);

    // Lush concert-hall stereo reverb send
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createImpulseResponse(ctx, 2.6, 2.7);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.42;
    reverbSend.connect(convolver);
    convolver.connect(procBus);

    // Soft rhythmic echo send for flutes, kalimba, and wind harps
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.36;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.32;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2100;
    const delaySend = ctx.createGain();
    delaySend.gain.value = 0.28;

    delaySend.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(procBus);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);

    // Subtle atmospheric breeze / caldera / shoreline bed
    const bufLen = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const nd = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
      nd[i] = last * 2.1;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 450;
    windFilter.Q.value = 1.3;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.08;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(procBus);
    noiseSrc.start();

    // Crisp white noise buffer for subterranean rave hi-hats & spore shimmers
    const hatLen = Math.floor(ctx.sampleRate * 0.25);
    const hatBuf = ctx.createBuffer(1, hatLen, ctx.sampleRate);
    const hd = hatBuf.getChannelData(0);
    for (let i = 0; i < hatLen; i++) {
      hd[i] = Math.random() * 2 - 1;
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.analyser = analyser;
    this.proceduralBus = procBus;
    this.reverbSend = reverbSend;
    this.delaySend = delaySend;
    this.windFilter = windFilter;
    this.windGainNode = windGain;
    this.hiHatNoiseBuffer = hatBuf;
  }

  private playPadChord(freqs: number[], durationSec: number): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    const chordGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.linearRampToValueAtTime(1150, now + durationSec * 0.45);
    filter.frequency.linearRampToValueAtTime(540, now + durationSec);

    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.055, now + durationSec * 0.25);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.3);

    filter.connect(chordGain);
    chordGain.connect(this.proceduralBus);
    chordGain.connect(this.reverbSend);

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freqs[i];
      osc.detune.value = (i - 1.5) * 4.5;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.35);
    }
  }

  private playBassNote(freq: number, durationSec: number, punchy: boolean): void {
    if (!this.ctx || !this.proceduralBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = punchy ? 'sawtooth' : 'sine';
    osc.frequency.value = freq;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(punchy ? 340 : 210, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + durationSec);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(punchy ? 0.14 : 0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.proceduralBus);
    osc.start(now);
    osc.stop(now + durationSec + 0.08);
  }

  private playLeadVoice(
    freq: number,
    durationSec: number,
    timbre: RegionComposition['leadTimbre'],
  ): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || !this.delaySend) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';

    let peak = 0.085;
    if (timbre === 'flute') {
      osc.type = 'sine';
      filter.frequency.value = 2600;
      // Subtle expressive flute vibrato
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 5.4;
      lfoGain.gain.value = freq * 0.009;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
      lfo.stop(now + durationSec + 0.25);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.18);
    } else if (timbre === 'brass') {
      osc.type = 'sawtooth';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.linearRampToValueAtTime(1450, now + 0.08);
      filter.frequency.exponentialRampToValueAtTime(420, now + durationSec);
      peak = 0.075;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    } else if (timbre === 'kalimba' || timbre === 'bell') {
      osc.type = 'sine';
      filter.frequency.value = 4200;
      peak = timbre === 'kalimba' ? 0.1 : 0.07;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 1.4);

      // Glassy harmonic overtone
      const overtone = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.value = freq * (timbre === 'bell' ? 2.0 : 2.98);
      oGain.gain.setValueAtTime(peak * 0.35, now);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      overtone.connect(oGain);
      oGain.connect(this.reverbSend);
      overtone.start(now);
      overtone.stop(now + 0.2);
    } else {
      // Wind-harp
      osc.type = 'triangle';
      filter.frequency.setValueAtTime(3600, now);
      filter.frequency.exponentialRampToValueAtTime(900, now + durationSec * 1.3);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 1.35);
    }

    osc.frequency.value = freq;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.proceduralBus);
    gain.connect(this.reverbSend);
    gain.connect(this.delaySend);

    osc.start(now);
    osc.stop(now + durationSec * 1.5 + 0.1);
  }

  private playPluckArp(freq: number, bright: boolean): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || !this.delaySend) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = bright ? 'triangle' : 'sine';
    osc.frequency.value = freq;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright ? 2800 : 1800, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.35);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.048, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.proceduralBus);
    gain.connect(this.reverbSend);
    gain.connect(this.delaySend);

    osc.start(now);
    osc.stop(now + 0.45);
  }

  private playPercussion(kind: RegionComposition['percussion'], step: number): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || kind === 'none') return;
    const now = this.ctx.currentTime;

    if (kind === 'hive') {
      // Driving taiko tom on 0, 3, 6, 8, 11, 14 + metallic anvil on 4, 12
      if (step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14) {
        const tom = this.ctx.createOscillator();
        const tGain = this.ctx.createGain();
        tom.type = 'sine';
        tom.frequency.setValueAtTime(step % 8 === 0 ? 115 : 92, now);
        tom.frequency.exponentialRampToValueAtTime(42, now + 0.19);
        tGain.gain.setValueAtTime(0.16, now);
        tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        tom.connect(tGain);
        tGain.connect(this.proceduralBus);
        tGain.connect(this.reverbSend);
        tom.start(now);
        tom.stop(now + 0.24);
      }
      if (step === 4 || step === 12) {
        // Metallic forge clang
        const anvil = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        anvil.type = 'square';
        anvil.frequency.value = 784;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 6;
        aGain.gain.setValueAtTime(0.045, now);
        aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        anvil.connect(bp);
        bp.connect(aGain);
        aGain.connect(this.reverbSend);
        anvil.start(now);
        anvil.stop(now + 0.16);
      }
    } else if (kind === 'citadel' && (step === 0 || step === 4 || step === 8 || step === 12)) {
      // Soft warm woodblock/marimba pulse
      const wood = this.ctx.createOscillator();
      const wGain = this.ctx.createGain();
      wood.type = 'sine';
      wood.frequency.setValueAtTime(step === 0 ? 330 : 247, now);
      wGain.gain.setValueAtTime(0.04, now);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      wood.connect(wGain);
      wGain.connect(this.proceduralBus);
      wood.start(now);
      wood.stop(now + 0.09);
    } else if (kind === 'collective' && (step === 2 || step === 10)) {
      // Gentle water-drop harmonic ping
      const drop = this.ctx.createOscillator();
      const dGain = this.ctx.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(620, now);
      drop.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
      dGain.gain.setValueAtTime(0.032, now);
      dGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      drop.connect(dGain);
      dGain.connect(this.reverbSend);
      drop.start(now);
      drop.stop(now + 0.14);
    } else if (kind === 'air' && (step === 0 || step === 6 || step === 12)) {
      // Crisp high wind-chime shimmer
      const chime = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.value = step === 0 ? 1760 : step === 6 ? 2217 : 2637;
      cGain.gain.setValueAtTime(0.025, now);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      chime.connect(cGain);
      cGain.connect(this.reverbSend);
      chime.start(now);
      chime.stop(now + 0.6);
    }
  }

  private playRaveKick(): void {
    if (!this.ctx || !this.proceduralBus) return;
    const now = this.ctx.currentTime;
    this.lastRaveKickMs = performance.now();

    // Punchy TR-909 four-on-the-floor 140 BPM Acid House kick
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.21);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

    osc.connect(gain);
    gain.connect(this.proceduralBus);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  private playRaveClap(): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || !this.hiHatNoiseBuffer) return;
    const now = this.ctx.currentTime;
    // Classic 909 multi-tap handclap on beats 2 & 4
    const offsets = [0, 0.011, 0.022];
    for (let i = 0; i < offsets.length; i++) {
      const t = now + offsets[i];
      const src = this.ctx.createBufferSource();
      src.buffer = this.hiHatNoiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1280;
      bp.Q.value = 1.6;

      const gain = this.ctx.createGain();
      const dur = i === 2 ? 0.14 : 0.026;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 2 ? 0.11 : 0.085, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.proceduralBus);
      gain.connect(this.reverbSend);
      src.start(t);
      src.stop(t + dur + 0.02);
    }
  }

  private playRaveHat(open: boolean): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || !this.hiHatNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiHatNoiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6400 : 8800;

    const gain = this.ctx.createGain();
    const dur = open ? 0.14 : 0.038;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(open ? 0.075 : 0.04, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.proceduralBus);
    if (open) gain.connect(this.reverbSend);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  private playRaveAcid303(
    freq: number,
    prevFreq: number | null,
    accent: boolean,
    slide: boolean,
    bar: number,
    sixteenthSec: number,
  ): void {
    if (!this.ctx || !this.proceduralBus || !this.delaySend || !this.reverbSend) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = bar % 8 < 4 ? 'sawtooth' : 'square';

    if (slide && prevFreq !== null) {
      osc.frequency.setValueAtTime(prevFreq, now);
      osc.frequency.exponentialRampToValueAtTime(freq, now + sixteenthSec * 0.65);
    } else {
      osc.frequency.setValueAtTime(freq, now);
    }

    // Authentic TB-303 squelchy resonant filter sweep evolving over 16 bars
    const squelchWave = 0.5 + 0.5 * Math.sin((bar % 16) * (Math.PI / 8));
    const peakCutoff = (accent ? 2400 : 820) + squelchWave * 1550;
    const baseCutoff = 170 + squelchWave * 160;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = accent ? 13.5 : 8.0;
    filter.frequency.setValueAtTime(peakCutoff, now);
    filter.frequency.exponentialRampToValueAtTime(baseCutoff, now + (accent ? 0.15 : 0.11));

    const gain = this.ctx.createGain();
    const dur = slide ? sixteenthSec * 1.35 : sixteenthSec * 1.15;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.165 : 0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.proceduralBus);
    if (accent) {
      gain.connect(this.delaySend);
      gain.connect(this.reverbSend);
    }
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private playHouseChordStab(freqs: number[], durationSec: number): void {
    if (!this.ctx || !this.proceduralBus || !this.reverbSend || !this.delaySend) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + durationSec);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.052, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    filter.connect(gain);
    gain.connect(this.proceduralBus);
    gain.connect(this.reverbSend);
    gain.connect(this.delaySend);

    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freqs[i];
      osc.detune.value = (i - 1.5) * 6;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    }
  }

  private playMyceliumRaveStep(step: number, bar: number, sixteenthSec: number): void {
    // 140 BPM Classic Acid House in F# Minor / Dorian
    const houseChords = [
      [mtof(54), mtof(57), mtof(61), mtof(64)], // F#m7
      [mtof(50), mtof(54), mtof(57), mtof(61)], // Dmaj7
      [mtof(47), mtof(50), mtof(54), mtof(57)], // Bm7
      [mtof(49), mtof(52), mtof(56), mtof(59)], // C#m7
    ];
    // Iconic squelchy 16-step 303 acid bass riff (with octave jumps, accents & slides)
    const acidNotes: Array<{ midi: number; accent: boolean; slide: boolean } | null> = [
      { midi: 42, accent: true, slide: false },
      { midi: 42, accent: false, slide: false },
      { midi: 54, accent: true, slide: true },
      { midi: 45, accent: false, slide: false },
      null,
      { midi: 42, accent: false, slide: false },
      { midi: 49, accent: true, slide: true },
      { midi: 47, accent: false, slide: false },
      { midi: 42, accent: true, slide: false },
      { midi: 54, accent: false, slide: true },
      { midi: 57, accent: true, slide: false },
      { midi: 45, accent: false, slide: false },
      { midi: 42, accent: false, slide: false },
      { midi: 47, accent: true, slide: true },
      { midi: 49, accent: true, slide: false },
      { midi: 44, accent: false, slide: true },
    ];
    const sporeArp = [66, 69, 73, 76, 78, 81, 85, 88];
    const chordIdx = Math.floor(bar / 2) % houseChords.length;

    // 1. Driving 140 BPM 4-on-the-floor 909 kick
    if (step % 4 === 0) {
      this.playRaveKick();
    }

    // 2. Classic house clap on beats 2 & 4
    if (step === 4 || step === 12) {
      this.playRaveClap();
    }

    // 3. Offbeat open 909 hat + crisp 16th closed drive
    if (step % 4 === 2) {
      this.playRaveHat(true);
    } else if (step % 2 === 1) {
      this.playRaveHat(false);
    }

    // 4. Squelchy TB-303 Acid Bassline
    const entry = acidNotes[step];
    if (entry) {
      const transpose = chordIdx === 1 ? -4 : chordIdx === 2 ? -7 : chordIdx === 3 ? -5 : 0;
      const prevEntry = acidNotes[(step + 15) % 16];
      const prevFreq = prevEntry ? mtof(prevEntry.midi + transpose) : null;
      this.playRaveAcid303(
        mtof(entry.midi + transpose),
        prevFreq,
        entry.accent,
        entry.slide,
        bar,
        sixteenthSec,
      );
    }

    // 5. Syncopated classic house chord stabs
    if (step === 0 || step === 3 || step === 6 || step === 11) {
      this.playHouseChordStab(houseChords[chordIdx], sixteenthSec * 2.4);
    }

    // 6. Lush cavern pad wash every 2 bars + shimmering spore chimes
    if (step === 0 && bar % 2 === 0) {
      this.playPadChord(houseChords[chordIdx], sixteenthSec * 24);
    }
    if (step === 2 || step === 7 || step === 10 || step === 14) {
      const noteMidi = sporeArp[(step + bar * 3) % sporeArp.length];
      this.playLeadVoice(mtof(noteMidi), sixteenthSec * 1.8, step % 4 === 2 ? 'kalimba' : 'bell');
    }
  }

  private scheduleSequencer(): void {
    this.stopSequencer();
    if (!this.enabled || !this.ctx) return;

    const tick = () => {
      if (!this.enabled || !this.ctx) return;

      if (this.subzone === 'mycelium-rave') {
        const sixteenthSec = 60 / 140 / 4; // 140 BPM Acid House
        const step = this.stepIndex % 16;
        this.playMyceliumRaveStep(step, this.barIndex, sixteenthSec);
        this.stepIndex++;
        if (this.stepIndex % 16 === 0) {
          this.barIndex++;
        }
        this.seqTimer = window.setTimeout(tick, Math.round(sixteenthSec * 1000));
        return;
      }

      const comp = COMPOSITIONS[this.currentRegion];
      const eighthSec = 60 / comp.bpm / 2;

      // Only trigger procedural notes when procedural layer is audible
      const usingLyria = this.isLyriaActiveForCurrentRegion();
      if (!usingLyria) {
        const step = this.stepIndex % 16;
        const chordIdx = this.barIndex % comp.padChords.length;

        if (step === 0) {
          this.playPadChord(comp.padChords[chordIdx], eighthSec * 8);
          this.playBassNote(comp.bass[chordIdx], eighthSec * 6, this.currentRegion === 'hive');
        } else if (step === 8) {
          this.playBassNote(comp.bass[chordIdx], eighthSec * 5, this.currentRegion === 'hive');
        }

        // Flowing arpeggio notes
        if (step % 2 === 0 || this.currentRegion === 'air' || this.currentRegion === 'collective') {
          const arpNote = comp.arp[(step + this.barIndex * 2) % comp.arp.length];
          this.playPluckArp(arpNote, this.currentRegion !== 'hive');
        }

        // Melodic theme voice (rests every 4th bar to breathe naturally like a film score)
        const melNote = comp.melody[step];
        if (melNote !== null && this.barIndex % 4 !== 3) {
          this.playLeadVoice(melNote, eighthSec * 1.85, comp.leadTimbre);
        }

        this.playPercussion(comp.percussion, step);

        this.stepIndex++;
        if (this.stepIndex % 16 === 0) {
          this.barIndex++;
        }
      }

      const nextMs = Math.max(140, Math.round(eighthSec * 1000));
      this.seqTimer = window.setTimeout(tick, nextMs);
    };

    tick();
  }

  private stopSequencer(): void {
    if (this.seqTimer !== null) {
      clearTimeout(this.seqTimer);
      this.seqTimer = null;
    }
  }

  public isLyriaActiveForCurrentRegion(): boolean {
    if (this.subzone === 'mycelium-rave') return false;
    return this.preferLyria && this.lyriaTracks.has(this.currentRegion);
  }

  private syncPlaybackMix(): void {
    const usingLyria = this.enabled && this.isLyriaActiveForCurrentRegion();

    // Smoothly set Web Audio procedural bus gain
    if (this.ctx && this.masterGain && this.proceduralBus) {
      const now = this.ctx.currentTime;
      const targetMaster = this.enabled ? Math.max(0.0001, this.volume * 0.85) : 0.0001;
      this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.25);

      const targetProc = usingLyria ? 0.0001 : 1.0;
      this.proceduralBus.gain.setTargetAtTime(targetProc, now, 0.45);

      if (this.windFilter && this.windGainNode) {
        if (this.subzone === 'mycelium-rave') {
          // Deep resonant subterranean cavern ambient hum
          this.windFilter.frequency.setTargetAtTime(135, now, 0.45);
          this.windFilter.Q.setTargetAtTime(2.8, now, 0.45);
          this.windGainNode.gain.setTargetAtTime(0.16, now, 0.45);
        } else {
          const comp = COMPOSITIONS[this.currentRegion];
          this.windFilter.frequency.setTargetAtTime(comp.windHz, now, 0.8);
          this.windFilter.Q.setTargetAtTime(1.3, now, 0.8);
          this.windGainNode.gain.setTargetAtTime(comp.windGain, now, 0.8);
        }
      }
    }

    // Smoothly crossfade HTMLAudioElements for Lyria region tracks
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }

    // Start target region Lyria audio if active
    const activeEl = usingLyria ? this.lyriaElements.get(this.currentRegion) : undefined;
    if (activeEl) {
      activeEl.loop = true;
      if (activeEl.paused) {
        activeEl.volume = 0;
        void activeEl.play().catch(() => {
          // Browser autoplay policy; user interaction will resume
        });
      }
    }

    // Crossfade volumes over ~750ms
    const targetVol = this.volume * 0.9;
    this.fadeTimer = window.setInterval(() => {
      let allSettled = true;
      for (const [id, el] of this.lyriaElements.entries()) {
        const desired = usingLyria && id === this.currentRegion ? targetVol : 0;
        const diff = desired - el.volume;
        if (Math.abs(diff) <= 0.04) {
          el.volume = Math.max(0, Math.min(1, desired));
          if (desired === 0 && !el.paused) {
            el.pause();
          }
        } else {
          el.volume = Math.max(0, Math.min(1, el.volume + diff * 0.22));
          allSettled = false;
        }
      }
      if (allSettled && this.fadeTimer !== null) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 45);
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      this.initContext();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      this.syncPlaybackMix();
      this.scheduleSequencer();
    } else {
      this.stopSequencer();
      this.syncPlaybackMix();
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncPlaybackMix();
  }

  public setPreferLyria(useLyria: boolean): void {
    this.preferLyria = useLyria;
    this.syncPlaybackMix();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setSubzone(zone: AudioSubzone): void {
    if (zone === this.subzone) return;
    this.subzone = zone;
    this.stepIndex = 0;
    this.barIndex = 0;
    this.syncPlaybackMix();
    if (this.enabled) {
      this.scheduleSequencer();
    }
  }

  public getRavePulse(elapsed: number): RavePulseEnvelope {
    const phase = elapsed * (140 / 60);
    const frac = phase - Math.floor(phase);

    // Live Web Audio FFT energy when 140 BPM acid house soundscape is playing
    if (this.enabled && this.subzone === 'mycelium-rave' && this.analyser) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let bassSum = 0;
      for (let i = 0; i < 6; i++) bassSum += this.freqBins[i];
      let midSum = 0;
      for (let i = 6; i < 22; i++) midSum += this.freqBins[i];
      let highSum = 0;
      for (let i = 22; i < 48; i++) highSum += this.freqBins[i];

      const bass = Math.min(1, (bassSum / (6 * 255)) * 1.9);
      const mid = Math.min(1, (midSum / (16 * 255)) * 2.2);
      const high = Math.min(1, (highSum / (26 * 255)) * 2.6);

      const dtKick = Math.max(0, (performance.now() - this.lastRaveKickMs) / 1000);
      const kickEnv = Math.exp(-dtKick * 8.0);
      const beat = Math.min(1, Math.max(kickEnv, bass * 0.85));
      return { beat, bass, mid, high, phase };
    }

    // Smooth synchronized 140 BPM fallback pulse when muted
    const beat = Math.exp(-frac * 7.2);
    const bass = 0.25 + beat * 0.72;
    const mid = 0.35 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(phase * Math.PI * 1.5), 2);
    const high = 0.2 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(phase * Math.PI * 2 + 1.2), 3);
    return { beat, bass, mid, high, phase };
  }

  public setRegion(region: RegionId): void {
    if (region === this.currentRegion) return;
    this.currentRegion = region;
    this.stepIndex = 0;
    this.barIndex = 0;
    this.syncPlaybackMix();
  }

  public setRegionLyriaTrack(track: GeneratedRegionTrack): void {
    this.lyriaTracks.set(track.regionId, track);

    const existing = this.lyriaElements.get(track.regionId);
    if (existing) {
      existing.pause();
      existing.src = '';
    }

    const audioEl = new Audio(track.audioDataUrl);
    audioEl.loop = true;
    audioEl.volume = 0;
    this.lyriaElements.set(track.regionId, audioEl);

    if (this.enabled) {
      this.syncPlaybackMix();
    }
  }

  public getRegionTrack(region: RegionId): GeneratedRegionTrack | undefined {
    return this.lyriaTracks.get(region);
  }

  public getProfile(region: RegionId) {
    return REGION_MUSIC_PROFILES[region];
  }

  /**
   * Synthesizes a dramatic one-shot Hydrogen Fusion Explosion sound effect
   * (sub-bass shockwave boom + broadband plasma roar + crystalline atomic resonance).
   */
  public playFusionExplosion(): void {
    try {
      this.initContext();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const ctx = this.ctx;
      const t = ctx.currentTime + 0.01;
      const outGain = ctx.createGain();
      outGain.gain.setValueAtTime(Math.max(0.32, this.volume * 0.65), t);
      outGain.connect(ctx.destination);

      // 1. Sub-bass shockwave drop (135Hz -> 24Hz)
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(135, t);
      subOsc.frequency.exponentialRampToValueAtTime(24, t + 0.95);
      subGain.gain.setValueAtTime(0.001, t);
      subGain.gain.linearRampToValueAtTime(0.95, t + 0.02);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
      subOsc.connect(subGain);
      subGain.connect(outGain);
      subOsc.start(t);
      subOsc.stop(t + 1.5);

      // 2. Broadband plasma shockwave burst (lowpass swept white noise)
      const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.42));
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 1.35);
      filter.Q.value = 1.8;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.75, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 1.55);
      noiseSrc.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(outGain);
      noiseSrc.start(t);
      noiseSrc.stop(t + 1.6);

      // 3. Crystalline binding-energy harmonic shimmer (D5 + A5 + F#6)
      for (const freq of [587.33, 880, 1479.98]) {
        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(freq, t + 0.04);
        chime.frequency.exponentialRampToValueAtTime(freq * 0.985, t + 1.7);
        chimeGain.gain.setValueAtTime(0.001, t + 0.04);
        chimeGain.gain.linearRampToValueAtTime(0.14, t + 0.12);
        chimeGain.gain.exponentialRampToValueAtTime(0.0008, t + 1.8);
        chime.connect(chimeGain);
        chimeGain.connect(outGain);
        chime.start(t + 0.04);
        chime.stop(t + 1.85);
      }
    } catch {
      // Ignore Web Audio autoplay restrictions if user hasn't interacted yet
    }
  }

  private sfxMuted = false;

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  private ensureSfxCtx(): AudioContext | null {
    if (this.sfxMuted) return null;
    try {
      this.initContext();
      if (!this.ctx) return null;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public playOlliePop(isInlineSkates: boolean): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isInlineSkates ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(isInlineSkates ? 290 : 195, t);
    osc.frequency.exponentialRampToValueAtTime(isInlineSkates ? 640 : 95, t + 0.09);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14 * this.volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playRailSnap(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    // Crisp metallic clack + ring
    for (const freq of [1180, 1760]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t + 0.12);
      gain.gain.setValueAtTime(0.11 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  public playGrindSpark(
    pitchBoost = 0,
    surfaceClass: 'rail' | 'ledge' | 'wire' | 'pole_bar' = 'rail',
  ): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.hiHatNoiseBuffer) return;
    const t = ctx.currentTime + 0.004;

    if (surfaceClass === 'wire') {
      // Singing high-tension electric wire hum + micro crackle
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660 + pitchBoost * 420, t);
      osc.frequency.exponentialRampToValueAtTime(740 + pitchBoost * 460, t + 0.065);
      gain.gain.setValueAtTime(0.052 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.072);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.078);
    } else if (surfaceClass === 'pole_bar') {
      // Hollow metallic pole-top balance ring
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1120 + pitchBoost * 380, t);
      gain.gain.setValueAtTime(0.055 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    }

    const src = ctx.createBufferSource();
    src.buffer = this.hiHatNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    if (surfaceClass === 'ledge') {
      // Deeper gritty concrete/stone ledge rasp
      bp.frequency.value = 1450 + pitchBoost * 650;
      bp.Q.value = 2.4;
    } else if (surfaceClass === 'wire') {
      bp.frequency.value = 5200 + pitchBoost * 1800;
      bp.Q.value = 6.2;
    } else {
      bp.frequency.value = 3400 + pitchBoost * 1600;
      bp.Q.value = 4.2;
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime((surfaceClass === 'ledge' ? 0.078 : 0.065) * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.075);
  }

  /**
   * Quiet crisp confirmation on Clean landings; subdued low thud on Sketchy landings (Spec §7).
   */
  public playLandingConfirm(grade: 'clean' | 'sketchy'): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.003;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (grade === 'clean') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(780, t + 0.055);
      gain.gain.setValueAtTime(0.055 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(62, t + 0.08);
      gain.gain.setValueAtTime(0.032 * this.volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /**
   * Springy pneumatic bounce chime when launching off a moving street vehicle roof.
   */
  public playVehicleRoofBounce(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.004;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.13);
    gain.gain.setValueAtTime(0.14 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  /**
   * Bright ascending harmonic chord when completing a full 6-word Movement Sentence.
   */
  public playSentenceComplete(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const chord = [587.33, 739.99, 880, 1174.66, 1479.98];
    for (let i = 0; i < chord.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.036;
      osc.frequency.value = chord[i];
      gain.gain.setValueAtTime(0.085 * this.volume, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.36);
    }
  }

  public playWallJump(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.14);
    gain.gain.setValueAtTime(0.16 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playTrickChime(multiplier: number): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    const base = scale[Math.min(scale.length - 1, Math.max(0, multiplier - 1))];
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base * (i === 0 ? 1 : 1.5), t + i * 0.045);
      gain.gain.setValueAtTime(0.001, t + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.11 * this.volume, t + i * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + i * 0.045);
      osc.stop(t + i * 0.045 + 0.22);
    }
  }

  public playComboBank(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[i];
      const st = t + i * 0.032;
      gain.gain.setValueAtTime(0.085 * this.volume, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.28);
    }
  }

  public playCharacterSwitch(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(480, t + 0.22);
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.14);
    gain.gain.setValueAtTime(0.12 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playElementAttack(stance: string, isSkill: boolean): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';

    if (stance === 'fire_ai') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isSkill ? 520 : 380, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + (isSkill ? 0.28 : 0.14));
      filter.frequency.value = 1800;
    } else if (stance === 'water_nano') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isSkill ? 740 : 540, t);
      osc.frequency.exponentialRampToValueAtTime(1120, t + (isSkill ? 0.24 : 0.12));
      filter.frequency.value = 3200;
    } else if (stance === 'earth_chain') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isSkill ? 160 : 190, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + (isSkill ? 0.34 : 0.16));
      filter.frequency.value = 640;
    } else {
      // air_quantum
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isSkill ? 980 : 680, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + (isSkill ? 0.26 : 0.13));
      filter.frequency.value = 2800;
    }

    gain.gain.setValueAtTime((isSkill ? 0.17 : 0.11) * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isSkill ? 0.34 : 0.17));
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (isSkill ? 0.36 : 0.18));
  }

  public playHitConfirm(heavy: boolean): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.004;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 185 : 260, t);
    osc.frequency.exponentialRampToValueAtTime(46, t + (heavy ? 0.18 : 0.09));
    gain.gain.setValueAtTime((heavy ? 0.24 : 0.15) * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.2 : 0.1));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + (heavy ? 0.22 : 0.12));
  }

  public playPlayerHurt(): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.004;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.22);
    gain.gain.setValueAtTime(0.18 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playWaveFanfare(victory: boolean): void {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    const seq = victory
      ? [440, 554.37, 659.25, 880]
      : [392, 493.88, 587.33];
    for (let i = 0; i < seq.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.09;
      osc.frequency.value = seq[i];
      gain.gain.setValueAtTime(0.12 * this.volume, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.45);
    }
  }

  public dispose(): void {
    this.stopSequencer();
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    for (const el of this.lyriaElements.values()) {
      el.pause();
      el.src = '';
    }
    this.lyriaElements.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
