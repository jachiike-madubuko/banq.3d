import * as THREE from 'three';
import { BanqCombatSystem, CombatEvents } from './combatSystem';
import {
  CharacterId,
  ELEMENT_CONFIGS,
  ElementStanceId,
  SquadMemberHudInfo,
  SquadMemberId,
  TrickTier,
} from './combatTypes';
import {
  buildSquadFollowerRig,
  SquadFollowerRig,
  tryAttachDropInGlb,
} from './fighterModels';
import { clamp } from './noise';
import { PainterlyUniforms } from './painterly';
import { PlayerTraversalSync } from './player';
import { groundHeightAt, WATER_LEVEL } from './terrain';
import { ProceduralTextures } from './textures';
import { WorldTrickPark } from './trickPark';

type SquadMotionMode = 'skating' | 'grinding' | 'wallriding' | 'airborne';

interface SquadMemberState {
  id: SquadMemberId;
  owner: CharacterId;
  slotIndex: number; // 0 or 1 within active duo
  name: string;
  role: string;
  element: ElementStanceId;
  colorHex: string;
  sideOffset: number; // -1 left wing, +1 right wing
  backOffset: number;
  rig: SquadFollowerRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  onGround: boolean;
  mode: SquadMotionMode;
  // Rail Grinding state (mirror player OR independent chain!)
  grindingRailIdx: number;
  grindDist: number;
  grindDir: number;
  grindSpeed: number;
  grindTimer: number;
  railRegrabCooldown: number;
  grindSparkTimer: number;
  mirroringPlayerRail: boolean;
  // Wall-Ride state
  wallRiding: boolean;
  wallRideTimer: number;
  wallSurfaceId: string;
  wallMoveSign: number;
  wallColor: string;
  wallNormal: THREE.Vector3;
  wallTangent: THREE.Vector3;
  wallRegrabCooldown: number;
  // Flip & animation state
  flipAnimTimer: number;
  flipDuration: number;
  flipAxis: 'x' | 'y' | 'z';
  carveLean: number;
  // Combat & support state
  attackCooldown: number;
  healCooldown: number;
  attackAnimTimer: number;
  walkCycle: number;
  statusLabel: string;
  statusFlashTimer: number;
}

export interface SquadUpdateResult {
  combatEvents: CombatEvents | null;
  playerHealAmount: number;
}

const _targetPos = new THREE.Vector3();
const _enemyPos = new THREE.Vector3();
const _railPos = new THREE.Vector3();
const _railTan = new THREE.Vector3();

/**
 * Kinetic 3-Person Canon Tournament Squad Manager:
 * - Auto-swaps canon 3-person squads when switching between Dante & Zeferra:
 *   • Dante's West Tunnel Squad: Wai (Inline Skates · Water/Nano) + Earth Keyholder's Son (Energy Skateboard · Earth/Chain)
 *   • Zeferra's East Tunnel Squad: Calex (Energy Skateboard · Earth/Chain) + Water Veteran (Inline Skates · Water/Nano)
 * - Hybrid Mirror + Independent Chaining traversal:
 *   • Mirrors the player's active grind rail or wall-ride staggered cleanly behind them when nearby.
 *   • Independently scans WorldTrickPark to snap onto nearby grind rails, launch off ramps with mid-air flips,
 *     ride wall-ride panels at 42° tilt, and carve smoothly across both Street Level and Building Rooftop Level!
 * - Scales squad combat support damage directly from unified comboDamageMult & comboTier!
 */
export class CanonSquadManager {
  public readonly group = new THREE.Group();
  private readonly members: SquadMemberState[] = [];
  private activeLeader: CharacterId = 'dante';

  constructor(textures: ProceduralTextures, painterly: PainterlyUniforms) {
    this.group.name = 'CanonTournamentSquads';

    const specs: Array<{
      id: SquadMemberId;
      owner: CharacterId;
      slotIndex: number;
      name: string;
      role: string;
      element: ElementStanceId;
      colorHex: string;
      sideOffset: number;
      backOffset: number;
    }> = [
      {
        id: 'wai',
        owner: 'dante',
        slotIndex: 0,
        name: 'Wai',
        role: 'Water / Nano · Inline Skates',
        element: 'water_nano',
        colorHex: '#2dd4e8',
        sideOffset: -3.4,
        backOffset: 2.9,
      },
      {
        id: 'keyholder_son',
        owner: 'dante',
        slotIndex: 1,
        name: "Keyholder's Son",
        role: 'Earth / Chain · Energy Board',
        element: 'earth_chain',
        colorHex: '#78c86e',
        sideOffset: 3.4,
        backOffset: 2.7,
      },
      {
        id: 'calex',
        owner: 'zeferra',
        slotIndex: 0,
        name: 'Calex',
        role: 'Earth / Chain · Energy Board',
        element: 'earth_chain',
        colorHex: '#e8b84b',
        sideOffset: -3.3,
        backOffset: 2.7,
      },
      {
        id: 'water_veteran',
        owner: 'zeferra',
        slotIndex: 1,
        name: 'Water Veteran',
        role: 'Water / Nano · Inline Skates',
        element: 'water_nano',
        colorHex: '#38bdf8',
        sideOffset: 3.5,
        backOffset: 3.0,
      },
    ];

    for (const s of specs) {
      const rig = buildSquadFollowerRig(s.id, textures, painterly);
      rig.root.visible = s.owner === this.activeLeader;
      this.group.add(rig.root);

      this.members.push({
        id: s.id,
        owner: s.owner,
        slotIndex: s.slotIndex,
        name: s.name,
        role: s.role,
        element: s.element,
        colorHex: s.colorHex,
        sideOffset: s.sideOffset,
        backOffset: s.backOffset,
        rig,
        pos: new THREE.Vector3(s.sideOffset, 3, 28 + s.backOffset),
        vel: new THREE.Vector3(),
        yaw: 0,
        onGround: true,
        mode: 'skating',
        grindingRailIdx: -1,
        grindDist: 0,
        grindDir: 1,
        grindSpeed: 24,
        grindTimer: 0,
        railRegrabCooldown: 0,
        grindSparkTimer: 0,
        mirroringPlayerRail: false,
        wallRiding: false,
        wallRideTimer: 0,
        wallSurfaceId: '',
        wallMoveSign: 1,
        wallColor: s.colorHex,
        wallNormal: new THREE.Vector3(0, 0, 1),
        wallTangent: new THREE.Vector3(1, 0, 0),
        wallRegrabCooldown: 0,
        flipAnimTimer: 0,
        flipDuration: 0.44,
        flipAxis: 'z',
        carveLean: 0,
        attackCooldown: 1.2 + Math.abs(s.sideOffset) * 0.25,
        healCooldown: 5.5,
        attackAnimTimer: 0,
        walkCycle: 0,
        statusLabel: 'SKATING',
        statusFlashTimer: 0,
      });
    }
  }

  private resetMemberKinetic(m: SquadMemberState): void {
    m.grindingRailIdx = -1;
    m.mirroringPlayerRail = false;
    m.wallRiding = false;
    m.mode = 'skating';
    m.onGround = true;
    m.flipAnimTimer = 0;
    m.carveLean = 0;
    m.railRegrabCooldown = 0.2;
    m.wallRegrabCooldown = 0.2;
    m.rig.bodyPivot.rotation.set(0, 0, 0);
    m.rig.boardPivot.rotation.set(0, 0, 0);
  }

  public setActiveLeader(
    leader: CharacterId,
    leaderPos: THREE.Vector3,
    leaderYaw: number,
    combat?: BanqCombatSystem,
  ): void {
    this.activeLeader = leader;
    const rightX = Math.cos(leaderYaw);
    const rightZ = -Math.sin(leaderYaw);
    const backX = Math.sin(leaderYaw);
    const backZ = Math.cos(leaderYaw);

    for (const m of this.members) {
      const active = m.owner === leader;
      m.rig.root.visible = active;
      if (active) {
        this.resetMemberKinetic(m);
        const px = leaderPos.x + rightX * m.sideOffset + backX * m.backOffset;
        const pz = leaderPos.z + rightZ * m.sideOffset + backZ * m.backOffset;
        const py = Math.max(groundHeightAt(px, pz), WATER_LEVEL + 0.15, leaderPos.y - 0.5);
        m.pos.set(px, py, pz);
        m.vel.set(0, 0, 0);
        m.yaw = leaderYaw;
        m.rig.root.position.copy(m.pos);
        m.rig.root.rotation.y = m.yaw;
        m.statusLabel = 'READY';
        m.statusFlashTimer = 1.1;
        combat?.emitSparks(px, py + 1.2, pz, 14, m.colorHex, 11, 5);
      }
    }
  }

  public snapToLeader(leaderPos: THREE.Vector3, leaderYaw: number): void {
    const rightX = Math.cos(leaderYaw);
    const rightZ = -Math.sin(leaderYaw);
    const backX = Math.sin(leaderYaw);
    const backZ = Math.cos(leaderYaw);

    for (const m of this.members) {
      if (m.owner !== this.activeLeader) continue;
      this.resetMemberKinetic(m);
      const px = leaderPos.x + rightX * m.sideOffset + backX * m.backOffset;
      const pz = leaderPos.z + rightZ * m.sideOffset + backZ * m.backOffset;
      const py = Math.max(groundHeightAt(px, pz), WATER_LEVEL + 0.15, leaderPos.y - 0.25);
      m.pos.set(px, py, pz);
      m.vel.set(0, 0, 0);
      m.yaw = leaderYaw;
      m.rig.root.position.copy(m.pos);
      m.rig.root.rotation.y = m.yaw;
    }
  }

  public async tryLoadOptionalGlbs(): Promise<number> {
    let loaded = 0;
    for (const m of this.members) {
      const ok = await tryAttachDropInGlb(
        m.rig.proceduralBody,
        m.rig.externalModelSlot,
        m.id,
        m.id === 'water_veteran' ? 2.18 : 2.02,
      );
      if (ok) loaded += 1;
    }
    return loaded;
  }

  public getSquadName(): string {
    return this.activeLeader === 'dante'
      ? 'WEST TUNNEL SQUAD'
      : 'EAST TUNNEL SQUAD';
  }

  public getSquadHud(): SquadMemberHudInfo[] {
    return this.members
      .filter((m) => m.owner === this.activeLeader)
      .map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        element: m.element,
        colorHex: m.colorHex,
        statusLabel: m.statusLabel,
        activeFlash: m.statusFlashTimer > 0,
      }));
  }

  public update(
    dt: number,
    elapsed: number,
    leaderPos: THREE.Vector3,
    leaderYaw: number,
    inCavern: boolean,
    ridingBike: boolean,
    playerHpRatio: number,
    comboDamageMult: number,
    comboTier: TrickTier,
    combat: BanqCombatSystem,
    trickPark: WorldTrickPark,
    playerSync: PlayerTraversalSync,
  ): SquadUpdateResult {
    const safeDt = Math.min(dt, 0.05);
    this.group.visible = !inCavern;
    if (inCavern) return { combatEvents: null, playerHealAmount: 0 };

    const rightX = Math.cos(leaderYaw);
    const rightZ = -Math.sin(leaderYaw);
    const backX = Math.sin(leaderYaw);
    const backZ = Math.cos(leaderYaw);

    let mergedEv: CombatEvents | null = null;
    let playerHealAmount = 0;

    for (const m of this.members) {
      const active = m.owner === this.activeLeader;
      m.rig.root.visible = active;
      if (!active) continue;

      if (m.attackCooldown > 0) m.attackCooldown = Math.max(0, m.attackCooldown - safeDt);
      if (m.healCooldown > 0) m.healCooldown = Math.max(0, m.healCooldown - safeDt);
      if (m.attackAnimTimer > 0) m.attackAnimTimer = Math.max(0, m.attackAnimTimer - safeDt);
      if (m.railRegrabCooldown > 0) m.railRegrabCooldown = Math.max(0, m.railRegrabCooldown - safeDt);
      if (m.wallRegrabCooldown > 0) m.wallRegrabCooldown = Math.max(0, m.wallRegrabCooldown - safeDt);
      if (m.flipAnimTimer > 0) m.flipAnimTimer = Math.max(0, m.flipAnimTimer - safeDt);
      if (m.statusFlashTimer > 0) {
        m.statusFlashTimer = Math.max(0, m.statusFlashTimer - safeDt);
        if (m.statusFlashTimer === 0) {
          m.statusLabel =
            m.mode === 'grinding'
              ? 'GRINDING'
              : m.mode === 'wallriding'
                ? 'WALL RIDE'
                : 'SKATING';
        }
      }

      // 1. Autonomous Combat Support (scales with unified comboDamageMult & comboTier!)
      const engageRange = ridingBike ? 22 : 34;
      const targetEnemy = combat.findNearestHostile(leaderPos, engageRange, _enemyPos);

      _targetPos.set(
        leaderPos.x + rightX * m.sideOffset + backX * m.backOffset,
        leaderPos.y,
        leaderPos.z + rightZ * m.sideOffset + backZ * m.backOffset,
      );

      // Warp cleanly back into formation if player zoomed far ahead on hover bike
      const distLeader = Math.hypot(m.pos.x - leaderPos.x, m.pos.z - leaderPos.z);
      if (distLeader > 66) {
        this.resetMemberKinetic(m);
        const deckY = trickPark.sampleElevatedDecks(_targetPos.x, _targetPos.z, leaderPos.y + 0.5);
        const groundY = Math.max(groundHeightAt(_targetPos.x, _targetPos.z), WATER_LEVEL + 0.15);
        const py = deckY !== null ? Math.max(deckY, groundY) : groundY;
        m.pos.set(_targetPos.x, py, _targetPos.z);
        m.vel.set(0, 0, 0);
        combat.emitSparks(m.pos.x, m.pos.y + 1.1, m.pos.z, 10, m.colorHex, 10, 4);
      }

      if (targetEnemy && !ridingBike) {
        const dxE = _enemyPos.x - m.pos.x;
        const dzE = _enemyPos.z - m.pos.z;
        const distE = Math.hypot(dxE, dzE);

        const isMelee = m.id === 'keyholder_son' || m.id === 'calex';
        const desiredStandOff = isMelee ? 4.2 : 11.5;

        const flankAngle = m.sideOffset < 0 ? -0.65 : 0.65;
        const dirToL = Math.atan2(leaderPos.z - _enemyPos.z, leaderPos.x - _enemyPos.x) + flankAngle;
        _targetPos.set(
          _enemyPos.x + Math.cos(dirToL) * desiredStandOff,
          _enemyPos.y,
          _enemyPos.z + Math.sin(dirToL) * desiredStandOff,
        );

        // Execute autonomous support strike scaled by unified comboDamageMult & comboTier!
        if (m.attackCooldown <= 0 && distE < (isMelee ? 7.8 : 24.5)) {
          m.attackAnimTimer = 0.36;
          m.yaw = Math.atan2(-dxE, -dzE);

          if (m.id === 'wai') {
            m.attackCooldown = 2.9;
            m.statusLabel = 'NANO ORB';
            m.statusFlashTimer = 1.4;
            combat.spawnSquadSupportProjectile({
              origin: new THREE.Vector3(m.pos.x, m.pos.y + 1.5, m.pos.z),
              target: _enemyPos.clone().add(new THREE.Vector3(0, 1.5, 0)),
              element: 'water_nano',
              damage: Math.round(14 * comboDamageMult),
              comboTier,
              damageMult: comboDamageMult,
              slowTarget: true,
              colorHex: ELEMENT_CONFIGS.water_nano.colorHex,
            });
          } else if (m.id === 'keyholder_son') {
            m.attackCooldown = 3.2;
            m.statusLabel = 'LEDGER SLAM';
            m.statusFlashTimer = 1.4;
            const hitEv = combat.applySquadMeleeSupport(
              _enemyPos,
              5.8,
              Math.round(19 * comboDamageMult),
              'earth_chain',
              12,
              false,
              comboTier,
              comboDamageMult,
            );
            mergedEv = this.mergeCombatEvents(mergedEv, hitEv);
          } else if (m.id === 'calex') {
            m.attackCooldown = 2.4;
            m.statusLabel = 'FLANK STRIKE';
            m.statusFlashTimer = 1.4;
            const hitEv = combat.applySquadMeleeSupport(
              _enemyPos,
              5.5,
              Math.round(16 * comboDamageMult),
              'earth_chain',
              10,
              false,
              comboTier,
              comboDamageMult,
            );
            mergedEv = this.mergeCombatEvents(mergedEv, hitEv);
          } else {
            m.attackCooldown = 3.4;
            m.statusLabel = 'TIDAL PULSE';
            m.statusFlashTimer = 1.4;
            const hitEv = combat.applySquadMeleeSupport(
              m.pos,
              11.5,
              Math.round(17 * comboDamageMult),
              'water_nano',
              9,
              true,
              comboTier,
              comboDamageMult,
            );
            mergedEv = this.mergeCombatEvents(mergedEv, hitEv);
          }
        }
      }

      // Wai periodic Nanotech Healing Mist when Dante takes damage
      if (m.id === 'wai' && playerHpRatio < 0.9 && m.healCooldown <= 0) {
        m.healCooldown = 8.5;
        m.statusLabel = 'MEND +8 HP';
        m.statusFlashTimer = 1.8;
        playerHealAmount += 8;
        combat.spawnShockRing(leaderPos.x, leaderPos.y + 0.5, leaderPos.z, '#2dd4e8', 0.8, 5.5, 0.5);
        combat.emitSparks(leaderPos.x, leaderPos.y + 1.2, leaderPos.z, 16, '#8ff7ff', 10, 6);
      }

      // =======================================================================
      // 2. HYBRID TRAVERSAL AI: MIRROR PLAYER'S RAIL/WALL + INDEPENDENT CHAINING
      // =======================================================================

      // 2A. Mirror Player's Grind Rail when player locks onto a rail within 44m
      if (
        !ridingBike &&
        playerSync.grindingRailIdx >= 0 &&
        m.grindingRailIdx !== playerSync.grindingRailIdx &&
        m.railRegrabCooldown <= 0 &&
        distLeader < 44
      ) {
        const staggerOffset = (m.slotIndex === 0 ? 4.4 : 8.4) * playerSync.grindDir;
        m.grindingRailIdx = playerSync.grindingRailIdx;
        m.grindDir = playerSync.grindDir;
        m.grindDist = playerSync.grindDist - staggerOffset;
        m.grindSpeed = Math.max(24, playerSync.grindSpeed);
        m.grindTimer = 0;
        m.wallRiding = false;
        m.mirroringPlayerRail = true;
        m.mode = 'grinding';
        m.statusLabel = 'RAIL GRIND';
        m.statusFlashTimer = 1.1;
        combat.emitSparks(m.pos.x, m.pos.y + 0.6, m.pos.z, 10, m.colorHex, 11, 5);
      }

      // 2B. Mirror Player's Wall-Ride when player locks onto a wall billboard within 34m
      if (
        !ridingBike &&
        playerSync.wallRiding &&
        !m.wallRiding &&
        m.grindingRailIdx < 0 &&
        m.wallRegrabCooldown <= 0 &&
        distLeader < 34
      ) {
        m.wallRiding = true;
        m.wallRideTimer = 0;
        m.wallSurfaceId = playerSync.wallSurfaceId;
        m.wallMoveSign = playerSync.wallMoveSign;
        m.wallColor = playerSync.wallColor;
        m.wallNormal.copy(playerSync.wallNormal);
        m.wallTangent.copy(playerSync.wallTangent);
        const staggerBack = (m.slotIndex === 0 ? 3.2 : 6.0) * playerSync.wallMoveSign;
        m.pos
          .copy(leaderPos)
          .addScaledVector(playerSync.wallTangent, -staggerBack);
        m.mode = 'wallriding';
        m.statusLabel = 'WALL RIDE';
        m.statusFlashTimer = 1.1;
        combat.emitSparks(m.pos.x, m.pos.y + 0.8, m.pos.z, 10, m.wallColor, 11, 5);
      }

      // 2C. ACTIVE RAIL GRINDING PHYSICS FOR CREWMATE
      if (m.grindingRailIdx >= 0) {
        m.mode = 'grinding';
        m.onGround = false;
        m.grindTimer += safeDt;

        // If mirroring the player, match their speed & stagger cleanly; otherwise carve independently
        if (m.mirroringPlayerRail && playerSync.grindingRailIdx === m.grindingRailIdx) {
          const desiredDist =
            playerSync.grindDist - (m.slotIndex === 0 ? 4.4 : 8.4) * playerSync.grindDir;
          m.grindDir = playerSync.grindDir;
          m.grindSpeed = playerSync.grindSpeed;
          m.grindDist = THREE.MathUtils.lerp(m.grindDist, desiredDist, 1 - Math.exp(-8.5 * safeDt));
        } else {
          m.mirroringPlayerRail = false;
          m.grindSpeed = THREE.MathUtils.damp(m.grindSpeed, 27.5, 4.5, safeDt);
          m.grindDist += m.grindDir * m.grindSpeed * safeDt;
        }

        const sample = trickPark.sampleRail(m.grindingRailIdx, m.grindDist, _railPos, _railTan);
        m.grindDist = sample.wrappedDist;
        m.pos.set(_railPos.x, _railPos.y + 0.14, _railPos.z);

        const dirX = _railTan.x * m.grindDir;
        const dirY = _railTan.y * m.grindDir;
        const dirZ = _railTan.z * m.grindDir;
        m.vel.set(dirX * m.grindSpeed, dirY * m.grindSpeed, dirZ * m.grindSpeed);
        m.yaw = Math.atan2(-dirX, -dirZ);

        // Elemental grind sparks from crewmate's skates/board!
        m.grindSparkTimer -= safeDt;
        if (m.grindSparkTimer <= 0) {
          m.grindSparkTimer = 0.085;
          combat.emitSparks(m.pos.x, m.pos.y + 0.08, m.pos.z, 4, m.colorHex, 8, 3.2);
        }

        // Pop stylish flip off rail if reaching end, if player hopped off mirrored rail, or if straying too far
        const playerExitedMirror =
          m.mirroringPlayerRail && playerSync.grindingRailIdx !== m.grindingRailIdx;
        const shouldDisembark =
          sample.reachedEnd ||
          playerExitedMirror ||
          (!m.mirroringPlayerRail && (m.grindTimer > 3.2 || distLeader > 28));

        if (shouldDisembark) {
          m.grindingRailIdx = -1;
          m.mirroringPlayerRail = false;
          m.railRegrabCooldown = 0.85;
          m.vel.y = 14.8;
          m.vel.x *= 1.08;
          m.vel.z *= 1.08;
          m.flipDuration = 0.46;
          m.flipAnimTimer = 0.46;
          m.flipAxis = m.rig.gearKind === 'skateboard' ? 'z' : 'y';
          m.mode = 'airborne';
          m.statusLabel = 'RAIL FLIP';
          m.statusFlashTimer = 1.0;
          combat.emitSparks(m.pos.x, m.pos.y + 0.3, m.pos.z, 12, m.colorHex, 13, 6);
        }
      }
      // 2D. ACTIVE WALL-RIDE PHYSICS FOR CREWMATE
      else if (m.wallRiding) {
        m.mode = 'wallriding';
        m.onGround = false;
        m.wallRideTimer += safeDt;

        const wallSpd = 26.5;
        const moveX = m.wallTangent.x * m.wallMoveSign;
        const moveZ = m.wallTangent.z * m.wallMoveSign;
        m.vel.set(moveX * wallSpd, Math.max(-1.0, 2.2 - m.wallRideTimer * 2.0), moveZ * wallSpd);
        m.pos.addScaledVector(m.vel, safeDt);
        m.yaw = Math.atan2(-moveX, -moveZ);

        m.grindSparkTimer -= safeDt;
        if (m.grindSparkTimer <= 0) {
          m.grindSparkTimer = 0.095;
          combat.emitSparks(m.pos.x, m.pos.y + 0.65, m.pos.z, 4, m.wallColor, 8, 3.2);
        }

        const stillOnWall = trickPark.findWallRideSurface(m.pos, 2.8);
        if (!stillOnWall || m.wallRideTimer > 1.25) {
          m.wallRiding = false;
          m.wallRegrabCooldown = 1.1;
          m.vel.x = m.wallNormal.x * 16.5 + moveX * 14.0;
          m.vel.y = 15.2;
          m.vel.z = m.wallNormal.z * 16.5 + moveZ * 14.0;
          m.yaw = Math.atan2(-m.vel.x, -m.vel.z);
          m.flipDuration = 0.48;
          m.flipAnimTimer = 0.48;
          m.flipAxis = 'y';
          m.mode = 'airborne';
          m.statusLabel = 'WALL FLIP';
          m.statusFlashTimer = 1.0;
          combat.emitSparks(m.pos.x, m.pos.y + 0.9, m.pos.z, 14, m.wallColor, 14, 6);
        }
      }
      // 2E. FREE SKATING, INDEPENDENT RAIL/WALL/RAMP CHAINING & ROOFTOP PHYSICS
      else {
        const dx = _targetPos.x - m.pos.x;
        const dz = _targetPos.z - m.pos.z;
        const dist = Math.hypot(dx, dz);
        const maxSpd = ridingBike ? 72 : dist > 14 ? 33 : 21;

        if (dist > 0.75) {
          const desiredSpd = Math.min(maxSpd, dist * 4.4);
          const steerDamp = m.onGround ? 7.8 : 3.2;
          m.vel.x = THREE.MathUtils.damp(m.vel.x, (dx / dist) * desiredSpd, steerDamp, safeDt);
          m.vel.z = THREE.MathUtils.damp(m.vel.z, (dz / dist) * desiredSpd, steerDamp, safeDt);
        } else if (m.onGround) {
          m.vel.x = THREE.MathUtils.damp(m.vel.x, 0, 7.5, safeDt);
          m.vel.z = THREE.MathUtils.damp(m.vel.z, 0, 7.5, safeDt);
        }

        // Auto-ollie up when player climbs onto a higher Building Rooftop Level!
        if (m.onGround && leaderPos.y - m.pos.y > 2.6 && dist < 24 && !ridingBike) {
          m.onGround = false;
          m.vel.y = clamp(14.5 + (leaderPos.y - m.pos.y) * 1.1, 15.0, 22.0);
          m.flipDuration = 0.44;
          m.flipAnimTimer = 0.44;
          m.flipAxis = m.rig.gearKind === 'skateboard' ? 'z' : 'y';
          m.mode = 'airborne';
          combat.emitSparks(m.pos.x, m.pos.y + 0.2, m.pos.z, 8, m.colorHex, 10, 4);
        }

        // Gravity & integration
        if (!m.onGround) {
          m.vel.y -= 28.0 * safeDt;
        }
        m.pos.x += m.vel.x * safeDt;
        m.pos.y += m.vel.y * safeDt;
        m.pos.z += m.vel.z * safeDt;

        const horizSpd = Math.hypot(m.vel.x, m.vel.z);

        // INDEPENDENT RAIL CHAINING: Snap onto nearby rails when skating fast or airborne!
        if (!ridingBike && m.railRegrabCooldown <= 0 && (horizSpd > 9.5 || !m.onGround)) {
          const railHit = trickPark.findNearestRail(m.pos, 3.1);
          if (railHit) {
            const dot = m.vel.x * railHit.tangent.x + m.vel.z * railHit.tangent.z;
            const alignDir = dot >= -0.05 ? 1 : -1;
            // Only snap if rail flows reasonably toward our movement/target direction
            const toTargetDot =
              (dx * railHit.tangent.x + dz * railHit.tangent.z) * alignDir;
            if (!m.onGround || toTargetDot >= -4.0) {
              m.grindingRailIdx = railHit.railIndex;
              m.grindDist = railHit.distAlong;
              m.grindDir = alignDir;
              m.grindSpeed = Math.max(24.5, horizSpd * 1.1);
              m.grindTimer = 0;
              m.mirroringPlayerRail = false;
              m.onGround = false;
              m.mode = 'grinding';
              m.pos.set(railHit.point.x, railHit.point.y + 0.14, railHit.point.z);
              m.statusLabel = 'GRINDING';
              m.statusFlashTimer = 1.2;
              combat.emitSparks(railHit.point.x, railHit.point.y, railHit.point.z, 12, railHit.rail.color, 12, 4);
            }
          }
        }

        // INDEPENDENT WALL-RIDE CHAINING: Snap onto wall-ride panels when moving fast or airborne!
        if (
          !ridingBike &&
          m.grindingRailIdx < 0 &&
          m.wallRegrabCooldown <= 0 &&
          horizSpd > 10.5
        ) {
          const wallHit = trickPark.findWallRideSurface(m.pos, 2.3);
          if (wallHit) {
            m.wallRiding = true;
            m.wallRideTimer = 0;
            m.wallSurfaceId = wallHit.surfaceId;
            m.wallNormal.copy(wallHit.normal);
            m.wallTangent.copy(wallHit.tangent);
            m.wallColor = wallHit.color;
            const tanDot = m.vel.x * wallHit.tangent.x + m.vel.z * wallHit.tangent.z;
            m.wallMoveSign = tanDot >= 0 ? 1 : -1;
            m.pos.copy(wallHit.point);
            m.pos.y = Math.max(m.pos.y, wallHit.point.y + 1.2);
            m.onGround = false;
            m.mode = 'wallriding';
            m.statusLabel = 'WALL RIDE';
            m.statusFlashTimer = 1.2;
            combat.emitSparks(m.pos.x, m.pos.y + 0.8, m.pos.z, 12, wallHit.color, 12, 5);
          }
        }

        // Ground + Elevated Building Rooftop Deck + Launch Ramp Support!
        if (m.grindingRailIdx < 0 && !m.wallRiding) {
          let supportY = Math.max(groundHeightAt(m.pos.x, m.pos.z), WATER_LEVEL + 0.12);
          const deckY = trickPark.sampleElevatedDecks(m.pos.x, m.pos.z, m.pos.y);
          if (deckY !== null && deckY > supportY) {
            supportY = deckY;
          }
          const ramp = trickPark.sampleRamps(m.pos.x, m.pos.z, m.pos.y);
          if (ramp && ramp.onRamp && ramp.height > supportY) {
            supportY = ramp.height;
            if (ramp.nearLip && horizSpd > 10.5 && m.vel.y <= 5) {
              m.vel.x = ramp.launchVx;
              m.vel.y = ramp.launchVy;
              m.vel.z = ramp.launchVz;
              m.onGround = false;
              m.mode = 'airborne';
              m.flipDuration = 0.48;
              m.flipAnimTimer = 0.48;
              m.flipAxis = m.rig.gearKind === 'skateboard' ? 'z' : 'y';
              m.statusLabel = 'RAMP FLIP';
              m.statusFlashTimer = 1.1;
              combat.emitSparks(m.pos.x, m.pos.y + 0.3, m.pos.z, 12, m.colorHex, 13, 6);
            }
          }

          if (m.pos.y <= supportY) {
            m.pos.y = supportY;
            m.vel.y = 0;
            m.onGround = true;
            m.mode = 'skating';
          } else if (m.pos.y > supportY + 0.45) {
            m.onGround = false;
            m.mode = 'airborne';
          }
        }

        // Smooth Yaw & Carve Lean
        if (horizSpd > 0.8 && m.attackAnimTimer <= 0) {
          const moveYaw = Math.atan2(-m.vel.x, -m.vel.z);
          const diff = Math.atan2(Math.sin(moveYaw - m.yaw), Math.cos(moveYaw - m.yaw));
          m.yaw += diff * (1 - Math.exp(-10 * safeDt));
          m.carveLean = THREE.MathUtils.damp(m.carveLean, clamp(diff * 0.85, -0.38, 0.38), 9, safeDt);
        } else if (targetEnemy && m.attackAnimTimer <= 0) {
          const faceYaw = Math.atan2(-(_enemyPos.x - m.pos.x), -(_enemyPos.z - m.pos.z));
          const diff = Math.atan2(Math.sin(faceYaw - m.yaw), Math.cos(faceYaw - m.yaw));
          m.yaw += diff * (1 - Math.exp(-8 * safeDt));
          m.carveLean = THREE.MathUtils.damp(m.carveLean, 0, 8, safeDt);
        } else {
          m.carveLean = THREE.MathUtils.damp(m.carveLean, 0, 8, safeDt);
        }
      }

      // =======================================================================
      // 3. KINETIC GEAR ANIMATION (INLINE SKATES vs ENERGY SKATEBOARD)
      // =======================================================================
      const speed = Math.hypot(m.vel.x, m.vel.z);
      const isBoard = m.rig.gearKind === 'skateboard';

      // Wall-ride 42-deg tilt, grind crouch, and carve lean
      const targetRoll = m.wallRiding ? m.wallMoveSign * 0.68 : m.carveLean;
      const targetPitch =
        m.mode === 'grinding' ? -0.14 : clamp(speed * 0.008, 0, 0.16);
      m.rig.bodyPivot.rotation.z = THREE.MathUtils.damp(m.rig.bodyPivot.rotation.z, targetRoll, 11, safeDt);
      m.rig.bodyPivot.rotation.x = THREE.MathUtils.damp(m.rig.bodyPivot.rotation.x, targetPitch, 10, safeDt);

      // Mid-air Kickflip / Spin Animation!
      if (m.flipAnimTimer > 0) {
        const p = clamp(1 - m.flipAnimTimer / Math.max(0.1, m.flipDuration), 0, 1);
        if (isBoard && m.flipAxis === 'z') {
          m.rig.bodyPivot.rotation.y = Math.sin(p * Math.PI) * 0.55;
          m.rig.boardPivot.rotation.set(0, 0, p * Math.PI * 2);
          m.rig.boardPivot.position.y = 0.16 + Math.sin(p * Math.PI) * 0.34;
        } else {
          m.rig.bodyPivot.rotation.y = p * Math.PI * 2;
          if (isBoard) {
            m.rig.boardPivot.rotation.set(0, 0, 0);
            m.rig.boardPivot.position.y = 0.16;
          }
        }
      } else {
        m.rig.bodyPivot.rotation.y = THREE.MathUtils.damp(
          m.rig.bodyPivot.rotation.y,
          m.mode === 'grinding' && isBoard ? 0.58 : 0,
          10,
          safeDt,
        );
        if (isBoard) {
          m.rig.boardPivot.rotation.set(0, m.mode === 'grinding' ? 0.65 : 0, 0);
          m.rig.boardPivot.position.y = 0.16;
        }
      }

      m.walkCycle += safeDt * (speed * 0.62 + 1.4);
      const swing = Math.sin(m.walkCycle) * Math.min(1, speed / 14);

      if (m.attackAnimTimer > 0) {
        const p = Math.sin((m.attackAnimTimer / 0.36) * Math.PI);
        m.rig.rightArm.rotation.set(-1.7 * p, 0, -0.5);
        m.rig.leftArm.rotation.set(-0.9 * p, 0, 0.5);
      } else if (m.mode === 'grinding') {
        const bal = Math.sin(elapsed * 7.5 + m.slotIndex) * 0.2;
        m.rig.leftArm.rotation.set(-0.35, 0, 1.12 + bal);
        m.rig.rightArm.rotation.set(-0.35, 0, -1.12 + bal);
        m.rig.bodyPivot.position.y = 0.08 + Math.abs(Math.sin(elapsed * 12)) * 0.04;
      } else if (isBoard) {
        // Skate 3 side-stance planted on Stone-Edge Energy Skateboard
        m.rig.leftBoot.position.set(-0.08, 0.4, -0.35);
        m.rig.rightBoot.position.set(0.08, 0.4, 0.35);
        m.rig.leftArm.rotation.set(-0.24, 0, 0.5 + m.carveLean * 0.5);
        m.rig.rightArm.rotation.set(-0.24, 0, -0.5 + m.carveLean * 0.5);
        m.rig.bodyPivot.position.y = Math.sin(elapsed * 4.2 + m.slotIndex) * 0.03;
      } else {
        // JSRF rhythmic inline skate carving strides
        const bootX = m.id === 'water_veteran' ? 0.24 : 0.19;
        m.rig.leftBoot.position.set(-bootX - swing * 0.1, 0.34 + Math.max(0, swing) * 0.12, swing * 0.36);
        m.rig.rightBoot.position.set(bootX - swing * 0.1, 0.34 + Math.max(0, -swing) * 0.12, -swing * 0.36);
        m.rig.leftArm.rotation.set(-swing * 0.8, 0, 0.32);
        m.rig.rightArm.rotation.set(swing * 0.8, 0, -0.32);
        m.rig.bodyPivot.position.y = Math.abs(swing) * 0.09 + Math.sin(elapsed * 3.5 + m.sideOffset) * 0.025;
      }

      m.rig.root.position.copy(m.pos);
      m.rig.root.rotation.y = m.yaw;
    }

    return { combatEvents: mergedEv, playerHealAmount };
  }

  private mergeCombatEvents(a: CombatEvents | null, b: CombatEvents): CombatEvents {
    if (!a) return b;
    a.hitstopSec = Math.max(a.hitstopSec, b.hitstopSec);
    a.cameraShake = Math.max(a.cameraShake, b.cameraShake);
    a.scoreDelta += b.scoreDelta;
    a.bindingDelta += b.bindingDelta;
    a.playerDamageTaken += b.playerDamageTaken;
    a.enemyKilled += b.enemyKilled;
    a.sfxHits += b.sfxHits;
    a.sfxHeavyHit = a.sfxHeavyHit || b.sfxHeavyHit;
    a.bossStaggered = a.bossStaggered || b.bossStaggered;
    return a;
  }
}
