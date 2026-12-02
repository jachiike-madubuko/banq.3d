/**
 * Traversal City — Centralized Versioned Tuning & Surface Taxonomy (Spec §3, §4, §5, §6, §10)
 * Single source of truth for skater float physics, grind/transfer budgets, vertical layers,
 * Movement Sentence scoring, camera readability, and persistent Traversal Assists / God Flow.
 */

export type SurfaceRole = 'guide' | 'lift' | 'link' | 'land' | 'block' | 'mark';

export type GuideSurfaceClass = 'rail' | 'ledge' | 'wire' | 'pole_bar';

export type SurfaceClass =
  | GuideSurfaceClass
  | 'wall'
  | 'ramp'
  | 'deck'
  | 'vehicle_roof';

export type VerticalLayer = 0 | 1 | 2 | 3 | 4;

export type MovementSentenceWord =
  | 'approach'
  | 'launch'
  | 'grind'
  | 'transfer'
  | 'land'
  | 'recover';

export type LandingGrade = 'clean' | 'sketchy' | 'bail';

export const LAYER_LABELS: Record<VerticalLayer, string> = {
  0: 'L0 STREET',
  1: 'L1 PLAZA',
  2: 'L2 UNDERPASS',
  3: 'L3 MID-LINE',
  4: 'L4 ROOFTOP',
};

export const LAYER_ACCENT_HEX: Record<VerticalLayer, string> = {
  0: '#f5b971', // Warm amber street light
  1: '#e8c170', // Sunlit plaza gold
  2: '#fb923c', // Warm underpass glow
  3: '#67e8f9', // Cool mid-layer cyan
  4: '#a5b4fc', // High-altitude cool rooftop indigo-ice
};

export const SURFACE_CLASS_LABELS: Record<GuideSurfaceClass, string> = {
  rail: 'MEDIAN RAIL',
  ledge: 'LEDGE',
  wire: 'OVERHEAD WIRE',
  pole_bar: 'POLE PERCH',
};

export const SENTENCE_WORD_ORDER: MovementSentenceWord[] = [
  'approach',
  'launch',
  'grind',
  'transfer',
  'land',
  'recover',
];

export const SENTENCE_WORD_LABELS: Record<MovementSentenceWord, string> = {
  approach: 'APPROACH',
  launch: 'LAUNCH',
  grind: 'GRIND',
  transfer: 'TRANSFER',
  land: 'LAND',
  recover: 'RECOVER',
};

/**
 * Versioned greybox & production tuning targets from Traversal City Dev Spec v1.0.
 */
export const TRAVERSAL_TUNING = {
  version: '1.0-god-mode',
  // Section 5: Skater Physics (3-phase jump gravity, coyote, input buffer, air control)
  baseGravity: 32.0,
  riseGravityMult: 0.85,
  apexFloatGravityMult: 0.58, // Top ~25% float window where air tricks & flips read
  fallGravityMult: 1.15, // Decisive landing, zero balloon drift
  apexVelBand: 5.2, // |vy| <= band triggers apex float gravity
  coyoteTimeSec: 0.115,
  jumpBufferSec: 0.125,
  airSteerBlend: 0.28, // Generous horizontal correction onto rails mid-jump
  rampHeightBonusMin: 1.42, // Wedge launch beats flat jump by >= 40%

  // Section 6: Grind, Slope, Transfer & Landing Budgets
  baseRailCaptureDist: 2.35,
  wideRailCaptureDist: 3.45,
  baseRailCaptureVert: 1.9,
  wideRailCaptureVert: 2.85,
  godFlowRailCaptureDist: 4.1,
  downhillSlopeGain: 15.0,
  uphillSlopeBleed: 6.5,
  minGrindSpeed: 14.5,
  maxGrindSpeed: 44.0,
  exitSpeedRetention: 0.94,
  transferPartnerMinDist: 2.4,
  transferPartnerMaxDist: 22.0,
  cleanLandingDeg: 30,
  sketchyLandingDeg: 60,
  sketchySpeedRetention: 0.72,
  bailRecoverySec: 0.72,

  // Section 7: Scoring & Combo Flow
  transferBonusPts: 280,
  layerChangeBonusPts: 210,
  vehicleRoofBouncePts: 240,
  polePerchBonusPts: 260,
  wireGrindBonusPts: 230,
  fullSentenceBonusPts: 650,
  baseGroundGraceSec: 1.65,
  extendedGroundGraceSec: 3.4,

  // Section 8: Camera Readability & Dynamic FOV
  baseFovDeg: 58,
  maxSpeedFovBonusDeg: 8.5,
  lookAheadMinM: 5.0,
  lookAheadMaxM: 10.2,
  highLayerDropLookDownM: 2.4,
} as const;

export interface TraversalAssistsState {
  /** Master God Flow switch: unbreakable landings, infinite combo grace, wide grab, zero-stall grinds */
  godFlow: boolean;
  /** Expands rail, wire, and pole-top capture windows for effortless lines */
  wideGrindCapture: boolean;
  /** Subtly illuminates the next reachable Guide in your forward transfer arc */
  linePreviewTint: boolean;
  /** Doubles ground combo grace timer between surfaces */
  extendedComboTimer: boolean;
  /** Smoothly widens camera FOV by up to +8.5 deg at high skating speed */
  dynamicSpeedFov: boolean;
  /** Enables springy speed-preserving bounce on moving street vehicle roofs (Spec US-6.3) */
  vehicleRoofBounce: boolean;
}

export const DEFAULT_TRAVERSAL_ASSISTS: TraversalAssistsState = {
  godFlow: false,
  wideGrindCapture: true,
  linePreviewTint: true,
  extendedComboTimer: false,
  dynamicSpeedFov: true,
  vehicleRoofBounce: true,
};

const ASSISTS_STORAGE_KEY = 'banq_traversal_assists_v1';

export function loadTraversalAssists(): TraversalAssistsState {
  try {
    const raw = window.localStorage.getItem(ASSISTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TRAVERSAL_ASSISTS };
    const parsed = JSON.parse(raw) as Partial<TraversalAssistsState>;
    return {
      godFlow: typeof parsed.godFlow === 'boolean' ? parsed.godFlow : DEFAULT_TRAVERSAL_ASSISTS.godFlow,
      wideGrindCapture:
        typeof parsed.wideGrindCapture === 'boolean'
          ? parsed.wideGrindCapture
          : DEFAULT_TRAVERSAL_ASSISTS.wideGrindCapture,
      linePreviewTint:
        typeof parsed.linePreviewTint === 'boolean'
          ? parsed.linePreviewTint
          : DEFAULT_TRAVERSAL_ASSISTS.linePreviewTint,
      extendedComboTimer:
        typeof parsed.extendedComboTimer === 'boolean'
          ? parsed.extendedComboTimer
          : DEFAULT_TRAVERSAL_ASSISTS.extendedComboTimer,
      dynamicSpeedFov:
        typeof parsed.dynamicSpeedFov === 'boolean'
          ? parsed.dynamicSpeedFov
          : DEFAULT_TRAVERSAL_ASSISTS.dynamicSpeedFov,
      vehicleRoofBounce:
        typeof parsed.vehicleRoofBounce === 'boolean'
          ? parsed.vehicleRoofBounce
          : DEFAULT_TRAVERSAL_ASSISTS.vehicleRoofBounce,
    };
  } catch {
    return { ...DEFAULT_TRAVERSAL_ASSISTS };
  }
}

export function saveTraversalAssists(state: TraversalAssistsState): void {
  try {
    window.localStorage.setItem(ASSISTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

export function createEmptySentenceSteps(): Record<MovementSentenceWord, boolean> {
  return {
    approach: false,
    launch: false,
    grind: false,
    transfer: false,
    land: false,
    recover: false,
  };
}

/**
 * Classifies player height above local terrain into L0–L4 vertical layers
 * when not explicitly locked onto a tagged guide/underpass/deck.
 */
export function inferVerticalLayer(heightAboveGround: number, inUnderpass = false): VerticalLayer {
  if (inUnderpass) return 2;
  if (heightAboveGround >= 10.2) return 4;
  if (heightAboveGround >= 4.2) return 3;
  if (heightAboveGround >= 1.15) return 1;
  return 0;
}
