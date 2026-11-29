import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  FastForward,
  Navigation,
  RotateCcw,
  ScrollText,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DRAFT_STORY_CHAPTERS,
  StoryModeHudSnapshot,
} from '../canon/storyCampaign';
import { BANQ_REGIONS } from '../canon/wiki';

interface StoryObjectiveTrackerProps {
  storyMode: StoryModeHudSnapshot;
  onTeleportWaypoint: () => void;
  onOpenJournal: () => void;
}

export function StoryObjectiveTracker({
  storyMode,
  onTeleportWaypoint,
  onOpenJournal,
}: StoryObjectiveTrackerProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (!storyMode.active) return null;

  return (
    <aside
      aria-label="Draft Story Mode Objective Tracker"
      className="fixed top-[148px] left-5 z-20 w-[264px] rounded-xl bg-[#0e131c]/94 border border-white/14 shadow-2xl overflow-hidden"
    >
      <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <ScrollText className="w-3.5 h-3.5 text-[#e8b84b] shrink-0" />
            <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#e8b84b] whitespace-nowrap">
              DRAFT CH.{storyMode.chapterNumber}/{storyMode.totalChapters}
            </span>
          </div>
          <p className="font-display text-xs font-semibold text-[#f4f1ea] truncate mt-0.5">
            {storyMode.title}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand story tracker' : 'Collapse story tracker'}
          className="h-6 w-6 rounded-md bg-[#182030] hover:bg-[#232f45] border border-white/10 text-[#c5ccd9] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-3 space-y-2.5">
          <ul className="space-y-1.5">
            {storyMode.objectives.map((obj) => (
              <li key={obj.id} className="flex items-start gap-2 text-[11px] leading-snug">
                <span
                  className={`mt-0.5 w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                    obj.completed
                      ? 'bg-[#1c3b2c] border-[#4ade80] text-[#4ade80]'
                      : 'bg-[#141b28] border-white/20 text-transparent'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
                </span>
                <span
                  className={`flex-1 min-w-0 ${
                    obj.completed ? 'text-[#89a896] line-through' : 'text-[#dce2ee]'
                  }`}
                >
                  {obj.label}
                </span>
                {obj.target > 1 && (
                  <span className="font-mono-tabular text-[10px] text-[#e8c170] shrink-0">
                    {obj.current}/{obj.target}
                  </span>
                )}
              </li>
            ))}
          </ul>

          <div className="pt-2 border-t border-white/10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTeleportWaypoint}
              className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md bg-[#1b2538] hover:bg-[#26344f] border border-white/12 text-[11px] font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Navigation className="w-3 h-3 text-[#7eeeff]" />
              Waypoint
            </button>
            <button
              type="button"
              onClick={onOpenJournal}
              className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded-md bg-[#18202e] hover:bg-[#222d40] border border-white/12 text-[11px] font-medium text-[#e8c170] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3 h-3" />
              Journal (N)
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

interface StoryJournalDrawerProps {
  open: boolean;
  onClose: () => void;
  storyMode: StoryModeHudSnapshot;
  onSetActive: (on: boolean) => void;
  onSelectChapter: (chapterIdx: number) => void;
  onResetCampaign: () => void;
  onCompleteChapter: () => void;
  onTeleportWaypoint: () => void;
}

export function StoryJournalDrawer({
  open,
  onClose,
  storyMode,
  onSetActive,
  onSelectChapter,
  onResetCampaign,
  onCompleteChapter,
  onTeleportWaypoint,
}: StoryJournalDrawerProps) {
  const [viewingIndex, setViewingIndex] = useState<number>(storyMode.chapterIndex);

  useEffect(() => {
    if (open) {
      setViewingIndex(storyMode.chapterIndex);
    }
  }, [open, storyMode.chapterIndex]);

  if (!open) return null;

  const chapter = DRAFT_STORY_CHAPTERS[viewingIndex] ?? DRAFT_STORY_CHAPTERS[0];
  const isCurrentChapter = viewingIndex === storyMode.chapterIndex;
  const isCompleted = storyMode.completedChapterIds.includes(chapter.id);
  const regionMeta = BANQ_REGIONS[chapter.regionId];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-end bg-[#070a0f]/75">
      <aside
        aria-label="Draft Story Mode Journal"
        className="relative h-full w-[min(860px,96vw)] bg-[#0d121a] border-l border-white/14 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/12">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[#e8b84b] shrink-0" />
              <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea] truncate">
                BANQ · Draft Story Mode
              </h2>
            </div>
            <p className="text-xs text-[#9ea6b8] mt-0.5">
              6 playable canon acts spanning Seasons 1–3, all regional sanctuaries, and Genesis Seam Island.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSetActive(!storyMode.active)}
              className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                storyMode.active
                  ? 'bg-[#1c3229] border-[#4ade80]/60 text-[#d8fbe5]'
                  : 'bg-[#19202e] border-white/14 text-[#aeb6c7] hover:text-white'
              }`}
            >
              Story Tracker: {storyMode.active ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Story Journal"
              className="h-8 w-8 rounded-lg bg-[#182030] hover:bg-[#243047] border border-white/12 text-[#d6dce8] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[260px_1fr]">
          {/* Chapter List */}
          <div className="border-b md:border-b-0 md:border-r border-white/10 bg-[#0b0f16] p-3 overflow-y-auto space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1.5 font-mono-tabular text-[10px] uppercase tracking-wider text-[#8a94a8]">
              <span>Chapters</span>
              <span>
                {storyMode.completedChapterIds.length}/{DRAFT_STORY_CHAPTERS.length} CLEAR
              </span>
            </div>

            {DRAFT_STORY_CHAPTERS.map((ch, idx) => {
              const selected = idx === viewingIndex;
              const active = idx === storyMode.chapterIndex;
              const cleared = storyMode.completedChapterIds.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setViewingIndex(idx)}
                  className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#192233] border-[#e8b84b]/65 text-[#f7f4ec]'
                      : 'bg-[#111722] border-white/8 text-[#a6afc2] hover:bg-[#161f2e] hover:text-[#f4f1ea]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono-tabular text-[10px]">
                    <span className={active ? 'text-[#e8b84b] font-semibold' : 'text-[#8993a8]'}>
                      CH.{ch.chapterNumber} {active ? '· ACTIVE' : ''}
                    </span>
                    {cleared && (
                      <span className="inline-flex items-center gap-0.5 text-[#4ade80]">
                        <Check className="w-3 h-3" />
                        Clear
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold mt-0.5 truncate">{ch.title}</p>
                  <p className="text-[10px] text-[#8892a6] truncate mt-0.5">{ch.subtitle}</p>
                </button>
              );
            })}
          </div>

          {/* Selected Chapter Details & Script */}
          <div className="p-5 overflow-y-auto space-y-4">
            <div className="border-b border-white/10 pb-3.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#e8b84b]">
                  Chapter {chapter.chapterNumber} · {chapter.seasonTag}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#7eeeff]">
                  REWARD +{chapter.xpReward} XP · +{chapter.scoreReward.toLocaleString()} PTS
                </span>
              </div>
              <h3 className="font-display text-xl font-semibold text-[#f4f1ea] mt-1">
                {chapter.title}
              </h3>
              <p className="text-xs text-[#9ea7ba] mt-0.5">
                {regionMeta.name} · Waypoint: {chapter.waypointLabel}
                {isCompleted ? ' · Completed' : ''}
              </p>
              <p className="text-sm text-[#d4dbe8] leading-relaxed mt-2.5">{chapter.synopsis}</p>
            </div>

            {/* Draft Canon Script / Dialogue */}
            <div className="space-y-2">
              <h4 className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#8e98ad]">
                Draft Scene Script
              </h4>
              <div className="space-y-2">
                {chapter.scriptLines.map((line, i) => (
                  <div
                    key={`${chapter.id}_line_${i}`}
                    className="rounded-lg bg-[#121824] border border-white/10 px-3.5 py-2.5"
                  >
                    <div className="flex items-baseline gap-2">
                      <span
                        className="font-display text-xs font-semibold tracking-wide"
                        style={{ color: line.accentHex }}
                      >
                        {line.speaker}
                      </span>
                      <span className="font-mono-tabular text-[10px] text-[#8892a6]">
                        {line.role}
                      </span>
                    </div>
                    <p className="text-xs text-[#e3e8f2] leading-relaxed mt-1">
                      &ldquo;{line.text}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Chapter Objectives */}
            <div className="space-y-2">
              <h4 className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#8e98ad]">
                Objectives
              </h4>
              <div className="rounded-lg bg-[#111723] border border-white/10 p-3 space-y-2">
                {chapter.objectives.map((objDef) => {
                  const live = isCurrentChapter
                    ? storyMode.objectives.find((o) => o.id === objDef.id)
                    : null;
                  const done = live ? live.completed : isCompleted;
                  const cur = live ? live.current : isCompleted ? objDef.targetCount : 0;
                  return (
                    <div key={objDef.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-xs border flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-[#1c3b2c] border-[#4ade80] text-[#4ade80]'
                              : 'bg-[#141b28] border-white/20 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                        <span className={done ? 'text-[#89a896] line-through' : 'text-[#e3e8f2]'}>
                          {objDef.label}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[#e8c170] shrink-0">
                        {cur}/{objDef.targetCount}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chapter Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {!isCurrentChapter ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectChapter(viewingIndex);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Play Chapter {chapter.chapterNumber} &amp; Travel
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onTeleportWaypoint();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Travel to Waypoint
                  </button>
                  <button
                    type="button"
                    onClick={() => onCompleteChapter()}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1b2638] hover:bg-[#26354f] border border-white/14 text-xs font-medium text-[#e5eaf5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FastForward className="w-3.5 h-3.5 text-[#7eeeff]" />
                    Complete Beat (Draft)
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/12 bg-[#0b0f16] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onResetCampaign();
              setViewingIndex(0);
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#18202f] hover:bg-[#232f44] border border-white/12 text-xs font-medium text-[#d4dbe8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e8b84b]" />
            Restart Draft Campaign
          </button>
          <span className="font-mono-tabular text-[11px] text-[#8c96ab] whitespace-nowrap">
            Shortcut: N
          </span>
        </div>
      </aside>
    </div>
  );
}
