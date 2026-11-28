import * as THREE from 'three';
import { RegionId, SEAM_ISLAND_CENTER } from '../canon/wiki';
import { applyPainterlyUplift, createContactShadow, PainterlyUniforms } from './painterly';
import { MYCELIUM_CAVERN_CENTER, RavePulseEnvelope } from './regions/myceliumRave';
import { groundHeightAt, WATER_LEVEL } from './terrain';
import { ProceduralTextures } from './textures';

export type NpcRealm = RegionId | 'mycelium-rave';

export interface ActiveNpcDialog {
  npcId: string;
  name: string;
  role: string;
  realmLabel: string;
  accentHex: string;
  lines: string[];
}

interface PathNode {
  x: number;
  z: number;
  neighbors: number[];
}

interface NpcDefinition {
  id: string;
  name: string;
  role: string;
  realm: NpcRealm;
  realmLabel: string;
  accentHex: string;
  cloakColor: string;
  tunicColor: string;
  trimColor: string;
  speed: number;
  startNode: number;
  lines: string[];
}

interface LiveNpc {
  def: NpcDefinition;
  graph: PathNode[];
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftBoot: THREE.Mesh;
  rightBoot: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  beacon: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  currentNode: number;
  prevNode: number;
  targetNode: number;
  pauseTimer: number;
  walkCycle: number;
  isTalking: boolean;
}

/**
 * Connected waypoint pathfinding node graphs following each region's real streets,
 * plazas, hydro-concourses, plateau avenues, and subterranean cavern walkways.
 */
function buildRingAndCrossGraph(
  cx: number,
  cz: number,
  innerR: number,
  outerR: number,
): PathNode[] {
  const nodes: PathNode[] = [];
  // 0..7 = inner ring, 8..15 = outer ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    nodes.push({
      x: cx + Math.cos(a) * innerR,
      z: cz + Math.sin(a) * innerR,
      neighbors: [(i + 1) % 8, (i + 7) % 8, i + 8],
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    nodes.push({
      x: cx + Math.cos(a) * outerR,
      z: cz + Math.sin(a) * outerR,
      neighbors: [8 + ((i + 1) % 8), 8 + ((i + 7) % 8), i],
    });
  }
  return nodes;
}

const [SEAM_X, SEAM_Z] = SEAM_ISLAND_CENTER;

const REGION_GRAPHS: Record<NpcRealm, PathNode[]> = {
  // Battle Colosseum (0, 0): Outer ring boulevard & cardinal gateway approaches
  colosseum: [
    { x: 0, z: 74, neighbors: [1, 7] },
    { x: 52, z: 52, neighbors: [0, 2] },
    { x: 74, z: 0, neighbors: [1, 3] },
    { x: 52, z: -52, neighbors: [2, 4] },
    { x: 0, z: -74, neighbors: [3, 5] },
    { x: -52, z: -52, neighbors: [4, 6] },
    { x: -74, z: 0, neighbors: [5, 7] },
    { x: -52, z: 52, neighbors: [6, 0] },
  ],
  // Distant Genesis Seam Island (-1050, 1050): Sanctuary plaza ring & ocean promenade
  seam: [
    { x: SEAM_X, z: SEAM_Z + 32, neighbors: [1, 7, 8] },
    { x: SEAM_X + 24, z: SEAM_Z + 24, neighbors: [0, 2, 9] },
    { x: SEAM_X + 32, z: SEAM_Z, neighbors: [1, 3] },
    { x: SEAM_X + 24, z: SEAM_Z - 24, neighbors: [2, 4, 10] },
    { x: SEAM_X, z: SEAM_Z - 32, neighbors: [3, 5] },
    { x: SEAM_X - 24, z: SEAM_Z - 24, neighbors: [4, 6, 11] },
    { x: SEAM_X - 32, z: SEAM_Z, neighbors: [5, 7] },
    { x: SEAM_X - 24, z: SEAM_Z + 24, neighbors: [6, 0, 12] },
    { x: SEAM_X, z: SEAM_Z + 58, neighbors: [0, 9, 12] },
    { x: SEAM_X + 44, z: SEAM_Z + 44, neighbors: [1, 8] },
    { x: SEAM_X + 44, z: SEAM_Z - 44, neighbors: [3] },
    { x: SEAM_X - 44, z: SEAM_Z - 44, neighbors: [5] },
    { x: SEAM_X - 44, z: SEAM_Z + 44, neighbors: [7, 8] },
  ],
  // The Citadel: Ledger Ring Boulevards (r=68 & r=132) + SW arrival promenade near spawn & hidden entrance
  citadel: [
    ...buildRingAndCrossGraph(380, -380, 68, 132),
    // Extra nodes along SW arrival promenade & hidden entrance (indices 16..18)
    { x: 262, z: -262, neighbors: [17, 11] },
    { x: 294, z: -294, neighbors: [16, 18, 11] },
    { x: 312, z: -320, neighbors: [17, 3] },
  ],
  // The Hive: Volcanic Caldera Rim Ring & Neural Transitways
  hive: [
    ...buildRingAndCrossGraph(380, 380, 128, 195),
    { x: 256, z: 262, neighbors: [13, 5] },
  ],
  // The Collective: Elevated Hydro-Concourse Rings over Nanobot Lake
  collective: [
    ...buildRingAndCrossGraph(-380, 380, 74, 146),
    { x: -260, z: 260, neighbors: [15, 7] },
  ],
  // Air Dominion: High Plateau Quantum Skyways
  air: [
    ...buildRingAndCrossGraph(-380, -380, 72, 140),
    { x: -264, z: -264, neighbors: [9, 1] },
  ],
  // Underground Mycelium Rave: Subterranean Dancefloor Ring & Exit Corridor
  'mycelium-rave': [
    { x: MYCELIUM_CAVERN_CENTER.x + 20, z: MYCELIUM_CAVERN_CENTER.z, neighbors: [1, 7] },
    { x: MYCELIUM_CAVERN_CENTER.x + 15, z: MYCELIUM_CAVERN_CENTER.z + 15, neighbors: [0, 2] },
    { x: MYCELIUM_CAVERN_CENTER.x, z: MYCELIUM_CAVERN_CENTER.z + 22, neighbors: [1, 3, 8] },
    { x: MYCELIUM_CAVERN_CENTER.x - 16, z: MYCELIUM_CAVERN_CENTER.z + 16, neighbors: [2, 4, 8] },
    { x: MYCELIUM_CAVERN_CENTER.x - 22, z: MYCELIUM_CAVERN_CENTER.z, neighbors: [3, 5] },
    { x: MYCELIUM_CAVERN_CENTER.x - 15, z: MYCELIUM_CAVERN_CENTER.z - 15, neighbors: [4, 6] },
    { x: MYCELIUM_CAVERN_CENTER.x, z: MYCELIUM_CAVERN_CENTER.z - 21, neighbors: [5, 7] },
    { x: MYCELIUM_CAVERN_CENTER.x + 15, z: MYCELIUM_CAVERN_CENTER.z - 15, neighbors: [6, 0] },
    { x: MYCELIUM_CAVERN_CENTER.x - 26, z: MYCELIUM_CAVERN_CENTER.z + 26, neighbors: [2, 3] },
  ],
};

// Connect Citadel arrival spur cleanly into existing ring nodes
REGION_GRAPHS.citadel[11].neighbors.push(16, 17);
REGION_GRAPHS.citadel[3].neighbors.push(18);
REGION_GRAPHS.hive[13].neighbors.push(16);
REGION_GRAPHS.hive[5].neighbors.push(16);
REGION_GRAPHS.collective[15].neighbors.push(16);
REGION_GRAPHS.collective[7].neighbors.push(16);
REGION_GRAPHS.air[9].neighbors.push(16);
REGION_GRAPHS.air[1].neighbors.push(16);

const NPC_DEFINITIONS: NpcDefinition[] = [
  // --- BATTLE COLOSSEUM (WORLD CENTER) ---
  {
    id: 'colosseum-voss',
    name: 'Arena Herald Voss',
    role: 'Convergence Referee',
    realm: 'colosseum',
    realmLabel: 'Battle Colosseum · World Crossroads',
    accentHex: '#f0b85a',
    cloakColor: '#5c262a',
    tunicColor: '#f3ebda',
    trimColor: '#f0b85a',
    speed: 4.5,
    startNode: 0,
    lines: [
      'Dante! Zephyra is already waiting inside the Convergence Arena—step through any of the four cardinal gates to face her.',
      'Careful on the sand: you and Zephyra are two halves of one atomic being. If you collide directly, binding energy will detonate a hydrogen fusion blast!',
    ],
  },
  {
    id: 'colosseum-sera',
    name: 'Wayfinder Sera',
    role: 'Highway Scout',
    realm: 'colosseum',
    realmLabel: 'Battle Colosseum · World Crossroads',
    accentHex: '#f0b85a',
    cloakColor: '#364d47',
    tunicColor: '#efe7d6',
    trimColor: '#e8c170',
    speed: 4.9,
    startNode: 3,
    lines: [
      'Four grand regional highways fan out from the Battle Colosseum ring toward The Citadel, The Hive, The Collective, and Air Dominion.',
      'Far across the southwest sea lies Genesis Seam Island—use your Hover Bike or press 6 to visit the secluded sanctuary of the Twin Obelisks.',
    ],
  },

  // --- GENESIS SEAM ISLAND (DISTANT OCEAN SANCTUARY) ---
  {
    id: 'seam-lyra',
    name: 'Archivist Lyra',
    role: 'Genesis Seam Keeper',
    realm: 'seam',
    realmLabel: 'Genesis Seam Island · Atomic Layer',
    accentHex: '#e8c170',
    cloakColor: '#2d3b54',
    tunicColor: '#f3ede0',
    trimColor: '#e8c170',
    speed: 4.4,
    startNode: 0,
    lines: [
      'You made it across the outer sea, Dante. This distant island is the Genesis Seam—not a fifth nation, but the quiet atomic hinge beyond all four Pillars.',
      'These twin leaning obelisks honor you and Zephyra—two halves of one being held together by binding energy, igniting hydrogen fusion.',
    ],
  },
  {
    id: 'seam-orin',
    name: 'Chronicler Orin',
    role: 'Keeper of the Two Myths',
    realm: 'seam',
    realmLabel: 'Genesis Seam Island · Atomic Layer',
    accentHex: '#e8c170',
    cloakColor: '#4a3d2f',
    tunicColor: '#ece4d2',
    trimColor: '#78c6f7',
    speed: 4.1,
    startNode: 8,
    lines: [
      'Take care never to confuse Dante and Zephyra’s binding energy with Air Dominion’s sacred entanglement rite—two very different forces in BANQ canon.',
      'Our island archives preserve both origin chronicles separately: the Fracture of the First Atom, and the Fourfold Convergence of the Pillars.',
    ],
  },

  // --- THE CITADEL (EARTH / BLOCKCHAIN) ---
  {
    id: 'citadel-kaelen',
    name: 'Auditor Kaelen',
    role: 'Ledger Consensus Inspector',
    realm: 'citadel',
    realmLabel: 'The Citadel · Earth / Blockchain',
    accentHex: '#d9a441',
    cloakColor: '#8f4732',
    tunicColor: '#efe3c8',
    trimColor: '#dfb053',
    speed: 4.5,
    startNode: 16,
    lines: [
      'Every terrace of The Citadel is a finalized block sealed in travertine stone. Once a street is laid here, no storm can rewrite it.',
      'Look up to The Merkle Root at the summit—every gilded chain-bridge and validator spire in the metropolis hashes back to that crystal lattice.',
    ],
  },
  {
    id: 'citadel-nix',
    name: 'Spore-Whisperer Nix',
    role: 'Underground Scout',
    realm: 'citadel',
    realmLabel: 'The Citadel · Earth / Blockchain',
    accentHex: '#c084fc',
    cloakColor: '#39284f',
    tunicColor: '#dcd2e8',
    trimColor: '#c084fc',
    speed: 4.3,
    startNode: 17,
    lines: [
      'Psst—hear that faint 140 BPM bass vibrating right through your boots? The surface auditors pretend it is just geological settling.',
      'Follow the glowing violet shelf-mushrooms to the ajar iron vault grate just ahead on the terrace. Press G at the grate to slip down into the Mycelium Rave.',
    ],
  },
  {
    id: 'citadel-talia',
    name: 'Mint-Keeper Talia',
    role: 'Consensus Hall Architect',
    realm: 'citadel',
    realmLabel: 'The Citadel · Earth / Blockchain',
    accentHex: '#d9a441',
    cloakColor: '#434d5c',
    tunicColor: '#f2e6cf',
    trimColor: '#f5b942',
    speed: 4.6,
    startNode: 1,
    lines: [
      'In the Earth Pillar, Blockchain is both our geography and our elemental craft. Our buildings literally interlock like forged chain links.',
      'Our stepped Consensus Mint Halls balance weight across three stone vaults so the whole terraced city breathes in harmony.',
    ],
  },
  {
    id: 'citadel-vor',
    name: 'Master Mason Vor',
    role: 'Validator Clock-Spire Tender',
    realm: 'citadel',
    realmLabel: 'The Citadel · Earth / Blockchain',
    accentHex: '#d9a441',
    cloakColor: '#5c3c2e',
    tunicColor: '#e8dbc0',
    trimColor: '#dfb053',
    speed: 4.0,
    startNode: 5,
    lines: [
      'Watch those rotating amber rings atop our Validator Clock-Spires. Every full turn verifies another block of Citadel infrastructure.',
      'When the late-afternoon sun hits the cypress promenades, there is no steadier ground in all of BANQ.',
    ],
  },

  // --- THE HIVE (FIRE / AI) ---
  {
    id: 'hive-raze',
    name: 'Synapse-Smith Raze',
    role: 'Geothermal Grid Engineer',
    realm: 'hive',
    realmLabel: 'The Hive · Fire / AI',
    accentHex: '#f06436',
    cloakColor: '#24222b',
    tunicColor: '#3d343a',
    trimColor: '#ff7038',
    speed: 5.0,
    startNode: 16,
    lines: [
      'Welcome to the obsidian slopes of The Hive. Every neural compute spire you see draws raw geothermal heat straight from the volcanic caldera.',
      'Down in the crater hangs The Core—a colossal gyro-reactor turning magma thermal gradients into living artificial intelligence.',
    ],
  },
  {
    id: 'hive-nyra',
    name: 'Hex-Scholar Nyra',
    role: 'Swarm Inference Analyst',
    realm: 'hive',
    realmLabel: 'The Hive · Fire / AI',
    accentHex: '#f06436',
    cloakColor: '#331d21',
    tunicColor: '#4b3b40',
    trimColor: '#ffa84c',
    speed: 4.7,
    startNode: 1,
    lines: [
      'Hexagonal geometry packs maximum neural density per square meter of volcanic basalt—just like a living honeycomb fueled by fire.',
      'Those glowing amber fiber gantries overhead carry trillions of parallel thoughts between our cooling stacks and inference domes.',
    ],
  },
  {
    id: 'hive-vex',
    name: 'Caldera Tuner Vex',
    role: 'Cooling Stack Operator',
    realm: 'hive',
    realmLabel: 'The Hive · Fire / AI',
    accentHex: '#f06436',
    cloakColor: '#1f232e',
    tunicColor: '#3a343b',
    trimColor: '#f06436',
    speed: 4.5,
    startNode: 5,
    lines: [
      'If the synaptic cooling rotors ever stopped spinning, the entire caldera rim would glow white-hot before midnight.',
      'Outsiders hear our forge percussion and think of war, but to Hive citizens it is the heartbeat of a city thinking in unison.',
    ],
  },

  // --- THE COLLECTIVE (WATER / NANOTECH) ---
  {
    id: 'collective-mira',
    name: 'Swarm-Sculptor Mira',
    role: 'Nanite Fluid Architect',
    realm: 'collective',
    realmLabel: 'The Collective · Water / Nanotech',
    accentHex: '#2ec4b6',
    cloakColor: '#18424d',
    tunicColor: '#d9f4f2',
    trimColor: '#48f0df',
    speed: 4.6,
    startNode: 16,
    lines: [
      'Step lightly on the pearl hydro-concourses! The entire Collective rests below sea level inside the shimmering basin of Nanobot Lake.',
      'Our hydro-fabricator domes are never truly finished—microscopic nanite swarms continuously repair, reshape, and polish every curved shell.',
    ],
  },
  {
    id: 'collective-fen',
    name: 'Hydro-Weaver Fen',
    role: 'Swarm Nexus Maintainer',
    realm: 'collective',
    realmLabel: 'The Collective · Water / Nanotech',
    accentHex: '#2ec4b6',
    cloakColor: '#1e3545',
    tunicColor: '#cdeae8',
    trimColor: '#2ec4b6',
    speed: 4.4,
    startNode: 2,
    lines: [
      'See those orbiting silver drones circling The Swarm Nexus at the center of the lake? They coordinate billions of submerged nanobots below the ripples.',
      'Where The Citadel trusts immutable stone, we trust fluidity—architecture that adapts like water to any crisis.',
    ],
  },
  {
    id: 'collective-coral',
    name: 'Basin Keeper Coral',
    role: 'Bio-Filtration Steward',
    realm: 'collective',
    realmLabel: 'The Collective · Water / Nanotech',
    accentHex: '#2ec4b6',
    cloakColor: '#134e4a',
    tunicColor: '#e2f7f5',
    trimColor: '#5eead4',
    speed: 4.2,
    startNode: 5,
    lines: [
      'At twilight, the bioluminescence in Nanobot Lake reflects off the pearl arches like liquid starlight.',
      'If you skim across the surface on your Hover Bike, the lake nanites actually ripple in harmonic resonance beneath your repulsors.',
    ],
  },

  // --- AIR DOMINION (AIR / QUANTUM) ---
  {
    id: 'air-zephyr',
    name: 'Phase-Navigator Zephyr',
    role: 'Plateau Skyway Warden',
    realm: 'air',
    realmLabel: 'Air Dominion · Air / Quantum',
    accentHex: '#6cb8f5',
    cloakColor: '#284a70',
    tunicColor: '#f5f8fc',
    trimColor: '#7dd3fc',
    speed: 4.9,
    startNode: 16,
    lines: [
      'Breathe deep—you stand forty-four meters above the lowlands on the wind-carved chalk plateau of Air Dominion.',
      'Those eighteen floating sky-isles along our cliff rim stay suspended by quantum phase anchoring tuned to The Entanglement Spire.',
    ],
  },
  {
    id: 'air-aelia',
    name: 'Wind-Harpist Aelia',
    role: 'Entanglement Rite Cantor',
    realm: 'air',
    realmLabel: 'Air Dominion · Air / Quantum',
    accentHex: '#6cb8f5',
    cloakColor: '#3b5278',
    tunicColor: '#eef4fb',
    trimColor: '#a8dcff',
    speed: 4.3,
    startNode: 2,
    lines: [
      'Here in Air Dominion, quantum entanglement is also our sacred marriage rite—two minds harmonized so distance can never divide them.',
      'Listen closely when the jet streams pass through our turbine wind-harps; every chord carries across the clouds.',
    ],
  },
  {
    id: 'air-cael',
    name: 'Sky-Monk Cael',
    role: 'Superposition Observatory Keeper',
    realm: 'air',
    realmLabel: 'Air Dominion · Air / Quantum',
    accentHex: '#6cb8f5',
    cloakColor: '#1f3654',
    tunicColor: '#f2f6fb',
    trimColor: '#6cb8f5',
    speed: 4.5,
    startNode: 5,
    lines: [
      'From the edge of this plateau, you can leap into the updrafts and hold Space to glide on wind-wings—or soar straight into the clouds on your Hover Bike.',
      'Our rotating superposition observatories map probability currents linking all four Pillars of BANQ.',
    ],
  },

  // --- UNDERGROUND MYCELIUM RAVE (SUB-CAVERN BENEATH THE CITADEL) ---
  {
    id: 'rave-sporica',
    name: 'DJ Sporica',
    role: 'Mycelium Sound Altar Resident',
    realm: 'mycelium-rave',
    realmLabel: 'Underground Mycelium Rave · 140 BPM',
    accentHex: '#e879f9',
    cloakColor: '#26143b',
    tunicColor: '#4c1d6b',
    trimColor: '#22d3ee',
    speed: 3.9,
    startNode: 2,
    lines: [
      'You found the secret vault! Down here beneath The Citadel’s immutable stone, the ancient mycelium root network runs at 140 BPM pure acid house.',
      'Press B anytime inside the cavern to drop into Dance Mode—the mushroom canopies and floor veins pulse right off the live bassline!',
    ],
  },
  {
    id: 'rave-moss',
    name: 'Mycelium Guide Moss',
    role: 'Spore-Network Botanist',
    realm: 'mycelium-rave',
    realmLabel: 'Underground Mycelium Rave · 140 BPM',
    accentHex: '#22d3ee',
    cloakColor: '#142b38',
    tunicColor: '#1d4454',
    trimColor: '#84cc16',
    speed: 3.6,
    startNode: 8,
    lines: [
      'The Citadel’s founders built their blockchain terraces right on top of this bioluminescent fungal network—without realizing mycelium was nature’s first distributed ledger.',
      'Every bass drop sends electrical signals pulsing through the floor veins all the way out to the cypress roots above.',
    ],
  },
  {
    id: 'rave-loom',
    name: 'Acid-Weaver Loom',
    role: 'Subterranean Light Sculptor',
    realm: 'mycelium-rave',
    realmLabel: 'Underground Mycelium Rave · 140 BPM',
    accentHex: '#f43f8e',
    cloakColor: '#36132b',
    tunicColor: '#591c47',
    trimColor: '#f43f8e',
    speed: 3.8,
    startNode: 5,
    lines: [
      'Watch the Mother Cap arching over the Sound Altar—its gills absorb the 303 acid squelch and scatter cyan and magenta spores across the dome.',
      'Whenever you are ready for daylight again, just step through the golden root archway on the southwest rim and press G.',
    ],
  },
];

function npcGroundY(realm: NpcRealm, x: number, z: number): number {
  if (realm === 'mycelium-rave') {
    const d = Math.hypot(x - MYCELIUM_CAVERN_CENTER.x, z - MYCELIUM_CAVERN_CENTER.z);
    return MYCELIUM_CAVERN_CENTER.y + (d < 12.2 ? 1.4 : 0);
  }
  if (realm === 'collective') {
    // Elevated hydro-concourses hover cleanly at WATER_LEVEL + 1.85 over Nanobot Lake
    const g = groundHeightAt(x, z);
    return Math.max(g, WATER_LEVEL + 1.85);
  }
  return Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.15);
}

/**
 * Manages pathfinding NPCs across all 5 BANQ regions + Underground Mycelium Rave,
 * moving smoothly along connected street/plaza waypoint graphs and triggering
 * proximity lore dialog boxes when the player approaches.
 */
export class WorldNpcManager {
  public readonly surfaceGroup = new THREE.Group();
  public readonly cavernGroup = new THREE.Group();

  private readonly npcs: LiveNpc[] = [];
  private activeDialogId: string | null = null;
  private dismissedNpcId: string | null = null;

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.surfaceGroup.name = 'BanqSurfaceNPCs';
    this.cavernGroup.name = 'BanqCavernNPCs';

    // Shared geometries across all 19 composite NPCs for minimal GPU memory overhead
    const bootGeo = new THREE.CapsuleGeometry(0.13, 0.3, 4, 6);
    const armGeo = new THREE.CapsuleGeometry(0.1, 0.42, 4, 6);
    const torsoGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.92, 9);
    const cloakGeo = new THREE.CylinderGeometry(0.35, 0.56, 0.78, 9);
    const headGeo = new THREE.SphereGeometry(0.26, 12, 10);
    const beaconGeo = new THREE.OctahedronGeometry(0.22, 0);

    // Region-specific headwear geometries
    const citadelHoodGeo = new THREE.ConeGeometry(0.46, 0.34, 6);
    const hiveHelmGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.36, 6);
    const collectiveHaloGeo = new THREE.TorusGeometry(0.38, 0.045, 6, 16);
    collectiveHaloGeo.rotateX(Math.PI / 2);
    const airCrestGeo = new THREE.TorusGeometry(0.34, 0.05, 6, 14, Math.PI);
    const raveCapGeo = new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);

    for (const def of NPC_DEFINITIONS) {
      const graph = REGION_GRAPHS[def.realm];
      const startNode = graph[def.startNode] ?? graph[0];
      const nextNodeIdx = startNode.neighbors[0] ?? 0;

      const isCavern = def.realm === 'mycelium-rave';
      const cloakMat = isCavern
        ? new THREE.MeshStandardMaterial({ color: def.cloakColor, roughness: 0.72, metalness: 0.12 })
        : applyPainterlyUplift(
            new THREE.MeshStandardMaterial({ color: def.cloakColor, roughness: 0.8, metalness: 0.08 }),
            painterly,
          );
      const tunicMat = isCavern
        ? new THREE.MeshStandardMaterial({ color: def.tunicColor, roughness: 0.75, metalness: 0.1 })
        : applyPainterlyUplift(
            new THREE.MeshStandardMaterial({ color: def.tunicColor, roughness: 0.84, metalness: 0.04 }),
            painterly,
          );
      const trimMat = new THREE.MeshStandardMaterial({
        color: def.trimColor,
        emissive: def.trimColor,
        emissiveIntensity: isCavern ? 1.85 : 0.65,
        roughness: 0.24,
        metalness: isCavern ? 0.2 : 0.72,
      });
      const bootMat = new THREE.MeshStandardMaterial({
        color: '#282329',
        roughness: 0.65,
        metalness: 0.2,
      });

      const root = new THREE.Group();
      root.name = `NPC_${def.id}`;
      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);

      // 1 & 2. Articulated boots
      const leftBoot = new THREE.Mesh(bootGeo, bootMat);
      leftBoot.position.set(-0.18, 0.28, 0);
      leftBoot.castShadow = !isCavern;

      const rightBoot = new THREE.Mesh(bootGeo, bootMat);
      rightBoot.position.set(0.18, 0.28, 0);
      rightBoot.castShadow = !isCavern;

      // 3 & 4. Articulated arms
      const leftArm = new THREE.Mesh(armGeo, cloakMat);
      leftArm.position.set(-0.44, 1.05, 0);
      leftArm.rotation.z = 0.14;

      const rightArm = new THREE.Mesh(armGeo, cloakMat);
      rightArm.position.set(0.44, 1.05, 0);
      rightArm.rotation.z = -0.14;

      // 5. Tunic + layered cloak mantle + head
      const torso = new THREE.Mesh(torsoGeo, tunicMat);
      torso.position.y = 0.96;
      torso.castShadow = !isCavern;

      const cloak = new THREE.Mesh(cloakGeo, cloakMat);
      cloak.position.y = 1.12;
      cloak.castShadow = !isCavern;

      const head = new THREE.Mesh(headGeo, tunicMat);
      head.position.y = 1.7;
      head.castShadow = !isCavern;

      // 6. Distinct region-themed crest / headwear / tech collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.065, 6, 14), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.46;

      let headwear: THREE.Mesh;
      if (def.realm === 'mycelium-rave') {
        headwear = new THREE.Mesh(raveCapGeo, trimMat);
        headwear.position.y = 1.84;
      } else if (def.realm === 'hive') {
        headwear = new THREE.Mesh(hiveHelmGeo, trimMat);
        headwear.position.y = 1.76;
      } else if (def.realm === 'collective') {
        headwear = new THREE.Mesh(collectiveHaloGeo, trimMat);
        headwear.position.y = 1.98;
      } else if (def.realm === 'air') {
        headwear = new THREE.Mesh(airCrestGeo, trimMat);
        headwear.position.y = 1.92;
      } else {
        headwear = new THREE.Mesh(citadelHoodGeo, cloakMat);
        headwear.position.y = 1.94;
      }

      // 7. Subtle floating conversation beacon diamond (visible when nearby)
      const beacon = new THREE.Mesh(
        beaconGeo,
        new THREE.MeshBasicMaterial({ color: def.accentHex }),
      );
      beacon.position.y = 2.68;
      beacon.visible = false;

      bodyGroup.add(
        leftBoot,
        rightBoot,
        leftArm,
        rightArm,
        torso,
        cloak,
        head,
        collar,
        headwear,
      );
      root.add(beacon, createContactShadow(0.82, textures.contactShadow, 0.42));

      const y = npcGroundY(def.realm, startNode.x, startNode.z);
      root.position.set(startNode.x, y, startNode.z);

      if (isCavern) {
        this.cavernGroup.add(root);
      } else {
        this.surfaceGroup.add(root);
      }

      this.npcs.push({
        def,
        graph,
        group: root,
        bodyGroup,
        leftBoot,
        rightBoot,
        leftArm,
        rightArm,
        beacon,
        x: startNode.x,
        y,
        z: startNode.z,
        yaw: 0,
        currentNode: def.startNode,
        prevNode: def.startNode,
        targetNode: nextNodeIdx,
        pauseTimer: 0.4 + (this.npcs.length % 4) * 0.5,
        walkCycle: this.npcs.length * 1.1,
        isTalking: false,
      });
    }
  }

  public dismissCurrentDialog(): void {
    if (this.activeDialogId) {
      this.dismissedNpcId = this.activeDialogId;
      this.activeDialogId = null;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    inMyceliumRave: boolean,
    ravePulse: RavePulseEnvelope,
  ): ActiveNpcDialog | null {
    const safeDt = Math.min(dt, 0.05);
    let closestNpc: LiveNpc | null = null;
    let closestDist = 9.5; // Auto-trigger conversation range

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const isCavernNpc = npc.def.realm === 'mycelium-rave';
      if (isCavernNpc !== inMyceliumRave) {
        npc.beacon.visible = false;
        continue;
      }

      const distToPlayer = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
      const isNear = distToPlayer < 9.5;
      const isWithinBeaconRange = distToPlayer < 26;

      if (isNear && distToPlayer < closestDist) {
        closestDist = distToPlayer;
        closestNpc = npc;
      }

      // Reset dismissed flag once the player walks away from that NPC
      if (this.dismissedNpcId === npc.def.id && distToPlayer > 13.5) {
        this.dismissedNpcId = null;
      }

      npc.isTalking = isNear;
      npc.beacon.visible = isWithinBeaconRange;
      if (isWithinBeaconRange) {
        npc.beacon.position.y = 2.65 + Math.sin(elapsed * 3.8 + i) * 0.14;
        npc.beacon.rotation.y = elapsed * 2.2;
        const bScale = isNear ? 1.25 : 0.85;
        npc.beacon.scale.setScalar(bScale);
      }

      if (isNear) {
        // Pause patrolling and smoothly turn to face the approaching player
        const desiredYaw = Math.atan2(playerPos.x - npc.x, playerPos.z - npc.z);
        const diff = Math.atan2(
          Math.sin(desiredYaw - npc.yaw),
          Math.cos(desiredYaw - npc.yaw),
        );
        npc.yaw += diff * (1 - Math.exp(-7.5 * safeDt));

        // Gentle idle / cavern groove while conversing
        npc.leftBoot.position.z = THREE.MathUtils.damp(npc.leftBoot.position.z, 0, 10, safeDt);
        npc.rightBoot.position.z = THREE.MathUtils.damp(npc.rightBoot.position.z, 0, 10, safeDt);
        if (isCavernNpc) {
          npc.bodyGroup.position.y = ravePulse.beat * 0.16;
          npc.leftArm.rotation.x = -0.35 - Math.sin(ravePulse.phase * Math.PI) * 0.3;
          npc.rightArm.rotation.x = -0.35 + Math.sin(ravePulse.phase * Math.PI) * 0.3;
        } else {
          npc.bodyGroup.position.y = Math.sin(elapsed * 2.4 + i) * 0.03;
          npc.leftArm.rotation.x = THREE.MathUtils.damp(npc.leftArm.rotation.x, 0, 8, safeDt);
          npc.rightArm.rotation.x = THREE.MathUtils.damp(npc.rightArm.rotation.x, 0, 8, safeDt);
        }
      } else if (npc.pauseTimer > 0) {
        npc.pauseTimer -= safeDt;
        npc.leftBoot.position.z = THREE.MathUtils.damp(npc.leftBoot.position.z, 0, 10, safeDt);
        npc.rightBoot.position.z = THREE.MathUtils.damp(npc.rightBoot.position.z, 0, 10, safeDt);
        if (isCavernNpc) {
          npc.bodyGroup.position.y = ravePulse.beat * 0.22;
          npc.leftArm.rotation.x = -0.55 - Math.sin(ravePulse.phase * Math.PI) * 0.45;
          npc.rightArm.rotation.x = -0.55 + Math.sin(ravePulse.phase * Math.PI) * 0.45;
        } else {
          npc.bodyGroup.position.y = 0;
          npc.leftArm.rotation.x = THREE.MathUtils.damp(npc.leftArm.rotation.x, 0, 8, safeDt);
          npc.rightArm.rotation.x = THREE.MathUtils.damp(npc.rightArm.rotation.x, 0, 8, safeDt);
        }
      } else {
        // Advance along pathfinding waypoint graph
        const target = npc.graph[npc.targetNode];
        const dx = target.x - npc.x;
        const dz = target.z - npc.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.35) {
          // Arrived at node: pick next connected waypoint (avoid immediate backtrack when alternatives exist)
          const neighbors = target.neighbors;
          const forwardChoices = neighbors.filter((n) => n !== npc.currentNode);
          const pool = forwardChoices.length > 0 ? forwardChoices : neighbors;
          const nextIdx = pool[Math.floor((elapsed * 13.7 + i * 3.1) % pool.length)] ?? 0;

          npc.prevNode = npc.currentNode;
          npc.currentNode = npc.targetNode;
          npc.targetNode = nextIdx;
          npc.pauseTimer = isCavernNpc ? 2.2 : 1.0 + ((i * 7) % 3) * 0.7;
        } else {
          const step = Math.min(dist, npc.def.speed * safeDt);
          const nx = dx / dist;
          const nz = dz / dist;
          npc.x += nx * step;
          npc.z += nz * step;
          npc.y = npcGroundY(npc.def.realm, npc.x, npc.z);

          const desiredYaw = Math.atan2(nx, nz);
          const diff = Math.atan2(
            Math.sin(desiredYaw - npc.yaw),
            Math.cos(desiredYaw - npc.yaw),
          );
          npc.yaw += diff * (1 - Math.exp(-8.5 * safeDt));

          // Articulated walk stride + cavern beat groove
          npc.walkCycle += safeDt * npc.def.speed * 1.45;
          const stride = Math.sin(npc.walkCycle);
          npc.leftBoot.position.z = stride * 0.24;
          npc.rightBoot.position.z = -stride * 0.24;
          npc.leftArm.rotation.x = -stride * 0.35;
          npc.rightArm.rotation.x = stride * 0.35;
          npc.bodyGroup.position.y = isCavernNpc
            ? ravePulse.beat * 0.18 + Math.abs(stride) * 0.05
            : Math.abs(stride) * 0.05;
        }
      }

      npc.group.position.set(npc.x, npc.y, npc.z);
      npc.group.rotation.y = npc.yaw;
    }

    if (closestNpc && closestNpc.def.id !== this.dismissedNpcId) {
      this.activeDialogId = closestNpc.def.id;
      return {
        npcId: closestNpc.def.id,
        name: closestNpc.def.name,
        role: closestNpc.def.role,
        realmLabel: closestNpc.def.realmLabel,
        accentHex: closestNpc.def.accentHex,
        lines: closestNpc.def.lines,
      };
    }

    this.activeDialogId = null;
    return null;
  }
}
