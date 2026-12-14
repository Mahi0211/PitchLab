import { useEffect, useRef, useState } from 'react';
import { resolvePlayerImageUrl } from '../api/playersApi';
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
import {
  getZoneAllowedPositions,
  getZoneAtCoords,
  normalizeRoleCode,
} from '../data/zones';
import type {
  BuildUpApproach,
  DefensiveApproach,
  PassingStyle,
  PlayerSlot,
  TeamPlaystyle,
  TeamTacticsConfig,
  TempoLevel,
  ZonePositionOption,
} from '../types/formation';
import { getDisplaySlotState } from './PitchCanvas';

type SidebarPanelMode = 'profile' | 'instructions' | 'team';

interface SkillSidebarProps {
  selectedPlayer: PlayerSlot;
  fluidEnabled: boolean;
  fluidPhase: 'attacking' | 'defending';
  teamTactics: TeamTacticsConfig;
  onOpenPlayerPicker: (slotId: number) => void;
  onChangePlayerRole: (id: number, option: ZonePositionOption) => void;
  onUpdatePlayerRating: (slotId: number, nextRating: number) => void;
  onToggleInstruction: (instructionName: string) => void;
  onChangeTeamTactics: (next: TeamTacticsConfig) => void;
}

export function SkillSidebar({
  selectedPlayer,
  fluidEnabled,
  fluidPhase,
  teamTactics,
  onOpenPlayerPicker,
  onChangePlayerRole,
  onUpdatePlayerRating,
  onToggleInstruction,
  onChangeTeamTactics,
}: SkillSidebarProps) {
  const [panelMode, setPanelMode] = useState<SidebarPanelMode>('profile');
  const [ratingDraft, setRatingDraft] = useState<string>('');
  const catalogRef = useRef<HTMLDivElement>(null);

  const assigned = selectedPlayer.assignedPlayer;
  const resolvedImg = resolvePlayerImageUrl(assigned?.imageUrl);
  const displaySlot = getDisplaySlotState(selectedPlayer, fluidEnabled, fluidPhase);

  useEffect(() => {
    if (catalogRef.current) {
      catalogRef.current.scrollTop = 0;
    }
  }, [selectedPlayer.id, panelMode]);

  useEffect(() => {
    setRatingDraft(assigned?.overallRating ? String(assigned.overallRating) : '');
  }, [selectedPlayer.id, assigned?.playerId, assigned?.overallRating]);

  const playerInstructions = selectedPlayer.instructions ?? [];
  const assignedInstructionSet = new Set(playerInstructions);
  const currentZone = getZoneAtCoords(displaySlot.x, displaySlot.y);
  const zoneAllowedPositions =
    displaySlot.cat === 'GK' ? [] : getZoneAllowedPositions(currentZone);
  const canonicalSelectedCode = normalizeRoleCode(displaySlot.code);

  const attackingStyle =
    assigned?.attackingPlaystyle || assigned?.playerPlaystyle || '';
  const defendingStyle = assigned?.defendingPlaystyle || '';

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

  const commitRating = (rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 40 || parsed > 120) return;
    if (Math.round(parsed) === assigned?.overallRating) return;
    onUpdatePlayerRating(selectedPlayer.id, Math.round(parsed));
  };

  return (
    <aside className="order-3 lg:order-1 w-full flex flex-col gap-gutter-md lg:h-[calc(100dvh-92px)] lg:min-h-[540px]">
      {/* Card 1: Selected Player Inspector */}
      <article className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm shrink-0">
        <header className="flex items-start justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-10 h-10 rounded bg-dark-primary-container border border-dark-primary/35 text-dark-on-primary-container font-headline text-title-sm tabular-nums flex items-center justify-center shrink-0">
              {displaySlot.code}
            </span>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="font-headline text-title-sm text-dark-on-surface truncate">
                  {displaySlot.role}
                </h2>
                {fluidEnabled && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold uppercase shrink-0 ${
                      fluidPhase === 'defending'
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-400/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                    }`}
                  >
                    {fluidPhase === 'defending' ? 'DEF' : 'ATK'}
                  </span>
                )}
              </div>
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                {displaySlot.cat} · Slot #{selectedPlayer.id} · Z{currentZone.id}
              </span>
            </div>
          </div>
          <span className="font-mono text-mono-sm text-dark-on-primary-container tabular-nums shrink-0 pt-0.5">
            {displaySlot.x.toFixed(1)}%, {displaySlot.y.toFixed(1)}%
          </span>
        </header>

        {/* Assigned Player Card Picker Trigger */}
        <button
          type="button"
          onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
          className="w-full text-left rounded bg-dark-surface-dim border border-dark-outline-variant hover:border-dark-primary/70 px-2.5 py-2 flex items-center justify-between gap-2.5 transition-colors"
        >
          {assigned ? (
            <div className="flex items-center gap-2.5 min-w-0">
              {resolvedImg ? (
                <div className="w-10 h-10 rounded-lg overflow-hidden border border-dark-primary/50 shrink-0 bg-dark-surface-container">
                  <img
                    src={resolvedImg}
                    alt={assigned.name}
                    className="w-full h-full object-cover object-top scale-[1.32] origin-[50%_10%]"
                  />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg border border-dark-outline-variant bg-dark-surface-container flex items-center justify-center font-mono text-xs font-bold text-dark-primary shrink-0">
                  {assigned.overallRating ?? displaySlot.code}
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-headline text-label-lg text-dark-primary truncate">
                    {assigned.name}
                  </span>
                  {assigned.overallRating !== undefined && (
                    <span className="px-1.5 py-0.2 rounded bg-dark-primary-container font-mono text-[10px] font-bold text-dark-on-primary-container shrink-0">
                      {assigned.overallRating}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                  Nat {assigned.naturalPosition}
                  {attackingStyle ? ` · ${attackingStyle}` : ''}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-dark-on-surface-variant min-w-0">
              <span
                className="material-symbols-outlined text-[16px] text-dark-primary"
                aria-hidden="true"
              >
                person_search
              </span>
              <span className="font-body text-[12px] truncate">
                Add / Select Player Card...
              </span>
            </div>
          )}
          <span className="px-2 py-0.5 rounded bg-dark-surface-container-high font-label text-[10px] text-dark-on-surface shrink-0">
            {assigned ? 'Change' : 'Select'}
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

        {/* Assigned Individual Instructions */}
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

      {/* Card 2: Tabbed Player Profile / Instructions / Team Tactics */}
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md flex-1 min-h-0">
        <div
          className="bg-dark-surface-dim border border-dark-outline-variant rounded-full p-1 grid grid-cols-3 gap-1 shrink-0"
          role="tablist"
          aria-label="Sidebar configuration mode"
        >
          {(
            [
              { id: 'profile', label: 'Playstyle' },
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

        {panelMode === 'profile' && (
          <div
            ref={catalogRef}
            className="flex flex-col gap-gutter-md max-h-[380px] lg:max-h-none flex-1 min-h-[180px] overflow-y-auto skills-scrollbar pr-gutter-xs"
          >
            {assigned ? (
              <>
                {/* Squad Rating Quick Editor */}
                <div className="rounded bg-dark-surface-container border border-dark-outline-variant p-gutter-md flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Current Squad Rating
                    </span>
                    <span className="font-mono text-[11px] text-dark-primary">
                      Saved in My Player DB
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlayerRating(
                          selectedPlayer.id,
                          (assigned.overallRating ?? 85) - 1
                        )
                      }
                      className="w-8 h-8 rounded bg-dark-surface-dim border border-dark-outline-variant hover:border-dark-primary font-mono text-sm text-dark-on-surface"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={40}
                      max={120}
                      value={ratingDraft}
                      onChange={(e) => setRatingDraft(e.target.value)}
                      onBlur={() => commitRating(ratingDraft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitRating(ratingDraft);
                        }
                      }}
                      className="flex-1 bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 text-center font-mono text-title-sm font-bold text-dark-on-surface tabular-nums focus:border-dark-primary"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePlayerRating(
                          selectedPlayer.id,
                          (assigned.overallRating ?? 85) + 1
                        )
                      }
                      className="w-8 h-8 rounded bg-dark-surface-dim border border-dark-outline-variant hover:border-dark-primary font-mono text-sm text-dark-on-surface"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={() => commitRating(ratingDraft)}
                      className="px-2.5 h-8 rounded bg-dark-primary-container border border-dark-primary/40 text-dark-on-primary-container font-label text-label-sm font-semibold hover:bg-dark-primary hover:text-dark-on-primary transition-colors"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {/* Attacking & Defending Playstyles */}
                <div className="rounded bg-dark-surface-container border border-dark-outline-variant p-gutter-md flex flex-col gap-2.5">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Player Playstyles
                  </span>

                  <div className="flex items-center justify-between gap-2 bg-rose-950/25 border border-rose-500/30 rounded px-2.5 py-2">
                    <span className="font-label text-[10px] uppercase tracking-wider text-rose-300">
                      Attacking
                    </span>
                    <span className="font-headline text-label-lg text-dark-on-surface text-right">
                      {attackingStyle || 'Not set'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-blue-950/25 border border-blue-500/30 rounded px-2.5 py-2">
                    <span className="font-label text-[10px] uppercase tracking-wider text-blue-300">
                      Defending
                    </span>
                    <span className="font-headline text-label-lg text-dark-on-surface text-right">
                      {defendingStyle || 'Not set'}
                    </span>
                  </div>
                </div>

                {/* Playable Positions */}
                <div className="rounded bg-dark-surface-container border border-dark-outline-variant p-gutter-md flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Playable Positions
                    </span>
                    <span className="font-mono text-[11px] text-dark-secondary">
                      Natural: {assigned.naturalPosition}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(assigned.playablePositions && assigned.playablePositions.length > 0
                      ? assigned.playablePositions
                      : [assigned.naturalPosition]
                    ).map((pos) => {
                      const matchesSlot =
                        normalizeRoleCode(pos) === canonicalSelectedCode;
                      return (
                        <span
                          key={pos}
                          className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
                            matchesSlot
                              ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                              : 'bg-dark-surface-dim text-dark-on-surface border-dark-outline-variant'
                          }`}
                        >
                          {pos}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-dark-surface-container-high border border-dark-outline-variant hover:border-dark-primary/70 font-label text-label-sm text-dark-on-surface transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit Card Details or Swap Player</span>
                </button>
              </>
            ) : (
              <div className="rounded bg-dark-surface-container border border-dashed border-dark-outline-variant p-gutter-lg flex flex-col items-center text-center gap-2.5">
                <span
                  className="material-symbols-outlined text-2xl text-dark-primary"
                  aria-hidden="true"
                >
                  badge
                </span>
                <p className="font-headline text-title-sm text-dark-on-surface">
                  No player assigned to #{selectedPlayer.id} ({displaySlot.code})
                </p>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Add a player card from your personal DB with image, Attacking &amp;
                  Defending playstyles, squad rating, and playable zones.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    add_circle
                  </span>
                  <span>Add / Select Player</span>
                </button>
              </div>
            )}
          </div>
        )}

        {panelMode === 'instructions' && (
          <>
            <div className="flex items-center justify-between gap-gutter-sm shrink-0">
              <h3 className="font-headline text-title-sm text-dark-on-surface">
                Player Instructions
              </h3>
              <span className="font-mono text-mono-sm text-dark-on-primary-container tabular-nums">
                {playerInstructions.length}/{MAX_INSTRUCTIONS_PER_PLAYER} for {displaySlot.code}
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
