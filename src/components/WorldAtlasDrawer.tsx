import { Check, Compass, Copy, DoorOpen, Layers, MapPin, RefreshCw, X } from 'lucide-react';
import { useState } from 'react';
import { CHARACTER_MODEL_PROMPTS } from '../canon/characterModelPrompts';
import {
  BANQ_REGIONS,
  CANON_NOTES,
  ORIGIN_MYTHS,
  REGION_ORDER,
  RegionId,
  STORY_LOCATIONS,
  STORY_STATES,
  StoryStateId,
} from '../canon/wiki';

interface WorldAtlasDrawerProps {
  open: boolean;
  activeRegion: RegionId;
  storyState: StoryStateId;
  playerX: number;
  playerZ: number;
  onClose: () => void;
  onTeleport: (region: RegionId) => void;
  onSetStoryState: (state: StoryStateId) => void;
  onTeleportLocation: (locationId: string) => void;
  onReloadGlbs: () => Promise<number>;
}

type AtlasTab = 'locations' | 'regions' | 'genesis' | 'myths' | 'models';

export function WorldAtlasDrawer({
  open,
  activeRegion,
  storyState,
  playerX,
  playerZ,
  onClose,
  onTeleport,
  onSetStoryState,
  onTeleportLocation,
  onReloadGlbs,
}: WorldAtlasDrawerProps) {
  const [tab, setTab] = useState<AtlasTab>('locations');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [glbStatus, setGlbStatus] = useState<string>('');
  const [scanningGlbs, setScanningGlbs] = useState(false);

  const handleCopyPrompt = (id: string, prompt: string) => {
    navigator.clipboard?.writeText(prompt).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const handleScanGlbs = async () => {
    setScanningGlbs(true);
    try {
      const count = await onReloadGlbs();
      setGlbStatus(
        count > 0
          ? `Loaded ${count} custom .glb character model${count > 1 ? 's' : ''}.`
          : 'No .glb files found in /public/models/ yet — using sculpted 60 FPS rigs.',
      );
    } finally {
      setScanningGlbs(false);
    }
  };

  if (!open) return null;

  // Map 4x Frontier world coordinates: Four Nations at (±1150, ±1150),
  // Mainland perimeter ring at r=2150, Genesis Seam Island at (-2450, +2450)
  const toSvgX = (val: number) => 142 + (val / 2850) * 116;
  const toSvgZ = (val: number) => 118 + (val / 2850) * 116;
  const px = Math.max(12, Math.min(248, toSvgX(playerX)));
  const pz = Math.max(12, Math.min(248, toSvgZ(playerZ)));
  const activeStateInfo =
    STORY_STATES.find((s) => s.id === storyState) ?? STORY_STATES[0];

  return (
    <aside
      aria-label="BANQ World Atlas and Canon"
      className="fixed inset-y-0 right-0 z-30 w-full max-w-[440px] bg-[#0e1117]/96 border-l border-white/10 text-[#f4f1ea] flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea]">
            BANQ World Atlas
          </h2>
          <p className="text-xs text-[#a5a9b5] mt-0.5">
            4x Frontier · Seasons 1–4 Canon · 26 Fast-Travel Landmarks
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Atlas"
          className="h-9 w-9 flex items-center justify-center rounded-md text-[#b6bac6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Story State Timeline Switcher */}
      <div className="px-6 py-3 border-b border-white/10 bg-[#121722]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e8c170]">
            <Layers className="w-3.5 h-3.5" />
            Live Story State
          </span>
          <span className="text-[11px] text-[#9ea4b4] whitespace-nowrap">
            {activeStateInfo.seasonTag}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {STORY_STATES.map((st) => {
            const active = storyState === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSetStoryState(st.id)}
                className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                  active
                    ? 'bg-[#232c3f] text-white'
                    : 'bg-[#171d2a] border-white/8 text-[#9ea4b4] hover:text-white hover:bg-[#1f2738]'
                }`}
                style={active ? { borderColor: `${st.accentHex}90` } : undefined}
              >
                {st.shortLabel}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-[#c6cbd6] mt-2">
          {activeStateInfo.summary}
        </p>
      </div>

      {/* Interactive Overhead Map */}
      <div className="px-6 py-3.5 border-b border-white/10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-[#c8ccd6]">
            Select any nation to travel
          </span>
          <span className="text-xs font-mono-tabular text-[#8f95a6]">
            {playerX}E · {playerZ}S
          </span>
        </div>

        <div className="rounded-lg bg-[#141923] border border-white/10 p-2.5">
          <svg
            viewBox="0 0 260 260"
            className="w-full h-[185px] block"
            role="img"
            aria-label="Interactive 4x Frontier map of the four BANQ nations, Neutral Center, and Genesis Seam Island"
          >
            {/* Mainland perimeter mountain ring (r = 2150 around Neutral Center) */}
            <circle
              cx={toSvgX(0)}
              cy={toSvgZ(0)}
              r={(2150 / 2850) * 116}
              fill="#111620"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1"
            />
            {/* Express diagonal highways radiating from Grand Arena */}
            <line
              x1={toSvgX(-1150)}
              y1={toSvgZ(-1150)}
              x2={toSvgX(1150)}
              y2={toSvgZ(1150)}
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />
            <line
              x1={toSvgX(1150)}
              y1={toSvgZ(-1150)}
              x2={toSvgX(-1150)}
              y2={toSvgZ(1150)}
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />

            {/* Story Location micro-pins */}
            {STORY_LOCATIONS.map((loc) => {
              const lx = toSvgX(loc.x);
              const ly = toSvgZ(loc.z);
              const regColor = BANQ_REGIONS[loc.regionId].accentHex;
              return (
                <circle
                  key={loc.id}
                  cx={lx}
                  cy={ly}
                  r={loc.walkInInterior ? 2 : 1.5}
                  fill={regColor}
                  fillOpacity={0.65}
                />
              );
            })}

            {/* Region clickable nodes */}
            {REGION_ORDER.map((id) => {
              const r = BANQ_REGIONS[id];
              const cx = toSvgX(r.center[0]);
              const cy = toSvgZ(r.center[1]);
              const isSelected = activeRegion === id;
              const radius = id === 'colosseum' ? 14 : id === 'seam' ? 13 : 19;
              const shortLabel =
                id === 'colosseum'
                  ? 'Grand Arena'
                  : id === 'citadel'
                    ? 'Earth · Citadel'
                    : id === 'hive'
                      ? 'Fire · Hive'
                      : id === 'collective'
                        ? 'Water · Collective'
                        : id === 'air'
                          ? 'Air · Dominion'
                          : 'Seam Island';
              return (
                <g
                  key={id}
                  onClick={() => {
                    onTeleport(id);
                    onClose();
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={r.accentHex}
                    fillOpacity={isSelected ? 0.28 : 0.13}
                    stroke={r.accentHex}
                    strokeWidth={isSelected ? 2 : 1.2}
                  />
                  <circle cx={cx} cy={cy} r={3} fill={r.accentHex} />
                  <text
                    x={cx}
                    y={cy + radius + 9.5}
                    textAnchor="middle"
                    fill="#f4f1ea"
                    fontSize="8"
                    fontWeight={isSelected ? '600' : '500'}
                    style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                  >
                    {shortLabel}
                  </text>
                </g>
              );
            })}

            {/* Current explorer marker */}
            <g transform={`translate(${px}, ${pz})`}>
              <circle r="4.5" fill="#ffffff" stroke="#0e1117" strokeWidth="1.5" />
            </g>
          </svg>
        </div>
      </div>

      {/* Canon Section Tabs */}
      <div className="px-6 pt-3 pb-2 border-b border-white/10">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161b26] overflow-x-auto">
          {(
            [
              { id: 'locations', label: `Places (${STORY_LOCATIONS.length})` },
              { id: 'regions', label: 'Nations' },
              { id: 'models', label: '3D Models' },
              { id: 'genesis', label: 'Genesis' },
              { id: 'myths', label: 'Myths' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#262e40] text-white'
                  : 'text-[#9ea4b4] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Canon Content */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
        {tab === 'locations' &&
          REGION_ORDER.map((regId) => {
            const reg = BANQ_REGIONS[regId];
            const locs = STORY_LOCATIONS.filter((l) => l.regionId === regId);
            if (locs.length === 0) return null;
            return (
              <div key={regId} className="space-y-2">
                <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                  <h3
                    className="font-display text-xs font-semibold uppercase tracking-wider"
                    style={{ color: reg.accentHex }}
                  >
                    {reg.name}
                  </h3>
                  <span className="text-[10px] text-[#8d94a6]">{reg.pillar}</span>
                </div>
                <div className="space-y-1.5">
                  {locs.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        onTeleportLocation(loc.id);
                        onClose();
                      }}
                      className="w-full text-left rounded-lg bg-[#141925] hover:bg-[#1c2436] border border-white/8 hover:border-white/18 px-3 py-2 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#f4f1ea] group-hover:text-white flex items-center gap-1.5">
                          {loc.walkInInterior ? (
                            <DoorOpen className="w-3.5 h-3.5 text-[#e8c170] shrink-0" />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 text-[#9aa0b0] shrink-0" />
                          )}
                          {loc.name}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-[#9ea4b4] shrink-0">
                          {loc.seasonTag}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#a7aebf] mt-0.5 leading-snug">
                        {loc.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

        {tab === 'regions' &&
          REGION_ORDER.map((id) => {
            const reg = BANQ_REGIONS[id];
            const isHere = activeRegion === id;
            return (
              <div
                key={id}
                className="pb-4 border-b border-white/8 last:border-b-0"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-sm font-semibold text-[#f4f1ea]">
                    {reg.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onTeleport(id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e8c170] hover:text-[#f7da97] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    {isHere ? 'Recenter' : 'Travel'}
                  </button>
                </div>
                <p className="text-xs text-[#9aa0b0] mt-1">
                  {reg.element} · {reg.pillar} · {reg.landmarkName}
                </p>
                <p className="text-xs leading-relaxed text-[#cfd3dd] mt-2">
                  {reg.summary}
                </p>
              </div>
            );
          })}

        {tab === 'genesis' && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#f4f1ea]">
                Dante &amp; Zeferra
              </h3>
              <p className="text-xs text-[#9aa0b0] mt-1">
                Atomic Genesis Layer · Binding Energy · Hydrogen / Fusion
              </p>
              <p className="text-xs leading-relaxed text-[#cfd3dd] mt-2.5">
                {CANON_NOTES.danteZephyra}
              </p>
            </div>
            <div className="pt-4 border-t border-white/10">
              <h3 className="font-display text-sm font-semibold text-[#f4f1ea]">
                Strict Tech-Separation Treaty
              </h3>
              <p className="text-xs leading-relaxed text-[#cfd3dd] mt-2">
                {CANON_NOTES.pillarsRule}
              </p>
            </div>
          </div>
        )}

        {tab === 'models' && (
          <div className="space-y-4">
            <div className="rounded-lg bg-[#141a27] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#e8c170]">
                  60 FPS Sculpted Rigs + Drop-In .GLB Slot
                </h3>
                <button
                  type="button"
                  onClick={handleScanGlbs}
                  disabled={scanningGlbs}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-[#232e44] hover:bg-[#2d3b56] border border-white/14 text-[11px] font-medium text-[#f4f1ea] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw className={`w-3 h-3 text-[#7eeeff] ${scanningGlbs ? 'animate-spin' : ''}`} />
                  Scan Drop-Ins
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-[#c6cbd6]">
                Characters run on lean sculpted procedural rigs for locked 60 FPS with 3-person squads. To upgrade any fighter further, generate a low/mid-poly model using the prompts below, save it to the listed <code className="text-[#e8c170]">/public/models/*.glb</code> path, and click Scan Drop-Ins.
              </p>
              {glbStatus && (
                <p className="font-mono-tabular text-[10px] text-[#7eeeff] pt-0.5">
                  {glbStatus}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              {CHARACTER_MODEL_PROMPTS.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-lg bg-[#141925] border border-white/10 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4
                          className="font-display text-xs font-semibold tracking-wide"
                          style={{ color: item.accentHex }}
                        >
                          {item.name}
                        </h4>
                        <p className="text-[10px] text-[#98a1b3]">{item.squad}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(item.id, item.prompt)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#1e2638] hover:bg-[#29344c] border border-white/12 text-[11px] font-medium text-[#f4f1ea] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-[#4ade80]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[#e8c170]" />
                            Copy Prompt
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono-tabular text-[10px] text-[#8d96aa]">
                      <span>{item.filePath}</span>
                      <span>{item.targetBudget}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#cfd4df] bg-[#0e131d] rounded-md p-2 border border-white/6">
                      {item.prompt}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'myths' && (
          <div className="space-y-5">
            <p className="text-xs text-[#9aa0b0]">
              Two distinct origin chronicles preserved separately in BANQ canon.
            </p>
            {ORIGIN_MYTHS.map((myth, idx) => (
              <div
                key={myth.id}
                className="pb-4 border-b border-white/10 last:border-b-0"
              >
                <h3 className="font-display text-sm font-semibold text-[#f4f1ea]">
                  0{idx + 1}. {myth.title}
                </h3>
                <p className="text-xs text-[#9aa0b0] mt-1">{myth.tradition}</p>
                <p className="text-xs leading-relaxed text-[#cfd3dd] mt-2">
                  {myth.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
