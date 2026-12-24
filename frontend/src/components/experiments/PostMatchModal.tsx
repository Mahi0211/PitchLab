import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { autofillMatchFromScreenshot } from '../../api/analyticsApi';
import { TEAM_PLAYSTYLES } from '../../data/tacticsCatalog';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePresence } from '../../hooks/usePresence';
import { cloneSearchParams } from '../../utils/routing';
import type {
  BuildUpPattern,
  ConcedeCause,
  GoalEvent,
  MatchBlockDetail,
  MatchEndType,
  MatchLogInput,
  MatchLogRecord,
  MatchResult,
  PlayerRatingEntry,
} from '../../types/formation';
import { GoalZonesTab } from './post-match/GoalZonesTab';
import { MatchStatsTab } from './post-match/MatchStatsTab';
import { NotesTab } from './post-match/NotesTab';
import { PlayerRatingsTab, type SquadPoolItem } from './post-match/PlayerRatingsTab';
import {
  BUILD_UP_PATTERNS,
  CONCEDE_CAUSES,
  clampFloat,
  optInt,
  optNum,
  optStr,
  parseGoalMinuteInput,
  type PostMatchModalTab,
} from './post-match/postMatchHelpers';

interface PostMatchModalProps {
  isOpen: boolean;
  block: MatchBlockDetail;
  initialMatch?: MatchLogRecord | null;
  initialTab?: PostMatchModalTab;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmitMatch: (payload: MatchLogInput) => void;
}

export function PostMatchModal({
  isOpen,
  block,
  initialMatch = null,
  initialTab = 'stats',
  submitting,
  errorMessage = null,
  onClose,
  onSubmitMatch,
}: PostMatchModalProps) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTabState] = useState<PostMatchModalTab>('stats');
  const dialogRef = useRef<HTMLFormElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const initializedSessionKeyRef = useRef<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: dialogRef,
    onClose,
    disabled: submitting,
  });

  const urlMatchTab = searchParams.get('matchTab');
  useEffect(() => {
    if (!isOpen) return;
    if (
      urlMatchTab === 'stats' ||
      urlMatchTab === 'players' ||
      urlMatchTab === 'goals' ||
      urlMatchTab === 'notes'
    ) {
      setTabState(urlMatchTab);
    }
  }, [isOpen, urlMatchTab]);

  const setTab = (nextTab: PostMatchModalTab) => {
    setTabState(nextTab);
    if (isOpen) {
      setSearchParams(cloneSearchParams(searchParams, { matchTab: nextTab }), {
        replace: true,
        state: location.state,
      });
    }
  };

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
    setShowScrollTop(false);
  }, [isOpen, tab]);

  // Tab 1: Match & eFootball Full-Time Stats
  const [opponent, setOpponent] = useState('');
  const [opponentFormation, setOpponentFormation] = useState('');
  const [opponentApproach, setOpponentApproach] = useState('');
  const [opponentApproachCustomMode, setOpponentApproachCustomMode] = useState(false);
  const [goalsFor, setGoalsFor] = useState('2');
  const [goalsAgainst, setGoalsAgainst] = useState('1');
  const [result, setResult] = useState<MatchResult>('W');
  const [matchEndType, setMatchEndType] = useState<MatchEndType>('full_time');
  const [endedAtMinute, setEndedAtMinute] = useState('');
  const [possessionPct, setPossessionPct] = useState('');
  const [shots, setShots] = useState('');
  const [shotsOnTarget, setShotsOnTarget] = useState('');
  const [fouls, setFouls] = useState('');
  const [offsides, setOffsides] = useState('');
  const [corners, setCorners] = useState('');
  const [freeKicks, setFreeKicks] = useState('');
  const [totalPasses, setTotalPasses] = useState('');
  const [successfulPasses, setSuccessfulPasses] = useState('');
  const [crosses, setCrosses] = useState('');
  const [interceptions, setInterceptions] = useState('');
  const [tackles, setTackles] = useState('');
  const [saves, setSaves] = useState('');
  const [autofilling, setAutofilling] = useState(false);
  const [autofillStatus, setAutofillStatus] = useState<string | null>(null);

  // Tab 2: Player ratings
  const [includePlayerRatings, setIncludePlayerRatings] = useState(false);
  const [playerRows, setPlayerRows] = useState<PlayerRatingEntry[]>([]);

  // Tab 3: Goal zone builder
  const [goalDraftKind, setGoalDraftKind] = useState<'scored' | 'conceded'>('scored');
  const [goalZoneId, setGoalZoneId] = useState(14);
  const [goalOriginZoneId, setGoalOriginZoneId] = useState<number>(13);
  const [goalMinute, setGoalMinute] = useState('');
  const [goalMethod, setGoalMethod] = useState('');
  const [goalBuildUp, setGoalBuildUp] = useState<BuildUpPattern>('unknown');
  const [goalConcedeCause, setGoalConcedeCause] = useState<ConcedeCause>('unknown');
  const [goalScorerCode, setGoalScorerCode] = useState('CF');
  const [goalAssistCode, setGoalAssistCode] = useState('');
  const [goalNotes, setGoalNotes] = useState('');
  const [scoredGoals, setScoredGoals] = useState<GoalEvent[]>([]);
  const [concededGoals, setConcededGoals] = useState<GoalEvent[]>([]);

  // Tab 4: Observations
  const [notes, setNotes] = useState('');

  const sessionKey = `${block.id}:${initialMatch?.id ?? '__new__'}`;

  useEffect(() => {
    if (!isOpen) {
      initializedSessionKeyRef.current = null;
      return;
    }
    if (initializedSessionKeyRef.current === sessionKey) {
      return;
    }
    initializedSessionKeyRef.current = sessionKey;
    setTabState(initialTab);
    setAutofillStatus(null);
    if (initialMatch) {
      const savedApproach = initialMatch.opponentApproach ?? '';
      const isKnownPlaystyle =
        savedApproach === '' ||
        TEAM_PLAYSTYLES.includes(savedApproach as (typeof TEAM_PLAYSTYLES)[number]);
      setOpponent(initialMatch.opponent);
      setOpponentFormation(initialMatch.opponentFormation ?? '');
      setOpponentApproach(savedApproach);
      setOpponentApproachCustomMode(!isKnownPlaystyle);
      setGoalsFor(String(initialMatch.goalsFor));
      setGoalsAgainst(String(initialMatch.goalsAgainst));
      setResult(initialMatch.result);
      setMatchEndType(initialMatch.matchEndType ?? 'full_time');
      setEndedAtMinute(optStr(initialMatch.endedAtMinute));
      setPossessionPct(optStr(initialMatch.possessionPct));
      setShots(optStr(initialMatch.shots));
      setShotsOnTarget(optStr(initialMatch.shotsOnTarget));
      setFouls(optStr(initialMatch.fouls));
      setOffsides(optStr(initialMatch.offsides));
      setCorners(optStr(initialMatch.corners));
      setFreeKicks(optStr(initialMatch.freeKicks));
      setTotalPasses(optStr(initialMatch.totalPasses));
      setSuccessfulPasses(
        typeof initialMatch.successfulPasses === 'number'
          ? String(initialMatch.successfulPasses)
          : typeof initialMatch.totalPasses === 'number' &&
            typeof initialMatch.passAccuracyPct === 'number'
            ? String(Math.round((initialMatch.totalPasses * initialMatch.passAccuracyPct) / 100))
            : ''
      );
      setCrosses(optStr(initialMatch.crosses));
      setInterceptions(optStr(initialMatch.interceptions));
      setTackles(optStr(initialMatch.tackles));
      setSaves(optStr(initialMatch.saves));
      const starterIds = new Set(block.players.map((p) => p.id));
      const existingBySlot = new Map(initialMatch.playerRatings.map((r) => [r.slotId, r]));
      setIncludePlayerRatings(initialMatch.playerRatings.length > 0);
      const starterRows: PlayerRatingEntry[] = block.players.map((p) => {
        const prev = existingBySlot.get(p.id);
        return {
          slotId: p.id,
          playerId: prev?.playerId ?? p.assignedPlayer?.playerId,
          playerName: prev?.playerName ?? p.assignedPlayer?.name,
          playerPlaystyle:
            prev?.playerPlaystyle ??
            p.assignedPlayer?.attackingPlaystyle ??
            p.assignedPlayer?.playerPlaystyle,
          code: prev?.code ?? p.code,
          appearanceRole: prev?.appearanceRole ?? 'starter',
          minuteOn: prev?.minuteOn ?? 1,
          minuteOff: prev?.minuteOff ?? 90,
          replacedPlayerName: prev?.replacedPlayerName,
          switchedPositions: prev?.switchedPositions,
          rating: prev?.rating ?? 6.5,
          goals: prev?.goals ?? 0,
          assists: prev?.assists ?? 0,
          keyPasses: prev?.keyPasses ?? 0,
          defensiveContributions: prev?.defensiveContributions ?? 0,
          isMom: Boolean(prev?.isMom),
          performanceTag: prev?.performanceTag ?? 'neutral',
          observation: prev?.observation ?? '',
        };
      });
      const subRows: PlayerRatingEntry[] = initialMatch.playerRatings
        .filter((r) => !starterIds.has(r.slotId))
        .map((r) => ({
          ...r,
          appearanceRole: r.appearanceRole ?? 'sub_on',
          minuteOn: r.minuteOn ?? 60,
          minuteOff: r.minuteOff ?? 90,
          observation: r.observation ?? '',
        }));
      setPlayerRows([...starterRows, ...subRows]);
      setScoredGoals([...initialMatch.scoredGoals]);
      setConcededGoals([...initialMatch.concededGoals]);
      setNotes(initialMatch.notes ?? '');
    } else {
      setOpponent(`Opponent #${block.summary.matchesPlayed + 1}`);
      setOpponentFormation('');
      setOpponentApproach('');
      setOpponentApproachCustomMode(false);
      setGoalsFor('2');
      setGoalsAgainst('1');
      setResult('W');
      setMatchEndType('full_time');
      setEndedAtMinute('');
      setPossessionPct('');
      setShots('');
      setShotsOnTarget('');
      setFouls('');
      setOffsides('');
      setCorners('');
      setFreeKicks('');
      setTotalPasses('');
      setSuccessfulPasses('');
      setCrosses('');
      setInterceptions('');
      setTackles('');
      setSaves('');
      setAutofillStatus(null);
      setIncludePlayerRatings(false);
      setPlayerRows(
        block.players.map((p) => ({
          slotId: p.id,
          playerId: p.assignedPlayer?.playerId,
          playerName: p.assignedPlayer?.name,
          playerPlaystyle:
            p.assignedPlayer?.attackingPlaystyle ?? p.assignedPlayer?.playerPlaystyle,
          code: p.code,
          appearanceRole: 'starter',
          minuteOn: 1,
          minuteOff: 90,
          rating: 6.5,
          goals: 0,
          assists: 0,
          keyPasses: 0,
          defensiveContributions: 0,
          isMom: false,
          performanceTag: 'neutral',
          observation: '',
        }))
      );
      setScoredGoals([]);
      setConcededGoals([]);
      setNotes('');
    }
    setGoalDraftKind('scored');
    setGoalZoneId(14);
    setGoalOriginZoneId(13);
    setGoalBuildUp('unknown');
    setGoalConcedeCause('unknown');
    setGoalMinute('');
    setGoalMethod('');
    setGoalScorerCode(
      block.players.find((p) => p.cat === 'FW')?.code ?? block.players[9]?.code ?? 'CF'
    );
    setGoalAssistCode('');
    setGoalNotes('');
  }, [block, initialMatch, initialTab, isOpen, sessionKey]);

  const updateScoreline = (nextGfRaw: string, nextGaRaw: string) => {
    setGoalsFor(nextGfRaw);
    setGoalsAgainst(nextGaRaw);
    const gf = Number(nextGfRaw);
    const ga = Number(nextGaRaw);
    if (Number.isFinite(gf) && Number.isFinite(ga)) {
      setResult(gf > ga ? 'W' : gf < ga ? 'L' : 'D');
    }
  };

  const livePassAccuracy = useMemo(() => {
    const tp = optInt(totalPasses, 0, 2000);
    const sp = optInt(successfulPasses, 0, 2000);
    if (tp && tp > 0 && sp !== undefined) {
      return Math.round(Math.min(100, (sp / tp) * 100) * 10) / 10;
    }
    return initialMatch?.passAccuracyPct;
  }, [initialMatch?.passAccuracyPct, successfulPasses, totalPasses]);

  const completenessPreview = useMemo(() => {
    let score = 3;
    if (matchEndType === 'rage_quit_disconnect') {
      if (opponentFormation.trim()) score += 1;
      if (opponentApproach.trim()) score += 1;
      return Math.round((score / 5) * 100);
    }
    const total = 12;
    if (opponentFormation.trim()) score += 1;
    if (optNum(possessionPct) !== undefined) score += 1;
    if (optNum(shots) !== undefined) score += 1;
    if (optNum(shotsOnTarget) !== undefined) score += 1;
    if (optNum(totalPasses) !== undefined || optNum(successfulPasses) !== undefined) score += 1;
    if (
      optNum(tackles) !== undefined ||
      optNum(interceptions) !== undefined ||
      optNum(saves) !== undefined
    ) {
      score += 1;
    }
    if (includePlayerRatings) score += 1;
    if ((Number(goalsFor) || 0) === 0 || scoredGoals.length > 0) score += 1;
    if ((Number(goalsAgainst) || 0) === 0 || concededGoals.length > 0) score += 1;
    return Math.round((score / total) * 100);
  }, [
    concededGoals.length,
    goalsAgainst,
    goalsFor,
    includePlayerRatings,
    interceptions,
    matchEndType,
    opponentApproach,
    opponentFormation,
    possessionPct,
    saves,
    scoredGoals.length,
    shots,
    shotsOnTarget,
    successfulPasses,
    tackles,
    totalPasses,
  ]);

  const squadPool = useMemo<SquadPoolItem[]>(() => {
    const items: SquadPoolItem[] = [];
    for (const p of block.players) {
      if (p.assignedPlayer) {
        items.push({
          key: `starter-${p.id}`,
          playerId: p.assignedPlayer.playerId,
          name: p.assignedPlayer.name,
          code: p.code,
          playstyle: p.assignedPlayer.attackingPlaystyle || p.assignedPlayer.playerPlaystyle,
          sourceLabel: `Starter #${p.id} ${p.code}`,
        });
      }
    }
    for (const b of block.bench ?? []) {
      if (b.assignedPlayer) {
        items.push({
          key: `bench-${b.benchSlot}`,
          playerId: b.assignedPlayer.playerId,
          name: b.assignedPlayer.name,
          code: b.code || b.assignedPlayer.naturalPosition,
          playstyle: b.assignedPlayer.attackingPlaystyle || b.assignedPlayer.playerPlaystyle,
          sourceLabel: `Bench B${b.benchSlot} (${b.assignedPlayer.naturalPosition})`,
        });
      }
    }
    return items;
  }, [block.bench, block.players]);

  if (!mounted) return null;

  const activeMatchNum = initialMatch ? initialMatch.matchNumber : block.summary.matchesPlayed + 1;

  const handleAddGoalEvent = () => {
    const hasMinuteText = goalMinute.trim().length > 0;
    const parsedMinute = hasMinuteText ? parseGoalMinuteInput(goalMinute) : null;
    if (hasMinuteText && !parsedMinute) {
      return;
    }

    const selectedLabel =
      goalDraftKind === 'scored'
        ? BUILD_UP_PATTERNS.find((p) => p.value === goalBuildUp)?.label
        : CONCEDE_CAUSES.find((c) => c.value === goalConcedeCause)?.label;
    const cleanMethod =
      goalMethod.trim() ||
      (selectedLabel && selectedLabel !== 'No Matching Data / Unknown'
        ? selectedLabel
        : goalDraftKind === 'scored'
          ? 'Goal (no pattern data)'
          : 'Conceded (no cause data)');
    const event: GoalEvent = {
      zoneId: goalZoneId,
      originZoneId: goalOriginZoneId,
      method: cleanMethod.slice(0, 120),
      minute: parsedMinute?.minute,
      ...(parsedMinute?.stoppageMinute !== undefined
        ? { stoppageMinute: parsedMinute.stoppageMinute }
        : {}),
      notes: goalNotes.trim().slice(0, 500) || undefined,
      ...(goalDraftKind === 'scored'
        ? {
          scorerCode: goalScorerCode || undefined,
          assistCode: goalAssistCode || undefined,
          buildUpPattern: goalBuildUp,
        }
        : {
          concedeCause: goalConcedeCause,
          involvedPlayerCodes: goalScorerCode ? [goalScorerCode] : undefined,
        }),
    };

    if (goalDraftKind === 'scored') {
      setScoredGoals((prev) => [...prev, event]);
    } else {
      setConcededGoals((prev) => [...prev, event]);
    }
    setGoalMinute('');
    setGoalNotes('');
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedRatings = includePlayerRatings
      ? playerRows.slice(0, 23).map((row) => ({
        ...row,
        playerName: row.playerName?.trim() || undefined,
        playerPlaystyle: row.playerPlaystyle?.trim() || undefined,
        replacedPlayerName: row.replacedPlayerName?.trim() || undefined,
        switchedPositions:
          row.switchedPositions && row.switchedPositions.length > 0
            ? row.switchedPositions
            : undefined,
        rating: Math.max(0, Math.min(10, Number.isFinite(row.rating) ? row.rating : 6.5)),
        goals: Math.max(0, Math.min(50, Math.round(row.goals ?? 0))),
        assists: Math.max(0, Math.min(50, Math.round(row.assists ?? 0))),
        keyPasses: Math.max(0, Math.min(50, Math.round(row.keyPasses ?? 0))),
        defensiveContributions:
          row.defensiveContributions !== undefined
            ? Math.max(0, Math.min(100, Math.round(row.defensiveContributions)))
            : undefined,
        isMom: row.isMom ? true : undefined,
        observation: row.observation?.trim().slice(0, 500) || undefined,
      }))
      : undefined;

    onSubmitMatch({
      opponent: (opponent.trim() || `Opponent #${activeMatchNum}`).slice(0, 120),
      opponentFormation: opponentFormation.trim().slice(0, 120) || undefined,
      opponentApproach: opponentApproach.trim().slice(0, 120) || undefined,
      result,
      goalsFor: Math.max(0, Math.min(50, Math.round(Number(goalsFor) || 0))),
      goalsAgainst: Math.max(0, Math.min(50, Math.round(Number(goalsAgainst) || 0))),
      matchEndType,
      endedAtMinute: matchEndType === 'full_time' ? undefined : optInt(endedAtMinute, 1, 120),
      possessionPct: clampFloat(possessionPct, 0, 100),
      shots: optInt(shots, 0, 200),
      shotsOnTarget: optInt(shotsOnTarget, 0, 200),
      totalPasses: optInt(totalPasses, 0, 2000),
      successfulPasses: optInt(successfulPasses, 0, 2000),
      passAccuracyPct: livePassAccuracy,
      tackles: optInt(tackles, 0, 300),
      interceptions: optInt(interceptions, 0, 300),
      crosses: optInt(crosses, 0, 200),
      corners: optInt(corners, 0, 100),
      fouls: optInt(fouls, 0, 100),
      offsides: optInt(offsides, 0, 100),
      freeKicks: optInt(freeKicks, 0, 100),
      saves: optInt(saves, 0, 100),
      playerRatings: cleanedRatings,
      scoredGoals: scoredGoals.length > 0 ? scoredGoals : undefined,
      concededGoals: concededGoals.length > 0 ? concededGoals : undefined,
      notes: notes.trim().slice(0, 2000) || undefined,
    });
  };

  const handleAutofillScreenshot = async (file: File) => {
    setAutofilling(true);
    setAutofillStatus('Scanning full-time stats screenshot with Gemini Vision...');
    try {
      const s = await autofillMatchFromScreenshot(file);
      let count = 0;
      const apply = (val: string | number | null, setter: (v: string) => void) => {
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          setter(String(val));
          count += 1;
        }
      };
      apply(s.opponent, setOpponent);
      apply(s.opponentFormation, setOpponentFormation);
      if (s.goalsFor !== null || s.goalsAgainst !== null) {
        const nextGf = s.goalsFor !== null ? String(s.goalsFor) : goalsFor;
        const nextGa = s.goalsAgainst !== null ? String(s.goalsAgainst) : goalsAgainst;
        updateScoreline(nextGf, nextGa);
        count += 1;
      }
      apply(s.possessionPct, setPossessionPct);
      apply(s.shots, setShots);
      apply(s.shotsOnTarget, setShotsOnTarget);
      apply(s.fouls, setFouls);
      apply(s.offsides, setOffsides);
      apply(s.corners, setCorners);
      apply(s.freeKicks, setFreeKicks);
      apply(s.totalPasses, setTotalPasses);
      apply(s.successfulPasses, setSuccessfulPasses);
      apply(s.crosses, setCrosses);
      apply(s.interceptions, setInterceptions);
      apply(s.tackles, setTackles);
      apply(s.saves, setSaves);
      const warnSuffix = s.warnings.length > 0 ? ` · Note: ${s.warnings[0]}` : '';
      setAutofillStatus(
        `Autofilled ${count} field(s) (${s.confidence} confidence via ${s.modelUsed})${warnSuffix}`
      );
    } catch (err) {
      setAutofillStatus(
        err instanceof Error ? err.message : 'Unable to scan screenshot. Enter values manually.'
      );
    } finally {
      setAutofilling(false);
    }
  };

  return (
    <div
      className={`${closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
        } fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-page-margin`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-match-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleSubmit}
        className={`${closing ? 'mobile-sheet-exit' : 'mobile-sheet-enter'
          } liquid-glass border-t sm:border border-white/15 rounded-t-2xl sm:rounded-lg w-full max-w-4xl h-[94dvh] sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden focus:outline-none`}
      >
        {/* Subtle mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        <header className="px-4 sm:px-gutter-xl py-2.5 sm:py-gutter-md border-b border-dark-outline-variant flex items-center justify-between gap-2 sm:gap-gutter-sm shrink-0">
          <div className="flex flex-col">
            <div className="flex items-center gap-gutter-sm">
              <h2
                id="log-match-modal-title"
                className="font-headline text-headline-md text-dark-on-surface"
              >
                {initialMatch
                  ? `Edit Match ${activeMatchNum}/${block.targetMatches}`
                  : `Log Match ${activeMatchNum}/${block.targetMatches}`}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-[11px] tabular-nums">
                {completenessPreview}%
                {matchEndType === 'rage_quit_disconnect'
                  ? ' DC Logged'
                  : matchEndType === 'in_game_forfeit'
                    ? ' FF Logged'
                    : ' Data Logged'}
              </span>
            </div>
            <span className="font-mono text-[11px] text-dark-on-surface-variant">
              {block.name} · {block.formationName} ({block.teamTactics.teamPlaystyle})
            </span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Sub-Tabs (horizontal swipe pill bar on mobile) */}
        <div className="px-3 sm:px-gutter-xl py-2 sm:py-gutter-sm bg-dark-surface-dim border-b border-dark-outline-variant flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 shrink-0">
          {(
            [
              { id: 'stats', label: '1. Match & Stats' },
              { id: 'players', label: '2. Players' },
              {
                id: 'goals',
                label: `3. Goals (${scoredGoals.length + concededGoals.length})`,
              },
              { id: 'notes', label: '4. Notes' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`shrink-0 whitespace-nowrap px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-full font-label text-[12px] sm:text-label-sm transition-colors ${active
                    ? 'bg-dark-primary text-dark-on-primary font-semibold'
                    : 'bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={scrollBodyRef}
            onScroll={(e) => setShowScrollTop(e.currentTarget.scrollTop > 180)}
            className="p-4 sm:p-gutter-xl pb-16 sm:pb-16 overflow-y-auto skills-scrollbar flex-1 min-h-0"
          >
            <div key={tab} className="panel-fade-enter flex flex-col gap-gutter-md">
              {tab === 'stats' && (
                <MatchStatsTab
                  opponent={opponent}
                  setOpponent={setOpponent}
                  opponentFormation={opponentFormation}
                  setOpponentFormation={setOpponentFormation}
                  opponentApproach={opponentApproach}
                  setOpponentApproach={setOpponentApproach}
                  opponentApproachCustomMode={opponentApproachCustomMode}
                  setOpponentApproachCustomMode={setOpponentApproachCustomMode}
                  goalsFor={goalsFor}
                  goalsAgainst={goalsAgainst}
                  result={result}
                  setResult={setResult}
                  onUpdateScoreline={updateScoreline}
                  matchEndType={matchEndType}
                  setMatchEndType={setMatchEndType}
                  endedAtMinute={endedAtMinute}
                  setEndedAtMinute={setEndedAtMinute}
                  possessionPct={possessionPct}
                  setPossessionPct={setPossessionPct}
                  shots={shots}
                  setShots={setShots}
                  shotsOnTarget={shotsOnTarget}
                  setShotsOnTarget={setShotsOnTarget}
                  fouls={fouls}
                  setFouls={setFouls}
                  offsides={offsides}
                  setOffsides={setOffsides}
                  corners={corners}
                  setCorners={setCorners}
                  freeKicks={freeKicks}
                  setFreeKicks={setFreeKicks}
                  totalPasses={totalPasses}
                  setTotalPasses={setTotalPasses}
                  successfulPasses={successfulPasses}
                  setSuccessfulPasses={setSuccessfulPasses}
                  crosses={crosses}
                  setCrosses={setCrosses}
                  interceptions={interceptions}
                  setInterceptions={setInterceptions}
                  tackles={tackles}
                  setTackles={setTackles}
                  saves={saves}
                  setSaves={setSaves}
                  livePassAccuracy={livePassAccuracy}
                  autofilling={autofilling}
                  autofillStatus={autofillStatus}
                  onAutofillScreenshot={(f) => void handleAutofillScreenshot(f)}
                />
              )}

              {tab === 'players' && (
                <PlayerRatingsTab
                  block={block}
                  includePlayerRatings={includePlayerRatings}
                  setIncludePlayerRatings={setIncludePlayerRatings}
                  playerRows={playerRows}
                  setPlayerRows={setPlayerRows}
                  squadPool={squadPool}
                  matchEndType={matchEndType}
                  endedAtMinute={endedAtMinute}
                />
              )}

              {tab === 'goals' && (
                <GoalZonesTab
                  block={block}
                  goalDraftKind={goalDraftKind}
                  setGoalDraftKind={setGoalDraftKind}
                  goalZoneId={goalZoneId}
                  setGoalZoneId={setGoalZoneId}
                  goalOriginZoneId={goalOriginZoneId}
                  setGoalOriginZoneId={setGoalOriginZoneId}
                  goalBuildUp={goalBuildUp}
                  setGoalBuildUp={setGoalBuildUp}
                  goalConcedeCause={goalConcedeCause}
                  setGoalConcedeCause={setGoalConcedeCause}
                  goalScorerCode={goalScorerCode}
                  setGoalScorerCode={setGoalScorerCode}
                  goalAssistCode={goalAssistCode}
                  setGoalAssistCode={setGoalAssistCode}
                  goalMinute={goalMinute}
                  setGoalMinute={setGoalMinute}
                  goalMethod={goalMethod}
                  setGoalMethod={setGoalMethod}
                  goalNotes={goalNotes}
                  setGoalNotes={setGoalNotes}
                  scoredGoals={scoredGoals}
                  concededGoals={concededGoals}
                  onAddGoalEvent={handleAddGoalEvent}
                  onRemoveScored={(idx) =>
                    setScoredGoals((prev) => prev.filter((_, i) => i !== idx))
                  }
                  onRemoveConceded={(idx) =>
                    setConcededGoals((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
              )}

              {tab === 'notes' && <NotesTab notes={notes} setNotes={setNotes} />}
            </div>
          </div>

          <button
            type="button"
            onClick={() => scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll to top"
            title="Scroll to top"
            aria-hidden={!showScrollTop}
            disabled={!showScrollTop}
            tabIndex={showScrollTop ? 0 : -1}
            className={`absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-5 z-20 w-10 h-10 rounded-full liquid-orb border border-dark-primary/45 text-dark-primary inline-flex items-center justify-center hover:border-dark-primary hover:brightness-110 active:scale-95 transition-all duration-200 ${
              showScrollTop
                ? 'opacity-100 translate-y-0 scale-100'
                : 'opacity-0 translate-y-2 scale-90 pointer-events-none'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                showScrollTop ? 'scroll-top-jump' : ''
              }`}
              aria-hidden="true"
            >
              arrow_upward
            </span>
          </button>
        </div>

        {errorMessage && (
          <div className="mx-gutter-xl mb-gutter-sm px-3 py-2 rounded bg-dark-tertiary-container/40 border border-dark-tertiary text-dark-tertiary font-body text-body-sm">
            {errorMessage}
          </div>
        )}

        <footer className="px-4 sm:px-gutter-xl py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-gutter-md border-t border-dark-outline-variant bg-[#060B08]/85 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-gutter-sm shrink-0">
          <span className="hidden sm:inline font-mono text-[11px] text-dark-on-surface-variant">
            Match {activeMatchNum}/{block.targetMatches} · Only opponent &amp; scoreline are required
          </span>
          <div className="grid grid-cols-[auto_1fr] sm:flex items-center gap-2 sm:gap-gutter-sm w-full sm:w-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 sm:px-gutter-lg py-2.5 sm:py-gutter-xs min-h-[44px] sm:min-h-0 rounded-full sm:rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-[13px] sm:text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 sm:px-gutter-lg py-2.5 sm:py-gutter-xs min-h-[44px] sm:min-h-0 rounded-full sm:rounded liquid-pill-active sm:bg-dark-primary sm:text-dark-on-primary font-label text-[13.5px] sm:text-label-lg font-bold disabled:opacity-60"
            >
              {submitting
                ? 'Saving Match...'
                : initialMatch
                  ? `Update Match ${activeMatchNum}`
                  : `Save Match ${activeMatchNum}`}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}

export default PostMatchModal;
