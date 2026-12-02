import { RotateCcw, Sparkles, X } from 'lucide-react';
import { TraversalAssistsState } from '../world/traversalTuning';

interface TraversalAssistsDrawerProps {
  open: boolean;
  assists: TraversalAssistsState;
  onToggle: <K extends keyof TraversalAssistsState>(
    key: K,
    value: TraversalAssistsState[K],
  ) => void;
  onReset: () => void;
  onClose: () => void;
}

interface AssistItemMeta {
  key: Exclude<keyof TraversalAssistsState, 'godFlow'>;
  label: string;
  description: string;
}

const ASSIST_ROWS: AssistItemMeta[] = [
  {
    key: 'wideGrindCapture',
    label: 'Wide Grind Capture',
    description: 'Expands rail, overhead wire, billboard bar & pole-perch snap radius by 1.45×.',
  },
  {
    key: 'linePreviewTint',
    label: 'Next-Guide Line Preview Tint',
    description: 'Softly illuminates the next reachable rail, wire, or billboard transfer ahead.',
  },
  {
    key: 'extendedComboTimer',
    label: 'Extended Combo Grace Timer',
    description: 'Boosts combo chain grace window by 1.5× for relaxed street-to-rooftop lines.',
  },
  {
    key: 'dynamicSpeedFov',
    label: 'Dynamic Speed FOV (+8.5°)',
    description: 'Widens camera field of view smoothly at top downhill, wire, and rail speeds.',
  },
  {
    key: 'vehicleRoofBounce',
    label: 'Bounceable Street Vehicle Roofs',
    description: 'Jump onto cruising city patrol shuttles to spring-bounce and extend air lines.',
  },
];

export function TraversalAssistsDrawer({
  open,
  assists,
  onToggle,
  onReset,
  onClose,
}: TraversalAssistsDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Traversal Assists and God Flow"
      className="fixed bottom-[126px] left-1/2 -translate-x-1/2 z-30 w-[min(460px,92vw)] rounded-xl bg-[#0e1117]/95 border border-white/12 p-4 text-[#f4f1ea] shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold tracking-wide text-[#f4f1ea] truncate">
            Traversal Assists &amp; God Flow
          </h3>
          <p className="font-mono-tabular text-[10px] tracking-wider uppercase text-[#8f98ab] mt-0.5">
            TRAVERSAL CITY L0–L4 · PERSISTENT TUNING
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#181f2c] hover:bg-[#232c3d] border border-white/10 text-[11px] font-medium text-[#cdd2dc] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 text-[#e8c170]" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Traversal Assists"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#a6acb8] hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Master God Flow Row */}
      <div
        className="rounded-lg border p-3 mb-3 transition-colors"
        style={{
          backgroundColor: assists.godFlow ? 'rgba(20, 48, 62, 0.72)' : 'rgba(20, 26, 38, 0.75)',
          borderColor: assists.godFlow ? 'rgba(126, 238, 255, 0.55)' : 'rgba(255, 255, 255, 0.1)',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: assists.godFlow ? '#7eeeff' : '#e8c170' }}
              />
              <span className="font-display text-xs font-semibold tracking-wider uppercase text-[#f4f1ea]">
                GOD FLOW MODE
              </span>
              <span
                className="font-mono-tabular text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: assists.godFlow ? '#7eeeff' : '#8a94a8' }}
              >
                · {assists.godFlow ? 'ACTIVE' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-[#b9c2d4] mt-1 leading-snug">
              Auto-clean upright landings, zero bail wipes, infinite combo grace, wide magnetic rail grab &amp; automatic street traffic roof vaults.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={assists.godFlow}
            aria-label="Toggle God Flow Mode"
            onClick={() => onToggle('godFlow', !assists.godFlow)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors shrink-0 cursor-pointer ${
              assists.godFlow
                ? 'bg-[#216982] border-[#7eeeff]/80'
                : 'bg-[#1a2232] border-white/15'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-[#f4f1ea] transition-transform ${
                assists.godFlow ? 'translate-x-5' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Independent Traversal Assists */}
      <div className="divide-y divide-white/8">
        {ASSIST_ROWS.map((item) => {
          const checked = assists[item.key];
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 py-2 min-h-[40px]"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#eef1f6] truncate">{item.label}</p>
                <p className="text-[11px] text-[#9aa3b5] leading-snug">{item.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={`Toggle ${item.label}`}
                onClick={() => onToggle(item.key, !checked)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors shrink-0 cursor-pointer ${
                  checked
                    ? 'bg-[#2a3954] border-[#e8c170]/70'
                    : 'bg-[#161c28] border-white/15'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                    checked ? 'translate-x-4 bg-[#e8c170]' : 'translate-x-0.5 bg-[#8e97aa]'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
