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
import {
  BANQ_REGIONS,
  REGION_ORDER,
  RegionId,
  STORY_STATES,
  StoryStateId,
} from './canon/wiki';
import { BossArenaMode } from './components/BossArenaMode';
import { CircularMinimap } from './components/CircularMinimap';
import { CombatHud } from './components/CombatHud';
import { ControlsPopover } from './components/ControlsPopover';
import { GameModals } from './components/GameModals';
import { MusicStudioDrawer } from './components/MusicStudioDrawer';
import { NpcDialogBox } from './components/NpcDialogBox';
import { TitleScreen } from './components/TitleScreen';
import { TrickComboOverlay } from './components/TrickComboOverlay';
import { WorldAtlasDrawer } from './components/WorldAtlasDrawer';
import { GeneratedRegionTrack } from './world/audio';
import { CharacterId, ElementStanceId } from './world/combatTypes';
import { CameraMode } from './world/player';
import { BanqWorldEngine, HudSnapshot } from './world/worldEngine';

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const INITIAL_HUD: HudSnapshot = {
  region: 'colosseum',
  storyState: 's1_semifinals',
  nearbyLandmark: 'Grand Arena Floor',
  x: 0,
  y: 3,
  z: 36,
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
  combat: {
    shellMode: 'title',
    activeCharacter: 'dante',
    activeElement: 'fire_ai',
    rideState: 'skating',
    hp: 100,
    maxHp: 100,
    bindingCharge: 45,
    skillCooldown: 0,
    skillMaxCooldown: 2.6,
    heavyCooldown: 0,
    heavyMaxCooldown: 3.8,
    dodgeCooldown: 0,
    dodgeMaxCooldown: 1.5,
    shieldActive: false,
    railBoostActive: false,
    parryFlash: 0,
    totalScore: 0,
    bestCombo: 0,
    pendingComboPoints: 0,
    comboMultiplier: 1,
    comboTier: 1,
    comboDamageMult: 1,
    comboGraceRatio: 0,
    comboSource: 'gear',
    currentTrickLabel: '',
    trickFeed: [],
    comboBankedFlash: 0,
    squadName: 'WEST TUNNEL SQUAD',
    squadMembers: [],
    trialActive: false,
    bossArenaActive: false,
    bossLockOn: true,
    inColosseumZone: true,
    waveIndex: 0,
    totalWaves: 5,
    enemiesRemaining: 0,
    trialElapsedSec: 0,
    enemiesDefeated: 0,
    waveBanner: '',
    stageBanner: '',
    boss: null,
    stageMarkers: [],
    sfxMuted: false,
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BanqWorldEngine | null>(null);
  const [engineInstance, setEngineInstance] = useState<BanqWorldEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedStarter, setSelectedStarter] = useState<CharacterId>('dante');

  const [dockOpen, setDockOpen] = useState(false);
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

  // Global keyboard shortcuts: Escape Pause, H World Bar, 1-6 Region Teleports
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.repeat) return;

      if (e.code === 'Escape') {
        if (atlasOpen || musicOpen || controlsOpen) {
          setAtlasOpen(false);
          setMusicOpen(false);
          setControlsOpen(false);
          return;
        }
        const mode = hud.combat.shellMode;
        if (mode === 'playing') engineRef.current?.setPaused(true);
        else if (mode === 'paused') engineRef.current?.setPaused(false);
        return;
      }

      if (hud.combat.shellMode !== 'playing') return;

      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'Digit1') {
        engineRef.current?.teleportToRegion('colosseum');
      } else if (e.code === 'Digit2') {
        engineRef.current?.teleportToRegion('citadel');
      } else if (e.code === 'Digit3') {
        engineRef.current?.teleportToRegion('hive');
      } else if (e.code === 'Digit4') {
        engineRef.current?.teleportToRegion('collective');
      } else if (e.code === 'Digit5') {
        engineRef.current?.teleportToRegion('air');
      } else if (e.code === 'Digit6') {
        engineRef.current?.teleportToRegion('seam');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [atlasOpen, musicOpen, controlsOpen, hud.combat.shellMode]);

  const handleSelectStarter = (char: CharacterId) => {
    setSelectedStarter(char);
    engineRef.current?.previewStarterCharacter(char);
  };

  const handleEnterWorld = (startTrial: boolean) => {
    engineRef.current?.startGame(selectedStarter, startTrial);
  };

  const handleTeleportRegion = (id: RegionId) => {
    engineRef.current?.teleportToRegion(id);
  };

  const handleSetStoryState = (state: StoryStateId) => {
    engineRef.current?.setStoryState(state);
  };

  const handleTeleportStoryLocation = (locationId: string) => {
    engineRef.current?.teleportToStoryLocation(locationId);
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
  const isPlaying = hud.combat.shellMode === 'playing';
  const isTitle = hud.combat.shellMode === 'title';
  const inBossArenaMode = isPlaying && hud.combat.bossArenaActive && hud.combat.boss !== null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e1117]">
      {/* Isolated full-bleed WebGL viewport container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Graceful WebGL context-lost fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0e1117]/95 text-center px-6">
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

      {/* Atmospheric Title Screen over Live Colosseum Orbit */}
      {isTitle && (
        <TitleScreen
          selectedStarter={selectedStarter}
          onSelectStarter={handleSelectStarter}
          onEnterWorld={handleEnterWorld}
        />
      )}

      {/* Live Trick Combo Overlay (Active during Rail Grinds, Flips, & Hover Bike Aerials in both Modes) */}
      {isPlaying && (
        <TrickComboOverlay
          combat={hud.combat}
          ridingBike={hud.ridingBike}
          inBossArenaMode={inBossArenaMode}
        />
      )}

      {/* Dedicated Confined Boss Arena Mode HUD (Replaces Open-World HUD on Boss Encounter!) */}
      {inBossArenaMode && (
        <BossArenaMode
          combat={hud.combat}
          speedKmh={hud.speedKmh}
          fusionBanner={hud.fusionBanner}
          onSwitchCharacter={() => engineRef.current?.switchCharacter()}
          onSelectElement={(el: ElementStanceId) => engineRef.current?.setElementStance(el)}
          onPrimaryAttack={() => engineRef.current?.triggerPrimaryAttack()}
          onTechSkill={() => engineRef.current?.triggerTechSkill()}
          onHeavyBreak={() => engineRef.current?.triggerHeavyBreak()}
          onDodgeParry={() => engineRef.current?.triggerDodgeParry()}
          onToggleLockOn={() => engineRef.current?.toggleBossLockOn()}
          onFusionOverdrive={() => engineRef.current?.triggerFusionOverdrive()}
          onExitArena={() => engineRef.current?.exitBossArena()}
          onPause={() => engineRef.current?.setPaused(true)}
        />
      )}

      {/* Standard Open-World Playing HUD (Hidden during Confined Boss Arena Mode) */}
      {isPlaying && !inBossArenaMode && (
        <>
          {/* Top-Left Compact Region, Weather, Wave & Score Telemetry */}
          <header className="pointer-events-none fixed top-5 left-5 z-20 max-w-sm">
            <div
              className={`inline-block rounded-lg bg-[#0e131c]/88 px-3.5 py-2 border ${
                hud.inMyceliumRave ? 'border-[#c084fc]/35' : 'border-white/12'
              }`}
            >
              <div className="flex items-baseline gap-3">
                <h1 className="font-display text-base font-semibold tracking-wide text-[#f4f1ea] whitespace-nowrap">
                  {hud.inMyceliumRave ? 'Underground Mycelium Rave' : currentCanon.name}
                </h1>
                <span className="font-mono-tabular text-[11px] text-[#e8b84b] whitespace-nowrap">
                  SCORE {hud.combat.totalScore.toLocaleString()}
                </span>
              </div>
              <p className="text-[11px] text-[#c5c9d4] mt-0.5 whitespace-nowrap">
                {hud.inMyceliumRave
                  ? `Beneath The Citadel · 140 BPM Acid House${hud.isDancing ? ' · Dancing' : ''}`
                  : `${currentCanon.element} · ${currentCanon.pillar} · ${hud.weatherLabel}`}
              </p>
              {!hud.inMyceliumRave && hud.nearbyLandmark && (
                <p className="text-[11px] text-[#e8c170] mt-0.5 whitespace-nowrap">
                  {hud.nearbyLandmark}
                </p>
              )}
              {hud.combat.trialActive && (
                <p className="font-mono-tabular text-[11px] text-[#ffe08a] mt-1 whitespace-nowrap">
                  WAVE {hud.combat.waveIndex}/{hud.combat.totalWaves} · {hud.combat.enemiesRemaining} HOSTILES REMAINING
                </p>
              )}
              {hud.ridingBike && !hud.inMyceliumRave && (
                <p className="font-mono-tabular text-[11px] text-[#7eeeff] mt-1 whitespace-nowrap">
                  Hover Bike · {hud.speedKmh} km/h · ALT {hud.altitude}m · Shift Hyper-Boost
                </p>
              )}
              {audioOn && (
                <p
                  className={`text-[10px] mt-0.5 whitespace-nowrap ${
                    hud.inMyceliumRave ? 'text-[#d8b4fe]' : 'text-[#e8c170]'
                  }`}
                >
                  {hud.inMyceliumRave
                    ? '♪ Subterranean Spore Acid · 140 BPM'
                    : `♪ ${currentMusic.trackTitle}`}
                </p>
              )}
            </div>
          </header>

          {/* Top-Center Live Season & Story State Switcher */}
          <nav
            aria-label="Live Story State Switcher"
            className="fixed top-5 left-1/2 -translate-x-1/2 z-20 hidden lg:flex items-center gap-1 rounded-lg bg-[#0e131c]/90 border border-white/12 p-1 shadow-xl"
          >
            {STORY_STATES.map((st) => {
              const active = hud.storyState === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  title={`${st.seasonTag}: ${st.title}`}
                  onClick={() => handleSetStoryState(st.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-[#222a3a] text-[#f4f1ea]'
                      : 'bg-transparent border-transparent text-[#9ea4b4] hover:text-[#f4f1ea] hover:bg-white/6'
                  }`}
                  style={active ? { borderColor: `${st.accentHex}80` } : undefined}
                >
                  {st.shortLabel}
                </button>
              );
            })}
          </nav>

          {/* Hydrogen Fusion Ignition Callout */}
          {hud.fusionBanner && (
            <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30">
              <div className="rounded-lg bg-[#0e131c]/92 border border-[#ffe08a]/65 px-5 py-2 text-center shadow-2xl">
                <p className="font-display text-sm font-semibold tracking-wide text-[#fff2cc] whitespace-nowrap">
                  Hydrogen Fusion Ignition
                </p>
                <p className="text-[11px] text-[#9be7ff] mt-0.5 whitespace-nowrap">
                  Dante &amp; Zeferra · Fifth-Element Binding Detonation
                </p>
              </div>
            </div>
          )}

          {/* Top-Right Compact Utility Buttons (Left of Circular Minimap) */}
          <div className="fixed top-5 right-[206px] z-20 hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setControlsOpen(false);
                setMusicOpen(false);
                setAtlasOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0e131c]/88 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#e8c170]" />
              Atlas
            </button>
            <button
              type="button"
              onClick={() => {
                setAtlasOpen(false);
                setControlsOpen(false);
                setMusicOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0e131c]/88 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Music className="w-3.5 h-3.5 text-[#e8c170]" />
              Music
            </button>
            <button
              type="button"
              onClick={() => {
                setAtlasOpen(false);
                setMusicOpen(false);
                setControlsOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#0e131c]/88 hover:bg-[#19202d] border border-white/12 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#b6bac6]" />
              Controls
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.setPaused(true)}
              aria-label="Pause Game"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#0e131c]/88 hover:bg-[#19202d] border border-white/12 text-[#f4f1ea] transition-colors shrink-0 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 text-[#e8c170]" />
            </button>
          </div>

          {/* Top-Right Real-Time Circular Minimap with Clickable Story/Plot Location Markers */}
          <CircularMinimap
            engine={engineInstance}
            onTeleport={handleTeleportRegion}
            onTeleportLocation={handleTeleportStoryLocation}
          />

          {/* Combat, Trick Combo & Dual-Character Switching HUD */}
          <CombatHud
            combat={hud.combat}
            speedKmh={hud.speedKmh}
            ridingBike={hud.ridingBike}
            inMyceliumRave={hud.inMyceliumRave}
            onSwitchCharacter={() => engineRef.current?.switchCharacter()}
            onSelectElement={(el: ElementStanceId) => engineRef.current?.setElementStance(el)}
            onStartTrial={() => engineRef.current?.startColosseumTrial()}
            onStartBossDuel={() => engineRef.current?.startBossDuel()}
            onPrimaryAttack={() => engineRef.current?.triggerPrimaryAttack()}
            onTechSkill={() => engineRef.current?.triggerTechSkill()}
            onFusionOverdrive={() => engineRef.current?.triggerFusionOverdrive()}
          />

          {/* Proximity-Triggered Region NPC Lore Dialog Box */}
          <NpcDialogBox
            dialog={hud.npcDialog}
            dockOpen={dockOpen}
            hasPortalPrompt={hud.nearPortal !== null}
            onDismiss={() => engineRef.current?.dismissNpcDialog()}
          />

          {/* Contextual Underground Mycelium Rave Entrance / Exit Prompt */}
          {hud.nearPortal && (
            <div
              className={`fixed left-1/2 -translate-x-1/2 z-20 transition-all duration-200 ${
                dockOpen ? 'bottom-[142px]' : 'bottom-[54px]'
              }`}
            >
              <button
                type="button"
                onClick={() => engineRef.current?.triggerPortalAction()}
                className={`inline-flex items-center gap-2.5 h-10 px-4 rounded-lg bg-[#0e131c]/94 hover:bg-[#1a152b] border text-xs font-medium text-[#f4f1ea] shadow-2xl transition-colors whitespace-nowrap cursor-pointer ${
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

          {/* Collapsible World Navigation & Environment Dock (starts collapsed to keep >=85% viewport clear) */}
          <div
            className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(780px,90vw)] transition-transform duration-200 ease-out ${
              dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-28px)]'
            }`}
          >
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setDockOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 h-7 px-3.5 rounded-t-lg bg-[#0e131c]/92 border border-b-0 border-white/14 text-[11px] font-medium text-[#c8ccd6] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {dockOpen ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Hide World Bar (H)
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    World Bar · Bike · Regions (H)
                  </>
                )}
              </button>
            </div>

            <div className="rounded-xl bg-[#0e131c]/94 border border-white/14 px-4 py-3 shadow-2xl space-y-2.5">
              {/* Row 1: Region Teleports */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {REGION_ORDER.map((id, idx) => {
                  const reg = BANQ_REGIONS[id];
                  const active = hud.region === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTeleportRegion(id)}
                      className={`flex-1 min-w-fit px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#252d3e] text-white border border-white/15'
                          : 'text-[#aeb4c2] hover:text-white hover:bg-white/6 border border-transparent'
                      }`}
                    >
                      <span className="font-mono-tabular text-[10px] text-[#848b9c] mr-1">
                        {idx + 1}
                      </span>
                      {reg.name
                        .replace('Genesis Seam Island', 'Seam Island')
                        .replace('Neutral Center · ', '')
                        .replace('Earth Nation · ', 'Earth · ')
                        .replace('Fire Nation · ', 'Fire · ')
                        .replace('Water Nation · ', 'Water · ')
                        .replace('Air Nation · ', 'Air · ')}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Hover Bike / Dance Mode / Camera / Time / Shader / Music */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center gap-1.5 shrink-0">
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
                        <Sparkles className="w-3.5 h-3.5 text-[#f0abfc]" />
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
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#181f2c] hover:bg-[#232c3d] border border-white/10 text-xs font-medium text-[#f4f1ea] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#e8c170]" />
                    {hud.cameraMode === 'third-person' ? '3P (V)' : 'Free (V)'}
                  </button>
                </div>

                {/* Time of Day Scrubber */}
                <div className="flex items-center gap-2 flex-1 min-w-[175px] max-w-[270px]">
                  <button
                    type="button"
                    onClick={handleToggleCycle}
                    aria-label={cycleRunning ? 'Pause Day-Night Cycle' : 'Play Day-Night Cycle'}
                    className="h-8 w-8 flex items-center justify-center rounded-md bg-[#181f2c] hover:bg-[#232c3d] border border-white/10 text-[#f4f1ea] shrink-0 cursor-pointer"
                  >
                    {cycleRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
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

                {/* Shader & Music */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePainterly}
                    className={`h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      painterlyOn
                        ? 'bg-[#252d3e] border-[#e8c170]/45 text-[#f4f1ea]'
                        : 'bg-[#181f2c] border-white/10 text-[#a5abb8] hover:text-white'
                    }`}
                  >
                    {painterlyOn ? 'Painterly' : 'PBR'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                    {audioOn ? 'Music' : 'Muted'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Slide-Over Atlas, Soundtrack Studio & Controls Guide */}
          <WorldAtlasDrawer
            open={atlasOpen}
            activeRegion={hud.region}
            storyState={hud.storyState}
            playerX={hud.x}
            playerZ={hud.z}
            onClose={() => setAtlasOpen(false)}
            onTeleport={handleTeleportRegion}
            onSetStoryState={handleSetStoryState}
            onTeleportLocation={handleTeleportStoryLocation}
            onReloadGlbs={() =>
              engineRef.current ? engineRef.current.reloadOptionalGlbs() : Promise.resolve(0)
            }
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
        </>
      )}

      {/* Pause, Victory & Defeat Modals */}
      <GameModals
        combat={hud.combat}
        audioOn={audioOn}
        onResume={() => engineRef.current?.setPaused(false)}
        onRestartTrial={() => engineRef.current?.startColosseumTrial()}
        onContinueFreeride={() => engineRef.current?.continueFreeride()}
        onToggleAudio={handleToggleAudio}
        onToggleSfx={() => engineRef.current?.toggleSfxMuted()}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
      />
    </div>
  );
}
