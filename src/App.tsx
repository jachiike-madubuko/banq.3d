import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Music,
  Pause,
  Play,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { REGION_MUSIC_PROFILES } from './canon/musicPrompts';
import { BANQ_REGIONS, REGION_ORDER, RegionId } from './canon/wiki';
import { CircularMinimap } from './components/CircularMinimap';
import { ControlsPopover } from './components/ControlsPopover';
import { MusicStudioDrawer } from './components/MusicStudioDrawer';
import { NpcDialogBox } from './components/NpcDialogBox';
import { WorldAtlasDrawer } from './components/WorldAtlasDrawer';
import { GeneratedRegionTrack } from './world/audio';
import { CameraMode } from './world/player';
import { BanqWorldEngine, HudSnapshot } from './world/worldEngine';

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BanqWorldEngine | null>(null);
  const [engineInstance, setEngineInstance] = useState<BanqWorldEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    region: 'colosseum',
    x: 0,
    y: 3,
    z: 24,
    timeOfDay: 10.4,
    cameraMode: 'third-person',
    isGliding: false,
    ridingBike: false,
    speedKmh: 0,
    altitude: 0,
    inMyceliumRave: false,
    isDancing: false,
    nearPortal: null,
    audioActive: false,
    weatherLabel: 'Sunlit Arena',
    fusionBanner: false,
    npcDialog: null,
  });

  const [dockOpen, setDockOpen] = useState(true);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [timeSlider, setTimeSlider] = useState(10.4);
  const [cycleRunning, setCycleRunning] = useState(false);
  const [painterlyOn, setPainterlyOn] = useState(true);
  const [audioOn, setAudioOn] = useState(false);
  const [volume, setVolume] = useState(0.72);
  const [preferLyria, setPreferLyria] = useState(true);
  const [generatedTracks, setGeneratedTracks] = useState<
    Partial<Record<RegionId, GeneratedRegionTrack>>
  >({});
  const [contextLost, setContextLost] = useState(false);

  // Mount Three.js WebGL engine once inside isolated ref div
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new BanqWorldEngine(
      mount,
      (snap) => {
        setHud(snap);
        setAudioOn(snap.audioActive);
        setTimeSlider((prev) =>
          Math.abs(prev - snap.timeOfDay) > 0.08 ? snap.timeOfDay : prev,
        );
      },
      (lost) => setContextLost(lost),
    );
    engineRef.current = engine;
    setEngineInstance(engine);

    return () => {
      engine.dispose();
      engineRef.current = null;
      setEngineInstance(null);
    };
  }, []);

  // Global keyboard shortcuts for HUD collapse (H) and Region Teleports (1-6)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH' && !e.repeat) {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'Digit1' && !e.repeat) {
        engineRef.current?.teleportToRegion('colosseum');
      } else if (e.code === 'Digit2' && !e.repeat) {
        engineRef.current?.teleportToRegion('citadel');
      } else if (e.code === 'Digit3' && !e.repeat) {
        engineRef.current?.teleportToRegion('hive');
      } else if (e.code === 'Digit4' && !e.repeat) {
        engineRef.current?.teleportToRegion('collective');
      } else if (e.code === 'Digit5' && !e.repeat) {
        engineRef.current?.teleportToRegion('air');
      } else if (e.code === 'Digit6' && !e.repeat) {
        engineRef.current?.teleportToRegion('seam');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTeleportRegion = (id: RegionId) => {
    engineRef.current?.teleportToRegion(id);
  };

  const handleCameraToggle = () => {
    const next: CameraMode = hud.cameraMode === 'third-person' ? 'free-cam' : 'third-person';
    engineRef.current?.setCameraMode(next);
  };

  const handleToggleBike = () => {
    engineRef.current?.toggleHoverBike();
  };

  const handleTimeChange = (val: number) => {
    setTimeSlider(val);
    engineRef.current?.setTimeOfDay(val);
  };

  const handleToggleCycle = () => {
    const next = !cycleRunning;
    setCycleRunning(next);
    engineRef.current?.setCycleRunning(next);
  };

  const handleTogglePainterly = () => {
    const next = !painterlyOn;
    setPainterlyOn(next);
    engineRef.current?.setPainterlyEnabled(next);
  };

  const handleToggleAudio = () => {
    const next = !audioOn;
    setAudioOn(next);
    engineRef.current?.setAudioEnabled(next);
  };

  const handleVolumeChange = (v: number) => {
    setVolume(v);
    engineRef.current?.setAudioVolume(v);
  };

  const handleTogglePreferLyria = (useLyria: boolean) => {
    setPreferLyria(useLyria);
    engineRef.current?.setPreferLyria(useLyria);
  };

  const handleTrackGenerated = (track: GeneratedRegionTrack) => {
    setGeneratedTracks((prev) => ({ ...prev, [track.regionId]: track }));
    engineRef.current?.setRegionLyriaTrack(track);
  };

  const currentCanon = BANQ_REGIONS[hud.region];
  const currentMusic = REGION_MUSIC_PROFILES[hud.region];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1117]">
      {/* Isolated full-bleed WebGL viewport container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Graceful WebGL context-lost fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#0e1117]/95 text-center px-6">
          <div className="max-w-md space-y-2">
            <h2 className="font-display text-xl font-semibold text-[#f4f1ea]">
              Restoring 3D Viewport
            </h2>
            <p className="text-sm text-[#a6acb8]">
              The WebGL graphics context was interrupted. Waiting for automatic recovery.
            </p>
          </div>
        </div>
      )}

      {/* Top-Left Minimal Region Placard (zero pills, zero pulsing dots) */}
      <header className="pointer-events-none fixed top-5 left-6 z-20 max-w-md">
        <div
          className={`inline-block rounded-lg bg-[#0e1117]/84 px-4 py-2.5 border ${
            hud.inMyceliumRave ? 'border-[#c084fc]/35' : 'border-white/10'
          }`}
        >
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea] whitespace-nowrap">
              {hud.inMyceliumRave ? 'Underground Mycelium Rave' : currentCanon.name}
            </h1>
            <span className="font-mono-tabular text-[11px] text-[#9ea4b4] whitespace-nowrap">
              {hud.x}, {hud.y}, {hud.z}
            </span>
          </div>
          <p className="text-xs text-[#c5c9d4] mt-0.5 whitespace-nowrap">
            {hud.inMyceliumRave
              ? `Dante · Beneath The Citadel · Bioluminescent Sub-Cavern${
                  hud.isDancing ? ' · Dancing' : ''
                }`
              : `Dante · ${currentCanon.element} · ${currentCanon.pillar} · ${hud.weatherLabel}${
                  hud.isGliding ? ' · Gliding' : ''
                }`}
          </p>
          {hud.ridingBike && !hud.inMyceliumRave && (
            <p className="font-mono-tabular text-[11px] text-[#7eeeff] mt-1 whitespace-nowrap">
              Hover Bike · {hud.speedKmh} km/h · ALT {hud.altitude}m · Space/E Up · C/Q Down
            </p>
          )}
          {audioOn && (
            <p
              className={`text-[11px] mt-1 whitespace-nowrap ${
                hud.inMyceliumRave ? 'text-[#d8b4fe]' : 'text-[#e8c170]'
              }`}
            >
              {hud.inMyceliumRave
                ? '♪ Subterranean Spore Acid · 140 BPM · Acid House'
                : `♪ ${currentMusic.trackTitle} · ${
                    preferLyria && generatedTracks[hud.region]
                      ? 'Lyria AI'
                      : currentMusic.keySignature
                  }`}
            </p>
          )}
        </div>
      </header>

      {/* Brief Unboxed Hydrogen Fusion Ignition Callout when Dante & Zephyra collide */}
      {hud.fusionBanner && (
        <div className="pointer-events-none fixed top-6 left-1/2 -translate-x-1/2 z-30">
          <div className="rounded-lg bg-[#0e1117]/88 border border-[#f0b85a]/55 px-5 py-2.5 text-center shadow-2xl">
            <p className="font-display text-sm font-semibold tracking-wide text-[#fff2cc] whitespace-nowrap">
              Hydrogen Fusion Ignition
            </p>
            <p className="text-xs text-[#9be7ff] mt-0.5 whitespace-nowrap">
              Dante & Zephyra · Binding Energy Detonation
            </p>
          </div>
        </div>
      )}

      {/* Top-Right Compact Utility Actions (neatly left of the Circular Minimap) */}
      <div className="fixed top-5 right-[206px] z-20 hidden sm:flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setControlsOpen(false);
            setMusicOpen(false);
            setAtlasOpen((v) => !v);
          }}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#0e1117]/86 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#e8c170]" />
          World Atlas
        </button>
        <button
          type="button"
          onClick={() => {
            setAtlasOpen(false);
            setControlsOpen(false);
            setMusicOpen((v) => !v);
          }}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#0e1117]/86 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Music className="w-3.5 h-3.5 text-[#e8c170]" />
          Soundtrack
        </button>
        <button
          type="button"
          onClick={() => {
            setAtlasOpen(false);
            setMusicOpen(false);
            setControlsOpen((v) => !v);
          }}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#0e1117]/86 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#b6bac6]" />
          Controls
        </button>
      </div>

      {/* Top-Right Real-Time Circular Minimap */}
      <CircularMinimap
        engine={engineInstance}
        onTeleport={handleTeleportRegion}
      />

      {/* Proximity-Triggered Region NPC Lore Dialog Box */}
      <NpcDialogBox
        dialog={hud.npcDialog}
        dockOpen={dockOpen}
        hasPortalPrompt={hud.nearPortal !== null}
        onDismiss={() => engineRef.current?.dismissNpcDialog()}
      />

      {/* Contextual Hidden Entrance / Exit Prompt */}
      {hud.nearPortal && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
            dockOpen ? 'bottom-[142px]' : 'bottom-[54px]'
          }`}
        >
          <button
            type="button"
            onClick={() => engineRef.current?.triggerPortalAction()}
            className={`inline-flex items-center gap-2.5 h-10 px-4 rounded-lg bg-[#0e1117]/92 hover:bg-[#1a152b] border text-xs font-medium text-[#f4f1ea] shadow-2xl transition-colors whitespace-nowrap cursor-pointer ${
              hud.nearPortal === 'enter-rave'
                ? 'border-[#c084fc]/60'
                : 'border-[#e8c170]/60'
            }`}
          >
            {hud.nearPortal === 'enter-rave' ? (
              <ArrowDownToLine className="w-4 h-4 text-[#d8b4fe]" />
            ) : (
              <ArrowUpFromLine className="w-4 h-4 text-[#e8c170]" />
            )}
            <span>
              {hud.nearPortal === 'enter-rave'
                ? 'Enter Underground Mycelium Rave'
                : 'Return to The Citadel Surface'}
            </span>
            <span className="font-mono-tabular text-[11px] text-[#a5abb8]">(G)</span>
          </button>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (zero backdrop-filter over WebGL) */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(920px,94vw)] transition-transform duration-200 ease-out ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-26px)]'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 h-7 px-3.5 rounded-t-lg bg-[#0e1117]/92 border border-b-0 border-white/12 text-[11px] font-medium text-[#c8ccd6] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Hide Controls
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Show Controls
              </>
            )}
          </button>
        </div>

        {/* Main Dock Panel */}
        <div className="rounded-xl bg-[#0e1117]/92 border border-white/12 px-4 py-3 shadow-2xl space-y-2.5">
          {/* Row 1: Region Teleport Segmented Controls */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {REGION_ORDER.map((id, idx) => {
              const reg = BANQ_REGIONS[id];
              const active = hud.region === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTeleportRegion(id)}
                  className={`flex-1 min-w-fit px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#252d3e] text-white border border-white/15'
                      : 'text-[#aeb4c2] hover:text-white hover:bg-white/6 border border-transparent'
                  }`}
                >
                  <span className="font-mono-tabular text-[10px] text-[#848b9c] mr-1.5">
                    {idx + 1}
                  </span>
                  {reg.name
                    .replace('Genesis Seam Island', 'Seam Island')
                    .replace('Battle ', '')}
                </button>
              );
            })}
          </div>

          {/* Row 2: Camera Mode · Time of Day · Shader Look · Ambient Audio */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            {/* Hover Bike / Cavern Dance & Exit + Camera Mode Toggles */}
            <div className="flex items-center gap-2 shrink-0">
              {hud.inMyceliumRave ? (
                <>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleDanceMode()}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      hud.isDancing
                        ? 'bg-[#3b1557] border-[#e879f9]/70 text-[#fae8ff]'
                        : 'bg-[#1f1730] hover:bg-[#2e2047] border-[#c084fc]/40 text-[#f3e8ff]'
                    }`}
                  >
                    <Sparkles
                      className={`w-3.5 h-3.5 ${
                        hud.isDancing ? 'text-[#f0abfc]' : 'text-[#c084fc]'
                      }`}
                    />
                    {hud.isDancing ? 'Stop Dancing (B)' : 'Dance Mode (B)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.exitMyceliumRave(true)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border bg-[#181f2c] hover:bg-[#232c3d] border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ArrowUpFromLine className="w-3.5 h-3.5 text-[#e8c170]" />
                    Exit Cavern (G)
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleBike}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hud.ridingBike
                      ? 'bg-[#193242] border-[#5de6ff]/55 text-[#e8fbff]'
                      : 'bg-[#181f2c] hover:bg-[#232c3d] border-white/10 text-[#f4f1ea]'
                  }`}
                >
                  <Zap
                    className={`w-3.5 h-3.5 ${
                      hud.ridingBike ? 'text-[#7eeeff]' : 'text-[#e8c170]'
                    }`}
                  />
                  {hud.ridingBike ? 'Dismount Bike (F)' : 'Hover Bike (F)'}
                </button>
              )}

              <button
                type="button"
                onClick={handleCameraToggle}
                className="inline-flex items-center gap-2 h-8 px-3 rounded-md bg-[#181f2c] hover:bg-[#232c3d] border border-white/10 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#e8c170]" />
                {hud.cameraMode === 'third-person' ? 'Third-Person (V)' : 'Free Cam (V)'}
              </button>
            </div>

            {/* Time of Day Scrubber + Cycle Play/Pause */}
            <div className="flex items-center gap-2.5 flex-1 min-w-[210px] max-w-[340px]">
              <button
                type="button"
                onClick={handleToggleCycle}
                aria-label={cycleRunning ? 'Pause Day-Night Cycle' : 'Play Day-Night Cycle'}
                className="h-8 w-8 flex items-center justify-center rounded-md bg-[#181f2c] hover:bg-[#232c3d] border border-white/10 text-[#f4f1ea] transition-colors shrink-0 cursor-pointer"
              >
                {cycleRunning ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <Sun className="w-3.5 h-3.5 text-[#e8c170] shrink-0" />
              <input
                type="range"
                min={0}
                max={23.95}
                step={0.05}
                value={timeSlider}
                onChange={(e) => handleTimeChange(parseFloat(e.target.value))}
                aria-label="Time of Day"
                className="banq-slider flex-1"
              />
              <span className="font-mono-tabular text-xs text-[#d6dae4] w-11 text-right shrink-0">
                {formatClock(timeSlider)}
              </span>
            </div>

            {/* Shader Uplift & Audio Toggles */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTogglePainterly}
                className={`h-8 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  painterlyOn
                    ? 'bg-[#252d3e] border-[#e8c170]/45 text-[#f4f1ea]'
                    : 'bg-[#181f2c] border-white/10 text-[#a5abb8] hover:text-white'
                }`}
              >
                {painterlyOn ? 'Painterly Hybrid' : 'Natural PBR'}
              </button>

              <button
                type="button"
                onClick={handleToggleAudio}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  audioOn
                    ? 'bg-[#252d3e] border-[#e8c170]/45 text-[#f4f1ea]'
                    : 'bg-[#181f2c] border-white/10 text-[#a5abb8] hover:text-white'
                }`}
              >
                {audioOn ? (
                  <Volume2 className="w-3.5 h-3.5 text-[#e8c170]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {audioOn ? 'Music On' : 'Music Off'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* On-Demand Slide-Over Atlas, Soundtrack Studio & Controls Guide */}
      <WorldAtlasDrawer
        open={atlasOpen}
        activeRegion={hud.region}
        playerX={hud.x}
        playerZ={hud.z}
        onClose={() => setAtlasOpen(false)}
        onTeleport={handleTeleportRegion}
      />
      <MusicStudioDrawer
        open={musicOpen}
        activeRegion={hud.region}
        audioOn={audioOn}
        volume={volume}
        preferLyria={preferLyria}
        generatedTracks={generatedTracks}
        onClose={() => setMusicOpen(false)}
        onToggleAudio={handleToggleAudio}
        onVolumeChange={handleVolumeChange}
        onTogglePreferLyria={handleTogglePreferLyria}
        onTrackGenerated={handleTrackGenerated}
        onTravelRegion={handleTeleportRegion}
      />
      <ControlsPopover
        open={controlsOpen}
        onClose={() => setControlsOpen(false)}
      />
    </div>
  );
}
