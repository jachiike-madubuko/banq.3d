import { ArrowLeftRight, Flame, Shield, Sparkles, Swords, Users, Zap } from 'lucide-react';
import {
  CHARACTER_CONFIGS,
  CombatHudSnapshot,
  ELEMENT_CONFIGS,
  ElementStanceId,
} from '../world/combatTypes';

interface CombatHudProps {
  combat: CombatHudSnapshot;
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
}

/**
 * Low-occlusion Gameplay HUD:
 * - Zero backdrop-filter over WebGL, zero pulsing dots, zero static pill clutter.
 * - Bottom-Left: Active Fighter card + prominent one-click Switch to Zeferra/Dante button +
 *   canon Dual-Element stance buttons + crisp HP & Binding Resonance bars.
 * - Top-Center: Dynamic Trick Combo Callout & Boss Health / Wave Banner.
 * - Bottom-Right: Compact clickable combat & Colosseum Trial controls.
 */
export function CombatHud({
  combat,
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
}: CombatHudProps) {
  // Yield cleanly to the dedicated BossArenaMode HUD when a boss encounter is active
  if (combat.shellMode !== 'playing' || combat.bossArenaActive) return null;

  const activeChar = CHARACTER_CONFIGS[combat.activeCharacter];
  const otherChar = CHARACTER_CONFIGS[combat.activeCharacter === 'dante' ? 'zeferra' : 'dante'];
  const activeElem = ELEMENT_CONFIGS[combat.activeElement];
  const hpPct = Math.max(0, Math.min(100, (combat.hp / combat.maxHp) * 100));
  const fusionReady = combat.bindingCharge >= 100;

  return (
    <>
      {/* TOP-CENTER: Wave / Boss Bar & Dynamic Trick Combo Callout */}
      <div className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[min(460px,78vw)]">
        {/* Boss Health Bar (Wave 5 Resonance Colossus) */}
        {combat.boss && (
          <div className="w-[min(420px,72vw)] rounded-lg bg-[#0d121a]/92 border border-[#e8b84b]/45 px-4 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-semibold tracking-wide text-[#f7f3ea]">
                {combat.boss.name}
              </span>
              <span className="font-mono-tabular text-[11px] text-[#e8b84b]">
                {combat.boss.hp} / {combat.boss.maxHp}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-sm bg-[#1c2331] overflow-hidden">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${Math.max(0, (combat.boss.hp / combat.boss.maxHp) * 100)}%`,
                  backgroundColor: ELEMENT_CONFIGS[combat.boss.phaseElement].colorHex,
                }}
              />
            </div>
          </div>
        )}

        {/* Active Wave Banner */}
        {combat.waveBanner && (
          <div className="rounded-lg bg-[#0d121a]/92 border border-[#e8b84b]/55 px-5 py-2 text-center">
            <p className="font-display text-sm font-semibold tracking-widest text-[#fff2cc] whitespace-nowrap">
              {combat.waveBanner}
            </p>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Active Fighter + Switch to Zeferra/Dante Button + Canon Element Stances + HP/Fusion */}
      <div className="pointer-events-none fixed bottom-4 left-5 z-20 w-[min(320px,84vw)]">
        <div className="pointer-events-auto rounded-xl bg-[#0e131c]/92 border border-white/14 p-3.5 space-y-2.5 shadow-2xl">
          {/* Header Row: Active Fighter & Prominent Switch Character Button */}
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
              <p className="text-[11px] text-[#a9b2c4] truncate">
                {ridingBike
                  ? 'Hover Bike'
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
              Switch to {otherChar.name}
              <span className="font-mono-tabular text-[10px] text-[#9aa3b5]">(C)</span>
            </button>
          </div>

          {/* Canon Dual-Element Stance Switcher (Dante: Fire/AI ↔ Water/Nano; Zeferra: Air/Quantum ↔ Earth/Chain) */}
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

          {/* HP Bar + Binding Resonance Fusion Meter */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <span className="text-[#c5cbd8] flex items-center gap-1">
                HP
                {combat.shieldActive && (
                  <Shield className="w-3 h-3 text-[#78c86e]" />
                )}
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

          {/* Canon 3-Person Tournament Squad Support Strip */}
          {!inMyceliumRave && combat.squadMembers.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="inline-flex items-center gap-1 text-[#aeb6c7] uppercase tracking-wider">
                  <Users className="w-3 h-3 text-[#e8b84b]" />
                  {combat.squadName}
                </span>
                <span className="text-[#7c8599]">AUTO-SUPPORT</span>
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

      {/* BOTTOM-RIGHT: Compact Combat Skills & Colosseum Arena Trial Trigger */}
      {!inMyceliumRave && !ridingBike && (
        <div className="pointer-events-none fixed bottom-4 right-5 z-20 flex flex-col items-end gap-2">
          {/* Colosseum Trial & Direct Boss Arena Mode Triggers */}
          {combat.inColosseumZone && !combat.trialActive && (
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

          {/* Combat Action Strip */}
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-[#0e131c]/92 border border-white/14 p-2 shadow-2xl">
            <button
              type="button"
              onClick={onPrimaryAttack}
              className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
              Strike
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">LMB</span>
            </button>

            <button
              type="button"
              onClick={onTechSkill}
              disabled={combat.skillCooldown > 0}
              className="h-9 px-3 rounded-lg bg-[#192131] hover:bg-[#232f44] disabled:opacity-55 border border-white/12 text-xs font-medium text-[#f4f1ea] flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" style={{ color: activeElem.colorHex }} />
              {combat.skillCooldown > 0
                ? `${combat.skillCooldown.toFixed(1)}s`
                : activeElem.techName}
              <span className="font-mono-tabular text-[10px] text-[#959eb0]">RMB</span>
            </button>

            <button
              type="button"
              onClick={onFusionOverdrive}
              disabled={!fusionReady}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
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
