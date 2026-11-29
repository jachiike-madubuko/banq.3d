import { ArrowLeftRight, Crosshair, Flame, Shield, Sparkles, Swords, Users, Zap } from 'lucide-react';
import {
  CHARACTER_CONFIGS,
  CombatHudSnapshot,
  ELEMENT_CONFIGS,
  ElementStanceId,
} from '../world/combatTypes';
import { ProgressionHudSnapshot } from '../world/progressionSystem';

interface CombatHudProps {
  combat: CombatHudSnapshot;
  progression: ProgressionHudSnapshot;
  storyBanner?: string;
  speedKmh: number;
  ridingBike: boolean;
  inMyceliumRave: boolean;
  onSwitchCharacter: () => void;
  onSelectElement: (stance: ElementStanceId) => void;
  onStartTrial: () => void;
  onStartBossDuel: () => void;
  onPrimaryAttack: () => void;
  onTechSkill: () => void;
  onFusionOverdrive: () => void;
  onTeamFinisher: () => void;
  onToggleLockOn: () => void;
  onCycleLockTarget: () => void;
  onChallengeRival: (crewId: string) => void;
}

/**
 * Low-occlusion Gameplay HUD:
 * - Zero backdrop-filter over WebGL, zero pulsing dots, zero static pill clutter.
 * - Projected 2D Enemy Lock-On Reticle with rail-grind / wall-ride / bike indicators.
 * - Bottom-Left: Active Fighter card + Level/XP bar + Switch button + Dual-Element stances +
 *   HP, Binding Resonance, Squad Sync Gauge & 3-Person Squad Support Strip (even inside Sanctuaries).
 * - Top-Center: TeamComboPulse Callout, Level-Up, Story, & Wave Banners.
 * - Bottom-Right: Combat Action Strip (with Enemy Lock-On ON/OFF toggle & Next Target) +
 *   Contextual 3v3 Rival Crew Challenge prompt & Colosseum Arena triggers.
 */
export function CombatHud({
  combat,
  progression,
  storyBanner,
  speedKmh,
  ridingBike,
  inMyceliumRave,
  onSwitchCharacter,
  onSelectElement,
  onStartTrial,
  onStartBossDuel,
  onPrimaryAttack,
  onTechSkill,
  onFusionOverdrive,
  onTeamFinisher,
  onToggleLockOn,
  onCycleLockTarget,
  onChallengeRival,
}: CombatHudProps) {
  // Yield cleanly to the dedicated BossArenaMode HUD when a Boss or 3v3 Rival encounter is active
  if (combat.shellMode !== 'playing' || combat.bossArenaActive) return null;

  const activeChar = CHARACTER_CONFIGS[combat.activeCharacter];
  const otherChar = CHARACTER_CONFIGS[combat.activeCharacter === 'dante' ? 'zeferra' : 'dante'];
  const activeElem = ELEMENT_CONFIGS[combat.activeElement];
  const hpPct = Math.max(0, Math.min(100, (combat.hp / combat.maxHp) * 100));
  const xpPct = Math.max(
    0,
    Math.min(
      100,
      (progression.activeLeaderXp / Math.max(1, progression.activeLeaderXpToNext)) * 100,
    ),
  );
  const fusionReady = combat.bindingCharge >= 100;
  const syncReady = combat.squadSyncCharge >= 100;
  const callout = combat.teamComboCallout;
  const nearbyRival = combat.nearbyRivalPrompt;
  const locked = combat.enemyLockOn ? combat.lockedTarget : null;
  const showReticle =
    !inMyceliumRave &&
    locked !== null &&
    locked.inFront &&
    locked.screenX >= 0.04 &&
    locked.screenX <= 0.96 &&
    locked.screenY >= 0.08 &&
    locked.screenY <= 0.92;

  return (
    <>
      {/* 2D PROJECTED ENEMY LOCK-ON RETICLE */}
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
          <div className="mt-1 -translate-x-1/2 left-1/2 relative w-max max-w-[200px] rounded-md bg-[#0c111a]/92 border border-[#7eeeff]/55 px-2 py-1 text-center shadow-xl">
            <div className="flex items-center justify-center gap-1.5 font-mono-tabular text-[10px]">
              <span className="font-semibold text-[#f4f1ea] truncate max-w-[115px]">
                {locked.name}
              </span>
              <span className="text-[#7eeeff] shrink-0">{locked.distanceM}m</span>
            </div>
            <div className="mt-1 h-1 w-28 mx-auto rounded-xs bg-[#1b2333] overflow-hidden">
              <div
                className="h-full"
                style={{
                  width: `${Math.max(0, Math.min(100, (locked.hp / Math.max(1, locked.maxHp)) * 100))}%`,
                  backgroundColor: locked.colorHex,
                }}
              />
            </div>
            {locked.motionTag && (
              <p className="font-mono-tabular text-[9px] font-semibold uppercase tracking-wider text-[#ffe08a] mt-0.5 whitespace-nowrap">
                {locked.motionTag}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TOP-CENTER: TeamComboPulse Callout, Level-Up, Story, Stage & Wave Banners */}
      <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[min(520px,82vw)]">
        {callout && (
          <div
            className="rounded-lg bg-[#0d121a]/95 border px-4 py-2 text-center shadow-2xl"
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

        {progression.levelUpBanner && (
          <div className="rounded-lg bg-[#101824]/95 border border-[#7eeeff]/65 px-4 py-1.5 text-center shadow-xl">
            <p className="font-mono-tabular text-[11px] font-bold tracking-wider text-[#d9faff] whitespace-nowrap">
              {progression.levelUpBanner}
            </p>
          </div>
        )}

        {storyBanner && (
          <div className="rounded-lg bg-[#141720]/95 border border-[#e8b84b]/65 px-4 py-1.5 text-center shadow-xl">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#fff0c4] whitespace-nowrap">
              {storyBanner}
            </p>
          </div>
        )}

        {combat.waveBanner && (
          <div className="rounded-lg bg-[#0d121a]/92 border border-[#e8b84b]/55 px-5 py-2 text-center">
            <p className="font-display text-sm font-semibold tracking-widest text-[#fff2cc] whitespace-nowrap">
              {combat.waveBanner}
            </p>
          </div>
        )}

        {!callout && !progression.levelUpBanner && !storyBanner && combat.stageBanner && (
          <div className="rounded-lg bg-[#0d121a]/92 border border-white/18 px-4 py-1.5 text-center">
            <p className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#e8eef7] whitespace-nowrap">
              {combat.stageBanner}
            </p>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Active Fighter + Level/XP + Switch Character + Stances + HP / Binding / Squad Sync */}
      <div className="pointer-events-none fixed bottom-4 left-5 z-20 w-[min(324px,84vw)]">
        <div className="pointer-events-auto rounded-xl bg-[#0e131c]/92 border border-white/14 p-3.5 space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-base font-semibold tracking-wide text-[#f7f3ea] whitespace-nowrap">
                  {activeChar.name}
                </span>
                <span className="font-mono-tabular text-[11px] font-semibold text-[#e8b84b] whitespace-nowrap">
                  Lv.{progression.activeLeaderLevel}
                </span>
                <span className="font-mono-tabular text-[11px] text-[#aeb5c5] whitespace-nowrap">
                  {speedKmh} km/h
                </span>
              </div>
              <p className="text-[11px] text-[#a9b2c4] truncate">
                {inMyceliumRave
                  ? 'Sanctuary Floor · Squad Vibing'
                  : ridingBike
                    ? 'Hover Bike · V-Wing Squad Mounted'
                    : combat.railBoostActive ||
                        combat.rideState === 'grinding' ||
                        combat.rideState === 'wallriding'
                      ? `${activeChar.gearName} · RAIL BOOST 2.6×`
                      : activeChar.gearName}
              </p>
            </div>

            <button
              type="button"
              onClick={onSwitchCharacter}
              disabled={ridingBike}
              title="Switch active character between Dante and Zeferra (C)"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#1c2638] hover:bg-[#27354d] disabled:opacity-45 border border-white/18 text-xs font-semibold text-[#f7f3ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#e8b84b]" />
              {otherChar.name}
              <span className="font-mono-tabular text-[10px] text-[#9aa3b5]">(C)</span>
            </button>
          </div>

          {/* Compact Leader XP Bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1 rounded-xs bg-[#1c2330] overflow-hidden">
              <div
                className="h-full transition-all duration-150 bg-[#e8b84b]"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <span className="font-mono-tabular text-[10px] text-[#9ea7b8] whitespace-nowrap shrink-0">
              {progression.activeLeaderXp}/{progression.activeLeaderXpToNext} XP
            </span>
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
                  style={{
                    borderColor: isSelected ? cfg.colorHex : undefined,
                  }}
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
          </div>

          {/* Canon 3-Person Tournament Squad Support Strip (Active in Open World AND Sanctuaries) */}
          {combat.squadMembers.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="inline-flex items-center gap-1 text-[#aeb6c7] uppercase tracking-wider">
                  <Users className="w-3 h-3 text-[#e8b84b]" />
                  {combat.squadName}
                </span>
                <span className={syncReady ? 'text-[#7eeeff] font-bold' : 'text-[#7eeeff]'}>
                  {inMyceliumRave
                    ? 'IN SANCTUARY'
                    : syncReady
                      ? 'SYNC 100% (G)'
                      : `SYNC ${combat.squadSyncCharge}%`}
                </span>
              </div>
              {!inMyceliumRave && (
                <div className="h-1 w-full rounded-sm bg-[#1c2330] overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${combat.squadSyncCharge}%`,
                      backgroundColor: syncReady ? '#7eeeff' : '#38bdf8',
                    }}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5">
                {combat.squadMembers.map((ally) => {
                  const unitProg = progression.units.find((u) => u.unitId === ally.id);
                  return (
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
                        <span className="font-mono-tabular text-[9px] text-[#e8c170] shrink-0">
                          Lv.{unitProg?.level ?? 1}
                        </span>
                      </div>
                      <p
                        className="font-mono-tabular text-[9px] uppercase tracking-wider truncate mt-0.5"
                        style={{
                          color: ally.onBike
                            ? '#7eeeff'
                            : ally.activeFlash
                              ? ally.colorHex
                              : '#8892a6',
                        }}
                      >
                        {ally.statusLabel}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM-RIGHT: Combat Action Strip (Foot OR Hover Bike), Enemy Lock-On Toggle, Rival Crew & Colosseum Triggers */}
      {!inMyceliumRave && (
        <div className="pointer-events-none fixed bottom-4 right-5 z-20 flex flex-col items-end gap-2">
          {/* Rival Crew Defeated Progress + Contextual 3v3 Challenge Prompt */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            {nearbyRival && (
              <button
                type="button"
                onClick={() => onChallengeRival(nearbyRival.crewId)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#24141d] hover:bg-[#361c2a] border text-xs font-semibold text-[#ffe8f0] shadow-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{ borderColor: nearbyRival.accentHex }}
              >
                <Swords className="w-3.5 h-3.5" style={{ color: nearbyRival.accentHex }} />
                3v3 {nearbyRival.crewName}
                <span className="font-mono-tabular text-[10px] text-[#cbd5e1]">
                  {(['', 'TIER I', 'TIER II', 'TIER III', 'TIER IV'][nearbyRival.tier] ??
                    `TIER ${nearbyRival.tier}`)}{' '}
                  · {nearbyRival.distanceM}m
                </span>
              </button>
            )}
            <div className="h-7 px-2.5 rounded-md bg-[#0e131c]/90 border border-white/12 flex items-center gap-1.5 font-mono-tabular text-[10px] text-[#c5cbd8] whitespace-nowrap shrink-0">
              <Swords className="w-3 h-3 text-[#ff6b35]" />
              RIVALS {combat.rivalCrewsDefeated}/{combat.rivalCrewsTotal}
            </div>
          </div>

          {/* Colosseum Trial & Direct Boss Arena Mode Triggers */}
          {!ridingBike && combat.inColosseumZone && !combat.trialActive && (
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={onStartBossDuel}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#2a151b] hover:bg-[#3d1c24] border border-[#ff6b35]/65 text-[#ffe6db] text-xs font-semibold tracking-wide shadow-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-[#ff6b35]" />
                Boss Arena (Y)
              </button>
              <button
                type="button"
                onClick={onStartTrial}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] text-xs font-semibold tracking-wide shadow-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" />
                5-Wave Trial (T)
              </button>
            </div>
          )}

          {/* Combat Action Strip (Adapts cleanly for Foot vs Hover Bike + Enemy Lock-On Toggle) */}
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-[#0e131c]/92 border border-white/14 p-2 shadow-2xl">
            <button
              type="button"
              onClick={onToggleLockOn}
              title="Toggle Enemy Lock-On ON / OFF (L or Tab)"
              className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                combat.enemyLockOn
                  ? 'bg-[#173042] border-[#7eeeff]/75 text-[#e6fcff]'
                  : 'bg-[#161d2b] hover:bg-[#1f293d] border-white/12 text-[#a8b2c4]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5 text-[#7eeeff]" />
              {combat.enemyLockOn ? 'Lock: ON' : 'Lock: OFF'}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">L</span>
            </button>

            {combat.enemyLockOn && (
              <button
                type="button"
                onClick={onCycleLockTarget}
                title="Cycle Locked Enemy Target (O)"
                className="h-9 px-2 rounded-lg bg-[#162231] hover:bg-[#203247] border border-[#7eeeff]/40 text-xs font-medium text-[#d8f7ff] flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next
                <span className="font-mono-tabular text-[10px] text-[#8fd8ea]">O</span>
              </button>
            )}

            <button
              type="button"
              onClick={onPrimaryAttack}
              className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
              {ridingBike ? 'Bike Bolts' : 'Strike'}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">LMB</span>
            </button>

            {!ridingBike && (
              <button
                type="button"
                onClick={onTechSkill}
                disabled={combat.skillCooldown > 0}
                className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] disabled:opacity-55 border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
                {combat.skillCooldown > 0
                  ? `${combat.skillCooldown.toFixed(1)}s`
                  : activeElem.techName}
                <span className="font-mono-tabular text-[10px] text-[#959eb0]">RMB</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTeamFinisher}
              disabled={!syncReady}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
      )}
    </>
  );
}

