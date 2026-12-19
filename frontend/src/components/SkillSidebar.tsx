import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { resolvePlayerImageUrl } from '../api/playersApi';
import {
  computePlayerHonourTags,
  findPlayerTelemetryRecord,
  getHonourBadgeClasses,
  resolveCurrentExperimentMeta,
} from '../utils/playerTelemetry';
import { cloneSearchParams } from '../utils/routing';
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
  getZoneAtCoords,
  normalizeRoleCode,
} from '../data/zones';
import type {
  BuildUpApproach,
  DefensiveApproach,
  PassingStyle,
  PlayerSlot,
  PlayerTelemetryResponse,
  TeamPlaystyle,
  TeamTacticsConfig,
  TempoLevel,
} from '../types/formation';
import { getDisplaySlotState } from './PitchCanvas';

type SidebarPanelMode = 'profile' | 'instructions' | 'team';

interface SkillSidebarProps {
  selectedPlayer: PlayerSlot;
  fluidEnabled: boolean;
  fluidPhase: 'attacking' | 'defending';
  teamTactics: TeamTacticsConfig;
  currentFormationKey: string;
  activeFormationName: string;
  playerTelemetry: PlayerTelemetryResponse | null;
  onOpenPlayerPicker: (slotId: number) => void;
  onOpenSquadDrawer: () => void;
  onUpdatePlayerRating: (slotId: number, nextRating: number) => void;
  onToggleInstruction: (instructionName: string) => void;
  onChangeTeamTactics: (next: TeamTacticsConfig) => void;
}

export function SkillSidebar({
  selectedPlayer,
  fluidEnabled,
  fluidPhase,
  teamTactics,
  currentFormationKey,
  activeFormationName,
  playerTelemetry,
  onOpenPlayerPicker,
  onOpenSquadDrawer,
  onUpdatePlayerRating,
  onToggleInstruction,
  onChangeTeamTactics,
}: SkillSidebarProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const panelMode: SidebarPanelMode =
    urlTab === 'instructions' || urlTab === 'team' ? urlTab : 'profile';
  const [ratingDraft, setRatingDraft] = useState<string>('');
  const catalogRef = useRef<HTMLDivElement>(null);

  const setPanelMode = (nextMode: SidebarPanelMode) => {
    const paramVal = nextMode === 'profile' ? 'playstyle' : nextMode;
    setSearchParams(cloneSearchParams(searchParams, { tab: paramVal }));
  };

  const assigned = selectedPlayer.assignedPlayer;
  const resolvedImg = resolvePlayerImageUrl(assigned?.imageUrl);
  const displaySlot = getDisplaySlotState(selectedPlayer, fluidEnabled, fluidPhase);

  const activeExpMeta = resolveCurrentExperimentMeta(
    playerTelemetry,
    currentFormationKey,
    activeFormationName
  );
  const telemetryRecord = findPlayerTelemetryRecord(playerTelemetry, assigned);
  const blockStats =
    activeExpMeta && telemetryRecord
      ? telemetryRecord.byBlock[activeExpMeta.blockId] ?? null
      : null;
  const overallStats = telemetryRecord?.overall ?? null;
  const honourBadges = computePlayerHonourTags(telemetryRecord, blockStats);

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
    <aside className="order-3 lg:order-1 w-full flex flex-col lg:h-[calc(100dvh-134px)] lg:min-h-[540px]">
      <article className="liquid-glass rounded-lg flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Compact Telemetry Slot Header */}
        <header className="px-4 pt-3.5 pb-2.5 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold text-dark-primary tracking-wide">
                {displaySlot.code} · Slot #{selectedPlayer.id}
              </span>
              {fluidEnabled && (
                <span
                  className={`px-1.5 py-0.2 rounded font-mono text-[9px] font-bold uppercase ${
                    fluidPhase === 'defending'
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-400/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                  }`}
                >
                  {fluidPhase === 'defending' ? 'DEF' : 'ATK'}
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-dark-primary tabular-nums">
              X {displaySlot.x.toFixed(1)}% · Y {displaySlot.y.toFixed(1)}%
            </span>
          </div>

          {/* Assigned Player Row */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {assigned && resolvedImg ? (
                <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-dark-primary/80 shrink-0 bg-[#080E0B]">
                  <img
                    src={resolvedImg}
                    alt={assigned.name}
                    className="w-full h-full object-cover object-top scale-[1.32] origin-[50%_10%]"
                  />
                </div>
              ) : (
                <div
                  className={`liquid-orb w-11 h-11 rounded-full border-2 flex items-center justify-center font-headline text-[15px] font-bold tabular-nums shrink-0 ${
                    assigned
                      ? 'border-dark-primary text-white shadow-[0_0_20px_rgba(26,232,133,0.28)]'
                      : 'border-white/20 text-dark-primary'
                  }`}
                >
                  {assigned ? assigned.overallRating ?? displaySlot.code : displaySlot.code}
                </div>
              )}

              <div className="flex flex-col min-w-0">
                <h2 className="font-headline text-[15px] font-bold text-white leading-tight truncate">
                  {assigned ? assigned.name : displaySlot.role}
                </h2>
                <span className="font-body text-[12px] text-dark-on-surface-variant truncate mt-0.5">
                  {assigned
                    ? `Nat ${assigned.naturalPosition}${attackingStyle ? ` · ${attackingStyle}` : ''}`
                    : `Unassigned slot · Z${currentZone.id} ${currentZone.name}`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
              className="px-3 py-1.5 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/70 font-label text-[12px] font-semibold text-white transition-colors shrink-0"
            >
              {assigned ? 'Swap' : 'Assign'}
            </button>
          </div>

          {/* Goals / Assists / Ratings / MOM Honours at Top (above tab switcher) */}
          {assigned && (honourBadges.length > 0 || (overallStats?.appearances ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {honourBadges.map((badge) => (
                <span
                  key={badge.id}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-label text-[10px] font-semibold leading-tight ${getHonourBadgeClasses(
                    badge.tone
                  )}`}
                >
                  <span className="material-symbols-outlined text-[12px] shrink-0" aria-hidden="true">
                    {badge.icon === 'trophy'
                      ? 'emoji_events'
                      : badge.icon === 'medal'
                        ? 'workspace_premium'
                        : badge.icon === 'mom'
                          ? 'star'
                          : 'assistant_navigation'}
                  </span>
                  <span>{badge.label}</span>
                </span>
              ))}

              {honourBadges.length === 0 && overallStats && overallStats.appearances > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full liquid-glass-well border border-white/10 font-mono text-[10px]">
                  <span className="text-amber-300 font-semibold">{overallStats.goals}G</span>
                  <span className="text-dark-on-surface-variant">·</span>
                  <span className="text-sky-300 font-semibold">{overallStats.assists}A</span>
                  {overallStats.avgRating !== null && (
                    <>
                      <span className="text-dark-on-surface-variant">·</span>
                      <span className="text-dark-primary font-semibold">
                        {overallStats.avgRating.toFixed(2)} Rtg
                      </span>
                    </>
                  )}
                  {overallStats.momCount > 0 && (
                    <>
                      <span className="text-dark-on-surface-variant">·</span>
                      <span className="text-violet-300 font-semibold">
                        {overallStats.momCount} MOM
                      </span>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {playerInstructions.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {playerInstructions.map((instName) => (
                <span
                  key={instName}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-[10px]"
                >
                  <span>{instName}</span>
                  <button
                    type="button"
                    aria-label={`Remove instruction ${instName}`}
                    onClick={() => onToggleInstruction(instName)}
                    className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full hover:bg-white/10"
                  >
                    <span className="material-symbols-outlined text-[11px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Underline Tab Switcher */}
        <div
          className="grid grid-cols-3 border-b border-dark-outline-variant px-4 shrink-0"
          role="tablist"
          aria-label="Sidebar configuration mode"
        >
          {(
            [
              { id: 'profile', label: 'Playstyle' },
              { id: 'instructions', label: 'Instructions' },
              { id: 'team', label: 'Team' },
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
                className={`py-2.5 font-label text-[12px] font-semibold border-b-2 transition-colors text-center ${
                  active
                    ? 'border-dark-primary text-white'
                    : 'border-transparent text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div
          ref={catalogRef}
          className="flex-1 min-h-0 overflow-y-auto skills-scrollbar p-3.5 flex flex-col gap-3"
        >
          {panelMode === 'profile' && (
            <>
              {assigned ? (
                <>
                  {/* Squad Rating */}
                  <div className="flex flex-col gap-2 pb-3 border-b border-dark-outline-variant/70">
                    <div className="flex items-center justify-between">
                      <span className="font-body text-[12px] text-dark-on-surface-variant">
                        Squad Rating
                      </span>
                      <span className="font-mono text-[11px] text-dark-primary">
                        Synced to DB
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlayerRating(
                            selectedPlayer.id,
                            (assigned.overallRating ?? 85) - 1
                          )
                        }
                        className="w-8 h-8 rounded-lg liquid-glass-well border border-white/10 hover:border-dark-primary font-mono text-sm text-white"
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
                        className="flex-1 liquid-glass-well border border-white/10 rounded-lg px-2 py-1.5 text-center font-mono text-[13px] font-bold text-white tabular-nums focus:border-dark-primary focus:ring-0"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlayerRating(
                            selectedPlayer.id,
                            (assigned.overallRating ?? 85) + 1
                          )
                        }
                        className="w-8 h-8 rounded-lg liquid-glass-well border border-white/10 hover:border-dark-primary font-mono text-sm text-white"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => commitRating(ratingDraft)}
                        className="px-3 h-8 rounded-lg liquid-pill-active font-label text-[11px] font-bold hover:brightness-105 transition-all"
                      >
                        Set
                      </button>
                    </div>
                  </div>

                  {/* Clean Playstyle Rows */}
                  <div className="flex flex-col gap-2 pb-3 border-b border-dark-outline-variant/70">
                    <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                      Playstyles
                    </span>
                    <div className="flex items-center justify-between py-0.5">
                      <span className="font-body text-[12px] text-[#FB7185]">Attacking</span>
                      <span className="font-headline text-[13px] font-semibold text-white text-right">
                        {attackingStyle || 'Not set'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-0.5">
                      <span className="font-body text-[12px] text-[#60A5FA]">Defending</span>
                      <span className="font-headline text-[13px] font-semibold text-white text-right">
                        {defendingStyle || 'Not set'}
                      </span>
                    </div>
                  </div>

                  {/* Playable Positions */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] tracking-wider text-dark-on-surface-variant uppercase">
                        Playable Positions
                      </span>
                      <span className="font-mono text-[11px] text-dark-on-surface-variant">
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
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold border ${
                              matchesSlot
                                ? 'liquid-pill-active border-transparent'
                                : 'liquid-glass-well text-dark-on-surface-variant border-white/10'
                            }`}
                          >
                            {pos}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* This Exp vs Overall Career Averages */}
                  <div className="pt-2.5 border-t border-dark-outline-variant/70 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2">
                      {/* Current Experiment Card */}
                      {(() => {
                        const isExpTopRated = Boolean(
                          blockStats?.isTopAvgRating && blockStats.avgRating !== null
                        );
                        const isExpTopScorer = Boolean(
                          blockStats?.isTopGoalScorer && blockStats.goals > 0
                        );
                        const isExpTopAssister = Boolean(
                          blockStats?.isTopAssister && blockStats.assists > 0
                        );
                        const isExpTopMom = Boolean(
                          blockStats?.isTopMom && blockStats.momCount > 0
                        );
                        return (
                          <div
                            title={
                              activeExpMeta
                                ? `Current experiment: ${activeExpMeta.blockName}`
                                : 'Current experiment stats'
                            }
                            className={`rounded-lg border p-2.5 flex flex-col gap-1.5 transition-all ${
                              isExpTopRated
                                ? 'liquid-glass-well border-dark-primary/50 shadow-[0_0_16px_rgba(26,232,133,0.14)]'
                                : 'liquid-glass-well border-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`font-mono text-[9.5px] uppercase tracking-wider ${
                                  isExpTopRated
                                    ? 'text-dark-primary font-bold'
                                    : 'text-dark-on-surface-variant'
                                }`}
                              >
                                {isExpTopRated ? 'This Exp · #1' : 'This Exp'}
                              </span>
                              <span className="font-mono text-[9.5px] text-dark-on-surface-variant tabular-nums">
                                {blockStats?.appearances ?? 0}M
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`font-mono text-[19px] font-bold leading-none tabular-nums ${
                                  blockStats?.avgRating !== null &&
                                  blockStats?.avgRating !== undefined
                                    ? 'text-dark-primary'
                                    : 'text-dark-on-surface-variant'
                                }`}
                              >
                                {blockStats?.avgRating !== null && blockStats?.avgRating !== undefined
                                  ? blockStats.avgRating.toFixed(2)
                                  : '—'}
                              </span>
                              <span
                                className={`font-mono text-[8.5px] uppercase ${
                                  isExpTopRated
                                    ? 'px-1.5 py-0.2 rounded-full bg-dark-primary/15 border border-dark-primary/45 text-dark-primary font-bold'
                                    : 'text-dark-primary/75'
                                }`}
                              >
                                {isExpTopRated ? 'TOP RTG' : 'RTG'}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-white/10 text-center font-mono">
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isExpTopScorer ? 'bg-amber-400/15 ring-1 ring-amber-400/45' : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-amber-300 tabular-nums">
                                  {blockStats?.goals ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-amber-300/75 uppercase">
                                  G
                                </span>
                              </div>
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isExpTopAssister ? 'bg-sky-400/15 ring-1 ring-sky-400/45' : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-sky-300 tabular-nums">
                                  {blockStats?.assists ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-sky-300/75 uppercase">
                                  A
                                </span>
                              </div>
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isExpTopMom ? 'bg-violet-400/15 ring-1 ring-violet-400/45' : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-violet-300 tabular-nums">
                                  {blockStats?.momCount ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-violet-300/75 uppercase">
                                  MOM
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* All-Time Overall Career Card */}
                      {(() => {
                        const isAllTimeTopScorer = Boolean(overallStats?.isTopGoalScorer);
                        const isAllTimeTopRated = Boolean(
                          overallStats?.isTopAvgRating && overallStats.avgRating !== null
                        );
                        const isAllTimeTopAssister = Boolean(
                          overallStats?.isTopAssister && overallStats.assists > 0
                        );
                        const isAllTimeTopMom = Boolean(
                          overallStats?.isTopMom && overallStats.momCount > 0
                        );
                        return (
                          <div
                            title={[
                              isAllTimeTopScorer
                                ? `All-Time Top Goal Scorer (${overallStats?.goals ?? 0}G)`
                                : null,
                              isAllTimeTopRated
                                ? `Highest-Rated Player Overall (${overallStats?.avgRating?.toFixed(2)})`
                                : null,
                              !isAllTimeTopScorer && !isAllTimeTopRated
                                ? 'Overall average rating and totals across all experiments'
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                            className={`rounded-lg border p-2.5 flex flex-col gap-1.5 transition-all ${
                              isAllTimeTopScorer
                                ? 'border-amber-400/65 bg-gradient-to-br from-amber-400/18 via-[#171204]/85 to-emerald-950/20 shadow-[0_0_22px_rgba(251,191,36,0.22)]'
                                : isAllTimeTopRated
                                  ? 'border-dark-primary/60 bg-gradient-to-br from-emerald-500/14 via-[#091810]/85 to-emerald-950/15 shadow-[0_0_20px_rgba(26,232,133,0.18)]'
                                  : 'liquid-glass-well border-white/10'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`font-mono text-[9.5px] uppercase tracking-wider ${
                                  isAllTimeTopScorer
                                    ? 'text-amber-300 font-bold'
                                    : isAllTimeTopRated
                                      ? 'text-dark-primary font-bold'
                                      : 'text-dark-on-surface-variant'
                                }`}
                              >
                                {isAllTimeTopScorer
                                  ? 'All-Time ★'
                                  : isAllTimeTopRated
                                    ? 'All-Time #1'
                                    : 'Overall'}
                              </span>
                              <span className="font-mono text-[9.5px] text-dark-on-surface-variant tabular-nums">
                                {overallStats?.appearances ?? 0}M
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1">
                              {isAllTimeTopScorer ? (
                                <div className="inline-flex items-center gap-1">
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="w-[17px] h-[17px] text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)] shrink-0"
                                    fill="currentColor"
                                    aria-label="All-time top scorer gold star rating"
                                  >
                                    <path d="M12 2.25l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.15l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.25z" />
                                  </svg>
                                  <span
                                    className={`font-mono text-[19px] font-bold leading-none tabular-nums ${
                                      isAllTimeTopRated ? 'text-dark-primary' : 'text-amber-300'
                                    }`}
                                  >
                                    {overallStats?.avgRating !== null &&
                                    overallStats?.avgRating !== undefined
                                      ? overallStats.avgRating.toFixed(2)
                                      : 'TOP'}
                                  </span>
                                </div>
                              ) : (
                                <span
                                  className={`font-mono text-[19px] font-bold leading-none tabular-nums ${
                                    overallStats?.avgRating !== null &&
                                    overallStats?.avgRating !== undefined
                                      ? 'text-dark-primary'
                                      : 'text-dark-on-surface-variant'
                                  }`}
                                >
                                  {overallStats?.avgRating !== null &&
                                  overallStats?.avgRating !== undefined
                                    ? overallStats.avgRating.toFixed(2)
                                    : '—'}
                                </span>
                              )}
                              <span
                                className={`font-mono text-[8.5px] uppercase ${
                                  isAllTimeTopRated
                                    ? 'px-1.5 py-0.2 rounded-full bg-dark-primary/15 border border-dark-primary/50 text-dark-primary font-bold'
                                    : isAllTimeTopScorer
                                      ? 'text-amber-300/90'
                                      : 'text-dark-on-surface-variant'
                                }`}
                              >
                                {isAllTimeTopRated
                                  ? '#1 RTG'
                                  : isAllTimeTopScorer
                                    ? 'GOLD'
                                    : 'AVG'}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-white/10 text-center font-mono">
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isAllTimeTopScorer
                                    ? 'bg-amber-400/18 ring-1 ring-amber-400/50'
                                    : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-amber-300 tabular-nums">
                                  {overallStats?.goals ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-amber-300/75 uppercase">
                                  G
                                </span>
                              </div>
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isAllTimeTopAssister
                                    ? 'bg-sky-400/18 ring-1 ring-sky-400/50'
                                    : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-sky-300 tabular-nums">
                                  {overallStats?.assists ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-sky-300/75 uppercase">
                                  A
                                </span>
                              </div>
                              <div
                                className={`rounded px-0.5 py-0.5 ${
                                  isAllTimeTopMom
                                    ? 'bg-violet-400/18 ring-1 ring-violet-400/50'
                                    : ''
                                }`}
                              >
                                <span className="block text-[11px] font-bold text-violet-300 tabular-nums">
                                  {overallStats?.momCount ?? 0}
                                </span>
                                <span className="block text-[8.5px] text-violet-300/75 uppercase">
                                  MOM
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onOpenSquadDrawer}
                    className="mt-auto w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full liquid-glass-well border border-white/15 hover:border-dark-primary/65 font-label text-[12px] font-medium text-white transition-colors"
                  >
                    <span
                      className="material-symbols-outlined text-[15px] text-dark-primary"
                      aria-hidden="true"
                    >
                      view_sidebar
                    </span>
                    <span>Inspect Full Player Drawer</span>
                  </button>
                </>
              ) : (
                <div className="rounded-lg bg-[#090E0C] border border-dashed border-dark-outline-variant p-4 flex flex-col items-center text-center gap-2.5">
                  <span
                    className="material-symbols-outlined text-2xl text-dark-primary"
                    aria-hidden="true"
                  >
                    badge
                  </span>
                  <p className="font-headline text-[13px] font-semibold text-white">
                    No player assigned to #{selectedPlayer.id} ({displaySlot.code})
                  </p>
                  <p className="font-body text-[12px] text-dark-on-surface-variant">
                    Add a player card from your personal DB with image, playstyles, rating, and
                    playable positions.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenPlayerPicker(selectedPlayer.id)}
                    className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-dark-primary text-dark-on-primary font-label text-[12px] font-bold hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      add_circle
                    </span>
                    <span>Add / Select Player</span>
                  </button>
                </div>
              )}
            </>
          )}

          {panelMode === 'instructions' && (
            <>
              <div className="flex items-center justify-between gap-2 shrink-0">
                <h3 className="font-headline text-[13px] font-semibold text-white">
                  Player Instructions
                </h3>
                <span className="font-mono text-[11px] text-dark-primary tabular-nums">
                  {playerInstructions.length}/{MAX_INSTRUCTIONS_PER_PLAYER} for {displaySlot.code}
                </span>
              </div>

              <div className="flex flex-col gap-2">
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
                      className={`rounded-lg p-3 flex flex-col gap-1 cursor-pointer transition-colors border ${
                        isAssigned
                          ? 'bg-[#0F2319] border-dark-primary'
                          : 'bg-[#0B100E] hover:bg-[#141C18] border-dark-outline-variant'
                      }`}
                    >
                      <header className="flex items-center justify-between gap-2">
                        <h4 className="font-headline text-[13px] font-semibold text-white">
                          {inst.name}
                        </h4>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            isAssigned ? 'text-dark-primary' : 'text-dark-on-surface-variant'
                          }`}
                        >
                          {isAssigned ? 'ACTIVE' : inst.category}
                        </span>
                      </header>
                      <p className="font-body text-[11.5px] text-dark-on-surface-variant">
                        {inst.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {panelMode === 'team' && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                  Team Playstyle
                </span>
                <select
                  value={teamTactics.teamPlaystyle}
                  onChange={(e) => updateTactic('teamPlaystyle', e.target.value as TeamPlaystyle)}
                  className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2.5 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {TEAM_PLAYSTYLES.map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                  Attacking Approach
                </span>
                <select
                  value={teamTactics.attackingApproach}
                  onChange={(e) => updateTactic('attackingApproach', e.target.value)}
                  className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2.5 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {ATTACKING_APPROACHES.map((approach) => (
                    <option key={approach} value={approach}>
                      {approach}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                  Defensive Approach
                </span>
                <select
                  value={teamTactics.defensiveApproach}
                  onChange={(e) =>
                    updateTactic('defensiveApproach', e.target.value as DefensiveApproach)
                  }
                  className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2.5 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {DEFENSIVE_APPROACHES.map((approach) => (
                    <option key={approach} value={approach}>
                      {approach}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                  Build-Up Approach
                </span>
                <select
                  value={teamTactics.buildUpApproach}
                  onChange={(e) =>
                    updateTactic('buildUpApproach', e.target.value as BuildUpApproach)
                  }
                  className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2.5 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                >
                  {BUILD_UP_APPROACHES.map((buildUp) => (
                    <option key={buildUp} value={buildUp}>
                      {buildUp}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                    Passing
                  </span>
                  <select
                    value={teamTactics.passingStyle}
                    onChange={(e) => updateTactic('passingStyle', e.target.value as PassingStyle)}
                    className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary"
                  >
                    {PASSING_STYLES.map((passing) => (
                      <option key={passing} value={passing}>
                        {passing}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                    Tempo
                  </span>
                  <select
                    value={teamTactics.tempo}
                    onChange={(e) => updateTactic('tempo', e.target.value as TempoLevel)}
                    className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-2 py-1.5 font-body text-[12px] text-dark-on-surface focus:border-dark-primary"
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
                    <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                      {slider.label}
                    </span>
                    <span className="font-mono text-[11px] text-dark-primary tabular-nums">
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
        </div>
      </article>
    </aside>
  );
}
