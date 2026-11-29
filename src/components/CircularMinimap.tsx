import { ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BANQ_REGIONS,
  REGION_ORDER,
  RegionId,
  STORY_LOCATIONS,
} from '../canon/wiki';
import { MYCELIUM_ENTRANCE_POS } from '../world/regions/myceliumRave';
import { WORLD_PLAYABLE_RADIUS } from '../world/terrain';
import { BanqWorldEngine, MinimapPose } from '../world/worldEngine';

interface CircularMinimapProps {
  engine: BanqWorldEngine | null;
  onTeleport: (region: RegionId) => void;
  onTeleportLocation?: (locationId: string) => void;
  onTeleportRivalCrew?: (crewId: string) => void;
}

type RadarMode = 'world' | 'local';

interface LandmarkMeta {
  id: RegionId;
  shortLabel: string;
  landmarkName: string;
  x: number;
  z: number;
  color: string;
  cityRadius: number;
}

const LANDMARKS: LandmarkMeta[] = REGION_ORDER.map((id) => {
  const r = BANQ_REGIONS[id];
  const shortMap: Record<RegionId, string> = {
    colosseum: 'Arena',
    citadel: 'Citadel',
    hive: 'Hive',
    collective: 'Collective',
    air: 'Air',
    seam: 'Seam Isle',
  };
  return {
    id,
    shortLabel: shortMap[id],
    landmarkName: r.landmarkName,
    x: r.center[0],
    z: r.center[1],
    color: r.accentHex,
    cityRadius: id === 'colosseum' ? 260 : id === 'seam' ? 210 : 440,
  };
});

const DIAL_SIZE = 164;
const HALF = DIAL_SIZE / 2;
const INNER_RADIUS = HALF - 12;

function cardinalDirection(dx: number, dz: number): string {
  // North = -Z, East = +X
  const angle = Math.atan2(dx, -dz);
  const octant = Math.round((angle / (Math.PI / 4))) & 7;
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][octant];
}

function drawLandmarkGlyph(
  ctx: CanvasRenderingContext2D,
  id: RegionId,
  x: number,
  y: number,
  color: string,
  active: boolean,
  hovered: boolean,
): void {
  const s = hovered ? 6.2 : active ? 5.2 : 4.2;
  ctx.save();
  ctx.translate(x, y);

  // Subtle glow halo for active or hovered landmark
  if (active || hovered) {
    ctx.beginPath();
    ctx.arc(0, 0, s + 4.5, 0, Math.PI * 2);
    ctx.fillStyle = `${color}38`;
    ctx.fill();
  }

  ctx.fillStyle = color;
  ctx.strokeStyle = '#0e1117';
  ctx.lineWidth = 1.4;
  ctx.beginPath();

  if (id === 'colosseum') {
    // Octagonal Colosseum arena ring
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(a) * s * 1.05;
      const py = Math.sin(a) * s * 1.05;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (id === 'seam') {
    // 4-point genesis diamond star on distant island
    ctx.moveTo(0, -s * 1.25);
    ctx.lineTo(s * 0.85, 0);
    ctx.lineTo(0, s * 1.25);
    ctx.lineTo(-s * 0.85, 0);
    ctx.closePath();
  } else if (id === 'citadel') {
    // Terraced square monolith (Blockchain)
    ctx.rect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.7);
  } else if (id === 'hive') {
    // Hexagon core (AI)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = Math.cos(a) * s;
      const py = Math.sin(a) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (id === 'collective') {
    // Concentric water nexus circle (Nanotech)
    ctx.arc(0, 0, s * 0.9, 0, Math.PI * 2);
  } else {
    // Quantum spire triangle (Air Dominion)
    ctx.moveTo(0, -s * 1.15);
    ctx.lineTo(s * 0.95, s * 0.85);
    ctx.lineTo(-s * 0.95, s * 0.85);
    ctx.closePath();
  }

  ctx.fill();
  ctx.stroke();

  if (id === 'collective') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#0e1117';
    ctx.fill();
  }

  ctx.restore();
}

type HoverTarget =
  | { kind: 'region'; id: RegionId }
  | { kind: 'story'; id: string; name: string }
  | {
      kind: 'rival';
      id: string;
      name: string;
      tierLabel: string;
      crewKind: 'biker_gang' | 'urban_squad';
      defeated: boolean;
    };

export function CircularMinimap({
  engine,
  onTeleport,
  onTeleportLocation,
  onTeleportRivalCrew,
}: CircularMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseRef = useRef<MinimapPose>({
    x: 0,
    z: 36,
    yaw: 0,
    bikeX: 4.5,
    bikeZ: 36,
    ridingBike: false,
    region: 'colosseum',
    inMyceliumRave: false,
    rivalCrews: [],
  });
  const modeRef = useRef<RadarMode>('world');
  const hoveredRef = useRef<HoverTarget | null>(null);
  const renderFnRef = useRef<((pose: MinimapPose) => void) | null>(null);
  const landmarkHitTargetsRef = useRef<
    Array<{ target: HoverTarget; sx: number; sy: number; radius: number }>
  >([]);
  const lastReadoutRef = useRef('');

  const [mode, setMode] = useState<RadarMode>('world');
  const [hoveredTarget, setHoveredTarget] = useState<HoverTarget | null>(null);
  const [nearestReadout, setNearestReadout] = useState('Grand Arena Floor · Here');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    hoveredRef.current = hoveredTarget;
  }, [hoveredTarget]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = DIAL_SIZE * dpr;
    canvas.height = DIAL_SIZE * dpr;

    const renderMinimap = (pose: MinimapPose) => {
      poseRef.current = pose;
      const radarMode = modeRef.current;
      const hovered = hoveredRef.current;

      // World radius shown inside the circular dial (fits 4x mainland + distant Genesis Seam Island)
      const mapRadiusWorld = radarMode === 'world' ? WORLD_PLAYABLE_RADIUS * 0.92 : 680;
      const originX = radarMode === 'world' ? -280 : pose.x;
      const originZ = radarMode === 'world' ? 280 : pose.z;
      const scale = INNER_RADIUS / mapRadiusWorld;

      const worldToScreen = (wx: number, wz: number) => ({
        sx: HALF + (wx - originX) * scale,
        sy: HALF + (wz - originZ) * scale,
      });

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, DIAL_SIZE, DIAL_SIZE);

      // Circular clip mask
      ctx.beginPath();
      ctx.arc(HALF, HALF, HALF - 1.5, 0, Math.PI * 2);
      ctx.clip();

      // Deep cartographic backdrop
      const bgGrad = ctx.createRadialGradient(HALF, HALF, 6, HALF, HALF, HALF);
      bgGrad.addColorStop(0, '#141b27');
      bgGrad.addColorStop(1, '#0b0f16');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, DIAL_SIZE, DIAL_SIZE);

      // Subtle concentric distance rings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(HALF, HALF, (INNER_RADIUS * i) / 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Subtle compass axis crosshairs
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.moveTo(HALF, 12);
      ctx.lineTo(HALF, DIAL_SIZE - 12);
      ctx.moveTo(12, HALF);
      ctx.lineTo(DIAL_SIZE - 12, HALF);
      ctx.stroke();

      // Mainland outer mountain ring (r = 2150 around Neutral Center)
      const worldCenter = worldToScreen(0, 0);
      ctx.beginPath();
      ctx.arc(worldCenter.sx, worldCenter.sy, 2150 * scale, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232, 193, 112, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Regional biome footprints & concentric city avenue rings
      for (const lm of LANDMARKS) {
        const pt = worldToScreen(lm.x, lm.z);
        const rPx = lm.cityRadius * scale;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, rPx, 0, Math.PI * 2);
        ctx.fillStyle = lm.id === 'collective' ? `${lm.color}24` : `${lm.color}16`;
        ctx.fill();
        ctx.strokeStyle = `${lm.color}40`;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Inner boulevard ring for major cities
        if (lm.id !== 'seam' && lm.id !== 'colosseum') {
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, rPx * 0.52, 0, Math.PI * 2);
          ctx.strokeStyle = `${lm.color}2e`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }

      // Four diagonal regional highways radiating from the Central Battle Colosseum
      ctx.strokeStyle = 'rgba(244, 241, 234, 0.18)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([2.5, 3]);
      for (const lm of LANDMARKS) {
        if (lm.id === 'seam' || lm.id === 'colosseum') continue;
        const p1 = worldToScreen(0, 0);
        const p2 = worldToScreen(lm.x, lm.z);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Draw major regional landmarks (or clamp to circular rim if beyond local radar range)
      const hits: Array<{ target: HoverTarget; sx: number; sy: number; radius: number }> = [];
      let nearestLm = LANDMARKS[0];
      let nearestDist = Infinity;

      for (const lm of LANDMARKS) {
        const dxWorld = lm.x - pose.x;
        const dzWorld = lm.z - pose.z;
        const distWorld = Math.hypot(dxWorld, dzWorld);
        if (distWorld < nearestDist) {
          nearestDist = distWorld;
          nearestLm = lm;
        }

        const raw = worldToScreen(lm.x, lm.z);
        const rx = raw.sx - HALF;
        const ry = raw.sy - HALF;
        const rDist = Math.hypot(rx, ry);
        const isActive = pose.region === lm.id;
        const isHovered = hovered?.kind === 'region' && hovered.id === lm.id;

        if (rDist <= INNER_RADIUS - 3) {
          drawLandmarkGlyph(ctx, lm.id, raw.sx, raw.sy, lm.color, isActive, isHovered);
          hits.push({ target: { kind: 'region', id: lm.id }, sx: raw.sx, sy: raw.sy, radius: 13 });

          // Clean micro-label beside landmark
          ctx.font = `${isActive || isHovered ? 600 : 500} 8.5px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = isActive || isHovered ? '#f4f1ea' : 'rgba(220, 224, 234, 0.8)';
          const labelY = raw.sy + (lm.id === 'seam' ? 8 : 7.5);
          ctx.fillText(lm.shortLabel, raw.sx, labelY);
        } else {
          // Off-radar directional edge indicator on the circular rim
          const edgeR = INNER_RADIUS - 2;
          const nx = rx / rDist;
          const ny = ry / rDist;
          const ex = HALF + nx * edgeR;
          const ey = HALF + ny * edgeR;
          const ang = Math.atan2(ny, nx);

          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(4.5, 0);
          ctx.lineTo(-3, -3.4);
          ctx.lineTo(-3, 3.4);
          ctx.closePath();
          ctx.fillStyle = lm.color;
          ctx.fill();
          ctx.strokeStyle = '#0e1117';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();

          hits.push({ target: { kind: 'region', id: lm.id }, sx: ex, sy: ey, radius: 12 });
        }
      }

      // Clickable Story / Plot-Relevant Location Markers (diamonds for walk-in canon interiors, pins for key exterior sites)
      for (const loc of STORY_LOCATIONS) {
        const pt = worldToScreen(loc.x, loc.z);
        if (Math.hypot(pt.sx - HALF, pt.sy - HALF) > INNER_RADIUS - 4) continue;
        const isStoryHover = hovered?.kind === 'story' && hovered.id === loc.id;
        const rColor = BANQ_REGIONS[loc.regionId].accentHex;
        const sz = isStoryHover
          ? 4.6
          : radarMode === 'local'
            ? loc.walkInInterior
              ? 3.4
              : 2.6
            : loc.walkInInterior
              ? 2.2
              : 1.5;

        ctx.save();
        ctx.translate(pt.sx, pt.sy);
        if (loc.walkInInterior) {
          // Rotated gold-rimmed canon interior diamond marker
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = isStoryHover ? '#fff4cc' : '#e8c170';
          ctx.strokeStyle = '#0e1117';
          ctx.lineWidth = 1.1;
          ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
          ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, sz, 0, Math.PI * 2);
          ctx.fillStyle = isStoryHover ? '#ffffff' : rColor;
          ctx.fill();
          ctx.strokeStyle = '#0e1117';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        ctx.restore();

        // Register clickable hit target in local mode (or for walk-in interiors at all zooms)
        if (radarMode === 'local' || loc.walkInInterior) {
          hits.push({
            target: { kind: 'story', id: loc.id, name: loc.name },
            sx: pt.sx,
            sy: pt.sy,
            radius: radarMode === 'local' ? 10 : 7,
          });
        }
      }

      // 8 Scattered 3v3 Rival Biker Gang & Urban Squad Markers (clickable to fast-travel!)
      const tierNames = ['', 'TIER I', 'TIER II', 'TIER III', 'TIER IV'] as const;
      for (const crew of pose.rivalCrews ?? []) {
        const pt = worldToScreen(crew.x, crew.z);
        if (Math.hypot(pt.sx - HALF, pt.sy - HALF) > INNER_RADIUS - 4) continue;
        const isRivalHover = hovered?.kind === 'rival' && hovered.id === crew.id;
        const sz = isRivalHover ? 5.2 : crew.active ? 4.8 : radarMode === 'local' ? 4.0 : 3.2;

        ctx.save();
        ctx.translate(pt.sx, pt.sy);
        if (!crew.defeated && (isRivalHover || crew.active)) {
          ctx.beginPath();
          ctx.arc(0, 0, sz + 3.2, 0, Math.PI * 2);
          ctx.fillStyle = `${crew.accentHex}44`;
          ctx.fill();
        }
        ctx.fillStyle = crew.defeated ? '#475569' : crew.accentHex;
        ctx.strokeStyle = isRivalHover ? '#ffffff' : '#0e1117';
        ctx.lineWidth = 1.2;

        ctx.beginPath();
        if (crew.kind === 'biker_gang') {
          // Sharp twin-wing speed diamond for Highway Biker Gangs
          ctx.moveTo(0, -sz * 1.25);
          ctx.lineTo(sz * 1.15, 0);
          ctx.lineTo(0, sz * 1.25);
          ctx.lineTo(-sz * 1.15, 0);
          ctx.closePath();
        } else {
          // Triad chevron triangle for 3-Person Urban Rival Squads
          ctx.moveTo(0, -sz * 1.15);
          ctx.lineTo(sz * 1.05, sz * 0.95);
          ctx.lineTo(-sz * 1.05, sz * 0.95);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        hits.push({
          target: {
            kind: 'rival',
            id: crew.id,
            name: crew.name,
            tierLabel: tierNames[crew.tier] ?? `TIER ${crew.tier}`,
            crewKind: crew.kind,
            defeated: crew.defeated,
          },
          sx: pt.sx,
          sy: pt.sy,
          radius: 9,
        });
      }

      landmarkHitTargetsRef.current = hits;

      // Subtle secret Mycelium Rave entrance marker tucked in Earth Nation · The Citadel
      const entPt = worldToScreen(MYCELIUM_ENTRANCE_POS.x, MYCELIUM_ENTRANCE_POS.z);
      if (Math.hypot(entPt.sx - HALF, entPt.sy - HALF) <= INNER_RADIUS - 4) {
        ctx.beginPath();
        ctx.arc(entPt.sx, entPt.sy, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(168, 85, 247, 0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(entPt.sx, entPt.sy, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = '#c084fc';
        ctx.fill();
        ctx.strokeStyle = '#0e1117';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // Parked Hover Bike indicator when exploring on foot on the surface
      if (!pose.ridingBike && !pose.inMyceliumRave) {
        const bk = worldToScreen(pose.bikeX, pose.bikeZ);
        if (Math.hypot(bk.sx - HALF, bk.sy - HALF) <= INNER_RADIUS - 4) {
          ctx.beginPath();
          ctx.arc(bk.sx, bk.sy, 2.7, 0, Math.PI * 2);
          ctx.fillStyle = '#7eeeff';
          ctx.fill();
          ctx.strokeStyle = '#0e1117';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Real-time player position + facing view cone
      const playerPt = worldToScreen(pose.x, pose.z);
      const px = Math.max(12, Math.min(DIAL_SIZE - 12, playerPt.sx));
      const py = Math.max(12, Math.min(DIAL_SIZE - 12, playerPt.sy));
      // Three.js forward is (-sin(yaw), -cos(yaw)); North is -Z (up on canvas)
      const headingAngle = Math.atan2(-Math.cos(pose.yaw), -Math.sin(pose.yaw));

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(headingAngle);

      // Soft field-of-view wedge
      const fovGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      fovGrad.addColorStop(0, pose.ridingBike ? 'rgba(126, 238, 255, 0.36)' : 'rgba(255, 255, 255, 0.32)');
      fovGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 26, -0.48, 0.48);
      ctx.closePath();
      ctx.fillStyle = fovGrad;
      ctx.fill();

      // Directional player chevron
      ctx.beginPath();
      ctx.moveTo(6.8, 0);
      ctx.lineTo(-4.8, -4.4);
      ctx.lineTo(-2.4, 0);
      ctx.lineTo(-4.8, 4.4);
      ctx.closePath();
      ctx.fillStyle = pose.ridingBike ? '#7eeeff' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#0e1117';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Rim cardinal letters (N highlighted in gold)
      ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8c170';
      ctx.fillText('N', HALF, 8.5);
      ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(182, 186, 198, 0.72)';
      ctx.fillText('S', HALF, DIAL_SIZE - 8.5);
      ctx.fillText('W', 8.5, HALF);
      ctx.fillText('E', DIAL_SIZE - 8.5, HALF);

      // Subtle inner brass bezel hairline
      ctx.beginPath();
      ctx.arc(HALF, HALF, HALF - 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(232, 193, 112, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.restore();

      // Update nearest landmark / story location distance readout only when text changes
      let nextReadout: string;
      if (pose.inMyceliumRave) {
        nextReadout = 'Mycelium Rave · Sub-Cavern';
      } else {
        let bestStory = STORY_LOCATIONS[0];
        let bestStoryDist = Infinity;
        for (const loc of STORY_LOCATIONS) {
          const d = Math.hypot(loc.x - pose.x, loc.z - pose.z);
          if (d < bestStoryDist) {
            bestStoryDist = d;
            bestStory = loc;
          }
        }
        if (bestStoryDist < 260) {
          const roundedDist = Math.round(bestStoryDist);
          const dir =
            roundedDist < 22
              ? 'Here'
              : `${roundedDist}m ${cardinalDirection(bestStory.x - pose.x, bestStory.z - pose.z)}`;
          nextReadout = `${bestStory.name} · ${dir}`;
        } else {
          const roundedDist = Math.round(nearestDist);
          const shortLandmark = nearestLm.landmarkName
            .replace('Twin Obelisks of Dante & Zeferra', 'Twin Obelisks')
            .replace(/^The /, '');
          const dir =
            roundedDist < 24
              ? 'Here'
              : `${roundedDist}m ${cardinalDirection(nearestLm.x - pose.x, nearestLm.z - pose.z)}`;
          nextReadout = `${shortLandmark} · ${dir}`;
        }
      }
      if (nextReadout !== lastReadoutRef.current) {
        lastReadoutRef.current = nextReadout;
        setNearestReadout(nextReadout);
      }
    };

    renderFnRef.current = renderMinimap;

    if (!engine) {
      renderMinimap(poseRef.current);
      return;
    }

    const unsubscribe = engine.subscribePose(renderMinimap);
    return () => {
      renderFnRef.current = null;
      unsubscribe();
    };
  }, [engine]);

  // Re-render immediately when zoom mode or hovered landmark changes
  useEffect(() => {
    renderFnRef.current?.(poseRef.current);
  }, [mode, hoveredTarget]);

  const findHoveredTarget = (clientX: number, clientY: number): HoverTarget | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const mx = ((clientX - rect.left) / rect.width) * DIAL_SIZE;
    const my = ((clientY - rect.top) / rect.height) * DIAL_SIZE;

    let closest: HoverTarget | null = null;
    let bestD = Infinity;
    for (const hit of landmarkHitTargetsRef.current) {
      const d = Math.hypot(mx - hit.sx, my - hit.sy);
      if (d <= hit.radius && d < bestD) {
        bestD = d;
        closest = hit.target;
      }
    }
    return closest;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = findHoveredTarget(e.clientX, e.clientY);
    const prev = hoveredRef.current;
    const same = prev?.kind === hit?.kind && prev?.id === hit?.id;
    if (!same) {
      setHoveredTarget(hit);
    }
  };

  const handlePointerLeave = () => {
    if (hoveredRef.current !== null) {
      setHoveredTarget(null);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = findHoveredTarget(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'region') {
      onTeleport(hit.id);
    } else if (hit.kind === 'rival') {
      onTeleportRivalCrew?.(hit.id);
    } else {
      onTeleportLocation?.(hit.id);
    }
  };

  const hoverLabel = hoveredTarget
    ? hoveredTarget.kind === 'region'
      ? `Travel · ${BANQ_REGIONS[hoveredTarget.id].name.replace('Neutral Center · ', '')}`
      : hoveredTarget.kind === 'rival'
        ? hoveredTarget.defeated
          ? `Cleared · ${hoveredTarget.name}`
          : `3v3 ${hoveredTarget.tierLabel} · ${hoveredTarget.name}`
        : `Plot · ${hoveredTarget.name}`
    : nearestReadout;

  return (
    <section
      aria-label="Real-time Circular Minimap"
      className="fixed top-5 right-6 z-20 flex flex-col items-center select-none"
    >
      <div className="relative w-[164px] h-[164px] rounded-full bg-[#0e1117]/90 shadow-2xl border border-white/14">
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleClick}
          className={`w-full h-full rounded-full block ${hoveredTarget ? 'cursor-pointer' : 'cursor-default'}`}
          aria-label="Circular radar map showing player position relative to BANQ regions and canon story locations. Click any marker to travel."
        />

        {/* Radar Zoom / Framing Toggle Button on bottom-right rim */}
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'world' ? 'local' : 'world'))}
          title={mode === 'world' ? 'Zoom in to Local District & Story Radar' : 'Zoom out to Full World Overview'}
          aria-label={mode === 'world' ? 'Zoom in to local radar' : 'Zoom out to full world'}
          className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[#141a25] hover:bg-[#222c3f] border border-white/18 text-[#e8c170] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
        >
          {mode === 'world' ? (
            <ZoomIn className="w-3.5 h-3.5" />
          ) : (
            <ZoomOut className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Quiet unboxed nearest landmark or hovered travel destination readout */}
      <div className="mt-2 rounded-md bg-[#0e1117]/82 border border-white/10 px-2.5 py-1 text-center max-w-[190px]">
        <p className="font-mono-tabular text-[11px] text-[#e6e9f0] whitespace-nowrap truncate">
          {hoverLabel}
        </p>
      </div>
    </section>
  );
}
