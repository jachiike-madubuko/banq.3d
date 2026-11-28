import { RegionId } from './wiki';

export interface RegionMusicProfile {
  regionId: RegionId;
  trackTitle: string;
  keySignature: string;
  bpm: number;
  instruments: string;
  mood: string;
  defaultPrompt: string;
}

export const REGION_MUSIC_PROFILES: Record<RegionId, RegionMusicProfile> = {
  colosseum: {
    regionId: 'colosseum',
    trackTitle: 'Clash at the Convergence Arena',
    keySignature: 'D Minor',
    bpm: 124,
    instruments: 'War horns · Driving low strings · Resonant timpani · Choir-like brass',
    mood: 'Heroic, charged, arena showdown',
    defaultPrompt:
      'Instrumental anime battle arena orchestral score in D Minor at 124 BPM, dramatic Studio Ghibli meets Genshin Impact boss showdown style. Resonant war horns, driving staccato cellos, thunderous timpani rolls, and soaring brass fanfare evoking a sunlit stone colosseum at the crossroads of four elemental kingdoms. Heroic, tense, loopable, no vocals.',
  },
  seam: {
    regionId: 'seam',
    trackTitle: 'Binding Energy (Dante & Zephyra)',
    keySignature: 'D Lydian',
    bpm: 72,
    instruments: 'Cello harmonic pad · Crystalline harp · Warm brass fifths',
    mood: 'Reverent, luminous, secluded island sanctuary',
    defaultPrompt:
      'Instrumental anime fantasy soundtrack in D Lydian at 72 BPM, Studio Ghibli meets Genshin Impact orchestral style. Warm cello chords weaving with delicate crystalline harp arpeggios and distant French horn fifths, luminous and reverent atmosphere of twin obelisks and hydrogen fusion on a remote ocean sanctuary island. Seamless loopable ambient score, no vocals.',
  },
  citadel: {
    regionId: 'citadel',
    trackTitle: 'Terraces of the Merkle Root',
    keySignature: 'E Major',
    bpm: 92,
    instruments: 'Chamber flute · Plucked lute · Stone marimba · Warm strings',
    mood: 'Sunlit, noble, timeless craftsmanship',
    defaultPrompt:
      'Instrumental pastoral chamber adventure soundtrack in E Major at 92 BPM, Joe Hisaishi and Yu-Peng Chen inspired. Bright wooden flute melody soaring over plucked acoustic lute, warm marimba rhythmic pulses, and sunlit string harmonies evoking a grand terraced limestone city with cypress trees and golden spires. Uplifting, painterly, no vocals.',
  },
  hive: {
    regionId: 'hive',
    trackTitle: 'Pulse of the Obsidian Caldera',
    keySignature: 'G Phrygian',
    bpm: 118,
    instruments: 'Taiko & anvil percussion · Analog brass · Sub-obsidian synth',
    mood: 'Volcanic, kinetic, neural forge',
    defaultPrompt:
      'Instrumental cinematic sci-fi fantasy action-ambient score in G Phrygian at 118 BPM. Deep volcanic sub-bass drone, resonant taiko drums and metallic anvil strikes, pulsing analog synth brass ostinato and glowing neural arpeggios evoking a vast obsidian volcanic caldera powered by an ancient AI reactor core. Tense, rhythmic, grand, no vocals.',
  },
  collective: {
    regionId: 'collective',
    trackTitle: 'Currents of Nanobot Lake',
    keySignature: 'F Lydian',
    bpm: 84,
    instruments: 'Glass kalimba · Shimmering aquatic pads · Soft sub-tide',
    mood: 'Fluid, iridescent, tranquil wonder',
    defaultPrompt:
      'Instrumental serene aquatic fantasy electronica in F Lydian at 84 BPM. Cascading glass marimba and kalimba water droplets with lush stereo shimmer pads, gentle harp harmonics, and subtle bioluminescent synth textures evoking a tranquil sunken turquoise lake dotted with silver-pearl domes and orbiting nanite swarms. Dreamy, floating, no vocals.',
  },
  air: {
    regionId: 'air',
    trackTitle: 'Wind Harps of the High Plateau',
    keySignature: 'A Mixolydian',
    bpm: 102,
    instruments: 'Highland pan flute · Sweeping wind-harp · Quantum chimes',
    mood: 'Soaring, crisp, open sky',
    defaultPrompt:
      'Instrumental soaring high-altitude fantasy score in A Mixolydian at 102 BPM, painterly anime adventure style. Expressive highland flute melodies dancing above sweeping Celtic wind-harp glissandos, sparkling metallic wind chimes, and breezy open-fifth strings evoking sunlit white alabaster cliffs and floating stone monoliths above the clouds. Exhilarating, airy, no vocals.',
  },
};
