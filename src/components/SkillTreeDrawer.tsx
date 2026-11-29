import { Check, Lock, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CharacterId } from '../world/combatTypes';
import {
  ProgressionHudSnapshot,
  ProgressionUnitId,
  SKILL_TREE_CATALOG,
  SkillNodeDef,
} from '../world/progressionSystem';

interface SkillTreeDrawerProps {
  open: boolean;
  onClose: () => void;
  progression: ProgressionHudSnapshot;
  activeCharacter: CharacterId;
  onUnlockSkill: (skillId: string) => void;
  onRespecUnit: (unitId: ProgressionUnitId) => void;
}

export function SkillTreeDrawer({
  open,
  onClose,
  progression,
  activeCharacter,
  onUnlockSkill,
  onRespecUnit,
}: SkillTreeDrawerProps) {
  const [selectedUnitId, setSelectedUnitId] = useState<ProgressionUnitId>(activeCharacter);

  useEffect(() => {
    if (open) {
      setSelectedUnitId(activeCharacter);
    }
  }, [open, activeCharacter]);

  if (!open) return null;

  const selectedUnit =
    progression.units.find((u) => u.unitId === selectedUnitId) ?? progression.units[0];

  if (!selectedUnit) return null;

  const unitNodes = SKILL_TREE_CATALOG.filter((n) => n.unitId === selectedUnit.unitId);

  // Group nodes by branch preserving catalog order
  const branches: { branchId: string; branchLabel: string; nodes: SkillNodeDef[] }[] = [];
  for (const node of unitNodes) {
    let grp = branches.find((b) => b.branchId === node.branch);
    if (!grp) {
      grp = { branchId: node.branch, branchLabel: node.branchLabel, nodes: [] };
      branches.push(grp);
    }
    grp.nodes.push(node);
  }
  for (const grp of branches) {
    grp.nodes.sort((a, b) => a.tier - b.tier);
  }

  const xpPct = Math.max(
    0,
    Math.min(100, (selectedUnit.xp / Math.max(1, selectedUnit.xpToNext)) * 100),
  );

  // Compute readable summary of this unit's unlocked bonuses + base level scaling
  const unlockedNodes = unitNodes.filter((n) => selectedUnit.unlockedSkills.includes(n.id));
  const activeBonusesText: string[] = [];
  if (selectedUnit.isLeader) {
    const lvlHp = (selectedUnit.level - 1) * 5;
    const lvlDmg = (selectedUnit.level - 1) * 4;
    if (lvlHp > 0) activeBonusesText.push(`+${lvlHp} Base Level HP`);
    if (lvlDmg > 0) activeBonusesText.push(`+${lvlDmg}% Base Level Dmg`);
  } else {
    const lvlDmg = (selectedUnit.level - 1) * 5;
    if (lvlDmg > 0) activeBonusesText.push(`+${lvlDmg}% Level Squad Dmg`);
  }
  for (const node of unlockedNodes) {
    activeBonusesText.push(node.effectSummary);
  }

  const isActiveSquad = selectedUnit.owner === activeCharacter;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-end bg-[#070a0f]/75">
      <aside
        aria-label="Character and Squad Skill Tree"
        className="relative h-full w-[min(860px,96vw)] bg-[#0d121a] border-l border-white/14 flex flex-col shadow-2xl"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/12">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#e8b84b] shrink-0" />
              <h2 className="font-display text-lg font-semibold tracking-wide text-[#f4f1ea] truncate">
                Squad Progression &amp; Skill Trees
              </h2>
            </div>
            <p className="text-xs text-[#9ea6b8] mt-0.5">
              Combat, trick combos, 3v3 victories, and story beats grant shared XP across leaders and squadmates.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-tabular text-xs text-[#e8b84b] whitespace-nowrap">
              {progression.totalUnspentPoints} TOTAL SP AVAILABLE
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Skill Tree"
              className="h-8 w-8 rounded-lg bg-[#182030] hover:bg-[#243047] border border-white/12 text-[#d6dce8] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 6-Unit Roster Tabs (Leaders + Squadmates) */}
        <div className="px-5 py-3 border-b border-white/10 bg-[#0b0f16]">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {progression.units.map((u) => {
              const selected = u.unitId === selectedUnit.unitId;
              const uXpPct = Math.max(0, Math.min(100, (u.xp / Math.max(1, u.xpToNext)) * 100));
              const inActiveTeam = u.owner === activeCharacter;
              return (
                <button
                  key={u.unitId}
                  type="button"
                  onClick={() => setSelectedUnitId(u.unitId)}
                  className={`text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#192233] text-[#f7f4ec]'
                      : 'bg-[#111722] text-[#a5aebf] border-white/10 hover:bg-[#161e2d] hover:text-[#f4f1ea]'
                  }`}
                  style={{
                    borderColor: selected ? u.accentHex : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{u.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[#e8c170] shrink-0">
                      Lv.{u.level}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5 font-mono-tabular text-[10px]">
                    <span className="text-[#8892a6] truncate">
                      {u.isLeader ? 'Leader' : inActiveTeam ? 'Active' : 'Bench'}
                    </span>
                    {u.skillPoints > 0 ? (
                      <span className="font-semibold text-[#7eeeff] shrink-0">
                        +{u.skillPoints} SP
                      </span>
                    ) : (
                      <span className="text-[#656f82] shrink-0">
                        {u.unlockedSkills.length}/{u.isLeader ? 9 : 6}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 h-1 w-full rounded-xs bg-[#1e2636] overflow-hidden">
                    <div
                      className="h-full"
                      style={{
                        width: `${uXpPct}%`,
                        backgroundColor: u.accentHex,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Unit Summary Banner */}
        <div className="px-5 py-3.5 border-b border-white/10 bg-[#101622] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h3
                className="font-display text-base font-semibold tracking-wide"
                style={{ color: selectedUnit.accentHex }}
              >
                {selectedUnit.name}
              </h3>
              <span className="font-mono-tabular text-xs text-[#d6dce8]">
                LEVEL {selectedUnit.level}
              </span>
              <span className="text-xs text-[#8f99ad]">·</span>
              <span className="text-xs text-[#b7c0d1]">{selectedUnit.role}</span>
              {!isActiveSquad && (
                <>
                  <span className="text-xs text-[#8f99ad]">·</span>
                  <span className="font-mono-tabular text-[11px] text-[#959eb0]">
                    Switch to {selectedUnit.owner === 'dante' ? 'Dante' : 'Zeferra'} (C) to deploy
                  </span>
                </>
              )}
            </div>
            <div className="mt-2 flex items-center gap-3 max-w-md">
              <div className="flex-1 h-1.5 rounded-xs bg-[#1e2636] overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${xpPct}%`,
                    backgroundColor: selectedUnit.accentHex,
                  }}
                />
              </div>
              <span className="font-mono-tabular text-[11px] text-[#b4bdd0] whitespace-nowrap shrink-0">
                {selectedUnit.xp} / {selectedUnit.xpToNext} XP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <p className="font-mono-tabular text-xs font-semibold text-[#7eeeff] whitespace-nowrap">
                {selectedUnit.skillPoints} SKILL {selectedUnit.skillPoints === 1 ? 'POINT' : 'POINTS'}
              </p>
              <p className="font-mono-tabular text-[10px] text-[#8f99ad] whitespace-nowrap">
                {selectedUnit.unlockedSkills.length} / {unitNodes.length} UNLOCKED
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRespecUnit(selectedUnit.unitId)}
              disabled={selectedUnit.unlockedSkills.length === 0}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#192233] hover:bg-[#243149] disabled:opacity-40 border border-white/14 text-xs font-medium text-[#e5eaf5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#e8b84b]" />
              Respec Unit
            </button>
          </div>
        </div>

        {/* Branching Skill Trees */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div
            className={`grid gap-4 ${
              branches.length >= 3
                ? 'grid-cols-1 md:grid-cols-3'
                : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {branches.map((branch) => (
              <div
                key={branch.branchId}
                className="rounded-xl bg-[#111723] border border-white/10 p-3.5 flex flex-col"
              >
                <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-white/10">
                  <span className="font-display text-sm font-semibold tracking-wide text-[#f4f1ea]">
                    {branch.branchLabel}
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[#8d97ab] uppercase">
                    {branch.nodes.filter((n) => selectedUnit.unlockedSkills.includes(n.id)).length}/
                    {branch.nodes.length}
                  </span>
                </div>

                <div className="flex flex-col">
                  {branch.nodes.map((node, idx) => {
                    const isUnlocked = selectedUnit.unlockedSkills.includes(node.id);
                    const prereqMet =
                      !node.requires || selectedUnit.unlockedSkills.includes(node.requires);
                    const canAfford = selectedUnit.skillPoints >= node.cost;
                    const canUnlock = !isUnlocked && prereqMet && canAfford;
                    const prereqNode = node.requires
                      ? unitNodes.find((n) => n.id === node.requires)
                      : null;

                    return (
                      <div key={node.id} className="flex flex-col">
                        {idx > 0 && (
                          <div className="flex justify-center py-1">
                            <div
                              className="w-px h-4"
                              style={{
                                backgroundColor: isUnlocked
                                  ? selectedUnit.accentHex
                                  : prereqMet
                                    ? 'rgba(232,184,75,0.55)'
                                    : 'rgba(255,255,255,0.14)',
                              }}
                            />
                          </div>
                        )}

                        <div
                          className={`rounded-lg border p-3 transition-colors ${
                            isUnlocked
                              ? 'bg-[#172432]'
                              : canUnlock
                                ? 'bg-[#151d2b] border-[#e8b84b]/45'
                                : 'bg-[#0e131d] border-white/8 opacity-85'
                          }`}
                          style={{
                            borderColor: isUnlocked ? `${selectedUnit.accentHex}99` : undefined,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#8d97ab]">
                                Tier {node.tier}
                              </span>
                              <h4 className="text-sm font-semibold text-[#f4f1ea] leading-snug">
                                {node.name}
                              </h4>
                            </div>
                            {isUnlocked ? (
                              <span
                                className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-semibold uppercase shrink-0"
                                style={{ color: selectedUnit.accentHex }}
                              >
                                <Check className="w-3.5 h-3.5" />
                                Active
                              </span>
                            ) : !prereqMet ? (
                              <Lock className="w-3.5 h-3.5 text-[#667085] shrink-0 mt-0.5" />
                            ) : null}
                          </div>

                          <p
                            className="font-mono-tabular text-[11px] font-semibold mt-1.5"
                            style={{
                              color: isUnlocked ? selectedUnit.accentHex : '#e8c170',
                            }}
                          >
                            {node.effectSummary}
                          </p>
                          <p className="text-[11px] text-[#9ea7ba] leading-relaxed mt-1">
                            {node.description}
                          </p>

                          <div className="mt-2.5 pt-2 border-t border-white/8 flex items-center justify-between gap-2">
                            {isUnlocked ? (
                              <span className="font-mono-tabular text-[10px] text-[#8fe8b8]">
                                UNLOCKED · APPLIED IN COMBAT
                              </span>
                            ) : !prereqMet ? (
                              <span className="text-[10px] text-[#7c8599]">
                                Requires {prereqNode?.name ?? 'previous tier'}
                              </span>
                            ) : (
                              <>
                                <span className="font-mono-tabular text-[10px] text-[#b4bdd0]">
                                  COST {node.cost} SP
                                </span>
                                <button
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => onUnlockSkill(node.id)}
                                  className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    canAfford
                                      ? 'bg-[#e8b84b] hover:bg-[#f2c863] text-[#11151d]'
                                      : 'bg-[#1a2232] text-[#6d768a] cursor-not-allowed'
                                  }`}
                                >
                                  {canAfford ? `Unlock (${node.cost} SP)` : 'Need 1 SP'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer: Active Bonuses Summary */}
        <div className="px-5 py-3 border-t border-white/12 bg-[#0b0f16] flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#8c96ab]">
              {selectedUnit.name}&apos;s Active Progression Bonuses
            </p>
            <p className="text-xs text-[#d6dce8] mt-0.5 truncate">
              {activeBonusesText.length > 0
                ? activeBonusesText.join(' · ')
                : 'No skills unlocked yet — spend Skill Points above to upgrade combat & squad stats.'}
            </p>
          </div>
          <span className="font-mono-tabular text-[11px] text-[#8c96ab] whitespace-nowrap shrink-0">
            Shortcut: U
          </span>
        </div>
      </aside>
    </div>
  );
}
