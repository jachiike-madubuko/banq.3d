import {
  Compass,
  Home,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CHARACTER_CONFIGS, CombatHudSnapshot, ELEMENT_CONFIGS } from '../world/combatTypes';

interface GameModalsProps {
  combat: CombatHudSnapshot;
  audioOn: boolean;
  onResume: () => void;
  onRestartTrial: () => void;
  onContinueFreeride: () => void;
  onToggleAudio: () => void;
  onToggleSfx: () => void;
  onReturnTitle: () => void;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameModals({
  combat,
  audioOn,
  onResume,
  onRestartTrial,
  onContinueFreeride,
  onToggleAudio,
  onToggleSfx,
  onReturnTitle,
}: GameModalsProps) {
  if (
    combat.shellMode !== 'paused' &&
    combat.shellMode !== 'victory' &&
    combat.shellMode !== 'defeat'
  ) {
    return null;
  }

  const charCfg = CHARACTER_CONFIGS[combat.activeCharacter];
  const elemCfg = ELEMENT_CONFIGS[combat.activeElement];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090d14]/82 px-4">
      <div className="w-full max-w-md rounded-xl bg-[#0f141d] border border-white/14 p-6 text-[#f4f1ea] shadow-2xl">
        {combat.shellMode === 'paused' && (
          <>
            <p className="text-[11px] font-mono-tabular uppercase tracking-widest text-[#e8b84b]">
              Simulation Paused
            </p>
            <h2 className="font-display text-2xl font-semibold mt-1">
              BANQ · Convergence
            </h2>
            <p className="text-xs text-[#aeb5c5] mt-1">
              Active Fighter: {charCfg.name} ({charCfg.gearName}) · {elemCfg.shortLabel}
            </p>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full h-10 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume (Esc)
              </button>

              <button
                type="button"
                onClick={onRestartTrial}
                className="w-full h-10 rounded-lg bg-[#192130] hover:bg-[#232e42] border border-white/12 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Swords className="w-4 h-4 text-[#e8b84b]" />
                {combat.trialActive ? 'Restart Colosseum Trial' : 'Start 5-Wave Colosseum Trial'}
              </button>

              {combat.trialActive && (
                <button
                  type="button"
                  onClick={onContinueFreeride}
                  className="w-full h-10 rounded-lg bg-[#192130] hover:bg-[#232e42] border border-white/12 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#7eeeff]" />
                  Exit Trial to Freeride
                </button>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="h-9 rounded-lg bg-[#141b28] hover:bg-[#1e2738] border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {audioOn ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#e8b84b]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#8a92a4]" />
                  )}
                  Music: {audioOn ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className="h-9 rounded-lg bg-[#141b28] hover:bg-[#1e2738] border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {!combat.sfxMuted ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#7eeeff]" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#8a92a4]" />
                  )}
                  SFX: {!combat.sfxMuted ? 'On' : 'Muted'}
                </button>
              </div>

              <button
                type="button"
                onClick={onReturnTitle}
                className="w-full h-9 rounded-lg bg-transparent hover:bg-white/6 border border-white/10 text-xs text-[#b7becd] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                Return to Title Screen
              </button>
            </div>
          </>
        )}

        {combat.shellMode === 'victory' && (
          <>
            <div className="flex items-center gap-2 text-[#e8b84b]">
              <Trophy className="w-5 h-5" />
              <span className="text-xs font-mono-tabular uppercase tracking-widest">
                Colosseum Trial Cleared
              </span>
            </div>
            <h2 className="font-display text-2xl font-semibold mt-1">
              Convergence Victory
            </h2>
            <p className="text-xs text-[#aeb5c5] mt-1">
              The Resonance Colossus has fallen across all 5 waves.
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-[#151c29] border border-white/10 p-3.5 font-mono-tabular">
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Total Score</dt>
                <dd className="text-lg font-semibold text-[#e8b84b]">
                  {combat.totalScore.toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Best Trick Combo</dt>
                <dd className="text-lg font-semibold text-[#7eeeff]">
                  {combat.bestCombo.toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Clear Time</dt>
                <dd className="text-sm text-[#f4f1ea]">{formatSec(combat.trialElapsedSec)}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Constructs Cleared</dt>
                <dd className="text-sm text-[#f4f1ea]">{combat.enemiesDefeated}</dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onRestartTrial}
                className="w-full h-10 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Trial Again
              </button>
              <button
                type="button"
                onClick={onContinueFreeride}
                className="w-full h-10 rounded-lg bg-[#192130] hover:bg-[#232e42] border border-white/12 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#7eeeff]" />
                Continue Open-World Freeride
              </button>
            </div>
          </>
        )}

        {combat.shellMode === 'defeat' && (
          <>
            <p className="text-[11px] font-mono-tabular uppercase tracking-widest text-[#ef4444]">
              Binding Desync · Wave {combat.waveIndex}
            </p>
            <h2 className="font-display text-2xl font-semibold mt-1">
              Arena Defeat
            </h2>
            <p className="text-xs text-[#aeb5c5] mt-1">
              Chain rail grinds and wall-jumps to dodge enemy shockwaves and refill Fusion charge.
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-lg bg-[#151c29] border border-white/10 p-3.5 font-mono-tabular">
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Score</dt>
                <dd className="text-lg font-semibold text-[#e8b84b]">
                  {combat.totalScore.toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase text-[#8f97a8]">Best Combo</dt>
                <dd className="text-lg font-semibold text-[#7eeeff]">
                  {combat.bestCombo.toLocaleString()}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={onRestartTrial}
                className="w-full h-10 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Colosseum Trial
              </button>
              <button
                type="button"
                onClick={onContinueFreeride}
                className="w-full h-10 rounded-lg bg-[#192130] hover:bg-[#232e42] border border-white/12 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#7eeeff]" />
                Return to Freeride
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
