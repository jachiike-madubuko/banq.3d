import { ChevronRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ActiveNpcDialog } from '../world/npcs';

interface NpcDialogBoxProps {
  dialog: ActiveNpcDialog | null;
  dockOpen: boolean;
  hasPortalPrompt: boolean;
  onDismiss: () => void;
}

export function NpcDialogBox({
  dialog,
  dockOpen,
  hasPortalPrompt,
  onDismiss,
}: NpcDialogBoxProps) {
  const [lineIndex, setLineIndex] = useState(0);

  // Reset to first lore line whenever a different NPC starts speaking
  useEffect(() => {
    setLineIndex(0);
  }, [dialog?.npcId]);

  if (!dialog) return null;

  const totalLines = dialog.lines.length;
  const safeIndex = Math.min(lineIndex, totalLines - 1);
  const currentLine = dialog.lines[safeIndex];
  const hasNext = safeIndex < totalLines - 1;

  // Stack cleanly above bottom dock and any active portal button
  const bottomOffsetClass = hasPortalPrompt
    ? dockOpen
      ? 'bottom-[196px]'
      : 'bottom-[108px]'
    : dockOpen
      ? 'bottom-[142px]'
      : 'bottom-[54px]';

  return (
    <aside
      role="dialog"
      aria-label={`Conversation with ${dialog.name}`}
      className={`fixed left-1/2 -translate-x-1/2 z-20 w-[min(560px,92vw)] transition-all duration-200 ${bottomOffsetClass}`}
    >
      <div className="rounded-xl bg-[#0e1117]/94 border border-white/14 px-5 py-3.5 shadow-2xl text-[#f4f1ea]">
        {/* Header: Speaker name + quiet unboxed role/region metadata (zero pills) */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h2
                className="font-display text-sm font-semibold tracking-wide whitespace-nowrap"
                style={{ color: dialog.accentHex }}
              >
                {dialog.name}
              </h2>
              <span className="text-[11px] text-[#9ea4b4] whitespace-nowrap">
                {dialog.role} · {dialog.realmLabel}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close dialog"
            className="h-7 w-7 flex items-center justify-center rounded-md text-[#9ea4b4] hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Lore line */}
        <p className="text-[13px] leading-relaxed text-[#e6e9f0] mt-2">
          “{currentLine}”
        </p>

        {/* Pagination / next lore line affordance */}
        {totalLines > 1 && (
          <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-white/8">
            <span className="font-mono-tabular text-[11px] text-[#8d94a5]">
              {safeIndex + 1} / {totalLines}
            </span>
            <button
              type="button"
              onClick={() => (hasNext ? setLineIndex((i) => i + 1) : onDismiss())}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#e8c170] hover:text-[#f8dc99] transition-colors whitespace-nowrap cursor-pointer"
            >
              {hasNext ? 'Continue' : 'Close'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
