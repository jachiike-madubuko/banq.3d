import { RegionId, StoryStateId } from './wiki';

export interface StoryDialogueLine {
  speaker: string;
  role: string;
  accentHex: string;
  text: string;
}

export interface StoryObjectiveDef {
  id: string;
  label: string;
  targetCount: number;
}

export interface DraftStoryChapter {
  id: string;
  chapterNumber: number;
  seasonTag: string;
  title: string;
  subtitle: string;
  storyState: StoryStateId;
  regionId: RegionId;
  waypointLabel: string;
  waypointX: number;
  waypointZ: number;
  waypointYaw: number;
  xpReward: number;
  scoreReward: number;
  synopsis: string;
  scriptLines: StoryDialogueLine[];
  objectives: StoryObjectiveDef[];
}

export interface StoryObjectiveProgress {
  id: string;
  label: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface StoryModeHudSnapshot {
  active: boolean;
  chapterIndex: number; // 0..5
  totalChapters: number;
  chapterId: string;
  chapterNumber: number;
  seasonTag: string;
  title: string;
  subtitle: string;
  regionId: RegionId;
  waypointLabel: string;
  waypointX: number;
  waypointZ: number;
  objectives: StoryObjectiveProgress[];
  completedChapterIds: string[];
  campaignComplete: boolean;
  storyBanner: string;
}

export const DRAFT_STORY_CHAPTERS: DraftStoryChapter[] = [
  {
    id: 'ch1_split_ring',
    chapterNumber: 1,
    seasonTag: 'Season 1 · Draft Act I',
    title: 'Split-Ring Semifinals',
    subtitle: 'Grand Arena · Dante & Zeferra Ignition',
    storyState: 's1_semifinals',
    regionId: 'colosseum',
    waypointLabel: 'Grand Arena Floor',
    waypointX: 0,
    waypointZ: 34,
    waypointYaw: 0,
    xpReward: 160,
    scoreReward: 1200,
    synopsis:
      'Before the dividing obsidian wall drops, Dante and Zeferra warm up their kinetic gear across the Grand Arena rails while their tunnel squads test the Arena floor.',
    scriptLines: [
      {
        speaker: 'Dante',
        role: 'Fire / AI · West Tunnel',
        accentHex: '#ff6b35',
        text: 'Odds boards downstairs already wrote off Low Ward. Let them watch what happens when we take the rails.',
      },
      {
        speaker: 'Wai',
        role: 'Water / Nano · West Squad',
        accentHex: '#2dd4e8',
        text: 'My scan bay readings spiked the second Zeferra stepped into the East ring. Keep your combo momentum up.',
      },
      {
        speaker: 'Zeferra',
        role: 'Air / Quantum · East Tunnel',
        accentHex: '#7eeeff',
        text: 'Four nations built this bowl to separate our elements. Tonight, the wall comes down.',
      },
    ],
    objectives: [
      { id: 'switch_char', label: 'Swap between Dante & Zeferra (C)', targetCount: 1 },
      { id: 'combo_3x', label: 'Hit a 3× Trick Combo on rails or aerials', targetCount: 1 },
      { id: 'defeat_hostiles_ch1', label: 'Defeat 3 hostiles or Arena drones', targetCount: 3 },
    ],
  },
  {
    id: 'ch2_low_ward_ledger',
    chapterNumber: 2,
    seasonTag: 'Season 1 · Draft Act II',
    title: 'Low Ward Debt & Caldera Beat',
    subtitle: 'Fire Nation · The Hive & Sub-Bass Forge',
    storyState: 's1_semifinals',
    regionId: 'hive',
    waypointLabel: 'Low Ward Gang Den',
    waypointX: 905,
    waypointZ: 980,
    waypointYaw: Math.PI,
    xpReward: 210,
    scoreReward: 1800,
    synopsis:
      'Fernando’s debt chits trace back through the basalt alleys of Fire Nation. Bring your 3-person squad uphill, break local opposition, and regroup inside the Caldera Sub-Bass Forge.',
    scriptLines: [
      {
        speaker: 'Dante',
        role: 'Fire / AI · Low Ward',
        accentHex: '#ff6b35',
        text: 'Coil Street still smells like soot and burnt circuits. Fernando left his ledger inside the den.',
      },
      {
        speaker: 'Keyholder’s Son',
        role: 'Earth / Chain · West Squad',
        accentHex: '#78c86e',
        text: 'Biker crews are patrolling the transit causeway. Lock on and let us flank with Ledger Slams.',
      },
    ],
    objectives: [
      { id: 'visit_hive', label: 'Travel to Fire Nation · The Hive', targetCount: 1 },
      { id: 'defeat_hive_foes', label: 'Defeat 3 enemies or a Rival Crew in the region', targetCount: 3 },
      { id: 'enter_hive_sanctuary', label: 'Bring your squad into the Caldera Sub-Bass Forge', targetCount: 1 },
    ],
  },
  {
    id: 'ch3_unified_final',
    chapterNumber: 3,
    seasonTag: 'Season 1 · Draft Finale',
    title: 'The Unified Final at Dusk',
    subtitle: 'Grand Arena · Fifth-Element Resonance',
    storyState: 's1_final_dusk',
    regionId: 'colosseum',
    waypointLabel: 'Grand Arena Center',
    waypointX: 0,
    waypointZ: 28,
    waypointYaw: 0,
    xpReward: 260,
    scoreReward: 2400,
    synopsis:
      'The obsidian divider retracts beneath raking dusk light. Push your binding energy to 100%, unleash Hydrogen Fusion or a Tri-Convergence Finisher, and visit the Under-Arena Resonance Vault.',
    scriptLines: [
      {
        speaker: 'Zeferra',
        role: 'Air / Quantum',
        accentHex: '#7eeeff',
        text: 'No wall between us now. When our frequencies cross, even the Rotunda’s treaty locks tremble.',
      },
      {
        speaker: 'Calex',
        role: 'Earth / Chain · East Squad',
        accentHex: '#e8b84b',
        text: 'Watch the Energy Board observers on the upper deck—they weren’t ready for twin ignition.',
      },
    ],
    objectives: [
      { id: 'trigger_finisher_or_fusion', label: 'Unleash Hydrogen Fusion (R) or Team Finisher (G)', targetCount: 1 },
      { id: 'enter_arena_sanctuary', label: 'Enter the Under-Arena Resonance Vault with squad', targetCount: 1 },
    ],
  },
  {
    id: 'ch4_water_lockdown',
    chapterNumber: 4,
    seasonTag: 'Season 2 · Draft Act I',
    title: 'Aftermath & Metered Cisterns',
    subtitle: 'Water Nation · The Collective & Abyssal Club',
    storyState: 's2_aftermath',
    regionId: 'collective',
    waypointLabel: 'Water Hospital & Wai’s Scan Bay',
    waypointX: -930,
    waypointZ: 988,
    waypointYaw: Math.PI,
    xpReward: 280,
    scoreReward: 2600,
    synopsis:
      'Following the Arena crater, Water Nation locks down its cisterns. Meet Wai at the Water Hospital scan bay, outride rail-grinding sentinels, and slip beneath the Nanobot Sea into the Abyssal Hydro Club.',
    scriptLines: [
      {
        speaker: 'Wai',
        role: 'Water / Nano',
        accentHex: '#2dd4e8',
        text: 'The cistern meters went crimson right after the detonation. Cadet Corps drones are sweeping the canals.',
      },
      {
        speaker: 'Water Veteran',
        role: 'Water / Nano · East Squad',
        accentHex: '#38bdf8',
        text: 'Drop beneath the Swarm Nexus into the Abyssal Club. Nobody runs surveillance down under the reef.',
      },
    ],
    objectives: [
      { id: 'visit_collective', label: 'Reach Water Nation · The Collective', targetCount: 1 },
      { id: 'defeat_water_foes', label: 'Defeat 4 enemies or a Rival Biker Gang', targetCount: 4 },
      { id: 'enter_water_sanctuary', label: 'Enter the Abyssal Hydro Club with your squad', targetCount: 1 },
    ],
  },
  {
    id: 'ch5_merkle_breach',
    chapterNumber: 5,
    seasonTag: 'Season 3 · Draft Act II',
    title: 'Wind Above & Merkle Breach',
    subtitle: 'Air Dominion & Earth Citadel · Rave Underground',
    storyState: 's3_merkle_breach',
    regionId: 'citadel',
    waypointLabel: 'In-Forrest & The Merkle Root',
    waypointX: 1150,
    waypointZ: -1068,
    waypointYaw: 0,
    xpReward: 340,
    scoreReward: 3200,
    synopsis:
      'Emergency beams rake In-Forrest as the Merkle Root fractures. Scout Air Dominion’s Cloudline Vault or regroup directly with your squad inside Earth Nation’s Underground Mycelium Rave.',
    scriptLines: [
      {
        speaker: 'Calex',
        role: 'Earth / Chain',
        accentHex: '#e8b84b',
        text: 'The 13-booth Blind Ceremony chamber is flickering—someone tampered with the archive blocks.',
      },
      {
        speaker: 'Dante',
        role: 'Fire / AI',
        accentHex: '#ff6b35',
        text: 'Get the whole squad down into the Mycelium Rave beneath The Citadel. We plan our counterstrike to the bassline.',
      },
    ],
    objectives: [
      { id: 'visit_citadel_or_air', label: 'Visit Earth Citadel or Air Dominion', targetCount: 1 },
      { id: 'enter_mycelium_or_air', label: 'Enter the Underground Mycelium Rave or Cloudline Vault', targetCount: 1 },
      { id: 'defeat_rival_or_5', label: 'Defeat 1 Rival Crew (3v3) or 5 hostiles', targetCount: 1 },
    ],
  },
  {
    id: 'ch6_genesis_seam',
    chapterNumber: 6,
    seasonTag: 'Draft Finale · Genesis Layer',
    title: 'Two Halves of One Being',
    subtitle: 'Genesis Seam Island · Atomic Convergence',
    storyState: 's1_final_dusk',
    regionId: 'seam',
    waypointLabel: 'Twin Obelisks of Genesis Seam',
    waypointX: -2450,
    waypointZ: 2508,
    waypointYaw: 0,
    xpReward: 500,
    scoreReward: 5000,
    synopsis:
      'Cross the outer ocean to Genesis Seam Island—the atomic hearth where Dante and Zeferra’s binding energy began. Visit the Genesis Sound Chamber and conquer the Resonance Colossus or any Rival Crew.',
    scriptLines: [
      {
        speaker: 'Zeferra',
        role: 'Air / Quantum',
        accentHex: '#7eeeff',
        text: 'Not a fifth nation—the origin before the treaty ever split the four pillars apart.',
      },
      {
        speaker: 'Dante',
        role: 'Fire / AI',
        accentHex: '#ff6b35',
        text: 'Both squads leveled, bikes fueled, rails lit. Let’s finish this draft and see what stands on the other side.',
      },
    ],
    objectives: [
      { id: 'visit_seam', label: 'Journey to Genesis Seam Island', targetCount: 1 },
      { id: 'enter_seam_sanctuary', label: 'Enter the Atomic Genesis Sound Chamber', targetCount: 1 },
      { id: 'defeat_boss_or_crew', label: 'Defeat the Resonance Colossus or any 3v3 Rival Crew', targetCount: 1 },
    ],
  },
];

const STORY_STORAGE_KEY = 'banq_draft_story_v1';

interface SavedStoryState {
  active: boolean;
  chapterIndex: number;
  counts: Record<string, number>;
  completedChapterIds: string[];
}

export interface StoryRewardEvent {
  xp: number;
  score: number;
  banner: string;
  nextStoryState?: StoryStateId;
}

export class DraftStoryManager {
  private active = true;
  private chapterIndex = 0;
  private counts: Record<string, number> = {};
  private completedChapterIds: string[] = [];
  public storyBanner = '';
  public storyBannerTimer = 0;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SavedStoryState>;
      if (typeof parsed.active === 'boolean') this.active = parsed.active;
      if (typeof parsed.chapterIndex === 'number') {
        this.chapterIndex = Math.max(
          0,
          Math.min(DRAFT_STORY_CHAPTERS.length - 1, parsed.chapterIndex),
        );
      }
      if (parsed.counts && typeof parsed.counts === 'object') {
        this.counts = { ...parsed.counts };
      }
      if (Array.isArray(parsed.completedChapterIds)) {
        this.completedChapterIds = [...parsed.completedChapterIds];
      }
    } catch {
      // Ignore malformed local storage
    }
  }

  private save(): void {
    try {
      const payload: SavedStoryState = {
        active: this.active,
        chapterIndex: this.chapterIndex,
        counts: this.counts,
        completedChapterIds: this.completedChapterIds,
      };
      window.localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  public tick(dt: number): void {
    if (this.storyBannerTimer > 0) {
      this.storyBannerTimer = Math.max(0, this.storyBannerTimer - dt);
      if (this.storyBannerTimer === 0) this.storyBanner = '';
    }
  }

  public getCurrentChapter(): DraftStoryChapter {
    return DRAFT_STORY_CHAPTERS[this.chapterIndex] ?? DRAFT_STORY_CHAPTERS[0];
  }

  public setStoryModeActive(on: boolean): void {
    this.active = on;
    this.save();
  }

  public selectChapter(chapterIdx: number): DraftStoryChapter {
    this.chapterIndex = Math.max(0, Math.min(DRAFT_STORY_CHAPTERS.length - 1, chapterIdx));
    this.active = true;
    const ch = this.getCurrentChapter();
    this.storyBanner = `CHAPTER ${ch.chapterNumber} · ${ch.title.toUpperCase()}`;
    this.storyBannerTimer = 3.2;
    this.save();
    return ch;
  }

  public resetCampaign(): DraftStoryChapter {
    this.active = true;
    this.chapterIndex = 0;
    this.counts = {};
    this.completedChapterIds = [];
    const ch = this.getCurrentChapter();
    this.storyBanner = `DRAFT STORY STARTED · CHAPTER 1: ${ch.title.toUpperCase()}`;
    this.storyBannerTimer = 3.2;
    this.save();
    return ch;
  }

  public completeCurrentChapterManually(): StoryRewardEvent | null {
    const ch = this.getCurrentChapter();
    for (const obj of ch.objectives) {
      this.counts[obj.id] = obj.targetCount;
    }
    return this.checkChapterCompletion();
  }

  public recordEvent(
    type:
      | 'switch_char'
      | 'combo_mult'
      | 'enemy_kill'
      | 'rival_defeated'
      | 'boss_defeated'
      | 'fusion_or_finisher'
      | 'visit_region'
      | 'enter_sanctuary',
    payload?: { value?: number; regionId?: RegionId },
  ): StoryRewardEvent | null {
    if (!this.active) return null;
    const ch = this.getCurrentChapter();
    let progressed = false;

    const bump = (objId: string, delta = 1) => {
      const def = ch.objectives.find((o) => o.id === objId);
      if (!def) return;
      const cur = this.counts[objId] ?? 0;
      if (cur >= def.targetCount) return;
      this.counts[objId] = Math.min(def.targetCount, cur + delta);
      progressed = true;
    };

    if (ch.id === 'ch1_split_ring') {
      if (type === 'switch_char') bump('switch_char', 1);
      if (type === 'combo_mult' && (payload?.value ?? 1) >= 3) bump('combo_3x', 1);
      if (type === 'enemy_kill') bump('defeat_hostiles_ch1', payload?.value ?? 1);
    } else if (ch.id === 'ch2_low_ward_ledger') {
      if (type === 'visit_region' && payload?.regionId === 'hive') bump('visit_hive', 1);
      if (type === 'enemy_kill') bump('defeat_hive_foes', payload?.value ?? 1);
      if (type === 'rival_defeated') bump('defeat_hive_foes', 3);
      if (type === 'enter_sanctuary' && payload?.regionId === 'hive') bump('enter_hive_sanctuary', 1);
    } else if (ch.id === 'ch3_unified_final') {
      if (type === 'fusion_or_finisher') bump('trigger_finisher_or_fusion', 1);
      if (type === 'enter_sanctuary' && payload?.regionId === 'colosseum') {
        bump('enter_arena_sanctuary', 1);
      }
    } else if (ch.id === 'ch4_water_lockdown') {
      if (type === 'visit_region' && payload?.regionId === 'collective') bump('visit_collective', 1);
      if (type === 'enemy_kill') bump('defeat_water_foes', payload?.value ?? 1);
      if (type === 'rival_defeated') bump('defeat_water_foes', 4);
      if (type === 'enter_sanctuary' && payload?.regionId === 'collective') {
        bump('enter_water_sanctuary', 1);
      }
    } else if (ch.id === 'ch5_merkle_breach') {
      if (
        type === 'visit_region' &&
        (payload?.regionId === 'citadel' || payload?.regionId === 'air')
      ) {
        bump('visit_citadel_or_air', 1);
      }
      if (
        type === 'enter_sanctuary' &&
        (payload?.regionId === 'citadel' || payload?.regionId === 'air')
      ) {
        bump('enter_mycelium_or_air', 1);
      }
      if (type === 'rival_defeated') bump('defeat_rival_or_5', 1);
      if (type === 'enemy_kill') {
        const curKills = (this.counts.__ch5_kills ?? 0) + (payload?.value ?? 1);
        this.counts.__ch5_kills = curKills;
        if (curKills >= 5) bump('defeat_rival_or_5', 1);
      }
    } else if (ch.id === 'ch6_genesis_seam') {
      if (type === 'visit_region' && payload?.regionId === 'seam') bump('visit_seam', 1);
      if (type === 'enter_sanctuary' && payload?.regionId === 'seam') bump('enter_seam_sanctuary', 1);
      if (type === 'boss_defeated' || type === 'rival_defeated') bump('defeat_boss_or_crew', 1);
    }

    if (!progressed) return null;
    return this.checkChapterCompletion();
  }

  private checkChapterCompletion(): StoryRewardEvent | null {
    const ch = this.getCurrentChapter();
    const allDone = ch.objectives.every((o) => (this.counts[o.id] ?? 0) >= o.targetCount);
    if (!allDone) {
      this.save();
      return null;
    }

    const alreadyCompleted = this.completedChapterIds.includes(ch.id);
    if (!alreadyCompleted) {
      this.completedChapterIds.push(ch.id);
    }

    let nextStoryState: StoryStateId | undefined;
    if (this.chapterIndex < DRAFT_STORY_CHAPTERS.length - 1) {
      this.chapterIndex += 1;
      const next = this.getCurrentChapter();
      nextStoryState = next.storyState;
      this.storyBanner = `CHAPTER ${ch.chapterNumber} CLEAR (+${ch.xpReward} XP) · NEXT: ${next.title.toUpperCase()}`;
    } else {
      this.storyBanner = `DRAFT STORY MODE COMPLETE · +${ch.xpReward} XP & +${ch.scoreReward} PTS`;
    }
    this.storyBannerTimer = 4.2;
    this.save();

    return {
      xp: alreadyCompleted ? Math.round(ch.xpReward * 0.25) : ch.xpReward,
      score: alreadyCompleted ? Math.round(ch.scoreReward * 0.25) : ch.scoreReward,
      banner: this.storyBanner,
      nextStoryState,
    };
  }

  public getSnapshot(): StoryModeHudSnapshot {
    const ch = this.getCurrentChapter();
    return {
      active: this.active,
      chapterIndex: this.chapterIndex,
      totalChapters: DRAFT_STORY_CHAPTERS.length,
      chapterId: ch.id,
      chapterNumber: ch.chapterNumber,
      seasonTag: ch.seasonTag,
      title: ch.title,
      subtitle: ch.subtitle,
      regionId: ch.regionId,
      waypointLabel: ch.waypointLabel,
      waypointX: ch.waypointX,
      waypointZ: ch.waypointZ,
      objectives: ch.objectives.map((o) => {
        const cur = Math.min(o.targetCount, this.counts[o.id] ?? 0);
        return {
          id: o.id,
          label: o.label,
          current: cur,
          target: o.targetCount,
          completed: cur >= o.targetCount,
        };
      }),
      completedChapterIds: [...this.completedChapterIds],
      campaignComplete: this.completedChapterIds.length >= DRAFT_STORY_CHAPTERS.length,
      storyBanner: this.storyBanner,
    };
  }
}
