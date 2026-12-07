import { useEffect, useRef } from 'react';
import { MAX_SKILLS_PER_PLAYER } from '../data/formations';
import { POSITION_FILTERS, SKILLS_CATALOG } from '../data/skills';
import type { PlayerSlot, SkillFilter } from '../types/formation';

interface SkillSidebarProps {
  selectedPlayer: PlayerSlot;
  activeSkillFilter: SkillFilter;
  onChangeSkillFilter: (filter: SkillFilter) => void;
  onToggleSkill: (skillName: string) => void;
}

export function SkillSidebar({
  selectedPlayer,
  activeSkillFilter,
  onChangeSkillFilter,
  onToggleSkill,
}: SkillSidebarProps) {
  const catalogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (catalogRef.current) {
      catalogRef.current.scrollTop = 0;
    }
  }, [activeSkillFilter, selectedPlayer.id]);

  const assignedSet = new Set(selectedPlayer.skills);
  const filteredSkills =
    activeSkillFilter === 'ALL'
      ? SKILLS_CATALOG
      : SKILLS_CATALOG.filter((skill) => skill.cat === activeSkillFilter);

  return (
    <aside className="order-3 lg:order-1 w-full flex flex-col gap-gutter-md lg:h-[calc(100dvh-92px)] lg:min-h-[540px]">
      {/* Card 1: Selected Player Inspector */}
      <article className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shrink-0">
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

        {/* Assigned Skills on Selected Player + 5-segment progress indicator */}
        <div className="flex flex-col gap-gutter-sm">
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

          <div className="flex flex-wrap gap-gutter-xs min-h-[28px]">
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
      </article>

      {/* Card 2: eFootball Skills Catalog */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md flex-1 min-h-0">
        <div className="flex flex-col gap-gutter-sm shrink-0">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h3 className="font-headline text-title-sm text-dark-on-surface">eFootball Skills</h3>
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

        {/* Scrollable Skill List */}
        <div
          ref={catalogRef}
          className="flex flex-col gap-gutter-sm max-h-[380px] lg:max-h-none flex-1 min-h-[180px] overflow-y-auto skills-scrollbar pr-gutter-xs"
        >
          {filteredSkills.map((skill) => {
            const isAssigned = assignedSet.has(skill.name);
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
                  <h4 className="font-headline text-title-sm text-dark-on-surface">{skill.name}</h4>
                  <span
                    className={`font-label text-label-sm ${
                      isAssigned ? 'text-dark-primary' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {isAssigned ? 'Assigned' : skill.cat}
                  </span>
                </header>
                <p className="font-body text-body-sm text-dark-on-surface-variant">{skill.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
