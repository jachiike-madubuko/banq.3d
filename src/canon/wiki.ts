export type RegionId = 'colosseum' | 'citadel' | 'hive' | 'collective' | 'air' | 'seam';

export type StoryStateId =
  | 's1_semifinals'
  | 's1_final_dusk'
  | 's2_aftermath'
  | 's3_merkle_breach';

export interface StoryStateInfo {
  id: StoryStateId;
  shortLabel: string;
  seasonTag: string;
  title: string;
  summary: string;
  defaultTimeOfDay: number;
  accentHex: string;
}

export const STORY_STATES: StoryStateInfo[] = [
  {
    id: 's1_semifinals',
    shortLabel: 'S1 Semis',
    seasonTag: 'Season 1 · Semifinals',
    title: 'Split-Ring Semifinals',
    summary:
      'The Grand Arena is divided by a humming black obsidian wall into twin rings. Fire red and Air blue banners hang over opposing stands while Water bookmakers post rigged odds below.',
    defaultTimeOfDay: 10.4,
    accentHex: '#f0b85a',
  },
  {
    id: 's1_final_dusk',
    shortLabel: 'S1 Final',
    seasonTag: 'Season 1 · Final Dusk',
    title: 'The Unified Final at Dusk',
    summary:
      'The dividing wall retracts into one grand sand ring bathed in late-afternoon raking dusk light. All four nations unfurl their banners as Dante and Zeferra approach the center.',
    defaultTimeOfDay: 17.5,
    accentHex: '#ff9d57',
  },
  {
    id: 's2_aftermath',
    shortLabel: 'S2 Crater',
    seasonTag: 'Season 2 · Aftermath',
    title: 'Post-Explosion Crater & Water Lockdown',
    summary:
      'A glassy fusion crater scars the Grand Arena floor under Energy Board perimeter pylons. In Water Nation, metered cisterns lock down under red rationing alarms.',
    defaultTimeOfDay: 14.2,
    accentHex: '#e85d4a',
  },
  {
    id: 's3_merkle_breach',
    shortLabel: 'S3 Breach',
    seasonTag: 'Season 3 · Merkle Breach',
    title: 'In-Forrest Merkle Root Breach',
    summary:
      'Emergency beams sweep Earth Nation’s In-Forrest campus as chains rattle overhead, Archive blocks fracture, and the 13-booth Blind Ceremony chamber flickers under breach alerts.',
    defaultTimeOfDay: 20.6,
    accentHex: '#34d399',
  },
];

export interface StoryLocationPin {
  id: string;
  regionId: RegionId;
  name: string;
  subtitle: string;
  seasonTag: string;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  walkInInterior?: boolean;
}

export interface RegionCanon {
  id: RegionId;
  name: string;
  pillar: string;
  element: string;
  biome: string;
  landmarkName: string;
  accentHex: string;
  summary: string;
  architectureNotes: string;
  center: [number, number];
  spawn: {
    x: number;
    z: number;
    yaw: number;
    pitch: number;
  };
}

export interface OriginMyth {
  id: string;
  title: string;
  tradition: string;
  body: string;
}

export const SEAM_ISLAND_CENTER: [number, number] = [-2450, 2450];

export const BANQ_REGIONS: Record<RegionId, RegionCanon> = {
  colosseum: {
    id: 'colosseum',
    name: 'Neutral Center · Grand Arena',
    pillar: 'Neutral Civic District',
    element: 'Hydrogen · Convergence',
    biome: 'Grand Arena, Rotunda & Nuclear Seat',
    landmarkName: 'The Grand Arena',
    accentHex: '#f0b85a',
    summary:
      'The neutral civic crossroads where all four nations meet without claiming soil. Anchored by the 40,000-seat Grand Arena and its mirrored under-stand locker wings, The Rotunda of Four (and its Fifth Door), the Energy Board Nuclear Core, and the Treaty Halls.',
    architectureNotes:
      'Raw neutral limestone and concrete with nation identity confined strictly to banners and signage. Connected to all four nations by sweeping diagonal express highways and nuclear conduit lines.',
    center: [0, 0],
    spawn: { x: 0, z: 36, yaw: 0, pitch: -0.09 },
  },
  citadel: {
    id: 'citadel',
    name: 'Earth Nation · The Citadel',
    pillar: 'Blockchain',
    element: 'Earth',
    biome: 'Terraced Stone, Dark Wood & Moss',
    landmarkName: 'In-Forrest & The Merkle Root',
    accentHex: '#34c986',
    summary:
      'A vast terraced Earth Nation metropolis of dark timber, cut limestone, moss, bronze, and emerald glass. Home to In-Forrest and the Merkle Root, the 13-booth Blind Ceremony chamber, Calex’s Family Palace with its 60m empty West Wing, Ledger Gates, Hackers’ Hangouts, and the hidden Underground Mycelium Rave.',
    architectureNotes:
      'Strict Blockchain-only technology: humming stone-block archives, chain-linked ledger boulevards, keyring lobby walls, emerald consensus beacons, and subterranean fungal acoustics.',
    center: [1150, -1150],
    spawn: { x: 1005, z: -1005, yaw: -Math.PI * 0.75, pitch: -0.08 },
  },
  hive: {
    id: 'hive',
    name: 'Fire Nation · The Hive',
    pillar: 'AI',
    element: 'Fire',
    biome: 'Volcanic Geothermal Caldera & Vertical Wards',
    landmarkName: 'Geothermal Honeycomb Core',
    accentHex: '#f06436',
    summary:
      'A stark vertical hierarchy built into volcanic basalt. Soot-stained Low Ward alleys, Coil Street Bakery, the climbable Tannery Roof, and Fernando’s debt-ledger Gang Den rise uphill past working flame-lamps toward affluent Fire-Houses, the Geothermal Honeycomb Caldera, and the cold blue-white AI Hive Server Facility.',
    architectureNotes:
      'Strict Fire/AI separation: geothermal honeycomb towers, obsidian conduits, warm reasoning-flame lamps contrasting with sputtering Low Ward fixtures, and sterile server aisles.',
    center: [1150, 1150],
    spawn: { x: 865, z: 915, yaw: -Math.PI * 0.25, pitch: -0.07 },
  },
  collective: {
    id: 'collective',
    name: 'Water Nation · The Collective',
    pillar: 'Nanotech',
    element: 'Water',
    biome: 'Sub-Sea-Level Nanobot Sea & Glass Terraces',
    landmarkName: 'The Swarm Nexus',
    accentHex: '#2ec4b6',
    summary:
      'An expansive sunken Nanobot Sea ringed by rounded pale-glass terraces and elevated pearl hydro-concourses. Features the serene Water Hospital and Wai’s nano-scanning bay, terraced Rationed Water Markets with metered cisterns, and the civic-brutalist Cadet Corps & Police HQ.',
    architectureNotes:
      'Strict Water/Nanotech separation: translucent sea-glass pavilions, mist channels, shifting nanite fabricator domes, metered public cisterns, and a 50m brutalist cadet training yard.',
    center: [-1150, 1150],
    spawn: { x: -895, z: 975, yaw: Math.PI * 0.25, pitch: -0.1 },
  },
  air: {
    id: 'air',
    name: 'Air Nation · Air Dominion',
    pillar: 'Quantum',
    element: 'Air',
    biome: 'High Alabaster Plateau & Sky-Bridges',
    landmarkName: 'The Entanglement Spire',
    accentHex: '#6cb8f5',
    summary:
      'Bright alabaster cliffs lifting an elevated kingdom into high alpine winds. Features the soaring Entanglement Spire, the Noble Family House gala hall, the sunlit mirrored Dance Studio, the Founding Night Recital Hall & Green Room, and the circular Air Parliament crowning the northern cliff.',
    architectureNotes:
      'Strict Air/Quantum separation: bright white stone and Air-house blue trims, sprung timber practice floors, suspended quantum ring observatories, and floating perimeter sky-isles.',
    center: [-1150, -1150],
    spawn: { x: -985, z: -985, yaw: Math.PI * 0.75, pitch: -0.06 },
  },
  seam: {
    id: 'seam',
    name: 'Genesis Seam Island',
    pillar: 'Atomic Genesis Layer',
    element: 'Hydrogen · Fusion',
    biome: 'Distant Outer Ocean Sanctuary',
    landmarkName: 'Twin Obelisks of Dante & Zeferra',
    accentHex: '#e8c170',
    summary:
      'Far beyond the mainland across the outer sea lies the secluded Genesis Seam Island—not a fifth nation, but the atomic sanctuary honoring Dante and Zeferra, two halves of one being united by binding energy.',
    architectureNotes:
      'Isolated ocean-ringed sanctuary cliffs, concentric stone compass rings, wave-lapped granite piers, and twin gold-and-azure resonance obelisks cradling a suspended hydrogen fusion hearth.',
    center: SEAM_ISLAND_CENTER,
    spawn: {
      x: SEAM_ISLAND_CENTER[0],
      z: SEAM_ISLAND_CENTER[1] + 58,
      yaw: 0,
      pitch: -0.1,
    },
  },
};

export const STORY_LOCATIONS: StoryLocationPin[] = [
  // --- NEUTRAL CENTER ---
  {
    id: 'grand-arena-floor',
    regionId: 'colosseum',
    name: 'Grand Arena Floor',
    subtitle: '100m sand ring · 40,000-seat bowl · reactive to Story State',
    seasonTag: 'S1–S2',
    x: 0,
    z: 34,
    yaw: 0,
    pitch: -0.08,
  },
  {
    id: 'west-locker-dante',
    regionId: 'colosseum',
    name: 'West Locker & Tunnel (Dante)',
    subtitle: 'Damp weathered concrete, caged amber bulbs, cloth tape, 60m tunnel',
    seasonTag: 'S1',
    x: -115,
    z: 0,
    yaw: -Math.PI * 0.5,
    pitch: -0.04,
    walkInInterior: true,
  },
  {
    id: 'east-locker-zeferra',
    regionId: 'colosseum',
    name: 'East Locker & Tunnel (Zeferra)',
    subtitle: 'Clean stark concrete, white lilies, speckled mirror, chalkboard room',
    seasonTag: 'S1',
    x: 115,
    z: 0,
    yaw: Math.PI * 0.5,
    pitch: -0.04,
    walkInInterior: true,
  },
  {
    id: 'service-corridor-handoff',
    regionId: 'colosseum',
    name: 'Service Corridor & Bookmakers',
    subtitle: 'Backstage Fernando & Kite handoff + Water-rigged odds alcoves',
    seasonTag: 'S1',
    x: 0,
    z: 96,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'rotunda-of-four',
    regionId: 'colosseum',
    name: 'The Rotunda of Four & Fifth Door',
    subtitle: '40m domed council chamber, nursery wing, and the unopened Fifth Door',
    seasonTag: 'S1–S4',
    x: 0,
    z: -258,
    yaw: 0,
    pitch: -0.06,
    walkInInterior: true,
  },
  {
    id: 'energy-board-nuclear',
    regionId: 'colosseum',
    name: 'Energy Board & Nuclear Source',
    subtitle: 'Guarded regulated nuclear core feeding all four national grids',
    seasonTag: 'S2–S3',
    x: -220,
    z: -214,
    yaw: 0,
    pitch: -0.06,
    walkInInterior: true,
  },
  {
    id: 'treaty-halls',
    regionId: 'colosseum',
    name: 'Neutral Treaty Halls',
    subtitle: 'Four-nation diplomatic colonnade & tech-separation tablets',
    seasonTag: 'S1–S4',
    x: 210,
    z: -216,
    yaw: 0,
    pitch: -0.06,
  },
  {
    id: 'colosseum-resonance-vault',
    regionId: 'colosseum',
    name: 'Under-Arena Resonance Vault',
    subtitle: 'Subterranean Fifth-Door sound lounge beneath the Grand Arena',
    seasonTag: 'Secret',
    x: 48,
    z: -58,
    yaw: -Math.PI * 0.75,
    pitch: -0.06,
  },

  // --- FIRE NATION ---
  {
    id: 'fire-low-ward',
    regionId: 'hive',
    name: 'Low Ward & Coil Street Bakery',
    subtitle: 'Soot-stained alleys, sputtering lamps, climbable Tannery Roof',
    seasonTag: 'S1',
    x: 874,
    z: 924,
    yaw: -Math.PI * 0.25,
    pitch: -0.05,
  },
  {
    id: 'fire-gang-den',
    regionId: 'hive',
    name: 'Low Ward Gang Den',
    subtitle: 'Walk-in den with Fernando’s debt ledger & scratched circle-line chits',
    seasonTag: 'S1–S2',
    x: 905,
    z: 980,
    yaw: Math.PI,
    pitch: -0.04,
    walkInInterior: true,
  },
  {
    id: 'fire-upper-houses',
    regionId: 'hive',
    name: 'Upper Flame Streets & Fire-Houses',
    subtitle: 'Uphill reasoning-flame avenue & affluent carved-crest estates',
    seasonTag: 'S1–S2',
    x: 1035,
    z: 1035,
    yaw: -Math.PI * 0.25,
    pitch: -0.06,
  },
  {
    id: 'fire-hive-caldera',
    regionId: 'hive',
    name: 'Geothermal Honeycomb Caldera',
    subtitle: 'Volcanic magma basin, honeycomb basalt towers & The Core',
    seasonTag: 'S1–S4',
    x: 1095,
    z: 1150,
    yaw: -Math.PI * 0.5,
    pitch: -0.05,
  },
  {
    id: 'fire-ai-server-facility',
    regionId: 'hive',
    name: 'AI Hive Server Facility',
    subtitle: 'Cold blue-white neural server aisles (Season 4 Wai Recall set-piece)',
    seasonTag: 'S4',
    x: 1304,
    z: 1260,
    yaw: -Math.PI * 0.5,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'fire-caldera-forge',
    regionId: 'hive',
    name: 'Caldera Sub-Bass Forge',
    subtitle: 'Subterranean magma-synth rave cavern beneath The Hive',
    seasonTag: 'Secret',
    x: 1048,
    z: 1078,
    yaw: -Math.PI * 0.25,
    pitch: -0.06,
  },

  // --- WATER NATION ---
  {
    id: 'water-hospital',
    regionId: 'collective',
    name: 'Water Hospital & Wai’s Scan Bay',
    subtitle: 'Rounded pale-glass pavilion, recovery ward & mist courtyard',
    seasonTag: 'S2',
    x: -930,
    z: 988,
    yaw: Math.PI,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'water-ration-markets',
    regionId: 'collective',
    name: 'Rationed Markets & Metered Cisterns',
    subtitle: 'Terraced cistern plazas reactive to S2/S3 Water Deprivation lockdown',
    seasonTag: 'S2–S3',
    x: -1030,
    z: 1272,
    yaw: Math.PI,
    pitch: -0.06,
  },
  {
    id: 'water-swarm-nexus',
    regionId: 'collective',
    name: 'Nanobot Sea & Swarm Nexus',
    subtitle: 'Elevated pearl hydro-concourses above the shimmering nanite lake',
    seasonTag: 'S1–S4',
    x: -1085,
    z: 1150,
    yaw: Math.PI * 0.5,
    pitch: -0.05,
  },
  {
    id: 'water-cadet-hq',
    regionId: 'collective',
    name: 'Cadet Corps & Police HQ',
    subtitle: 'Brutalist teal-concrete fortress, 50m yard, drill hall & evidence vault',
    seasonTag: 'S2–S3',
    x: -1300,
    z: 1120,
    yaw: Math.PI * 0.5,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'water-abyssal-club',
    regionId: 'collective',
    name: 'Abyssal Hydro Club',
    subtitle: 'Subterranean nanite-reef club beneath the Swarm Nexus',
    seasonTag: 'Secret',
    x: -1028,
    z: 1080,
    yaw: Math.PI * 0.25,
    pitch: -0.06,
  },

  // --- AIR NATION ---
  {
    id: 'air-entanglement-spire',
    regionId: 'air',
    name: 'The Entanglement Spire',
    subtitle: '96m double-helix quantum spire & sky-bridge plaza',
    seasonTag: 'S1–S4',
    x: -1150,
    z: -1090,
    yaw: 0,
    pitch: -0.04,
  },
  {
    id: 'air-noble-house',
    regionId: 'air',
    name: 'Noble Family House (Gala Hall)',
    subtitle: 'Tall alabaster & Air-house blue reception estate',
    seasonTag: 'S1–S2',
    x: -1020,
    z: -1006,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'air-dance-studio',
    regionId: 'air',
    name: 'Zeferra’s Dance Studio',
    subtitle: 'Sunlit sprung-wood floor, mirrored walls, practice barres & sky views',
    seasonTag: 'S1',
    x: -1270,
    z: -1028,
    yaw: 0,
    pitch: -0.04,
    walkInInterior: true,
  },
  {
    id: 'air-recital-hall',
    regionId: 'air',
    name: 'Founding Night Recital Hall',
    subtitle: 'Timber-and-alabaster acoustic amphitheater & backstage green room',
    seasonTag: 'S2',
    x: -1050,
    z: -1255,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'air-parliament',
    regionId: 'air',
    name: 'Air Parliament Sky-Chamber',
    subtitle: 'Elevated circular legislative dome crowning the northern cliff',
    seasonTag: 'S2–S4',
    x: -1270,
    z: -1236,
    yaw: 0,
    pitch: -0.05,
  },
  {
    id: 'air-cloudline-vault',
    regionId: 'air',
    name: 'Cloudline Frequency Vault',
    subtitle: 'Hidden subterranean quantum-chime chamber inside Air Dominion',
    seasonTag: 'Secret',
    x: -1078,
    z: -1030,
    yaw: Math.PI * 0.75,
    pitch: -0.06,
  },

  // --- EARTH NATION ---
  {
    id: 'earth-inforrest-merkle',
    regionId: 'citadel',
    name: 'In-Forrest & The Merkle Root',
    subtitle: 'Keyring Lobby, Archive, 13-Booth Blind Ceremony & Breach alarms',
    seasonTag: 'S2–S3',
    x: 1150,
    z: -1068,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'earth-calex-palace',
    regionId: 'citadel',
    name: 'Calex’s Palace & 60m West Wing',
    subtitle: 'Dark-wood estate, long empty West Wing corridor & cracking bedroom',
    seasonTag: 'S2–S3',
    x: 950,
    z: -1196,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'earth-ledger-hackers',
    regionId: 'citadel',
    name: 'Ledger Gates & Hackers’ Hangout',
    subtitle: 'Chain-linked civic courts, timber bar & subterranean cellar hideout',
    seasonTag: 'S1–S3',
    x: 940,
    z: -932,
    yaw: 0,
    pitch: -0.05,
    walkInInterior: true,
  },
  {
    id: 'earth-mycelium-entrance',
    regionId: 'citadel',
    name: 'Hidden Mycelium Rave Vault',
    subtitle: 'Bioluminescent entrance to the 140 BPM underground acid-house cavern',
    seasonTag: 'Secret',
    x: 1004,
    z: -1014,
    yaw: -Math.PI * 0.75,
    pitch: -0.06,
  },

  // --- GENESIS SEAM ---
  {
    id: 'genesis-seam-sanctuary',
    regionId: 'seam',
    name: 'Twin Obelisks of Dante & Zeferra',
    subtitle: 'Distant outer-sea atomic sanctuary & Hydrogen Fusion Hearth',
    seasonTag: 'Myth',
    x: SEAM_ISLAND_CENTER[0],
    z: SEAM_ISLAND_CENTER[1] + 58,
    yaw: 0,
    pitch: -0.1,
  },
  {
    id: 'seam-genesis-chamber',
    regionId: 'seam',
    name: 'Atomic Genesis Sound Chamber',
    subtitle: 'Subterranean binding-energy chamber beneath Genesis Seam Island',
    seasonTag: 'Secret',
    x: SEAM_ISLAND_CENTER[0] + 26,
    z: SEAM_ISLAND_CENTER[1] + 30,
    yaw: -Math.PI * 0.25,
    pitch: -0.06,
  },
];

export const REGION_ORDER: RegionId[] = [
  'colosseum',
  'citadel',
  'hive',
  'collective',
  'air',
  'seam',
];

export const ORIGIN_MYTHS: OriginMyth[] = [
  {
    id: 'myth-split',
    title: 'The Fracture of the First Atom',
    tradition: 'Genesis Seam Oral Tradition',
    body: 'Before the four Pillars crystallized into land and power, a single undivided radiance split into two complementary halves—Dante and Zeferra. Drawn eternally together by binding energy rather than ritual entanglement, their union ignites hydrogen fusion.',
  },
  {
    id: 'myth-pillars',
    title: 'The Fourfold Convergence',
    tradition: 'Rotunda & In-Forrest Chronicles',
    body: 'Scholars of the Rotunda record that four primordial forces—Ledger-Stone (Blockchain/Earth), Caldera-Spark (AI/Fire), Fluid-Swarm (Nanotech/Water), and Wind-Phase (Quantum/Air)—anchored the four nations under a strict treaty of technological separation.',
  },
];

export const CANON_NOTES = {
  danteZephyra:
    'Dante & Zeferra are two halves of one being belonging to the atomic Genesis layer (not a fifth region). Their bond is binding energy—distinct from Air Nation’s entanglement rite—and their combined expression is hydrogen fusion.',
  pillarsRule:
    'Strict Tech-Separation Treaty: Earth uses Blockchain only, Fire uses AI only, Water uses Nanotech only, Air uses Quantum only. The Neutral Center holds the Grand Arena, Rotunda of Four, Treaty Halls, and the Regulated Nuclear Source.',
};
