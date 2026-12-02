import { AlertTriangle, Flame, RotateCw, ShieldAlert, Sparkles, Zap } from 'lucide-react';
import {
  CHARACTER_CONFIGS,
  CombatHudSnapshot,
  ELEMENT_CONFIGS,
  getTrickTierAccentHex,
  getTrickTierLabel,
  TrickTier,
} from '../world/combatTypes';
import {
  LAYER_ACCENT_HEX,
  SENTENCE_WORD_LABELS,
  SENTENCE_WORD_ORDER,
  SURFACE_CLASS_LABELS,
} from '../world/traversalTuning';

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
 * Dedicated Live Trick Combo, Movement Sentence, Space-Hold Trick Mode,
 * Landing Grade & Incoming Projectile Parry Overlay.
 */
export function TrickComboOverlay({
  combat,
  ridingBike,
  inBossArenaMode,
}: TrickComboOverlayProps) {
  if (combat.shellMode !== 'playing') return null;

  const isActiveCombo = combat.pendingComboPoints > 0;
  const isBailFlash = combat.bailFlash > 0 && combat.bailMessage.length > 0;
  const hasSentenceBanner = combat.sentenceFlashBanner.length > 0;
  const hasLandingBanner =
    !isBailFlash && combat.landingGradeTimer > 0 && combat.lastLandingGrade !== null;
  const isBankedFlash =
    !isActiveCombo && !isBailFlash && combat.comboBankedFlash > 0 && combat.currentTrickLabel.length > 0;
  const hasTransientLabel =
    !isActiveCombo && !isBailFlash && !isBankedFlash && combat.currentTrickLabel.length > 0;
  const isTrickMode = combat.trickModeActive;
  const incoming = combat.incomingProjectile;

  const showMainCard =
    isActiveCombo ||
    isBailFlash ||
    isBankedFlash ||
    hasTransientLabel ||
    isTrickMode ||
    hasSentenceBanner ||
    hasLandingBanner;

  if (!showMainCard && !incoming) {
    return null;
  }

  const activeChar = CHARACTER_CONFIGS[combat.activeCharacter];
  const activeElem = ELEMENT_CONFIGS[combat.activeElement];
  const isBikeCombo = ridingBike || combat.comboSource === 'bike';
  const tierLabel = getTrickTierLabel(combat.comboTier);
  const layerAccent = LAYER_ACCENT_HEX[combat.currentLayer];
  const surfaceLabel = combat.activeSurfaceClass
    ? SURFACE_CLASS_LABELS[combat.activeSurfaceClass]
    : null;
  const hasAnySentenceStep = SENTENCE_WORD_ORDER.some((w) => combat.sentenceSteps[w]);

  const baseAccent = isBikeCombo ? '#7eeeff' : activeElem.colorHex;
  const accentColor = isBailFlash
    ? '#ef4444'
    : hasSentenceBanner
      ? '#ffd86b'
      : isBankedFlash
        ? '#4ade80'
        : getTrickTierAccentHex(combat.comboTier, baseAccent);

  const projectedTotal = combat.pendingComboPoints * combat.comboMultiplier;
  const bonusDmgPct = Math.round((combat.comboDamageMult - 1) * 100);
  const gracePct = Math.max(0, Math.min(100, Math.round(combat.comboGraceRatio * 100)));

  const tierGlowShadow = isBailFlash
    ? '0 0 26px rgba(239,68,68,0.45), 0 14px 34px rgba(0,0,0,0.6)'
    : hasSentenceBanner
      ? '0 0 26px rgba(255,216,107,0.45), 0 14px 34px rgba(0,0,0,0.6)'
      : !isActiveCombo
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
      aria-label="Live Trick Combo and Parry Meter"
      className={`pointer-events-none fixed z-20 flex flex-col gap-2 transition-all duration-150 ${
        inBossArenaMode
          ? 'top-[96px] left-5 w-[min(358px,84vw)]'
          : 'top-[58px] left-1/2 -translate-x-1/2 w-[min(468px,90vw)]'
      }`}
    >
      {/* High-Visibility Incoming Enemy Projectile Parry Cue */}
      {incoming && (
        <div
          className="rounded-lg px-3.5 py-1.5 border flex items-center justify-between gap-3 bg-[#10131c]/95 shadow-lg"
          style={{
            borderColor: incoming.parryReady ? '#ffe08a' : '#ff5e5e',
            boxShadow: incoming.parryReady
              ? '0 0 22px rgba(255,224,138,0.42), 0 8px 24px rgba(0,0,0,0.55)'
              : '0 0 16px rgba(255,94,94,0.32), 0 8px 20px rgba(0,0,0,0.5)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert
              className="w-4 h-4 shrink-0"
              style={{ color: incoming.parryReady ? '#ffe08a' : '#ff6b6b' }}
            />
            <span
              className="font-mono-tabular text-[11px] font-bold tracking-wider uppercase truncate"
              style={{ color: incoming.parryReady ? '#ffe08a' : '#ff8c8c' }}
            >
              {incoming.parryReady ? 'PARRY WINDOW · PRESS X' : 'INCOMING BOLT'}
            </span>
          </div>
          <span className="font-mono-tabular text-[11px] font-semibold tracking-wider text-[#f7f4ec] whitespace-nowrap shrink-0">
            {incoming.distanceM.toFixed(1)}m · DODGE / PARRY (X)
          </span>
        </div>
      )}

      {showMainCard && (
        <div
          className="rounded-xl bg-[#0d121c]/95 border overflow-hidden transition-shadow duration-150"
          style={{
            borderColor: isBailFlash
              ? '#ef4444'
              : hasSentenceBanner
                ? '#ffd86b'
                : `${accentColor}${combat.comboTier >= 3 && isActiveCombo ? 'cc' : '80'}`,
            boxShadow: tierGlowShadow,
          }}
        >
          {/* Top Meta Strip: Gear/Bike Source · Vertical Layer · Surface Class · Combat DMG Bonus */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 bg-[#121826] border-b border-white/10">
            <div className="flex items-center gap-1.5 min-w-0">
              {isBailFlash ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#ef4444]" />
              ) : isTrickMode ? (
                <RotateCw className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
              ) : isBikeCombo ? (
                <Zap className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
              )}
              <span className="font-mono-tabular text-[10px] font-semibold tracking-wider uppercase text-[#d8deea] truncate">
                {isBailFlash
                  ? 'COMBO BAIL'
                  : isTrickMode
                    ? combat.trickModeContext === 'rail'
                      ? 'RAIL TRICK MODE'
                      : 'AIR TRICK + GLIDE'
                    : surfaceLabel
                      ? surfaceLabel
                      : isBikeCombo
                        ? 'HOVER BIKE AERIAL'
                        : activeChar.gearName}
              </span>
              <span
                className="font-mono-tabular text-[10px] font-bold tracking-wider uppercase whitespace-nowrap"
                style={{ color: layerAccent }}
              >
                · {combat.currentLayerLabel}
              </span>
              {combat.godFlowActive && (
                <span className="font-mono-tabular text-[10px] font-bold tracking-wider uppercase text-[#7eeeff] whitespace-nowrap">
                  · GOD FLOW
                </span>
              )}
            </div>

            {isActiveCombo && !isBailFlash && (
              <div
                className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-bold whitespace-nowrap shrink-0"
                style={{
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
                  {isBailFlash
                    ? combat.bailMessage
                    : hasSentenceBanner
                      ? combat.sentenceFlashBanner
                      : combat.currentTrickLabel ||
                        (isTrickMode
                          ? combat.activeRotationLabel || 'TRICK STANCE READY'
                          : 'TRICK CHAIN')}
                </p>

                {isBailFlash ? (
                  <p className="text-[11px] font-mono-tabular text-[#fca5a5] mt-0.5">
                    RELEASE SPACE BEFORE TOUCHDOWN · PRESS X MID-AIR TO PARRY
                  </p>
                ) : isActiveCombo ? (
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mt-0.5 font-mono-tabular">
                    <span className="text-xs text-[#b5bece]">
                      {combat.pendingComboPoints.toLocaleString()} PTS
                    </span>
                    <span className="text-[11px] text-[#7c8599]">→</span>
                    <span className="text-sm font-bold text-[#f7f4ec]">
                      {projectedTotal.toLocaleString()}
                    </span>
                    <span
                      className="text-[10px] font-bold tracking-wider uppercase"
                      style={{ color: accentColor }}
                    >
                      · T{combat.comboTier} {tierLabel}
                    </span>
                    {combat.transferChainCount > 0 && (
                      <span className="text-[10px] font-semibold tracking-wider uppercase text-[#7eeeff]">
                        · TRANSFER ×{combat.transferChainCount}
                      </span>
                    )}
                    {combat.lastTrickInput && (
                      <span className="text-[10px] tracking-wider uppercase text-[#e8c170]">
                        · {combat.lastTrickInput}
                      </span>
                    )}
                  </div>
                ) : (
                  <p
                    className="text-[11px] font-mono-tabular mt-0.5 uppercase tracking-wider"
                    style={{
                      color:
                        hasLandingBanner && combat.lastLandingGrade === 'sketchy'
                          ? '#f5b963'
                          : '#9ce6b0',
                    }}
                  >
                    {hasSentenceBanner
                      ? `MOVEMENT SENTENCES COMPLETED: ${combat.sentenceCompletedCount}`
                      : hasLandingBanner
                        ? combat.lastLandingGrade === 'clean'
                          ? 'CLEAN LANDING · FLOW PRESERVED'
                          : 'SKETCHY LANDING · RECOVERY DIP'
                        : isBankedFlash
                          ? 'COMBO BANKED · BINDING CHARGED'
                          : isTrickMode
                            ? 'HOLD SPACE · PRESS J K L I N FOR TRICKS & CHORDS'
                            : 'CHAIN RAILS, WIRES & ROOF BOUNCES TO BUILD DMG'}
                  </p>
                )}
              </div>

              {isActiveCombo && !isBailFlash && (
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

            {/* 6-Word Traversal City Movement Sentence Progress Strip */}
            {(hasAnySentenceStep || hasSentenceBanner) && !isBailFlash && (
              <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-1 font-mono-tabular text-[9px] tracking-wider uppercase">
                {SENTENCE_WORD_ORDER.map((word, idx) => {
                  const done = combat.sentenceSteps[word] || hasSentenceBanner;
                  return (
                    <span
                      key={word}
                      className="whitespace-nowrap"
                      style={{ color: done ? '#e8c170' : '#5e677a' }}
                    >
                      {SENTENCE_WORD_LABELS[word]}
                      {idx < SENTENCE_WORD_ORDER.length - 1 && (
                        <span className="text-[#414a5b] ml-1">·</span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Live Space-Hold Trick Mode Strip: Rotation Status + Unboxed Key Legend */}
            {isTrickMode && !isBailFlash && (
              <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tabular text-[10px] tracking-wider">
                <span className="text-[#f3d189] font-semibold uppercase">
                  {combat.activeRotationLabel ||
                    (combat.trickModeContext === 'rail'
                      ? 'RAIL STANCE LOCKED'
                      : 'GLIDE · WASD FLIP / SPIN')}
                </span>
                <span className="text-[#aeb8ca] uppercase">
                  J K L I N (CHORDS) · {combat.trickModeContext === 'air' ? 'RELEASE SPACE TO LAND' : 'TAP SPACE TO LAUNCH'}
                </span>
              </div>
            )}

            {/* 4-Tier Damage Jump Ladder (T1 -> T4 Apex 2.50x) */}
            {isActiveCombo && !isBailFlash && (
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
            {isActiveCombo && !isBailFlash && (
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
            {isActiveCombo && !isBailFlash && combat.trickFeed.length > 1 && (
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
      )}
    </section>
  );
}

