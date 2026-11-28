import { ArrowRight, Flame, Play, Swords, Wind } from 'lucide-react';
import { useEffect } from 'react';
import { CHARACTER_CONFIGS, CharacterId } from '../world/combatTypes';

interface TitleScreenProps {
  selectedStarter: CharacterId;
  onSelectStarter: (char: CharacterId) => void;
  onEnterWorld: (startTrial: boolean) => void;
}

/**
 * Full-bleed atmospheric Title Screen rendered directly over the live 3D Colosseum orbit.
 * Keeps generous calm sky/arena negative space, bespoke inline SVG title emblem,
 * Dante vs Zeferra gear pick, and zero modal card chrome or CSS backdrop-filter.
 */
export function TitleScreen({
  selectedStarter,
  onSelectStarter,
  onEnterWorld,
}: TitleScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onEnterWorld(false);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        onSelectStarter('dante');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        onSelectStarter('zeferra');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onEnterWorld, onSelectStarter]);

  const dante = CHARACTER_CONFIGS.dante;
  const zeferra = CHARACTER_CONFIGS.zeferra;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle left-edge readability gradient only — leaves >65% of live 3D arena unobstructed */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-[min(560px,88vw)]"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,15,23,0.88) 0%, rgba(11,15,23,0.58) 62%, rgba(11,15,23,0) 100%)',
        }}
      />

      {/* Top Left: Bespoke Inline SVG Title Lockup */}
      <div className="relative z-10 max-w-lg pt-2">
        <svg
          viewBox="0 0 460 118"
          className="w-[320px] sm:w-[410px] h-auto select-none"
          aria-label="BANQ: Convergence"
        >
          <defs>
            <linearGradient id="banqGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fff3d1" />
              <stop offset="52%" stopColor="#e8b84b" />
              <stop offset="100%" stopColor="#7eeeff" />
            </linearGradient>
          </defs>
          {/* Atomic twin-orbit emblem */}
          <g transform="translate(36, 46)">
            <ellipse
              cx="0"
              cy="0"
              rx="26"
              ry="10"
              fill="none"
              stroke="#ff6b35"
              strokeWidth="2.2"
              transform="rotate(-28)"
            />
            <ellipse
              cx="0"
              cy="0"
              rx="26"
              ry="10"
              fill="none"
              stroke="#7eeeff"
              strokeWidth="2.2"
              transform="rotate(28)"
            />
            <circle cx="0" cy="0" r="6.5" fill="url(#banqGold)" />
          </g>
          <text
            x="80"
            y="60"
            fill="url(#banqGold)"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="700"
            fontSize="52"
            letterSpacing="10"
          >
            BANQ
          </text>
          <line x1="82" y1="74" x2="368" y2="74" stroke="#e8b84b" strokeOpacity="0.45" strokeWidth="1.2" />
          <text
            x="82"
            y="96"
            fill="#d7dce8"
            fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
            fontWeight="600"
            fontSize="13.5"
            letterSpacing="5.5"
          >
            CONVERGENCE · ARENA &amp; STREET
          </text>
        </svg>

        <p className="mt-3 text-sm text-[#cdd3e0] max-w-md leading-relaxed">
          Carve grind rails, chain wall-jumps, and switch live between{' '}
          <span className="text-[#ff8f5c] font-medium">Dante</span> and{' '}
          <span className="text-[#7eeeff] font-medium">Zeferra</span> to wield canon elemental-tech
          powers across the Battle Colosseum and the four BANQ nations.
        </p>

        {/* Starter Character Selection */}
        <div className="pointer-events-auto mt-6 grid grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => onSelectStarter('dante')}
            className={`text-left rounded-lg px-3.5 py-3 border transition-colors cursor-pointer ${
              selectedStarter === 'dante'
                ? 'bg-[#1f1716]/94 border-[#ff6b35] text-[#f7f3ea]'
                : 'bg-[#0e131c]/88 border-white/14 text-[#b7becd] hover:border-white/30'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold tracking-wide">
                {dante.name}
              </span>
              <Flame className="w-4 h-4 text-[#ff6b35]" />
            </div>
            <p className="text-[11px] font-medium text-[#ffad7d] mt-1">{dante.gearName}</p>
            <p className="text-[11px] text-[#a5adb9] mt-0.5">Fire / AI · Water / Nano</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectStarter('zeferra')}
            className={`text-left rounded-lg px-3.5 py-3 border transition-colors cursor-pointer ${
              selectedStarter === 'zeferra'
                ? 'bg-[#121e2b]/94 border-[#7eeeff] text-[#f7f3ea]'
                : 'bg-[#0e131c]/88 border-white/14 text-[#b7becd] hover:border-white/30'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-semibold tracking-wide">
                {zeferra.name}
              </span>
              <Wind className="w-4 h-4 text-[#7eeeff]" />
            </div>
            <p className="text-[11px] font-medium text-[#9aeaff] mt-1">{zeferra.gearName}</p>
            <p className="text-[11px] text-[#a5adb9] mt-0.5">Air / Quantum · Earth / Chain</p>
          </button>
        </div>

        {/* Primary Action CTAs */}
        <div className="pointer-events-auto mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onEnterWorld(true)}
            className="inline-flex items-center gap-2.5 h-11 px-6 rounded-lg bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d] font-semibold text-sm tracking-wide transition-colors cursor-pointer"
          >
            <Swords className="w-4 h-4" />
            Enter Colosseum Trial
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onEnterWorld(false)}
            className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#101622]/92 hover:bg-[#1a2436] border border-white/18 text-[#f4f1ea] font-medium text-sm transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#e8b84b]" />
            Open-World Freeride
          </button>
        </div>
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-3 text-[11px] font-mono-tabular text-[#c8cedb]">
        <span>
          WASD Carve · Space Ollie / Wall-Jump · E Rail Grind / Trick · C Switch Dante/Zeferra · Q Switch Element · LMB Strike · RMB Tech Skill · R Fusion
        </span>
        <span className="text-[#e8b84b]">PRESS ENTER TO START</span>
      </div>
    </div>
  );
}
