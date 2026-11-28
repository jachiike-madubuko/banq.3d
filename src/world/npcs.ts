import * as THREE from 'three';
import { RegionId, SEAM_ISLAND_CENTER, StoryStateId } from '../canon/wiki';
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
  stationary?: boolean;
  fixedPos?: [number, number];
  lines: string[];
  storyLines?: Partial<Record<StoryStateId, string[]>>;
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

function buildRingAndCrossGraph(
  cx: number,
  cz: number,
  innerR: number,
  outerR: number,
): PathNode[] {
  const nodes: PathNode[] = [];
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
  // Neutral Civic Center (0, 0): Outer Grand Arena ring (r=96) + Rotunda approach
  colosseum: [
    { x: 0, z: 96, neighbors: [1, 7] },
    { x: 68, z: 68, neighbors: [0, 2] },
    { x: 96, z: 0, neighbors: [1, 3] },
    { x: 68, z: -68, neighbors: [2, 4] },
    { x: 0, z: -96, neighbors: [3, 5, 8] },
    { x: -68, z: -68, neighbors: [4, 6] },
    { x: -96, z: 0, neighbors: [5, 7] },
    { x: -68, z: 68, neighbors: [6, 0] },
    { x: 0, z: -245, neighbors: [4] },
  ],
  // Distant Genesis Seam Island (-2450, +2450)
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
  // Earth Nation (+1150, -1150): In-Forrest ring + SW Ledger Gates & Mycelium Vault approach
  citadel: [
    ...buildRingAndCrossGraph(1150, -1150, 122, 226),
    { x: 955, z: -968, neighbors: [17, 11] },
    { x: 1004, z: -1014, neighbors: [16, 18, 11] },
    { x: 1058, z: -1064, neighbors: [17, 3] },
  ],
  // Fire Nation (+1150, +1150): Caldera ring + Low Ward -> Upper Streets uphill climb
  hive: [
    ...buildRingAndCrossGraph(1150, 1150, 148, 252),
    { x: 892, z: 942, neighbors: [17] },
    { x: 965, z: 992, neighbors: [16, 13, 5] },
  ],
  // Water Nation (-1150, +1150): Nanobot Sea hydro-concourse rings + Hospital approach
  collective: [
    ...buildRingAndCrossGraph(-1150, 1150, 110, 215),
    { x: -948, z: 1005, neighbors: [15, 7] },
  ],
  // Air Nation (-1150, -1150): High Alabaster Plateau rings + SE entry plaza
  air: [
    ...buildRingAndCrossGraph(-1150, -1150, 92, 184),
    { x: -1010, z: -1010, neighbors: [9, 1] },
  ],
  // Underground Mycelium Rave beneath Earth Nation (+1150, -180, -1150)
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

REGION_GRAPHS.citadel[11].neighbors.push(16, 17);
REGION_GRAPHS.citadel[3].neighbors.push(18);
REGION_GRAPHS.hive[13].neighbors.push(17);
REGION_GRAPHS.hive[5].neighbors.push(17);
REGION_GRAPHS.collective[15].neighbors.push(16);
REGION_GRAPHS.collective[7].neighbors.push(16);
REGION_GRAPHS.air[9].neighbors.push(16);
REGION_GRAPHS.air[1].neighbors.push(16);

const NPC_DEFINITIONS: NpcDefinition[] = [
  // =========================================================================
  // CANON CAST STORY NPCs (Stationed at Exact Seasons 1-4 Landmarks!)
  // =========================================================================
  {
    id: 'canon-fernando',
    name: 'Fernando',
    role: 'Low Ward Debt Broker · Red Sash',
    realm: 'colosseum',
    realmLabel: 'Grand Arena · Service Corridor',
    accentHex: '#e84a3c',
    cloakColor: '#8c2222',
    tunicColor: '#2d2626',
    trimColor: '#ff5a3c',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [-4, 94],
    lines: [
      'Quiet in the service corridor, kid. Keep your cloth tape tight on that left forearm and stay off the bookmakers’ lines until the bell.',
      'Kite’s already paid for the quiet handoff—just step through the West Tunnel when the red banners drop.',
    ],
    storyLines: {
      s2_aftermath: [
        'Look what you did to the Grand Arena floor—glassed clean through to the foundation. The Energy Board’s sealing the crater right now.',
        'My chits back in the Low Ward Gang Den just doubled in value overnight.',
      ],
    },
  },
  {
    id: 'canon-kite',
    name: 'Kite',
    role: 'Tall Grey Coat · Private Box Patron',
    realm: 'colosseum',
    realmLabel: 'Grand Arena · Service Corridor',
    accentHex: '#94a3b8',
    cloakColor: '#525b68',
    tunicColor: '#c4cad2',
    trimColor: '#e2e8f0',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [4, 94],
    lines: [
      'From my high box above the southwest stands, every semifinal looks like choreography. What happens when the dividing wall lowers at dusk will not be.',
      'Remember the Rotunda of Four north of here—four seats, four pillars, and a Fifth Door carved into unbroken stone.',
    ],
    storyLines: {
      s1_final_dusk: [
        'The black split wall is down. Dusk light is cutting right across the sand—this is the moment the four nations have been bracing for.',
      ],
      s3_merkle_breach: [
        'The Merkle Root alarms are echoing all the way from Earth Nation. Someone didn’t just read the Blind Ceremony—they broke it open.',
      ],
    },
  },
  {
    id: 'canon-wai',
    name: 'Wai',
    role: 'Nanotech Diagnostics · Water Hospital',
    realm: 'collective',
    realmLabel: 'Water Nation · Water Hospital',
    accentHex: '#2ec4b6',
    cloakColor: '#d9f2f2',
    tunicColor: '#1f5b66',
    trimColor: '#5eead4',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [-925, 1020],
    lines: [
      'Hold still by the nano-scanning bay. The Water Hospital mist channels keep nanite interference below clinical thresholds.',
      'Your cellular telemetry matches nothing in our Nanotech registry—nor anything I ever logged back at the AI Hive Server Facility.',
    ],
    storyLines: {
      s2_aftermath: [
        'After the Grand Arena explosion, Water Nation locked the Rationed Markets’ metered cisterns under red alert. People are counting drops while the Swarm Nexus runs full tilt.',
      ],
    },
  },
  {
    id: 'canon-calex',
    name: 'Calex',
    role: 'Earth Noble Heir · Family Palace',
    realm: 'citadel',
    realmLabel: 'Earth Nation · Calex’s Family Palace',
    accentHex: '#34c986',
    cloakColor: '#2d4739',
    tunicColor: '#d8cfb8',
    trimColor: '#dfb053',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [956, -1240],
    lines: [
      'Walk down our sixty-meter West Wing if you want to hear what silence sounds like in Earth Nation. Every tall timber door stays shut.',
      'At the far end of the corridor, the stone floor in my bedroom has started cracking—right in time with the tremors under In-Forrest.',
    ],
    storyLines: {
      s3_merkle_breach: [
        'The chains above In-Forrest are rattling so loud we can hear them from the Palace terrace! Get to the Merkle Root before the Archive fractures completely.',
      ],
    },
  },
  {
    id: 'canon-ari',
    name: 'Ari',
    role: 'Ledger Hacker · Hangout Cellar',
    realm: 'citadel',
    realmLabel: 'Earth Nation · Hackers’ Hangout',
    accentHex: '#34d399',
    cloakColor: '#283630',
    tunicColor: '#465e53',
    trimColor: '#34d399',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [966, -974],
    lines: [
      'No AI rigs, no Quantum relays—strictly bare-metal Blockchain node racks down in this cellar. Tech-Separation Treaty keeps us honest.',
      'We’ve been mirroring the Reference-Client Hall hashes from In-Forrest. Something inside the 13-booth Blind Ceremony doesn’t sum up.',
    ],
    storyLines: {
      s3_merkle_breach: [
        'Every hash on our cellar racks just went crimson! The S3 Merkle Breach is live—someone forced the Blind Ceremony seal!',
      ],
    },
  },
  {
    id: 'canon-keyholder-son',
    name: 'Keyholder’s Son',
    role: 'In-Forrest Keyring Lobby Steward',
    realm: 'citadel',
    realmLabel: 'Earth Nation · In-Forrest Lobby',
    accentHex: '#dfb053',
    cloakColor: '#463225',
    tunicColor: '#e2d8c4',
    trimColor: '#dfb053',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [1096, -1096],
    lines: [
      'Every bronze keyring on this Lobby wall opens one vault in the Stone-Block Archive or one booth in the 13-Booth Blind Ceremony Chamber.',
      'From the high crossing balcony above the Merkle Root, you can see the Archive and Ceremony Chamber in a single line of sight.',
    ],
    storyLines: {
      s3_merkle_breach: [
        'Two keyrings are missing from the wall and the Archive monoliths are tilting off their plinths! The breach alarms won’t stop!',
      ],
    },
  },
  {
    id: 'canon-lowward-boss',
    name: 'Coil Street Enforcer',
    role: 'Low Ward Gang Den',
    realm: 'hive',
    realmLabel: 'Fire Nation · Low Ward Gang Den',
    accentHex: '#f06436',
    cloakColor: '#332424',
    tunicColor: '#4d3632',
    trimColor: '#ff7038',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [905, 991],
    lines: [
      'See those dark stone chits on the ledger table—scratched with a circle and a single line? That’s how debts are counted down here in Low Ward.',
      'Our lamps sputter while the Upper Fire-Houses burn steady reasoning-flame all night. Skate the Tannery Roof outside if you want a clean look uphill.',
    ],
  },
  {
    id: 'canon-dark-general',
    name: 'The Dark General',
    role: 'Cadet Corps & Police HQ Commander',
    realm: 'collective',
    realmLabel: 'Water Nation · Cadet Corps HQ',
    accentHex: '#38bdf8',
    cloakColor: '#1b2c36',
    tunicColor: '#2f4954',
    trimColor: '#52f0df',
    speed: 0,
    startNode: 0,
    stationary: true,
    fixedPos: [-1328, 1120],
    lines: [
      'Fifty meters of open concrete yard, an evidence vault on the north flank, and a holding cell on the south. Discipline is how Water Nation survives.',
      'Run the brutalist wall-ride monoliths across this yard if you think your kinetic skates or board can outpace my cadets.',
    ],
    storyLines: {
      s2_aftermath: [
        'Water rationing orders came straight down from the council after the Grand Arena blast. The metered cisterns stay locked until order is restored.',
      ],
    },
  },

  // =========================================================================
  // PATROLLING REGIONAL CITIZENS & LORE GUIDES
  // =========================================================================
  {
    id: 'colosseum-voss',
    name: 'Arena Herald Voss',
    role: 'Grand Arena Steward',
    realm: 'colosseum',
    realmLabel: 'Neutral Center · Grand Arena',
    accentHex: '#f0b85a',
    cloakColor: '#5c262a',
    tunicColor: '#f3ebda',
    trimColor: '#f0b85a',
    speed: 4.5,
    startNode: 0,
    lines: [
      'Step through the West Tunnel for Dante’s damp locker room, or the East Tunnel for Zeferra’s clean white-lily suite—both open straight onto the 104-meter sand ring!',
      'North down the civic boulevard stand The Rotunda of Four, the Energy Board’s Regulated Nuclear Source, and the Neutral Treaty Halls.',
    ],
  },
  {
    id: 'colosseum-sera',
    name: 'Wayfinder Sera',
    role: 'Express Highway Scout',
    realm: 'colosseum',
    realmLabel: 'Neutral Center · Express Crossroads',
    accentHex: '#f0b85a',
    cloakColor: '#364d47',
    tunicColor: '#efe7d6',
    trimColor: '#e8c170',
    speed: 4.9,
    startNode: 4,
    lines: [
      'All four nations now span a massive 4x frontier—press F for your Hover Bike and hold Shift for Hyper-Boost (936 km/h) or ride the express highway grind rails!',
      'Or open the World Atlas (M) to fast-travel straight into any Season 1–4 story location or toggle the Live Story State.',
    ],
  },
  {
    id: 'seam-lyra',
    name: 'Archivist Lyra',
    role: 'Genesis Seam Keeper',
    realm: 'seam',
    realmLabel: 'Genesis Seam Island · Outer Sea',
    accentHex: '#e8c170',
    cloakColor: '#2d3b54',
    tunicColor: '#f3ede0',
    trimColor: '#e8c170',
    speed: 4.4,
    startNode: 0,
    lines: [
      'You crossed the outer sea to the secluded Genesis Seam Island—not a fifth nation, but the quiet atomic hinge honoring Dante and Zeferra.',
      'Their bond is binding energy igniting hydrogen fusion, distinct from Air Nation’s sacred entanglement rite.',
    ],
  },
  {
    id: 'citadel-nix',
    name: 'Spore-Whisperer Nix',
    role: 'Mycelium Vault Scout',
    realm: 'citadel',
    realmLabel: 'Earth Nation · Near Ledger Gates',
    accentHex: '#c084fc',
    cloakColor: '#39284f',
    tunicColor: '#dcd2e8',
    trimColor: '#c084fc',
    speed: 4.3,
    startNode: 17,
    lines: [
      'Psst—hear that 140 BPM acid-house bass rattling beneath the moss-stone terraces? Follow the violet mushrooms to the ajar iron vault right here.',
      'Press G at the glowing grate to slip down into the Underground Mycelium Rave beneath Earth Nation!',
    ],
  },
  {
    id: 'hive-raze',
    name: 'Synapse-Smith Raze',
    role: 'Geothermal Grid Engineer',
    realm: 'hive',
    realmLabel: 'Fire Nation · The Hive',
    accentHex: '#f06436',
    cloakColor: '#24222b',
    tunicColor: '#3d343a',
    trimColor: '#ff7038',
    speed: 5.0,
    startNode: 16,
    lines: [
      'You’re standing in Low Ward—just past Coil Street Bakery and the climbable Tannery Roof. Climb uphill to see how the Upper Fire-Houses live.',
      'Beyond the volcanic Geothermal Honeycomb Caldera sits the cold blue-white AI Hive Server Facility.',
    ],
  },
  {
    id: 'collective-mira',
    name: 'Swarm-Sculptor Mira',
    role: 'Nanite Fluid Architect',
    realm: 'collective',
    realmLabel: 'Water Nation · The Collective',
    accentHex: '#2ec4b6',
    cloakColor: '#18424d',
    tunicColor: '#d9f4f2',
    trimColor: '#48f0df',
    speed: 4.6,
    startNode: 16,
    lines: [
      'Follow the pearl hydro-concourses across our sunken Nanobot Sea—the Water Hospital sits right on the northeast shore terrace.',
      'South of the lake are the Rationed Water Markets and their metered cisterns; west stands the brutalist Cadet Corps HQ.',
    ],
  },
  {
    id: 'air-zephyr',
    name: 'Phase-Navigator Zephyr',
    role: 'Plateau Skyway Warden',
    realm: 'air',
    realmLabel: 'Air Nation · High Plateau',
    accentHex: '#6cb8f5',
    cloakColor: '#284a70',
    tunicColor: '#f5f8fc',
    trimColor: '#7dd3fc',
    speed: 4.9,
    startNode: 16,
    lines: [
      'Welcome to Air Nation’s bright alabaster plateau! Explore the Noble Family House gala hall, Zeferra’s mirrored Dance Studio, and the Founding Night Recital Hall.',
      'North on the cliff rim stands Air Parliament, ringed by twenty-two floating sky-isles.',
    ],
  },

  // --- UNDERGROUND MYCELIUM RAVE (SUB-CAVERN BENEATH EARTH NATION) ---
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
      'You found the secret vault beneath Earth Nation! Down here the ancient mycelium root network runs at 140 BPM pure acid house.',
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
      'Earth Nation’s founders built In-Forrest and the Merkle Root right over this fungal network—mycelium was nature’s first distributed ledger.',
      'Step through the golden root archway on the southwest rim and press G whenever you’re ready for daylight.',
    ],
  },
];

function npcGroundY(realm: NpcRealm, x: number, z: number): number {
  if (realm === 'mycelium-rave') {
    const d = Math.hypot(x - MYCELIUM_CAVERN_CENTER.x, z - MYCELIUM_CAVERN_CENTER.z);
    return MYCELIUM_CAVERN_CENTER.y + (d < 12.2 ? 1.4 : 0);
  }
  if (realm === 'collective') {
    const g = groundHeightAt(x, z);
    return Math.max(g, WATER_LEVEL + 1.85);
  }
  return Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.15);
}

export class WorldNpcManager {
  public readonly surfaceGroup = new THREE.Group();
  public readonly cavernGroup = new THREE.Group();

  private readonly npcs: LiveNpc[] = [];
  private activeDialogId: string | null = null;
  private dismissedNpcId: string | null = null;
  private storyState: StoryStateId = 's1_semifinals';

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.surfaceGroup.name = 'BanqSurfaceNPCs';
    this.cavernGroup.name = 'BanqCavernNPCs';

    const bootGeo = new THREE.CapsuleGeometry(0.13, 0.3, 4, 6);
    const armGeo = new THREE.CapsuleGeometry(0.1, 0.42, 4, 6);
    const torsoGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.92, 9);
    const cloakGeo = new THREE.CylinderGeometry(0.35, 0.56, 0.78, 9);
    const headGeo = new THREE.SphereGeometry(0.26, 12, 10);
    const beaconGeo = new THREE.OctahedronGeometry(0.22, 0);

    const citadelHoodGeo = new THREE.ConeGeometry(0.46, 0.34, 6);
    const hiveHelmGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.36, 6);
    const collectiveHaloGeo = new THREE.TorusGeometry(0.38, 0.045, 6, 16);
    collectiveHaloGeo.rotateX(Math.PI / 2);
    const airCrestGeo = new THREE.TorusGeometry(0.34, 0.05, 6, 14, Math.PI);
    const raveCapGeo = new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);

    for (const def of NPC_DEFINITIONS) {
      const graph = REGION_GRAPHS[def.realm];
      const startNode = graph[def.startNode] ?? graph[0];
      const sx = def.fixedPos ? def.fixedPos[0] : startNode.x;
      const sz = def.fixedPos ? def.fixedPos[1] : startNode.z;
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

      const leftBoot = new THREE.Mesh(bootGeo, bootMat);
      leftBoot.position.set(-0.18, 0.28, 0);
      leftBoot.castShadow = !isCavern;
      const rightBoot = new THREE.Mesh(bootGeo, bootMat);
      rightBoot.position.set(0.18, 0.28, 0);
      rightBoot.castShadow = !isCavern;

      const leftArm = new THREE.Mesh(armGeo, cloakMat);
      leftArm.position.set(-0.44, 1.05, 0);
      leftArm.rotation.z = 0.14;
      const rightArm = new THREE.Mesh(armGeo, cloakMat);
      rightArm.position.set(0.44, 1.05, 0);
      rightArm.rotation.z = -0.14;

      const torso = new THREE.Mesh(torsoGeo, tunicMat);
      torso.position.y = 0.96;
      torso.castShadow = !isCavern;
      const cloak = new THREE.Mesh(cloakGeo, cloakMat);
      cloak.position.y = 1.12;
      cloak.castShadow = !isCavern;
      const head = new THREE.Mesh(headGeo, tunicMat);
      head.position.y = 1.7;
      head.castShadow = !isCavern;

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

      const y = npcGroundY(def.realm, sx, sz);
      root.position.set(sx, y, sz);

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
        x: sx,
        y,
        z: sz,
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

  public setStoryState(state: StoryStateId): void {
    this.storyState = state;
    this.dismissedNpcId = null;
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
    let closestDist = 10.5;

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const isCavernNpc = npc.def.realm === 'mycelium-rave';
      if (isCavernNpc !== inMyceliumRave) {
        npc.beacon.visible = false;
        continue;
      }

      const distToPlayer = Math.hypot(playerPos.x - npc.x, playerPos.z - npc.z);
      const isNear = distToPlayer < 10.5;
      const isWithinBeaconRange = distToPlayer < 32;

      if (isNear && distToPlayer < closestDist) {
        closestDist = distToPlayer;
        closestNpc = npc;
      }

      if (this.dismissedNpcId === npc.def.id && distToPlayer > 14.5) {
        this.dismissedNpcId = null;
      }

      npc.isTalking = isNear;
      npc.beacon.visible = isWithinBeaconRange;
      if (isWithinBeaconRange) {
        npc.beacon.position.y = 2.65 + Math.sin(elapsed * 3.8 + i) * 0.14;
        npc.beacon.rotation.y = elapsed * 2.2;
        npc.beacon.scale.setScalar(isNear ? 1.28 : 0.88);
      }

      if (isNear || npc.def.stationary) {
        if (isNear) {
          const desiredYaw = Math.atan2(playerPos.x - npc.x, playerPos.z - npc.z);
          const diff = Math.atan2(
            Math.sin(desiredYaw - npc.yaw),
            Math.cos(desiredYaw - npc.yaw),
          );
          npc.yaw += diff * (1 - Math.exp(-7.5 * safeDt));
        }

        npc.leftBoot.position.z = THREE.MathUtils.damp(npc.leftBoot.position.z, 0, 10, safeDt);
        npc.rightBoot.position.z = THREE.MathUtils.damp(npc.rightBoot.position.z, 0, 10, safeDt);
        if (isCavernNpc) {
          npc.bodyGroup.position.y = ravePulse.beat * 0.16;
          npc.leftArm.rotation.x = -0.35 - Math.sin(ravePulse.phase * Math.PI) * 0.3;
          npc.rightArm.rotation.x = -0.35 + Math.sin(ravePulse.phase * Math.PI) * 0.3;
        } else {
          npc.bodyGroup.position.y = Math.sin(elapsed * 2.2 + i) * 0.03;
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
        const target = npc.graph[npc.targetNode];
        const dx = target.x - npc.x;
        const dz = target.z - npc.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.5) {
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
      const activeLines =
        closestNpc.def.storyLines?.[this.storyState] ?? closestNpc.def.lines;
      return {
        npcId: closestNpc.def.id,
        name: closestNpc.def.name,
        role: closestNpc.def.role,
        realmLabel: closestNpc.def.realmLabel,
        accentHex: closestNpc.def.accentHex,
        lines: activeLines,
      };
    }

    this.activeDialogId = null;
    return null;
  }
}
