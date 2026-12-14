import { useEffect, useRef, useState } from 'react';
import { MAX_SKILLS_PER_PLAYER } from '../data/formations';
import { POSITION_FILTERS, SKILLS_CATALOG } from '../data/skills';
import {
  getZoneAllowedPositions,
  getZoneAtCoords,
  normalizeRoleCode,
} from '../data/zones';
import {
  ATTACKING_APPROACHES,
  BUILD_UP_APPROACHES,
  DEFENSIVE_APPROACHES,
  INDIVIDUAL_INSTRUCTIONS_CATALOG,
  MAX_INSTRUCTIONS_PER_PLAYER,
  PASSING_STYLES,
  TEAM_PLAYSTYLES,
  TEMPO_LEVELS,
  applyPlaystylePreset,
} from '../data/tacticsCatalog';
import type {
  BuildUpApproach,
  DefensiveApproach,
  PassingStyle,
  PlayerSlot,
  SkillFilter,
  TeamPlaystyle,
  TeamTacticsConfig,
  TempoLevel,
  ZonePositionOption,
} from '../types/formation';

type SidebarPanelMode = 'skills' | 'instructions' | 'team';

interface SkillSidebarProps {
  selectedPlayer: PlayerSlot;
  activeSkillFilter: SkillFilter;
  teamTactics: TeamTacticsConfig;
  onOpenPlayerPicker: (slotId: number) => void;
  onChangePlayerRole: (id: number, option: ZonePositionOption) => void;
  onChangeSkillFilter: (filter: SkillFilter) => void;
  onToggleSkill: (skillName: string) => void;
  onToggleInstruction: (instructionName: string) => void;
  onChangeTeamTactics: (next: TeamTacticsConfig) => void;
}

export function SkillSidebar({
  selectedPlayer,
  activeSkillFilter,
  teamTactics,
  onOpenPlayerPicker,
  onChangePlayerRole,
  onChangeSkillFilter,
  onToggleSkill,
  onToggleInstruction,
  onChangeTeamTactics,
}: SkillSidebarProps) {
  const [panelMode, setPanelMode] = useState<SidebarPanelMode>('skills');
  const catalogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (catalogRef.current) {
      catalogRef.current.scrollTop = 0;
    }
  }, [activeSkillFilter, selectedPlayer.id, panelMode]);

  const assignedSkillSet = new Set(selectedPlayer.skills);
  const playerInstructions = selectedPlayer.instructions ?? [];
  const assignedInstructionSet = new Set(playerInstructions);
  const currentZone = getZoneAtCoords(selectedPlayer.x, selectedPlayer.y);
  const zoneAllowedPositions =
    selectedPlayer.cat === 'GK' ? [] : getZoneAllowedPositions(currentZone);
  const canonicalSelectedCode = normalizeRoleCode(selectedPlayer.code);

  const filteredSkills =
    activeSkillFilter === 'ALL'
      ? SKILLS_CATALOG
      : SKILLS_CATALOG.filter((skill) => skill.cat === activeSkillFilter);

  const updateTactic = <K extends keyof TeamTacticsConfig>(
    key: K,
    value: TeamTacticsConfig[K]
  ) => {
    if (key === 'teamPlaystyle') {
      onChangeTeamTactics(applyPlaystylePreset(value as TeamPlaystyle));
      return;
    }
    onChangeTeamTactics({
      ...teamTactics,
      [key]: value,
    });
  };

  return (
    <aside className="order-3 lg:order-1 w-full flex flex-col gap-gutter-md lg:h-[calc(100dvh-92px)] lg:min-h-[540px]">
      {/* Card 1: Selected Player Inspector */}
      <article className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm shrink-0">
        <header className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-10 h-10 rounded bg-dark-primary-container border border-dark-primary/35 text-dark-on-primary-container font-headline text-title-sm tabular-nums flex items-center justify-center shrink-0">
              {selectedPlayer.code}
            </span>
            <div className="flex flex-col min-w-0">
              <h2 className="font-headline text-title-sm text-dark-on-surface truncate">
                {selectedPlayer.role}
              </h2>
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                {selectedPlayer.cat} · Slot #{selectedPlayer.id}
              </span>
            </div>
          </div>
          <span className="font-mono text-mono-sm text-dark-on-primary-container tabular-nums shrink-0 pt-0.5">
            {selectedPlayer.x.toFixed(1)}%, {selectedPlayer.y.toFixed(1)}%
          </span>
        </header>

        {/* PESDB / eFootball Assigned Player Search Trigger */}
        <button
          type="button"
          onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
          className="w-full text-left rounded bg-dark-surface-dim border border-dark-outline-variant hover:border-dark-primary/70 px-2.5 py-2 flex items-center justify-between gap-2 transition-colors"
        >
          {selectedPlayer.assignedPlayer ? (
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-headline text-label-lg text-dark-primary truncate">
                  {selectedPlayer.assignedPlayer.name}
                </span>
                {selectedPlayer.assignedPlayer.overallRating && (
                  <span className="px-1.5 py-0.2 rounded bg-dark-primary-container font-mono text-[10px] font-bold text-dark-on-primary-container">
                    {selectedPlayer.assignedPlayer.overallRating}
                  </span>
                )}
              </div>
              <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                {selectedPlayer.assignedPlayer.playerPlaystyle || 'No playstyle'} · Nat{' '}
                {selectedPlayer.assignedPlayer.naturalPosition}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-dark-on-surface-variant min-w-0">
              <span className="material-symbols-outlined text-[16px] text-dark-primary" aria-hidden="true">
                search
              </span>
              <span className="font-body text-[12px] truncate">
                Assign Player from PESDB DB...
              </span>
            </div>
          )}
          <span className="px-2 py-0.5 rounded bg-dark-surface-container-high font-label text-[10px] text-dark-on-surface shrink-0">
            {selectedPlayer.assignedPlayer ? 'Change' : 'Search'}
          </span>
        </button>

        {/* Shared Zone Position Switcher (Zones 5, 6, 8, 10, 13, 15) */}
        {zoneAllowedPositions.length > 1 && (
          <div className="flex items-center justify-between gap-2 pt-gutter-xs border-t border-dark-outline-variant/60">
            <span className="font-label text-[10px] text-dark-secondary uppercase tracking-wider">
              Zone {currentZone.id} Role
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {zoneAllowedPositions.map((option) => {
                const isActive = canonicalSelectedCode === option.code.toUpperCase();
                return (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => onChangePlayerRole(selectedPlayer.id, option)}
                    title={`Switch player to ${option.code} (${option.role})`}
                    className={`px-2.5 py-0.5 rounded font-headline text-[11px] font-bold transition-colors ${
                      isActive
                        ? 'bg-dark-primary text-dark-on-primary border border-dark-primary'
                        : 'bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface hover:border-dark-primary/50'
                    }`}
                  >
                    {option.code}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Assigned Skills on Selected Player + 5-segment progress indicator */}
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
              Assigned Skills
            </span>
            <span className="font-mono text-mono-sm text-dark-on-surface tabular-nums">
              {selectedPlayer.skills.length}/{MAX_SKILLS_PER_PLAYER}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
            {Array.from({ length: MAX_SKILLS_PER_PLAYER }, (_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-colors duration-state-change ${
                  idx < selectedPlayer.skills.length
                    ? 'bg-dark-primary'
                    : 'bg-dark-surface-container-highest'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-gutter-xs min-h-[26px] pt-0.5">
            {selectedPlayer.skills.length === 0 ? (
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Click a skill below to assign
              </span>
            ) : (
              selectedPlayer.skills.map((skillName) => (
                <span
                  key={skillName}
                  className="inline-flex items-center gap-gutter-xs pl-gutter-md pr-gutter-xs py-1 rounded-full bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
                >
                  <span>{skillName}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${skillName}`}
                    onClick={() => onToggleSkill(skillName)}
                    className="inline-flex items-center justify-center w-4 h-4 rounded-full hover:bg-black/15"
                  >
                    <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Assigned Individual Instructions (visible when any assigned) */}
        {playerInstructions.length > 0 && (
          <div className="flex flex-col gap-1 pt-gutter-xs border-t border-dark-outline-variant">
            <div className="flex items-center justify-between">
              <span className="font-label text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                Instructions
              </span>
              <span className="font-mono text-[11px] text-dark-on-secondary-container tabular-nums">
                {playerInstructions.length}/{MAX_INSTRUCTIONS_PER_PLAYER}
              </span>
            </div>
            <div className="flex flex-wrap gap-gutter-xs">
              {playerInstructions.map((instName) => (
                <span
                  key={instName}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-[11px]"
                >
                  <span>{instName}</span>
                  <button
                    type="button"
                    aria-label={`Remove instruction ${instName}`}
                    onClick={() => onToggleInstruction(instName)}
                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-white/10"
                  >
                    <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </article>

      {/* Card 2: Tabbed Skills / Individual Instructions / Team Tactics */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md flex-1 min-h-0">
        {/* Panel Mode Switcher */}
        <div
          className="bg-dark-surface-dim border border-dark-outline-variant rounded-full p-1 grid grid-cols-3 gap-1 shrink-0"
          role="tablist"
          aria-label="Sidebar configuration mode"
        >
          {(
            [
              { id: 'skills', label: 'Skills' },
              { id: 'instructions', label: 'Instructions' },
              { id: 'team', label: 'Team Tactics' },
            ] as const
          ).map((mode) => {
            const active = panelMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPanelMode(mode.id)}
                className={`py-1 rounded-full font-label text-[11px] transition-colors duration-state-change text-center ${
                  active
                    ? 'bg-dark-primary text-dark-on-primary font-semibold'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {panelMode === 'skills' && (
          <>
            <div className="flex flex-col gap-gutter-sm shrink-0">
              <div className="flex items-center justify-between gap-gutter-sm">
                <h3 className="font-headline text-title-sm text-dark-on-surface">
                  eFootball Skills
                </h3>
                <span
                  className={`font-body text-body-sm ${
                    activeSkillFilter === 'ALL'
                      ? 'text-dark-on-surface-variant'
                      : 'text-dark-on-primary-container'
                  }`}
                >
                  {activeSkillFilter === 'ALL'
                    ? 'Showing all positions'
                    : `Filtered by ${activeSkillFilter}`}
                </span>
              </div>

              <div
                className="bg-dark-surface-dim border border-dark-outline-variant rounded-full p-1 grid grid-cols-5 gap-1"
                role="group"
                aria-label="Filter skills by position"
              >
                {POSITION_FILTERS.map((filter) => {
                  const isActive = filter.value === activeSkillFilter;
                  return (
                    <button
                      key={filter.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onChangeSkillFilter(filter.value)}
                      className={
                        isActive
                          ? 'py-1 rounded-full bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold transition-colors duration-state-change text-center'
                          : 'py-1 rounded-full text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm transition-colors duration-state-change text-center'
                      }
                    >
                      <span>{filter.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              ref={catalogRef}
              className="flex flex-col gap-gutter-sm max-h-[380px] lg:max-h-none flex-1 min-h-[180px] overflow-y-auto skills-scrollbar pr-gutter-xs"
            >
              {filteredSkills.map((skill) => {
                const isAssigned = assignedSkillSet.has(skill.name);
                return (
                  <div
                    key={skill.name}
                    role="button"
                    tabIndex={0}
                    onClick={() => onToggleSkill(skill.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleSkill(skill.name);
                      }
                    }}
                    className={`rounded p-gutter-md flex flex-col gap-gutter-xs cursor-pointer transition-colors duration-state-change border ${
                      isAssigned
                        ? 'bg-[#12291E] border-dark-primary'
                        : 'bg-dark-surface-container hover:bg-dark-surface-bright border-dark-outline-variant'
                    }`}
                  >
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h4 className="font-headline text-title-sm text-dark-on-surface">
                        {skill.name}
                      </h4>
                      <span
                        className={`font-label text-label-sm ${
                          isAssigned ? 'text-dark-primary' : 'text-dark-on-surface-variant'
                        }`}
                      >
                        {isAssigned ? 'Assigned' : skill.cat}
                      </span>
                    </header>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      {skill.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {panelMode === 'instructions' && (
          <>
            <div className="flex items-center justify-between gap-gutter-sm shrink-0">
              <h3 className="font-headline text-title-sm text-dark-on-surface">
                Player Instructions
              </h3>
              <span className="font-mono text-mono-sm text-dark-on-primary-container tabular-nums">
                {playerInstructions.length}/{MAX_INSTRUCTIONS_PER_PLAYER} for {selectedPlayer.code}
              </span>
            </div>

            <div
              ref={catalogRef}
              className="flex flex-col gap-gutter-sm max-h-[380px] lg:max-h-none flex-1 min-h-[180px] overflow-y-auto skills-scrollbar pr-gutter-xs"
            >
              {INDIVIDUAL_INSTRUCTIONS_CATALOG.map((inst) => {
                const isAssigned = assignedInstructionSet.has(inst.name);
                return (
                  <div
                    key={inst.name}
                    role="button"
                    tabIndex={0}
                    onClick={() => onToggleInstruction(inst.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleInstruction(inst.name);
                      }
                    }}
                    className={`rounded p-gutter-md flex flex-col gap-gutter-xs cursor-pointer transition-colors duration-state-change border ${
                      isAssigned
                        ? 'bg-[#12291E] border-dark-primary'
                        : 'bg-dark-surface-container hover:bg-dark-surface-bright border-dark-outline-variant'
                    }`}
                  >
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h4 className="font-headline text-title-sm text-dark-on-surface">
                        {inst.name}
                      </h4>
                      <span
                        className={`font-label text-label-sm ${
                          isAssigned ? 'text-dark-primary' : 'text-dark-on-surface-variant'
                        }`}
                      >
                        {isAssigned ? 'Active' : inst.category}
                      </span>
                    </header>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      {inst.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {panelMode === 'team' && (
          <div
            ref={catalogRef}
            className="flex flex-col gap-gutter-md max-h-[380px] lg:max-h-none flex-1 min-h-[180px] overflow-y-auto skills-scrollbar pr-gutter-xs"
          >
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Team Playstyle
              </span>
              <select
                value={teamTactics.teamPlaystyle}
                onChange={(e) => updateTactic('teamPlaystyle', e.target.value as TeamPlaystyle)}
                className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                {TEAM_PLAYSTYLES.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </select>
              <span className="font-body text-[11px] text-dark-on-surface-variant">
                Switching playstyle loads recommended sliders and approaches.
              </span>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Attacking Approach
              </span>
              <select
                value={teamTactics.attackingApproach}
                onChange={(e) => updateTactic('attackingApproach', e.target.value)}
                className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                {ATTACKING_APPROACHES.map((approach) => (
                  <option key={approach} value={approach}>
                    {approach}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Defensive Approach
              </span>
              <select
                value={teamTactics.defensiveApproach}
                onChange={(e) =>
                  updateTactic('defensiveApproach', e.target.value as DefensiveApproach)
                }
                className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                {DEFENSIVE_APPROACHES.map((approach) => (
                  <option key={approach} value={approach}>
                    {approach}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Build-Up Approach
              </span>
              <select
                value={teamTactics.buildUpApproach}
                onChange={(e) =>
                  updateTactic('buildUpApproach', e.target.value as BuildUpApproach)
                }
                className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                {BUILD_UP_APPROACHES.map((buildUp) => (
                  <option key={buildUp} value={buildUp}>
                    {buildUp}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Passing
                </span>
                <select
                  value={teamTactics.passingStyle}
                  onChange={(e) => updateTactic('passingStyle', e.target.value as PassingStyle)}
                  className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {PASSING_STYLES.map((passing) => (
                    <option key={passing} value={passing}>
                      {passing}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Tempo
                </span>
                <select
                  value={teamTactics.tempo}
                  onChange={(e) => updateTactic('tempo', e.target.value as TempoLevel)}
                  className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {TEMPO_LEVELS.map((tempo) => (
                    <option key={tempo} value={tempo}>
                      {tempo}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {(
              [
                { key: 'pressingIntensity', label: 'Pressing Intensity' },
                { key: 'defensiveLine', label: 'Defensive Line' },
                { key: 'width', label: 'Team Width' },
              ] as const
            ).map((slider) => (
              <label key={slider.key} className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    {slider.label}
                  </span>
                  <span className="font-mono text-mono-sm text-dark-on-primary-container tabular-nums">
                    {teamTactics[slider.key]}/10
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={teamTactics[slider.key]}
                  onChange={(e) => updateTactic(slider.key, Number(e.target.value))}
                  className="w-full accent-[#1AE885] cursor-pointer"
                />
              </label>
            ))}
          </div>
        )}
      </section>
    </aside>
  );
}
