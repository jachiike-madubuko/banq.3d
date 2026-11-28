import {
  Download,
  Loader2,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { REGION_MUSIC_PROFILES } from '../canon/musicPrompts';
import { BANQ_REGIONS, REGION_ORDER, RegionId } from '../canon/wiki';
import { GeneratedRegionTrack } from '../world/audio';

interface MusicStudioDrawerProps {
  open: boolean;
  activeRegion: RegionId;
  audioOn: boolean;
  volume: number;
  preferLyria: boolean;
  generatedTracks: Partial<Record<RegionId, GeneratedRegionTrack>>;
  onClose: () => void;
  onToggleAudio: () => void;
  onVolumeChange: (v: number) => void;
  onTogglePreferLyria: (useLyria: boolean) => void;
  onTrackGenerated: (track: GeneratedRegionTrack) => void;
  onTravelRegion: (region: RegionId) => void;
}

export function MusicStudioDrawer({
  open,
  activeRegion,
  audioOn,
  volume,
  preferLyria,
  generatedTracks,
  onClose,
  onToggleAudio,
  onVolumeChange,
  onTogglePreferLyria,
  onTrackGenerated,
  onTravelRegion,
}: MusicStudioDrawerProps) {
  const [selectedRegion, setSelectedRegion] = useState<RegionId>(activeRegion);
  const [mode, setMode] = useState<'clip' | 'pro'>('clip');
  const [prompts, setPrompts] = useState<Record<RegionId, string>>(() => ({
    colosseum: REGION_MUSIC_PROFILES.colosseum.defaultPrompt,
    seam: REGION_MUSIC_PROFILES.seam.defaultPrompt,
    citadel: REGION_MUSIC_PROFILES.citadel.defaultPrompt,
    hive: REGION_MUSIC_PROFILES.hive.defaultPrompt,
    collective: REGION_MUSIC_PROFILES.collective.defaultPrompt,
    air: REGION_MUSIC_PROFILES.air.defaultPrompt,
  }));
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedRegion(activeRegion);
    }
  }, [open, activeRegion]);

  if (!open) return null;

  const activeProfile = REGION_MUSIC_PROFILES[activeRegion];
  const selectedProfile = REGION_MUSIC_PROFILES[selectedRegion];
  const selectedTrack = generatedTracks[selectedRegion];
  const activeHasLyria = Boolean(generatedTracks[activeRegion]);
  const activeSourceLabel =
    preferLyria && activeHasLyria ? 'Lyria AI Track' : 'Live Procedural Score';

  const handleGenerate = async () => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionId: selectedRegion,
          mode,
          prompt: prompts[selectedRegion],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || 'Could not generate music track.');
        return;
      }
      const track: GeneratedRegionTrack = {
        regionId: data.regionId,
        audioDataUrl: data.audioDataUrl,
        model: data.model,
        mode: data.mode,
        prompt: data.prompt,
        lyrics: data.lyrics || '',
        createdAt: Date.now(),
      };
      onTrackGenerated(track);
      onTogglePreferLyria(true);
      if (!audioOn) {
        onToggleAudio();
      }
    } catch {
      setErrorMsg('Network error contacting the soundtrack server.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <aside
      aria-label="Region Soundtrack Studio"
      className="fixed inset-y-0 right-0 z-30 w-full max-w-[440px] bg-[#0e1117]/96 border-l border-white/10 text-[#f4f1ea] flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea]">
            Region Soundtrack
          </h2>
          <p className="text-xs text-[#a5a9b5] mt-0.5">
            Adaptive Region Themes · Lyria 3 Composer
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Soundtrack Studio"
          className="h-9 w-9 flex items-center justify-center rounded-md text-[#b6bac6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Now Playing & Playback Controls */}
      <div className="px-6 py-4 border-b border-white/10 bg-[#131822]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-[#9ea4b4]">
              {BANQ_REGIONS[activeRegion].name} · {activeSourceLabel}
            </p>
            <h3 className="font-display text-sm font-semibold text-[#f4f1ea] mt-0.5 truncate">
              {activeProfile.trackTitle}
            </h3>
            <p className="text-xs text-[#a9afbe] mt-1">
              {activeProfile.keySignature} · {activeProfile.bpm} BPM · {activeProfile.instruments}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleAudio}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              audioOn
                ? 'bg-[#252d3e] border-[#e8c170]/50 text-[#f4f1ea]'
                : 'bg-[#1a2130] border-white/12 text-[#cfd4e0] hover:text-white'
            }`}
          >
            {audioOn ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#e8c170]" />
                Playing
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                Muted
              </>
            )}
          </button>
        </div>

        {/* Volume & Source Switch */}
        <div className="flex items-center justify-between gap-4 mt-3.5 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2.5 flex-1">
            <span className="text-xs text-[#9ea4b4] whitespace-nowrap">Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              aria-label="Music Volume"
              className="banq-slider flex-1"
            />
            <span className="font-mono-tabular text-xs text-[#cdd2dc] w-9 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[#0e1117] border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePreferLyria(false)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !preferLyria
                  ? 'bg-[#262f42] text-white'
                  : 'text-[#9ea4b4] hover:text-white'
              }`}
            >
              Procedural
            </button>
            <button
              type="button"
              onClick={() => onTogglePreferLyria(true)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                preferLyria
                  ? 'bg-[#262f42] text-white'
                  : 'text-[#9ea4b4] hover:text-white'
              }`}
            >
              Lyria Auto
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Region Selector & Lyria Composer */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
        {/* Region Playlist */}
        <div>
          <h3 className="text-xs font-medium text-[#b6bcc9] mb-2.5">
            Select Region Theme
          </h3>
          <div className="space-y-1.5">
            {REGION_ORDER.map((id) => {
              const reg = BANQ_REGIONS[id];
              const prof = REGION_MUSIC_PROFILES[id];
              const hasLyria = Boolean(generatedTracks[id]);
              const isSelected = selectedRegion === id;
              const isHere = activeRegion === id;

              return (
                <div
                  key={id}
                  onClick={() => {
                    setSelectedRegion(id);
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#1a2232] border-[#e8c170]/45'
                      : 'bg-[#131822]/70 border-white/8 hover:border-white/16'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-[#f4f1ea] truncate">
                        {reg.name.replace('Central ', '')}
                      </span>
                      <span className="text-[11px] text-[#8f96a6] whitespace-nowrap">
                        {prof.keySignature} · {prof.bpm} BPM
                      </span>
                    </div>
                    <p className="text-[11px] text-[#aeb4c2] truncate mt-0.5">
                      {prof.trackTitle} · {hasLyria ? 'Lyria track saved' : 'Procedural ready'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedRegion(id);
                      onTravelRegion(id);
                      if (!audioOn) onToggleAudio();
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded bg-[#222a3a] hover:bg-[#2c374c] text-[11px] font-medium text-[#e8c170] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    {isHere ? 'Listen' : 'Visit'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Custom Lyria 3 Composer for Selected Region */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#f4f1ea]">
                Compose with Lyria 3
              </h3>
              <p className="text-xs text-[#9ea4b4] mt-0.5">
                {BANQ_REGIONS[selectedRegion].name} · Crossfades automatically on arrival
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setPrompts((prev) => ({
                  ...prev,
                  [selectedRegion]: selectedProfile.defaultPrompt,
                }))
              }
              title="Reset to default region prompt"
              className="inline-flex items-center gap-1 text-xs text-[#9ea4b4] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          {/* Model Length Selector: lyria-3-clip-preview vs lyria-3-pro-preview */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#141923] border border-white/8">
            <button
              type="button"
              onClick={() => setMode('clip')}
              className={`py-2 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'clip'
                  ? 'bg-[#262f42] text-white'
                  : 'text-[#9ea4b4] hover:text-white'
              }`}
            >
              Short Clip (30s)
            </button>
            <button
              type="button"
              onClick={() => setMode('pro')}
              className={`py-2 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'pro'
                  ? 'bg-[#262f42] text-white'
                  : 'text-[#9ea4b4] hover:text-white'
              }`}
            >
              Full Track (Pro)
            </button>
          </div>

          {/* Prompt Editor */}
          <div>
            <label
              htmlFor="lyria-prompt-input"
              className="block text-xs text-[#b6bcc9] mb-1.5"
            >
              Musical Direction Prompt
            </label>
            <textarea
              id="lyria-prompt-input"
              rows={4}
              value={prompts[selectedRegion]}
              onChange={(e) =>
                setPrompts((prev) => ({ ...prev, [selectedRegion]: e.target.value }))
              }
              className="w-full rounded-lg bg-[#141923] border border-white/12 px-3 py-2 text-xs leading-relaxed text-[#f4f1ea] focus:outline-none focus:border-[#e8c170]/60 resize-none"
              placeholder="Describe instrumentation, mood, tempo, and style..."
            />
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="rounded-lg bg-[#2b1a1c] border border-[#e06c75]/35 px-3.5 py-2.5 text-xs leading-relaxed text-[#f6c4c8]">
              {errorMsg}
            </div>
          )}

          {/* Generate CTA */}
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-[#d9a441] hover:bg-[#e5b559] disabled:opacity-60 text-[#0e1117] text-xs font-semibold transition-colors cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating {mode === 'pro' ? 'Full Track' : '30s Clip'}...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate {BANQ_REGIONS[selectedRegion].name.replace('Central ', '')} Track
              </>
            )}
          </button>

          {/* Saved Lyria Track Preview & Download */}
          {selectedTrack && (
            <div className="rounded-lg bg-[#141923] border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="w-3.5 h-3.5 text-[#e8c170] shrink-0" />
                  <span className="text-xs font-medium text-[#f4f1ea] truncate">
                    Generated {selectedTrack.mode === 'pro' ? 'Full Track' : '30s Clip'}
                  </span>
                </div>
                <a
                  href={selectedTrack.audioDataUrl}
                  download={`banq-${selectedTrack.regionId}-theme.mp3`}
                  className="inline-flex items-center gap-1 text-xs text-[#e8c170] hover:text-[#f7da97] whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              </div>
              <audio
                controls
                src={selectedTrack.audioDataUrl}
                className="w-full h-8"
              />
              {selectedTrack.lyrics && (
                <p className="text-[11px] leading-relaxed text-[#a8aebc] whitespace-pre-line">
                  {selectedTrack.lyrics}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
