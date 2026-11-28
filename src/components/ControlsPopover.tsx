import { X } from 'lucide-react';

interface ControlsPopoverProps {
  open: boolean;
  onClose: () => void;
}

const KEY_ROWS: Array<{ keys: string; action: string }> = [
  { keys: 'W A S D / Arrows', action: 'Move, ride, or fly' },
  { keys: 'F', action: 'Mount / Dismount Hover Bike' },
  { keys: 'G', action: 'Enter / Exit Hidden Entrance' },
  { keys: 'B', action: 'Dance Mode (Inside Cavern)' },
  { keys: 'Space / E', action: 'Jump · Glide · Fly Bike Up' },
  { keys: 'C / Q / Ctrl', action: 'Fly Hover Bike Down' },
  { keys: 'Shift', action: 'Sprint / Hover Bike Boost' },
  { keys: 'Mouse Drag', action: 'Orbit or look around' },
  { keys: 'Scroll Wheel', action: 'Zoom camera distance' },
  { keys: 'V', action: 'Toggle Third-Person / Free Cam' },
  { keys: '1 – 6', action: 'Travel between BANQ regions' },
  { keys: 'H', action: 'Hide / Show bottom controls' },
];

export function ControlsPopover({ open, onClose }: ControlsPopoverProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Exploration Controls"
      className="fixed top-16 right-6 sm:right-[206px] z-30 w-[300px] rounded-xl bg-[#0e1117]/95 border border-white/12 p-4 text-[#f4f1ea] shadow-2xl"
    >
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
        <h3 className="font-display text-sm font-semibold tracking-wide">
          Controls
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Controls"
          className="h-7 w-7 flex items-center justify-center rounded-md text-[#a6acb8] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <dl className="space-y-2 text-xs">
        {KEY_ROWS.map((row) => (
          <div key={row.keys} className="flex items-center justify-between gap-3">
            <dt className="font-mono-tabular text-[#e8c170] shrink-0">
              {row.keys}
            </dt>
            <dd className="text-[#cdd2dc] text-right">{row.action}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
