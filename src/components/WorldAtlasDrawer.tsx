import { Compass, X } from 'lucide-react';
import { useState } from 'react';
import {
  BANQ_REGIONS,
  CANON_NOTES,
  ORIGIN_MYTHS,
  REGION_ORDER,
  RegionId,
} from '../canon/wiki';

interface WorldAtlasDrawerProps {
  open: boolean;
  activeRegion: RegionId;
  playerX: number;
  playerZ: number;
  onClose: () => void;
  onTeleport: (region: RegionId) => void;
}

type AtlasTab = 'regions' | 'genesis' | 'myths';

export function WorldAtlasDrawer({
  open,
  activeRegion,
  playerX,
  playerZ,
  onClose,
  onTeleport,
}: WorldAtlasDrawerProps) {
  const [tab, setTab] = useState<AtlasTab>('regions');

  if (!open) return null;

  // Map world coordinates covering mainland + distant Genesis Seam Island (-1050, 1050)
  const toSvgX = (val: number) => 145 + (val / 1280) * 112;
  const toSvgZ = (val: number) => 115 + (val / 1280) * 112;
  const px = Math.max(14, Math.min(246, toSvgX(playerX)));
  const pz = Math.max(14, Math.min(246, toSvgZ(playerZ)));

  return (
    <aside
      aria-label="BANQ World Atlas and Canon"
      className="fixed inset-y-0 right-0 z-30 w-full max-w-[420px] bg-[#0e1117]/96 border-l border-white/10 text-[#f4f1ea] flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea]">
            BANQ World Atlas
          </h2>
          <p className="text-xs text-[#a5a9b5] mt-0.5">
            Battle Colosseum · Four Pillars · Genesis Seam Island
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

      {/* Interactive Overhead Map */}
      <div className="px-6 py-4 border-b border-white/10">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-medium text-[#c8ccd6]">
            Select a region to travel
          </span>
          <span className="text-xs font-mono-tabular text-[#8f95a6]">
            {playerX}E · {playerZ}S
          </span>
        </div>

        <div className="rounded-lg bg-[#141923] border border-white/10 p-3">
          <svg
            viewBox="0 0 260 260"
            className="w-full h-[210px] block"
            role="img"
            aria-label="Interactive map of the four BANQ regions surrounding the Genesis Seam"
          >
            {/* Mainland perimeter mountain ring centered on Battle Colosseum */}
            <circle
              cx={toSvgX(0)}
              cy={toSvgZ(0)}
              r="72"
              fill="#111620"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
            {/* Causeway crosshairs radiating from Battle Colosseum */}
            <line
              x1={toSvgX(-380)}
              y1={toSvgZ(-380)}
              x2={toSvgX(380)}
              y2={toSvgZ(380)}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />
            <line
              x1={toSvgX(380)}
              y1={toSvgZ(-380)}
              x2={toSvgX(-380)}
              y2={toSvgZ(380)}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />

            {/* Region clickable nodes */}
            {REGION_ORDER.map((id) => {
              const r = BANQ_REGIONS[id];
              const cx = toSvgX(r.center[0]);
              const cy = toSvgZ(r.center[1]);
              const isSelected = activeRegion === id;
              const radius = id === 'colosseum' ? 14 : id === 'seam' ? 15 : 19;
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
                    y={cy + radius + 10}
                    textAnchor="middle"
                    fill="#f4f1ea"
                    fontSize="8.5"
                    fontWeight={isSelected ? '600' : '500'}
                    style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                  >
                    {r.name.replace('Genesis Seam Island', 'Seam Island').replace('Battle ', '')}
                  </text>
                </g>
              );
            })}

            {/* Current explorer marker */}
            <g transform={`translate(${px}, ${pz})`}>
              <circle r="5" fill="#ffffff" stroke="#0e1117" strokeWidth="1.5" />
            </g>
          </svg>
        </div>
      </div>

      {/* Canon Section Tabs */}
      <div className="px-6 pt-3 pb-2 border-b border-white/10">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161b26]">
          {(
            [
              { id: 'regions', label: 'Regions' },
              { id: 'genesis', label: 'Genesis Layer' },
              { id: 'myths', label: 'Origin Myths' },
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
                Dante & Zephyra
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
                Dual Nature of the Four Pillars
              </h3>
              <p className="text-xs leading-relaxed text-[#cfd3dd] mt-2">
                {CANON_NOTES.pillarsRule}
              </p>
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
