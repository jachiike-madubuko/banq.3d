import { Flame, Sparkles, Zap } from 'lucide-react';
import {
  CHARACTER_CONFIGS,
  CombatHudSnapshot,
  ELEMENT_CONFIGS,
  getTrickTierAccentHex,
  getTrickTierLabel,
  TrickTier,
} from '../world/combatTypes';

interface TrickComboOverlayProps {
  combat: CombatHudSnapshot;
  ridingBike: boolean;
  inBossArenaMode: boolean;
}

const TIER_STEPS: Array<{ tier: TrickTier; label: string; multText: string }> = [
  { tier: 1, label: 'T1', multText: '1.0×' },
  { tier: 2, label: 'T2', multText: '1.45×' },
  { tier: 3, label: 'T3', multText: '1.95×' },
  { tier: 4, label: 'T4', multText: '2.5×' },
];

/**
 * Dedicated Live Trick Combo Overlay:
 * - Appears whenever a trick combo is active (grinding rails, wall-riding, skate/inline flips,
 *   OR Hover Bike aerial maneuvers) or briefly flashing a newly banked combo score.
 * - Displays live trick point meter, depleting grace bar, escalating trick tier (Tier I–IV),
 *   live multiplier (x1–x8), exact engine-linked Combat Damage Multiplier (DMG x1.00 -> x2.50),
 *   and a rolling trick name ticker.
 * - Coexists cleanly with both Open-World HUD and Confined BossArenaMode HUD.
 */
export function TrickComboOverlay({
  combat,
  ridingBike,
  inBossArenaMode,
}: TrickComboOverlayProps) {
  if (combat.shellMode !== 'playing') return null;

  const isActiveCombo = combat.pendingComboPoints > 0;
  const isBankedFlash = !isActiveCombo && combat.comboBankedFlash > 0 && combat.currentTrickLabel.length > 0;
  const hasTransientLabel = !isActiveCombo && !isBankedFlash && combat.currentTrickLabel.length > 0;

  if (!isActiveCombo && !isBankedFlash && !hasTransientLabel) {
    return null;
  }

  const activeChar = CHARACTER_CONFIGS[combat.activeCharacter];
  const activeElem = ELEMENT_CONFIGS[combat.activeElement];
  const isBikeCombo = ridingBike || combat.comboSource === 'bike';
  const tierLabel = getTrickTierLabel(combat.comboTier);

  const baseAccent = isBikeCombo ? '#7eeeff' : activeElem.colorHex;
  const accentColor = isBankedFlash
    ? '#4ade80'
    : getTrickTierAccentHex(combat.comboTier, baseAccent);

  const projectedTotal = combat.pendingComboPoints * combat.comboMultiplier;
  const bonusDmgPct = Math.round((combat.comboDamageMult - 1) * 100);
  const gracePct = Math.max(0, Math.min(100, Math.round(combat.comboGraceRatio * 100)));

  const tierGlowShadow =
    !isActiveCombo
      ? '0 18px 40px rgba(0,0,0,0.45)'
      : combat.comboTier >= 4
        ? `0 0 28px ${accentColor}55, 0 14px 36px rgba(0,0,0,0.6)`
        : combat.comboTier === 3
          ? `0 0 20px ${accentColor}44, 0 12px 30px rgba(0,0,0,0.55)`
          : combat.comboTier === 2
            ? `0 0 14px ${accentColor}33, 0 10px 26px rgba(0,0,0,0.5)`
            : '0 10px 24px rgba(0,0,0,0.45)';

  return (
    <section
      aria-label="Live Trick Combo Meter"
      className={`pointer-events-none fixed z-20 transition-all duration-150 ${
        inBossArenaMode
          ? 'top-[96px] left-5 w-[min(332px,82vw)]'
          : 'top-[58px] left-1/2 -translate-x-1/2 w-[min(428px,88vw)]'
      }`}
    >
      <div
        className="rounded-xl bg-[#0d121c]/95 border overflow-hidden transition-shadow duration-150"
        style={{
          borderColor: `${accentColor}${combat.comboTier >= 3 && isActiveCombo ? 'cc' : '80'}`,
          boxShadow: tierGlowShadow,
        }}
      >
        {/* Top Meta Strip: Gear/Bike Source · Escalating Tier · Engine-Linked Combat Damage Bonus */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[#121826] border-b border-white/10">
          <div className="flex items-center gap-1.5 min-w-0">
            {isBikeCombo ? (
              <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
            )}
            <span className="font-mono-tabular text-[10px] font-semibold tracking-wider uppercase text-[#d8deea] truncate">
              {isBikeCombo ? 'HOVER BIKE AERIAL' : activeChar.gearName}
            </span>
            {isActiveCombo && (
              <span
                className="font-mono-tabular text-[10px] font-bold tracking-wider uppercase whitespace-nowrap"
                style={{ color: accentColor }}
              >
                · T{combat.comboTier} {tierLabel}
              </span>
            )}
          </div>

          {isActiveCombo && (
            <div
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono-tabular text-[10px] font-bold whitespace-nowrap shrink-0 border"
              style={{
                backgroundColor: bonusDmgPct > 0 ? `${accentColor}1f` : 'rgba(255,255,255,0.04)',
                borderColor: bonusDmgPct > 0 ? `${accentColor}75` : 'rgba(255,255,255,0.1)',
                color: bonusDmgPct > 0 ? accentColor : '#9aa3b5',
              }}
            >
              <Flame
                className="w-3 h-3 shrink-0"
                style={{ color: bonusDmgPct > 0 ? accentColor : '#8a94a8' }}
              />
              <span>DMG ×{combat.comboDamageMult.toFixed(2)}</span>
              {bonusDmgPct > 0 && (
                <span className="text-[9px] text-[#f7f4ec]/90">+{bonusDmgPct}%</span>
              )}
            </div>
          )}
        </div>

        {/* Main Kinetic Trick Headline + Multiplier + Live Point Meter */}
        <div className="px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p
                className="font-display text-sm sm:text-base font-bold tracking-wider uppercase truncate"
                style={{ color: accentColor }}
              >
                {combat.currentTrickLabel || 'TRICK CHAIN'}
              </p>
              {isActiveCombo ? (
                <div className="flex items-baseline gap-2 mt-0.5 font-mono-tabular">
                  <span className="text-xs text-[#b5bece]">
                    {combat.pendingComboPoints.toLocaleString()} PTS
                  </span>
                  <span className="text-[11px] text-[#7c8599]">→</span>
                  <span className="text-sm font-bold text-[#f7f4ec]">
                    {projectedTotal.toLocaleString()}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] font-mono-tabular text-[#9ce6b0] mt-0.5">
                  {isBankedFlash
                    ? 'COMBO BANKED · BINDING CHARGED'
                    : 'CHAIN RAILS OR FLIPS TO BUILD DMG'}
                </p>
              )}
            </div>

            {isActiveCombo && (
              <div
                className="flex flex-col items-center justify-center rounded-lg px-2.5 py-1 border shrink-0"
                style={{
                  backgroundColor: `${accentColor}1c`,
                  borderColor: `${accentColor}88`,
                }}
              >
                <span
                  className="font-display text-lg font-extrabold leading-none font-mono-tabular"
                  style={{ color: accentColor }}
                >
                  ×{combat.comboMultiplier}
                </span>
                <span className="font-mono-tabular text-[9px] tracking-wider uppercase text-[#d8deea] mt-0.5">
                  MULT
                </span>
              </div>
            )}
          </div>

          {/* 4-Tier Damage Jump Ladder (T1 -> T4 Apex 2.50x) */}
          {isActiveCombo && (
            <div className="mt-2 grid grid-cols-4 gap-1">
              {TIER_STEPS.map((step) => {
                const reached = combat.comboTier >= step.tier;
                const isCurrent = combat.comboTier === step.tier;
                const stepColor = getTrickTierAccentHex(step.tier, baseAccent);
                return (
                  <div
                    key={step.tier}
                    className="flex items-center justify-between px-1.5 py-0.5 rounded-sm border font-mono-tabular text-[9px] tracking-wider whitespace-nowrap"
                    style={{
                      backgroundColor: reached ? `${stepColor}24` : 'rgba(20,26,38,0.75)',
                      borderColor: isCurrent
                        ? `${stepColor}cc`
                        : reached
                          ? `${stepColor}55`
                          : 'rgba(255,255,255,0.08)',
                      color: reached ? '#f7f4ec' : '#6e778b',
                    }}
                  >
                    <span className="font-bold" style={reached ? { color: stepColor } : undefined}>
                      {step.label}
                    </span>
                    <span>{step.multText}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Combo Grace Timer Bar */}
          {isActiveCombo && (
            <div className="mt-2 h-1.5 w-full rounded-sm bg-[#1a2232] overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${gracePct}%`,
                  backgroundColor: accentColor,
                }}
              />
            </div>
          )}

          {/* Rolling Trick Name Ticker */}
          {isActiveCombo && combat.trickFeed.length > 1 && (
            <div className="mt-2 pt-1.5 border-t border-white/8 flex items-center gap-1.5 overflow-hidden">
              <span className="font-mono-tabular text-[9px] uppercase tracking-wider text-[#7f889c] shrink-0">
                CHAIN
              </span>
              <p className="font-mono-tabular text-[10px] tracking-wider uppercase text-[#c7cfde] truncate">
                {combat.trickFeed.slice(1).join('  ·  ')}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
