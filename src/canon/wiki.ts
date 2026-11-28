export type RegionId = 'colosseum' | 'citadel' | 'hive' | 'collective' | 'air' | 'seam';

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

export const SEAM_ISLAND_CENTER: [number, number] = [-1050, 1050];

export const BANQ_REGIONS: Record<RegionId, RegionCanon> = {
  colosseum: {
    id: 'colosseum',
    name: 'Battle Colosseum',
    pillar: 'Convergence Arena',
    element: 'Hydrogen · Fusion',
    biome: 'Central Grand Amphitheater',
    landmarkName: 'The Convergence Arena',
    accentHex: '#f0b85a',
    summary:
      'A colossal sunlit amphitheater standing at the exact crossroads of the four BANQ Pillars. Here Dante and Zephyra—two halves of one atomic being—clash across the arena floor, where physical contact ignites a binding-energy hydrogen fusion blast.',
    architectureNotes:
      'Three stepped limestone spectator tiers, four vaulted cardinal gateways feeding the regional highways, colonnaded travertine arcades, elemental pillar banners, and a suspended golden ring crown.',
    center: [0, 0],
    spawn: { x: 0, z: 24, yaw: 0, pitch: -0.09 },
  },
  citadel: {
    id: 'citadel',
    name: 'The Citadel',
    pillar: 'Blockchain',
    element: 'Earth',
    biome: 'Terraced Limestone Ledger-City',
    landmarkName: 'The Merkle Root',
    accentHex: '#d9a441',
    summary:
      'A sprawling terraced stone metropolis carved into rising geological strata. Ringed ledger boulevards, consensus mint halls, validator clock-spires, and gilded chain-bridges ascend toward the soaring crystalline lattice of The Merkle Root.',
    architectureNotes:
      'Concentric paved ledger avenues, chamfered travertine skyscrapers, bridged consensus halls, rotating validator spires, street lanterns, and lush cypress promenades.',
    center: [380, -380],
    spawn: { x: 245, z: -245, yaw: -Math.PI * 0.75, pitch: -0.1 },
  },
  hive: {
    id: 'hive',
    name: 'The Hive',
    pillar: 'AI',
    element: 'Fire',
    biome: 'Volcanic Obsidian Caldera',
    landmarkName: 'The Core',
    accentHex: '#f06436',
    summary:
      'An immense hexagonal obsidian industrial metropolis ringing an active volcanic caldera. Glowing neural transitways, synaptic cooling stacks, and foundry inference domes climb the volcanic slopes around The Core.',
    architectureNotes:
      'Hexagonal compute spires, bridged twin cooling towers, ember-veined obsidian avenues, overhead fiber gantries, and a colossal suspended gyro-reactor above the magma floor.',
    center: [380, 380],
    spawn: { x: 240, z: 248, yaw: -Math.PI * 0.25, pitch: -0.08 },
  },
  collective: {
    id: 'collective',
    name: 'The Collective',
    pillar: 'Nanotech',
    element: 'Water',
    biome: 'Sub-Sea-Level Nanobot Lake',
    landmarkName: 'The Swarm Nexus',
    accentHex: '#2ec4b6',
    summary:
      'A vast sunken emerald-teal basin resting below sea level, spanned by sweeping pearl hydro-causeways. Fluid hydro-fabricator domes, nanite assembly spires, and floating collector decks encircle The Swarm Nexus.',
    architectureNotes:
      'Elevated water concourses, ribbed silver-pearl domes, spiral nanite assembly towers, bio-filtration terraces, bioluminescent water bollards, and twin 70m hydro-arches.',
    center: [-380, 380],
    spawn: { x: -242, z: 242, yaw: Math.PI * 0.25, pitch: -0.14 },
  },
  air: {
    id: 'air',
    name: 'Air Dominion',
    pillar: 'Quantum',
    element: 'Air',
    biome: 'Wind-Carved High Plateau',
    landmarkName: 'The Entanglement Spire',
    accentHex: '#6cb8f5',
    summary:
      'Towering chalk-limestone cliffs lift an expansive sunlit plateau into mountain jet streams. Quantum phase skyways, superposition ring observatories, and wind-harp turbine towers surround The Entanglement Spire.',
    architectureNotes:
      'Alabaster sky-avenues inlaid with azure phase lines, upturned wing-eave pavilions, rotating quantum ring arches, cable-stayed wind-harps, and 18 floating perimeter sky-isles.',
    center: [-380, -380],
    spawn: { x: -252, z: -248, yaw: Math.PI * 0.75, pitch: -0.06 },
  },
  seam: {
    id: 'seam',
    name: 'Genesis Seam Island',
    pillar: 'Atomic Genesis Layer',
    element: 'Hydrogen · Fusion',
    biome: 'Distant Ocean Sanctuary',
    landmarkName: 'Twin Obelisks of Dante & Zephyra',
    accentHex: '#e8c170',
    summary:
      'Far beyond the mainland across the outer sea lies the secluded Genesis Seam Island—not a fifth nation, but the atomic sanctuary honoring Dante and Zephyra, two halves of one being united by binding energy.',
    architectureNotes:
      'Isolated ocean-ringed sanctuary cliffs, concentric stone compass rings, wave-lapped granite piers, and twin gold-and-azure resonance obelisks cradling a suspended hydrogen fusion hearth.',
    center: SEAM_ISLAND_CENTER,
    spawn: {
      x: SEAM_ISLAND_CENTER[0],
      z: SEAM_ISLAND_CENTER[1] + 54,
      yaw: 0,
      pitch: -0.12,
    },
  },
};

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
    body: 'Before the four Pillars crystallized into land and power, a single undivided radiance split into two complementary halves—Dante and Zephyra. Drawn eternally together by binding energy rather than ritual entanglement, their union ignites hydrogen fusion.',
  },
  {
    id: 'myth-pillars',
    title: 'The Fourfold Convergence',
    tradition: 'Citadel & Dominion Chronicles',
    body: 'Scholars of the terraced vaults record a separate chronicle: that four primordial forces—Ledger-Stone (Blockchain), Caldera-Spark (AI), Fluid-Swarm (Nanotech), and Wind-Phase (Quantum)—simultaneously anchored the crust, becoming both the physical realms and the powers wielded by their peoples.',
  },
];

export const CANON_NOTES = {
  danteZephyra:
    'Dante & Zephyra are two halves of one being belonging to the atomic Genesis layer (not a fifth region). Their bond is binding energy—distinct from Air Dominion’s entanglement marriage rite—and their combined expression is hydrogen/fusion.',
  pillarsRule:
    'The four BANQ Pillars are simultaneously physical geographies and elemental powers: Earth/Blockchain (The Citadel), Fire/AI (The Hive), Water/Nanotech (The Collective), and Air/Quantum (Air Dominion).',
};
