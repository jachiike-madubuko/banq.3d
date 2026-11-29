import { X } from 'lucide-react';

interface ControlsPopoverProps {
  open: boolean;
  onClose: () => void;
}

const KEY_ROWS: Array<{ keys: string; action: string }> = [
  { keys: 'W A S D / Arrows', action: 'Carve, skate, or fly bike' },
  { keys: 'Space', action: 'Ollie · Rail/Wall Launch · Bike Dir-Flip' },
  { keys: 'E', action: 'Rail Snap · Escalating Air & Bike Tricks' },
  { keys: 'Shift', action: 'Kinetic Push · Bike Hyper-Boost & Auto Crest Flip' },
  { keys: 'C / Q', action: 'Switch Fighter (+Canon Squad) / Element' },
  { keys: 'LMB / J', action: 'Melee Combo · Hover-Bike Ion Bolts (Syncs Squad Combos)' },
  { keys: 'RMB / K', action: 'Canon Element-Tech Skill (2.6× on rails)' },
  { keys: 'B / X', action: 'Guard Break (Dance in Sanctuary) · Dodge/Parry' },
  { keys: 'L / Tab · O', action: 'Toggle Enemy Lock-On ON/OFF · Cycle Target' },
  { keys: 'G', action: 'Tri-Convergence Finisher (100% Sync) / Sanctuary Portal' },
  { keys: 'R', action: 'Hydrogen Fusion Overdrive (100%)' },
  { keys: 'U / N', action: 'Squad Skill Trees & Leveling / Draft Story Journal' },
  { keys: 'Y / T', action: 'Boss Arena Mode / 5-Wave Colosseum Trial' },
  { keys: 'F', action: 'Mount / Dismount Squad Hover Bikes (V-Wing Formation)' },
  { keys: '1 – 6 · V · Esc', action: 'Regions · Free Cam · Pause Menu' },
];

export function ControlsPopover({ open, onClose }: ControlsPopoverProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Action & Exploration Controls"
      className="fixed top-16 right-6 sm:right-[206px] z-30 w-[330px] rounded-xl bg-[#0e1117]/95 border border-white/12 p-4 text-[#f4f1ea] shadow-2xl"
    >
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
        <h3 className="font-display text-sm font-semibold tracking-wide">
          Controls · Skate &amp; Combat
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
      <dl className="space-y-1.5 text-xs">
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
