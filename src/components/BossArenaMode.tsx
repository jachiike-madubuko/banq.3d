import {
  ArrowLeftRight,
  Compass,
  Crosshair,
  Flame,
  LogOut,
  Pause,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import {
  BossStageMarker,
  CHARACTER_CONFIGS,
  CombatHudSnapshot,
  ELEMENT_CONFIGS,
  ElementStanceId,
} from '../world/combatTypes';

interface BossArenaModeProps {
  combat: CombatHudSnapshot;
  speedKmh: number;
  ridingBike: boolean;
  fusionBanner: boolean;
  onSwitchCharacter: () => void;
  onSelectElement: (stance: ElementStanceId) => void;
  onPrimaryAttack: () => void;
  onTechSkill: () => void;
  onHeavyBreak: () => void;
  onDodgeParry: () => void;
  onToggleLockOn: () => void;
  onCycleLockTarget: () => void;
  onFusionOverdrive: () => void;
  onTeamFinisher: () => void;
  onExitArena: () => void;
  onPause: () => void;
}

function formatBearing(deg: number): string {
  const abs = Math.abs(deg);
  if (abs <= 12) return 'DEAD AHEAD';
  return deg < 0 ? `◀ ${abs}° LEFT` : `${abs}° RIGHT ▶`;
}

function StageMarkerBadge({ marker }: { marker: BossStageMarker }) {
  const onScreen =
    marker.inFront &&
    marker.screenX >= 0.06 &&
    marker.screenX <= 0.94 &&
    marker.screenY >= 0.14 &&
    marker.screenY <= 0.82;

  if (!onScreen && !(marker.kind === 'surge' && marker.active)) {
    return null;
  }

  let leftPct = marker.screenX * 100;
  let topPct = marker.screenY * 100;
  if (!marker.inFront) {
    leftPct = leftPct < 50 ? 94 : 6;
    topPct = 74;
  } else {
    leftPct = Math.max(6, Math.min(94, leftPct));
    topPct = Math.max(16, Math.min(78, topPct));
  }

  const isSurge = marker.kind === 'surge';
  const isRail = marker.kind === 'rail';

  return (
    <div
      className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
    >
      <div
        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 shadow-lg ${
          isSurge
            ? marker.active
              ? 'bg-[#0e131d]/92 text-[#f7f4ec]'
              : 'bg-[#0e131d]/65 text-[#8a93a6]'
            : 'bg-[#0e131d]/84 text-[#d8dde8]'
        }`}
        style={{
          borderColor:
            isSurge && !marker.active ? 'rgba(255,255,255,0.12)' : `${marker.colorHex}85`,
        }}
      >
        <span
          className={`w-2 h-2 shrink-0 ${
            isSurge ? 'rotate-45' : isRail ? 'rounded-full' : 'rounded-xs'
          }`}
          style={{
            backgroundColor: isSurge && !marker.active ? '#64748b' : marker.colorHex,
          }}
        />
        <span className="font-mono-tabular text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap">
          {isSurge ? marker.label.replace(' SURGE', '') : isRail ? 'RAIL' : 'WALL'}
        </span>
        <span className="font-mono-tabular text-[10px] text-[#aeb6c7] whitespace-nowrap">
          {marker.distanceM}m
        </span>
      </div>
    </div>
  );
}

/**
 * Dedicated Confined Arena Mode HUD:
 * Handles BOTH the single Colosseum Resonance Colossus duel AND scattered 3v3 Rival
 * Biker Gang / Urban Tournament Squad Arena Showdowns with 3 individual rival HP & stagger bars,
 * TeamComboPulse callout banner, Squad Sync Finisher (G), and 3D-projected Stage Markers.
 */
export function BossArenaMode({
  combat,
  speedKmh,
  ridingBike,
  fusionBanner,
  onSwitchCharacter,
  onSelectElement,
  onPrimaryAttack,
  onTechSkill,
  onHeavyBreak,
  onDodgeParry,
  onToggleLockOn,
  onCycleLockTarget,
  onFusionOverdrive,
  onTeamFinisher,
  onExitArena,
  onPause,
}: BossArenaModeProps) {
  const boss = combat.boss;
  const rival = combat.rivalEncounter;
  if (!combat.bossArenaActive || (!boss && !rival) || combat.shellMode !== 'playing') {
    return null;
  }

  const activeChar = CHARACTER_CONFIGS[combat.activeCharacter];
  const otherChar = CHARACTER_CONFIGS[combat.activeCharacter === 'dante' ? 'zeferra' : 'dante'];
  const activeElem = ELEMENT_CONFIGS[combat.activeElement];

  const hpPct = Math.max(0, Math.min(100, (combat.hp / combat.maxHp) * 100));
  const fusionReady = combat.bindingCharge >= 100;
  const syncReady = combat.squadSyncCharge >= 100;
  const railSupercharged =
    combat.railBoostActive ||
    combat.rideState === 'grinding' ||
    combat.rideState === 'wallriding';

  const bossElem = boss ? ELEMENT_CONFIGS[boss.phaseElement] : null;
  const bossHpPct = boss ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
  const staggerPct = boss
    ? boss.staggered
      ? 100
      : Math.max(0, Math.min(100, (boss.stagger / boss.maxStagger) * 100))
    : 0;

  const rangeLabel = boss
    ? boss.rangeBand === 'melee'
      ? 'MELEE RANGE'
      : boss.rangeBand === 'mid'
        ? 'MID RANGE'
        : 'RAIL ORBIT'
    : '';
  const rangeColor = boss
    ? boss.rangeBand === 'melee'
      ? '#ff8c42'
      : boss.rangeBand === 'mid'
        ? '#e8c170'
        : '#7eeeff'
    : '#7eeeff';

  const callout = combat.teamComboCallout;
  const rivalAliveCount = rival ? rival.members.filter((m) => !m.dead).length : 0;
  const lockActive = combat.enemyLockOn || combat.bossLockOn;
  const locked = lockActive ? combat.lockedTarget : null;
  const showReticle =
    locked !== null &&
    locked.inFront &&
    locked.screenX >= 0.04 &&
    locked.screenX <= 0.96 &&
    locked.screenY >= 0.08 &&
    locked.screenY <= 0.92;

  return (
    <>
      {/* 2D PROJECTED LOCK-ON RETICLE (BOSS OR 3V3 RIVAL TARGET) */}
      {showReticle && locked && (
        <div
          className="pointer-events-none fixed z-15 -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${locked.screenX * 100}%`,
            top: `${locked.screenY * 100}%`,
          }}
        >
          <div className="relative w-12 h-12 flex items-center justify-center">
            <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#7eeeff]" />
            <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#7eeeff]" />
            <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#7eeeff]" />
            <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#7eeeff]" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#ffe08a]" />
          </div>
          <div className="mt-1 -translate-x-1/2 left-1/2 relative w-max max-w-[200px] rounded-md bg-[#0c111a]/92 border border-[#7eeeff]/55 px-2 py-0.5 text-center shadow-xl">
            <div className="flex items-center justify-center gap-1.5 font-mono-tabular text-[10px]">
              <span className="font-semibold text-[#f4f1ea] truncate max-w-[115px]">
                {locked.name}
              </span>
              <span className="text-[#7eeeff] shrink-0">{locked.distanceM}m</span>
            </div>
            {locked.motionTag && (
              <p className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[#ffe08a] whitespace-nowrap">
                {locked.motionTag}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3D-PROJECTED STAGE INTERACTIVE ELEMENT MARKERS (Surge Nodes, Grind Rails, Launch Walls) */}
      {combat.stageMarkers.map((marker) => (
        <StageMarkerBadge key={marker.id} marker={marker} />
      ))}

      {/* TOP-LEFT: Confined Arena Encounter Indicator & Live Score */}
      <div className="pointer-events-none fixed top-5 left-5 z-20">
        <div
          className="rounded-lg bg-[#0d111a]/92 border px-3.5 py-2 shadow-xl"
          style={{ borderColor: rival ? `${rival.accentHex}66` : 'rgba(232,184,75,0.38)' }}
        >
          <div className="flex items-center gap-2.5">
            <Swords
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: rival ? rival.accentHex : '#e8b84b' }}
            />
            <span className="font-display text-xs font-semibold tracking-widest uppercase text-[#f7f3ea] whitespace-nowrap">
              {rival
                ? rival.kind === 'biker_gang'
                  ? `3v3 Biker Gang · ${rival.tierLabel}`
                  : `3v3 Rival Squad · ${rival.tierLabel}`
                : 'Boss Arena Mode'}
            </span>
            <span className="font-mono-tabular text-[11px] text-[#e8b84b] whitespace-nowrap">
              {combat.totalScore.toLocaleString()} PTS
            </span>
          </div>
          <p className="text-[11px] text-[#aeb6c7] mt-0.5 whitespace-nowrap">
            {rival
              ? rival.bikeFightAllowed
                ? '3v3 Hover-Bike Dogfight Allowed · Sync Hits for Team Combos'
                : 'Strike alongside your Squad for TeamComboPulse · Surge Nodes +24% Sync'
              : 'Grind Rails & Launch Walls boost jump height & recharge skills 2.6×'}
          </p>
        </div>
      </div>

      {/* TOP-RIGHT: Compact Leave Arena & Pause Buttons */}
      <div className="fixed top-5 right-5 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onExitArena}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0d111a]/92 hover:bg-[#1a2232] border border-white/14 text-xs font-medium text-[#d7dce6] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#e8b84b]" />
          Leave Arena
        </button>
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause Encounter"
          className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#0d111a]/92 hover:bg-[#1a2232] border border-white/14 text-[#f4f1ea] transition-colors shrink-0 cursor-pointer"
        >
          <Pause className="w-3.5 h-3.5 text-[#e8b84b]" />
        </button>
      </div>

      {/* TOP-CENTER: Either Single Boss Bar OR 3v3 Rival Crew 3-Member Health Deck */}
      <div className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-20 w-[min(620px,86vw)] flex flex-col items-center gap-2">
        {boss && bossElem ? (
          <div
            className="w-full rounded-xl bg-[#0d111a]/94 border px-4 py-3 shadow-2xl"
            style={{
              borderColor: boss.telegraphing
                ? '#ef4444'
                : boss.staggered
                  ? '#ffe08a'
                  : `${bossElem.colorHex}66`,
            }}
          >
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-[#f7f3ea] whitespace-nowrap">
                  {boss.name}
                </h2>
                <span
                  className="font-mono-tabular text-[11px] font-semibold uppercase whitespace-nowrap"
                  style={{ color: bossElem.colorHex }}
                >
                  PHASE {boss.phaseIndex} · {bossElem.shortLabel}
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#f4f1ea] whitespace-nowrap shrink-0">
                {boss.hp} / {boss.maxHp}
              </span>
            </div>

            <div className="relative mt-2 h-3 w-full rounded-sm bg-[#1a2130] overflow-hidden border border-white/10">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${bossHpPct}%`,
                  backgroundColor: bossElem.colorHex,
                }}
              />
              <div className="absolute inset-y-0 left-[35%] w-[1.5px] bg-[#0d111a]/85" />
              <div className="absolute inset-y-0 left-[70%] w-[1.5px] bg-[#0d111a]/85" />
            </div>

            <div className="mt-2 flex items-center gap-3">
              <span
                className={`font-mono-tabular text-[10px] font-semibold tracking-wider uppercase whitespace-nowrap ${
                  boss.staggered ? 'text-[#ffe08a]' : 'text-[#9aa3b5]'
                }`}
              >
                {boss.staggered ? 'GUARD BROKEN · 1.6× DMG' : 'STAGGER GAUGE'}
              </span>
              <div className="flex-1 h-1.5 rounded-sm bg-[#1a2130] overflow-hidden">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${staggerPct}%`,
                    backgroundColor: boss.staggered ? '#ffe08a' : '#e8b84b',
                  }}
                />
              </div>
              <span className="font-mono-tabular text-[10px] text-[#c5cbd8] whitespace-nowrap">
                {boss.staggered ? 'STUNNED' : `${boss.stagger}%`}
              </span>
            </div>

            <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-3 text-[11px] font-mono-tabular">
              <div className="flex items-center gap-2 whitespace-nowrap">
                <Compass className="w-3.5 h-3.5 text-[#e8b84b] shrink-0" />
                <span className="text-[#f4f1ea] font-semibold">
                  BOSS DISTANCE {boss.distanceM}m
                </span>
                <span className="font-semibold" style={{ color: rangeColor }}>
                  · {rangeLabel}
                </span>
              </div>
              <div className="flex items-center gap-2.5 whitespace-nowrap">
                <span className="text-[#c8cedb]">{formatBearing(boss.bearingDeg)}</span>
                {combat.bossLockOn && (
                  <span className="text-[#7eeeff] font-semibold">LOCK-ON</span>
                )}
              </div>
            </div>
          </div>
        ) : rival ? (
          <div
            className="w-full rounded-xl bg-[#0d111a]/94 border px-4 py-3 shadow-2xl"
            style={{
              borderColor: rival.linkAttackTelegraph ? '#ef4444' : `${rival.accentHex}75`,
            }}
          >
            {/* Crew Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-[#f7f3ea] whitespace-nowrap">
                  {rival.crewName}
                </h2>
                <span
                  className="font-mono-tabular text-[11px] font-semibold uppercase whitespace-nowrap"
                  style={{ color: rival.accentHex }}
                >
                  {rival.tierLabel} · {rivalAliveCount}/3 ACTIVE
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-[#c8cedb] whitespace-nowrap shrink-0">
                <Compass className="w-3.5 h-3.5 text-[#e8b84b] shrink-0" />
                <span>{rival.distanceM}m</span>
                <span>{formatBearing(rival.bearingDeg)}</span>
              </div>
            </div>

            {/* 3 Individual Rival Fighter Health & Stagger Bars */}
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {rival.members.map((m) => {
                const elem = ELEMENT_CONFIGS[m.element];
                const mHpPct = Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100));
                const mStagPct = m.staggered
                  ? 100
                  : Math.max(0, Math.min(100, (m.stagger / m.maxStagger) * 100));
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg border px-2.5 py-2 ${
                      m.dead
                        ? 'bg-[#0b0f16]/75 border-white/6 opacity-50'
                        : 'bg-[#121824] border-white/12'
                    }`}
                    style={
                      !m.dead && m.staggered
                        ? { borderColor: '#ffe08a' }
                        : !m.dead && m.isCaptain
                          ? { borderColor: `${rival.accentHex}77` }
                          : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[11px] font-semibold truncate ${
                          m.dead ? 'line-through text-[#7d8699]' : 'text-[#f4f1ea]'
                        }`}
                      >
                        {m.name}
                      </span>
                      <span
                        className="font-mono-tabular text-[9px] font-bold uppercase whitespace-nowrap shrink-0"
                        style={{
                          color: m.dead
                            ? '#64748b'
                            : m.staggered
                              ? '#ffe08a'
                              : m.mounted
                                ? '#7eeeff'
                                : elem.colorHex,
                        }}
                      >
                        {m.dead
                          ? 'KO'
                          : m.staggered
                            ? 'BROKEN'
                            : m.mounted
                              ? 'BIKE'
                              : m.isCaptain
                                ? 'CPT'
                                : elem.shortLabel.split(' ')[0]}
                      </span>
                    </div>

                    <div className="mt-1.5 h-2 w-full rounded-xs bg-[#1c2333] overflow-hidden">
                      <div
                        className="h-full transition-all duration-100"
                        style={{
                          width: `${mHpPct}%`,
                          backgroundColor: m.dead ? '#475569' : elem.colorHex,
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <div className="flex-1 h-1 rounded-xs bg-[#1c2333] overflow-hidden">
                        <div
                          className="h-full transition-all duration-100"
                          style={{
                            width: `${mStagPct}%`,
                            backgroundColor: m.staggered ? '#ffe08a' : '#e8b84b',
                          }}
                        />
                      </div>
                      <span className="font-mono-tabular text-[9px] text-[#aeb6c7] whitespace-nowrap">
                        {m.hp}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* TeamComboPulse Synchronized Strike Callout Banner */}
        {callout && (
          <div
            className="rounded-lg bg-[#0d111a]/95 border px-4 py-2 text-center shadow-2xl"
            style={{ borderColor: callout.primaryHex }}
          >
            <div className="flex items-center justify-center gap-2.5">
              <span
                className="font-display text-xs sm:text-sm font-bold tracking-wider uppercase whitespace-nowrap"
                style={{ color: callout.secondaryHex }}
              >
                {callout.name}
              </span>
              <span
                className="font-mono-tabular text-xs font-extrabold px-1.5 py-0.5 rounded-xs bg-[#182032] whitespace-nowrap"
                style={{ color: callout.primaryHex }}
              >
                {callout.multiplier.toFixed(2)}×
              </span>
            </div>
            <p className="font-mono-tabular text-[10px] text-[#d5dce8] mt-0.5 whitespace-nowrap">
              {callout.participants} · {callout.bonusLabel}
            </p>
          </div>
        )}

        {/* High-Contrast Telegraph Warning (Boss OR Rival Link Attack) */}
        {((boss && boss.telegraphing) || (rival && rival.linkAttackTelegraph)) && (
          <div className="rounded-lg bg-[#2a0f14]/94 border border-[#ef4444]/85 px-4 py-1.5 text-center shadow-xl">
            <p className="font-mono-tabular text-[11px] font-bold tracking-wider text-[#fecaca] whitespace-nowrap">
              {boss?.telegraphing
                ? boss.telegraphLabel
                : rival?.linkAttackLabel || 'RIVAL LINK ATTACK INCOMING · PARRY (X) OR TEAM FINISHER (G)'}
            </p>
          </div>
        )}

        {/* Stage Event / Parry / Surge Callout */}
        {!callout && !(boss?.telegraphing) && !(rival?.linkAttackTelegraph) && (combat.stageBanner || fusionBanner) && (
          <div className="rounded-lg bg-[#0d111a]/92 border border-[#ffe08a]/55 px-4 py-1.5 text-center shadow-xl">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#fff2cc] whitespace-nowrap">
              {fusionBanner
                ? 'HYDROGEN FUSION IGNITION · FIFTH-ELEMENT DETONATION'
                : combat.stageBanner}
            </p>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Active Fighter, Switch, Stances, HP, Fusion, Squad Sync & 3-Person Squad */}
      <div className="pointer-events-none fixed bottom-4 left-5 z-20 w-[min(328px,84vw)]">
        <div className="pointer-events-auto rounded-xl bg-[#0d111a]/94 border border-white/14 p-3.5 space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-semibold tracking-wide text-[#f7f3ea] whitespace-nowrap">
                  {activeChar.name}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#aeb5c5] whitespace-nowrap">
                  {speedKmh} km/h
                </span>
              </div>
              <p className="text-[11px] truncate">
                {ridingBike ? (
                  <span className="text-[#7eeeff] font-semibold">
                    HOVER BIKE DOGFIGHT · LMB FIRE BOLTS
                  </span>
                ) : railSupercharged ? (
                  <span className="text-[#ffe08a] font-semibold">
                    RAIL SUPERCHARGE · 2.6× SKILL RECHARGE
                  </span>
                ) : (
                  <span className="text-[#a9b2c4]">{activeChar.gearName}</span>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={onSwitchCharacter}
              disabled={ridingBike}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#1c2638] hover:bg-[#27354d] disabled:opacity-45 border border-white/18 text-xs font-semibold text-[#f7f3ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#e8b84b]" />
              {otherChar.name}
              <span className="font-mono-tabular text-[10px] text-[#9aa3b5]">(C)</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {activeChar.elements.map((elId) => {
              const cfg = ELEMENT_CONFIGS[elId];
              const isSelected = combat.activeElement === elId;
              return (
                <button
                  key={elId}
                  type="button"
                  onClick={() => onSelectElement(elId)}
                  className={`h-8 px-2.5 rounded-md border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1a2232] text-[#f7f3ea]'
                      : 'bg-[#121722] text-[#98a1b3] border-white/8 hover:text-white'
                  }`}
                  style={{ borderColor: isSelected ? cfg.colorHex : undefined }}
                >
                  <span className="truncate">{cfg.shortLabel}</span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: cfg.colorHex }}
                  />
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <span className="text-[#c5cbd8] flex items-center gap-1">
                HP
                {combat.shieldActive && <Shield className="w-3 h-3 text-[#78c86e]" />}
              </span>
              <span className="text-[#f4f1ea]">
                {combat.hp} / {combat.maxHp}
              </span>
            </div>
            <div className="h-2 w-full rounded-sm bg-[#1c2330] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: hpPct > 35 ? '#4ade80' : '#ef4444',
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-0.5">
              <span className={fusionReady ? 'text-[#ffe08a] font-semibold' : 'text-[#9ea7b8]'}>
                {fusionReady ? 'FUSION READY (R)' : 'BINDING RESONANCE'}
              </span>
              <span className="text-[#e8b84b]">{combat.bindingCharge}%</span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-[#1c2330] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${combat.bindingCharge}%`,
                  backgroundColor: fusionReady ? '#ffe08a' : activeElem.colorHex,
                }}
              />
            </div>

            {/* Squad Sync Gauge for Manual Tri-Convergence Finisher (G) */}
            <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-0.5">
              <span className={syncReady ? 'text-[#7eeeff] font-semibold' : 'text-[#9ea7b8]'}>
                {syncReady ? 'TEAM FINISHER READY (G)' : 'SQUAD SYNC'}
              </span>
              <span className="text-[#7eeeff]">{combat.squadSyncCharge}%</span>
            </div>
            <div className="h-1.5 w-full rounded-sm bg-[#1c2330] overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${combat.squadSyncCharge}%`,
                  backgroundColor: syncReady ? '#7eeeff' : '#38bdf8',
                }}
              />
            </div>
          </div>

          {/* Canon 3-Person Squad Support Strip */}
          {combat.squadMembers.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="inline-flex items-center gap-1 text-[#aeb6c7] uppercase tracking-wider">
                  <Users className="w-3 h-3 text-[#e8b84b]" />
                  {combat.squadName}
                </span>
                <span className="text-[#7eeeff]">{ridingBike ? 'BIKE V-WING' : '3V3 SYNC'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {combat.squadMembers.map((ally) => (
                  <div
                    key={ally.id}
                    className="rounded-md bg-[#121824] border px-2 py-1"
                    style={{
                      borderColor: ally.activeFlash
                        ? `${ally.colorHex}aa`
                        : 'rgba(255,255,255,0.08)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[#f1f4fa] truncate">
                        {ally.name}
                      </span>
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: ally.colorHex }}
                      />
                    </div>
                    <p
                      className="font-mono-tabular text-[9px] uppercase tracking-wider truncate mt-0.5"
                      style={{ color: ally.activeFlash ? ally.colorHex : '#8892a6' }}
                    >
                      {ally.statusLabel}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM-RIGHT: Expanded Arena Combat Deck + Squad Team Finisher (G) */}
      <div className="pointer-events-none fixed bottom-4 right-5 z-20 flex flex-col items-end gap-2">
        <div className="pointer-events-auto rounded-xl bg-[#0d111a]/94 border border-white/14 p-2.5 shadow-2xl space-y-1.5">
          {/* Row 1: Primary Strike / Bike Bolts, Tech Skill, Heavy Guard Break */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrimaryAttack}
              className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
              {ridingBike ? 'Bike Bolts' : 'Strike'}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">LMB</span>
            </button>

            <button
              type="button"
              onClick={onTechSkill}
              disabled={combat.skillCooldown > 0 || ridingBike}
              className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] disabled:opacity-50 border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
              {combat.skillCooldown > 0
                ? `${combat.skillCooldown.toFixed(1)}s`
                : activeElem.techName}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">RMB</span>
            </button>

            <button
              type="button"
              onClick={onHeavyBreak}
              disabled={combat.heavyCooldown > 0 || ridingBike}
              className="h-9 px-3 rounded-lg bg-[#261b18] hover:bg-[#36241f] disabled:opacity-50 border border-[#ff8c42]/45 text-xs font-semibold text-[#ffe3cc] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-[#ff8c42]" />
              {combat.heavyCooldown > 0
                ? `${combat.heavyCooldown.toFixed(1)}s`
                : 'Guard Break'}
              <span className="font-mono-tabular text-[10px] text-[#d6a98b]">B</span>
            </button>
          </div>

          {/* Row 2: Dodge / Parry, Lock-On, Team Finisher (G), Fusion (R) */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onDodgeParry}
              disabled={combat.dodgeCooldown > 0 || ridingBike}
              className="h-9 px-2.5 rounded-lg bg-[#162230] hover:bg-[#203347] disabled:opacity-50 border border-[#7eeeff]/40 text-xs font-medium text-[#dff8ff] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5 text-[#7eeeff]" />
              {combat.dodgeCooldown > 0 ? `${combat.dodgeCooldown.toFixed(1)}s` : 'Parry'}
              <span className="font-mono-tabular text-[10px] text-[#93c5d8]">X</span>
            </button>

            <button
              type="button"
              onClick={onToggleLockOn}
              className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                lockActive
                  ? 'bg-[#1a2b3d] border-[#7eeeff]/70 text-[#e8fbff]'
                  : 'bg-[#151b27] border-white/12 text-[#a5aebf] hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 text-[#7eeeff]" />
              {lockActive ? 'Lock: ON' : 'Lock: OFF'}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">L/Tab</span>
            </button>

            {lockActive && rival && (
              <button
                type="button"
                onClick={onCycleLockTarget}
                className="h-9 px-2 rounded-lg bg-[#162231] hover:bg-[#203247] border border-[#7eeeff]/40 text-xs font-medium text-[#d8f7ff] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next
                <span className="font-mono-tabular text-[10px] text-[#8fd8ea]">O</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTeamFinisher}
              disabled={!syncReady}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                syncReady
                  ? 'bg-[#123342] hover:bg-[#19475c] border-[#7eeeff] text-[#e6fcff]'
                  : 'bg-[#141a25] border-white/10 text-[#6e7789] cursor-not-allowed'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Team Finisher
              <span className="font-mono-tabular text-[10px]">G</span>
            </button>

            <button
              type="button"
              onClick={onFusionOverdrive}
              disabled={!fusionReady}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                fusionReady
                  ? 'bg-[#3b2c12] hover:bg-[#4f3b18] border-[#ffe08a] text-[#fff4cc]'
                  : 'bg-[#141a25] border-white/10 text-[#6e7789] cursor-not-allowed'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Fusion
              <span className="font-mono-tabular text-[10px]">R</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
