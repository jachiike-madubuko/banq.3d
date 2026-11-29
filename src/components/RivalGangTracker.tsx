import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Navigation2,
  ShieldCheck,
  Skull,
  Swords,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  CombatHudSnapshot,
  RivalCrewTier,
  RivalTrackerEntry,
  TrickTier,
} from '../world/combatTypes';

interface RivalGangTrackerProps {
  combat: CombatHudSnapshot;
  onTeleportRivalCrew: (crewId: string) => void;
  onChallengeRival: (crewId: string) => void;
}

type TrackerFilter = 'biker_gang' | 'all';

interface HostilityAssessment {
  label: string;
  hint: string;
  colorHex: string;
  level: 'advantage' | 'even' | 'high' | 'extreme';
}

function assessRelativeHostility(
  gangTier: RivalCrewTier,
  comboTier: TrickTier,
  comboDamageMult: number,
): HostilityAssessment {
  const effectiveTier = comboDamageMult >= 2.5 ? 4 : comboTier;
  const delta = gangTier - effectiveTier;

  if (delta <= -1) {
    return {
      label: 'ADVANTAGE',
      hint: `${comboDamageMult.toFixed(1)}× outmatches Tier ${gangTier}`,
      colorHex: '#4ade80',
      level: 'advantage',
    };
  }
  if (delta === 0) {
    return {
      label: 'EVEN MATCH',
      hint: `Matched at ${comboDamageMult.toFixed(1)}×`,
      colorHex: '#e8c170',
      level: 'even',
    };
  }
  if (delta === 1) {
    return {
      label: 'HIGH THREAT',
      hint: `Need Combo T${gangTier} (${gangTier === 2 ? '1.4' : gangTier === 3 ? '1.9' : '2.5'}×)`,
      colorHex: '#fb923c',
      level: 'high',
    };
  }
  return {
    label: 'EXTREME',
    hint: `Grind rails to T${gangTier} first`,
    colorHex: '#f87171',
    level: 'extreme',
  };
}

function proximityLabel(distanceM: number, inPullUpRange: boolean): string {
  if (inPullUpRange) return 'PULL-UP RANGE';
  if (distanceM <= 260) return 'NEARBY PATROL';
  if (distanceM <= 680) return 'REGIONAL';
  return 'DISTANT';
}

function proximityFillPct(distanceM: number): number {
  const clamped = Math.max(0, Math.min(1, 1 - (distanceM - 45) / 1150));
  return Math.round(Math.max(8, clamped * 100));
}

function HostilityIcon({
  level,
  colorHex,
}: {
  level: HostilityAssessment['level'];
  colorHex: string;
}) {
  if (level === 'advantage') {
    return <ShieldCheck className="w-3 h-3 shrink-0" style={{ color: colorHex }} />;
  }
  if (level === 'even') {
    return <Crosshair className="w-3 h-3 shrink-0" style={{ color: colorHex }} />;
  }
  if (level === 'high') {
    return <AlertTriangle className="w-3 h-3 shrink-0" style={{ color: colorHex }} />;
  }
  return <Skull className="w-3 h-3 shrink-0" style={{ color: colorHex }} />;
}

export function RivalGangTracker({
  combat,
  onTeleportRivalCrew,
  onChallengeRival,
}: RivalGangTrackerProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState<TrackerFilter>('biker_gang');

  const entries = combat.rivalTracker;
  if (entries.length === 0) return null;

  const bikerEntries = entries.filter((e) => e.kind === 'biker_gang');
  const visibleEntries = filter === 'biker_gang' ? bikerEntries : entries;
  const activeBikersCount = bikerEntries.filter((e) => !e.defeated).length;
  const nearestActive: RivalTrackerEntry | undefined =
    visibleEntries.find((e) => !e.defeated) ?? visibleEntries[0];

  const nearestHostility = nearestActive
    ? assessRelativeHostility(
        nearestActive.tier,
        combat.comboTier,
        combat.comboDamageMult,
      )
    : null;

  return (
    <aside
      aria-label="Rival Gang Tracker"
      className="fixed top-[232px] right-6 z-20 w-[278px] select-none hidden md:block"
    >
      <div className="rounded-xl bg-[#0d121b]/92 border border-white/12 shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Bike className="w-3.5 h-3.5 text-[#ff6b35] shrink-0" />
              <h2 className="font-display text-xs font-semibold tracking-wide text-[#f4f1ea] whitespace-nowrap truncate">
                Rival Gang Tracker
              </h2>
            </div>
            <p className="font-mono-tabular text-[10px] text-[#aeb5c4] mt-0.5 whitespace-nowrap">
              {activeBikersCount}/{bikerEntries.length} Patrolling · Combo T{combat.comboTier}{' '}
              <span className="text-[#e8c170]">{combat.comboDamageMult.toFixed(1)}×</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand Rival Gang Tracker' : 'Collapse Rival Gang Tracker'}
            className="h-7 px-2 rounded-md bg-[#161e2c] hover:bg-[#222d40] border border-white/10 text-[10px] font-medium text-[#d6dbe6] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {collapsed ? 'Open' : 'Hide'}
            {collapsed ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
        </div>

        {/* Collapsed Single-Line Nearest Gang Telemetry */}
        {collapsed && nearestActive && nearestHostility && (
          <button
            type="button"
            onClick={() =>
              nearestActive.inPullUpRange
                ? onChallengeRival(nearestActive.crewId)
                : onTeleportRivalCrew(nearestActive.crewId)
            }
            className="w-full px-3 py-2 text-left hover:bg-white/5 transition-colors flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#f4f1ea] truncate">
                {nearestActive.crewName}
              </p>
              <p className="font-mono-tabular text-[10px] text-[#9ea6b7] whitespace-nowrap">
                {nearestActive.squadSize}-Person · {nearestActive.tierLabel} ·{' '}
                <span style={{ color: nearestHostility.colorHex }}>
                  {nearestHostility.label}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular text-[11px] text-[#f4f1ea]">
              <Navigation2
                className="w-3 h-3 text-[#e8c170] shrink-0"
                style={{ transform: `rotate(${nearestActive.bearingDeg}deg)` }}
              />
              {nearestActive.distanceM}m {nearestActive.cardinalDir}
            </div>
          </button>
        )}

        {/* Expanded Live Patrol Feed */}
        {!collapsed && (
          <div>
            {/* Filter Tabs & Combo Power Readout */}
            <div className="px-3 py-1.5 bg-[#0a0e16]/85 border-b border-white/8 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFilter('biker_gang')}
                  className={`h-6 px-2 rounded text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    filter === 'biker_gang'
                      ? 'bg-[#20293a] border-[#ff6b35]/55 text-[#f4f1ea]'
                      : 'bg-transparent border-transparent text-[#8f97a8] hover:text-[#f4f1ea]'
                  }`}
                >
                  Biker Gangs ({bikerEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`h-6 px-2 rounded text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    filter === 'all'
                      ? 'bg-[#20293a] border-[#e8c170]/55 text-[#f4f1ea]'
                      : 'bg-transparent border-transparent text-[#8f97a8] hover:text-[#f4f1ea]'
                  }`}
                >
                  All Crews ({entries.length})
                </button>
              </div>
              <span className="font-mono-tabular text-[10px] text-[#9aa2b2] whitespace-nowrap">
                3v3 Radar
              </span>
            </div>

            {/* Patrolling Squad Rows */}
            <div className="divide-y divide-white/8 max-h-[calc(100vh-440px)] overflow-y-auto">
              {visibleEntries.map((entry) => {
                const hostility = assessRelativeHostility(
                  entry.tier,
                  combat.comboTier,
                  combat.comboDamageMult,
                );
                const proxPct = proximityFillPct(entry.distanceM);
                const proxTag = proximityLabel(entry.distanceM, entry.inPullUpRange);

                return (
                  <div
                    key={entry.crewId}
                    className={`px-3 py-2 transition-colors ${
                      entry.defeated
                        ? 'opacity-55 bg-[#0b1018]/40'
                        : entry.inPullUpRange
                          ? 'bg-[#211514]/70'
                          : 'hover:bg-white/4'
                    }`}
                  >
                    {/* Row 1: Name + Proximity Directional Marker */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-1.5">
                        {entry.kind === 'biker_gang' ? (
                          <Bike
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: entry.defeated ? '#6c7484' : entry.accentHex }}
                          />
                        ) : (
                          <Swords
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: entry.defeated ? '#6c7484' : entry.accentHex }}
                          />
                        )}
                        <span className="text-xs font-semibold text-[#f4f1ea] truncate">
                          {entry.crewName}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 font-mono-tabular text-[11px] text-[#f4f1ea]">
                        <Navigation2
                          className="w-3 h-3 shrink-0"
                          style={{
                            color: entry.inPullUpRange ? '#ff6b35' : '#e8c170',
                            transform: `rotate(${entry.bearingDeg}deg)`,
                          }}
                        />
                        <span>{entry.distanceM}m</span>
                        <span className="text-[#8e96a8] text-[10px]">{entry.cardinalDir}</span>
                      </div>
                    </div>

                    {/* Row 2: Squad Size (3-Person) + Patrol State + Proximity Meter */}
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1 text-[#b5bccb] whitespace-nowrap">
                        <Users className="w-3 h-3 text-[#8f98aa] shrink-0" />
                        <span className="font-mono-tabular">
                          {entry.defeated
                            ? `0/${entry.squadSize} Cleared`
                            : `${entry.aliveCount}/${entry.squadSize} · ${entry.squadSize}-Person`}
                        </span>
                        <span className="text-[#697284]">·</span>
                        <span className="text-[#9aa3b4]">
                          {entry.defeated
                            ? 'Defeated'
                            : entry.mountedOnBikes
                              ? 'Bike Patrol'
                              : 'District Squad'}
                        </span>
                      </div>
                      <span
                        className={`font-mono-tabular text-[9px] tracking-wide whitespace-nowrap ${
                          entry.inPullUpRange ? 'text-[#ff9c6e] font-semibold' : 'text-[#8790a2]'
                        }`}
                      >
                        {entry.defeated ? 'CLEARED' : proxTag}
                      </span>
                    </div>

                    {/* Proximity Signal Bar */}
                    {!entry.defeated && (
                      <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${proxPct}%`,
                            backgroundColor: entry.inPullUpRange
                              ? '#ff6b35'
                              : entry.accentHex,
                          }}
                        />
                      </div>
                    )}

                    {/* Row 3: Relative Hostility Tier vs Combo Power + Working Action */}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      {entry.defeated ? (
                        <div className="flex items-center gap-1 text-[10px] text-[#4ade80] font-mono-tabular">
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                          <span>{entry.tierLabel} · Defeated</span>
                        </div>
                      ) : (
                        <div className="min-w-0 flex items-center gap-1.5">
                          <HostilityIcon
                            level={hostility.level}
                            colorHex={hostility.colorHex}
                          />
                          <span className="font-mono-tabular text-[10px] text-[#c7cdd9] whitespace-nowrap">
                            {entry.tierLabel}
                          </span>
                          <span className="text-[#666f80] text-[10px]">·</span>
                          <span
                            className="font-mono-tabular text-[10px] font-semibold whitespace-nowrap"
                            style={{ color: hostility.colorHex }}
                            title={hostility.hint}
                          >
                            {hostility.label}
                          </span>
                        </div>
                      )}

                      {!entry.defeated && (
                        <button
                          type="button"
                          onClick={() =>
                            entry.inPullUpRange
                              ? onChallengeRival(entry.crewId)
                              : onTeleportRivalCrew(entry.crewId)
                          }
                          className={`h-6 px-2 rounded text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                            entry.inPullUpRange
                              ? 'bg-[#ff6b35] hover:bg-[#ff7f4f] border-[#ffb08f] text-[#11151d]'
                              : 'bg-[#172030] hover:bg-[#222f46] border-white/12 text-[#e6ebf5]'
                          }`}
                        >
                          {entry.inPullUpRange ? 'Engage 3v3' : 'Intercept'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
