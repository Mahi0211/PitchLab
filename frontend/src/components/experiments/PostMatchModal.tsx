import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { PITCH_ZONES } from '../../data/zones';
import type {
  BuildUpPattern,
  ConcedeCause,
  GoalEvent,
  MatchBlockDetail,
  MatchLogInput,
  MatchLogRecord,
  MatchResult,
  PlayerPerformanceTag,
  PlayerRatingEntry,
} from '../../types/formation';
import { ZoneMiniPicker } from './ZoneMiniPicker';

type ModalTab = 'stats' | 'players' | 'goals' | 'notes';

interface PostMatchModalProps {
  isOpen: boolean;
  block: MatchBlockDetail;
  initialMatch?: MatchLogRecord | null;
  initialTab?: ModalTab;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmitMatch: (payload: MatchLogInput) => void;
}

const BUILD_UP_PATTERNS: Array<{ value: BuildUpPattern; label: string }> = [
  { value: 'positional', label: 'Positional Play' },
  { value: 'through_ball', label: 'Through Ball' },
  { value: 'crossing', label: 'Crossing / Cutback' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'combination', label: 'Quick Combination' },
  { value: 'set_piece', label: 'Set Piece' },
  { value: 'individual', label: 'Individual Skill' },
];

const CONCEDE_CAUSES: Array<{ value: ConcedeCause; label: string }> = [
  { value: 'transition', label: 'Defensive Transition' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'positional_mistake', label: 'Positional Gap' },
  { value: 'defensive_error', label: 'Defensive Error' },
  { value: 'marking_failure', label: 'Marking Failure' },
  { value: 'possession_loss', label: 'Loss in Build-Up' },
  { value: 'set_piece', label: 'Set Piece' },
];

function optNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

function optInt(raw: string, min = 0, max = 5000): number | undefined {
  const n = optNum(raw);
  if (n === undefined) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampFloat(raw: string, min: number, max: number): number | undefined {
  const n = optNum(raw);
  if (n === undefined) return undefined;
  return Math.max(min, Math.min(max, n));
}

function optStr(val?: number): string {
  return typeof val === 'number' ? String(val) : '';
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
  const [tab, setTab] = useState<ModalTab>('stats');

  // Tab 1: Match Stats
  const [opponent, setOpponent] = useState('');
  const [opponentFormation, setOpponentFormation] = useState('');
  const [opponentApproach, setOpponentApproach] = useState('');
  const [goalsFor, setGoalsFor] = useState('2');
  const [goalsAgainst, setGoalsAgainst] = useState('1');
  const [result, setResult] = useState<MatchResult>('W');
  const [possessionPct, setPossessionPct] = useState('');
  const [shots, setShots] = useState('');
  const [shotsOnTarget, setShotsOnTarget] = useState('');
  const [totalPasses, setTotalPasses] = useState('');
  const [passAccuracyPct, setPassAccuracyPct] = useState('');
  const [tackles, setTackles] = useState('');
  const [interceptions, setInterceptions] = useState('');
  const [clearances, setClearances] = useState('');
  const [corners, setCorners] = useState('');
  const [fouls, setFouls] = useState('');
  const [xgFor, setXgFor] = useState('');
  const [xgAgainst, setXgAgainst] = useState('');
  const [avgRating, setAvgRating] = useState('');

  // Tab 2: Player ratings
  const [includePlayerRatings, setIncludePlayerRatings] = useState(false);
  const [playerRows, setPlayerRows] = useState<PlayerRatingEntry[]>([]);

  // Tab 3: Goal zone builder
  const [goalDraftKind, setGoalDraftKind] = useState<'scored' | 'conceded'>('scored');
  const [goalZoneId, setGoalZoneId] = useState(14);
  const [goalOriginZoneId, setGoalOriginZoneId] = useState<number>(13);
  const [goalMinute, setGoalMinute] = useState('');
  const [goalMethod, setGoalMethod] = useState('Through ball');
  const [goalBuildUp, setGoalBuildUp] = useState<BuildUpPattern>('through_ball');
  const [goalConcedeCause, setGoalConcedeCause] = useState<ConcedeCause>('transition');
  const [goalScorerCode, setGoalScorerCode] = useState('CF');
  const [goalAssistCode, setGoalAssistCode] = useState('');
  const [goalNotes, setGoalNotes] = useState('');
  const [scoredGoals, setScoredGoals] = useState<GoalEvent[]>([]);
  const [concededGoals, setConcededGoals] = useState<GoalEvent[]>([]);

  // Tab 4: Observations
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    if (initialMatch) {
      setOpponent(initialMatch.opponent);
      setOpponentFormation(initialMatch.opponentFormation ?? '');
      setOpponentApproach(initialMatch.opponentApproach ?? '');
      setGoalsFor(String(initialMatch.goalsFor));
      setGoalsAgainst(String(initialMatch.goalsAgainst));
      setResult(initialMatch.result);
      setPossessionPct(optStr(initialMatch.possessionPct));
      setShots(optStr(initialMatch.shots));
      setShotsOnTarget(optStr(initialMatch.shotsOnTarget));
      setTotalPasses(optStr(initialMatch.totalPasses));
      setPassAccuracyPct(optStr(initialMatch.passAccuracyPct));
      setTackles(optStr(initialMatch.tackles));
      setInterceptions(optStr(initialMatch.interceptions));
      setClearances(optStr(initialMatch.clearances));
      setCorners(optStr(initialMatch.corners));
      setFouls(optStr(initialMatch.fouls));
      setXgFor(optStr(initialMatch.xgFor));
      setXgAgainst(optStr(initialMatch.xgAgainst));
      setAvgRating(optStr(initialMatch.avgRating));
      const existingBySlot = new Map(initialMatch.playerRatings.map((r) => [r.slotId, r]));
      setIncludePlayerRatings(initialMatch.playerRatings.length > 0);
      setPlayerRows(
        block.players.map((p) => {
          const prev = existingBySlot.get(p.id);
          return {
            slotId: p.id,
            code: p.code,
            rating: prev?.rating ?? 6.5,
            goals: prev?.goals ?? 0,
            assists: prev?.assists ?? 0,
            keyPasses: prev?.keyPasses ?? 0,
            defensiveContributions: prev?.defensiveContributions ?? 0,
            performanceTag: prev?.performanceTag ?? 'neutral',
            observation: prev?.observation ?? '',
          };
        })
      );
      setScoredGoals([...initialMatch.scoredGoals]);
      setConcededGoals([...initialMatch.concededGoals]);
      setNotes(initialMatch.notes ?? '');
    } else {
      setOpponent(`Opponent #${block.summary.matchesPlayed + 1}`);
      setOpponentFormation('');
      setOpponentApproach('');
      setGoalsFor('2');
      setGoalsAgainst('1');
      setResult('W');
      setPossessionPct('');
      setShots('');
      setShotsOnTarget('');
      setTotalPasses('');
      setPassAccuracyPct('');
      setTackles('');
      setInterceptions('');
      setClearances('');
      setCorners('');
      setFouls('');
      setXgFor('');
      setXgAgainst('');
      setAvgRating('');
      setIncludePlayerRatings(false);
      setPlayerRows(
        block.players.map((p) => ({
          slotId: p.id,
          code: p.code,
          rating: 6.5,
          goals: 0,
          assists: 0,
          keyPasses: 0,
          defensiveContributions: 0,
          performanceTag: 'neutral',
          observation: '',
        }))
      );
      setScoredGoals([]);
      setConcededGoals([]);
      setNotes('');
    }
    setGoalScorerCode(
      block.players.find((p) => p.cat === 'FW')?.code ?? block.players[9]?.code ?? 'CF'
    );
    setGoalAssistCode('');
    setGoalNotes('');
  }, [block, initialMatch, initialTab, isOpen]);

  const updateScoreline = (nextGfRaw: string, nextGaRaw: string) => {
    setGoalsFor(nextGfRaw);
    setGoalsAgainst(nextGaRaw);
    const gf = Number(nextGfRaw);
    const ga = Number(nextGaRaw);
    if (Number.isFinite(gf) && Number.isFinite(ga)) {
      setResult(gf > ga ? 'W' : gf < ga ? 'L' : 'D');
    }
  };

  const completenessPreview = useMemo(() => {
    let score = 3;
    const total = 12;
    if (opponentFormation.trim()) score += 1;
    if (optNum(possessionPct) !== undefined) score += 1;
    if (optNum(shots) !== undefined) score += 1;
    if (optNum(shotsOnTarget) !== undefined) score += 1;
    if (optNum(passAccuracyPct) !== undefined || optNum(totalPasses) !== undefined) score += 1;
    if (
      optNum(tackles) !== undefined ||
      optNum(interceptions) !== undefined ||
      optNum(clearances) !== undefined
    ) {
      score += 1;
    }
    if (optNum(avgRating) !== undefined || includePlayerRatings) score += 1;
    if ((Number(goalsFor) || 0) === 0 || scoredGoals.length > 0) score += 1;
    if ((Number(goalsAgainst) || 0) === 0 || concededGoals.length > 0) score += 1;
    return Math.round((score / total) * 100);
  }, [
    avgRating,
    clearances,
    concededGoals.length,
    goalsAgainst,
    goalsFor,
    includePlayerRatings,
    interceptions,
    opponentFormation,
    passAccuracyPct,
    possessionPct,
    scoredGoals.length,
    shots,
    shotsOnTarget,
    tackles,
    totalPasses,
  ]);

  if (!isOpen) return null;

  const activeMatchNum = initialMatch ? initialMatch.matchNumber : block.summary.matchesPlayed + 1;

  const handleAddGoalEvent = () => {
    const cleanMethod =
      goalMethod.trim() ||
      (goalDraftKind === 'scored' ? 'Open play finish' : 'Opposition breakthrough');
    const event: GoalEvent = {
      zoneId: goalZoneId,
      originZoneId: goalOriginZoneId,
      method: cleanMethod.slice(0, 120),
      minute: optInt(goalMinute, 0, 130),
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
      ? playerRows.map((row) => ({
          ...row,
          rating: Math.max(0, Math.min(10, Number.isFinite(row.rating) ? row.rating : 6.5)),
          goals: Math.max(0, Math.min(50, Math.round(row.goals ?? 0))),
          assists: Math.max(0, Math.min(50, Math.round(row.assists ?? 0))),
          keyPasses: Math.max(0, Math.min(50, Math.round(row.keyPasses ?? 0))),
          defensiveContributions:
            row.defensiveContributions !== undefined
              ? Math.max(0, Math.min(100, Math.round(row.defensiveContributions)))
              : undefined,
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
      possessionPct: clampFloat(possessionPct, 0, 100),
      shots: optInt(shots, 0, 200),
      shotsOnTarget: optInt(shotsOnTarget, 0, 200),
      xgFor: clampFloat(xgFor, 0, 50),
      xgAgainst: clampFloat(xgAgainst, 0, 50),
      totalPasses: optInt(totalPasses, 0, 2000),
      passAccuracyPct: clampFloat(passAccuracyPct, 0, 100),
      tackles: optInt(tackles, 0, 300),
      interceptions: optInt(interceptions, 0, 300),
      clearances: optInt(clearances, 0, 300),
      corners: optInt(corners, 0, 100),
      fouls: optInt(fouls, 0, 100),
      avgRating: clampFloat(avgRating, 0, 10),
      playerRatings: cleanedRatings,
      scoredGoals: scoredGoals.length > 0 ? scoredGoals : undefined,
      concededGoals: concededGoals.length > 0 ? concededGoals : undefined,
      notes: notes.trim().slice(0, 2000) || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-dark-surface-container-lowest/85 flex items-center justify-center p-page-margin"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-match-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-dark-surface-container border border-dark-outline-variant rounded-md w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <header className="px-gutter-xl py-gutter-md border-b border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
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
                {completenessPreview}% Data Logged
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

        {/* Sub-Tabs */}
        <div className="px-gutter-xl py-gutter-sm bg-dark-surface-dim border-b border-dark-outline-variant flex flex-wrap gap-1.5 shrink-0">
          {(
            [
              { id: 'stats', label: '1. Match & eFootball Stats' },
              { id: 'players', label: '2. Player Ratings' },
              {
                id: 'goals',
                label: `3. Goal Zones (${scoredGoals.length + concededGoals.length})`,
              },
              { id: 'notes', label: '4. Observations' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${
                  active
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
        <div className="p-gutter-xl overflow-y-auto skills-scrollbar flex-1 flex flex-col gap-gutter-md">
          {tab === 'stats' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Opponent / Division Context *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={opponent}
                    onChange={(e) => setOpponent(e.target.value)}
                    placeholder="e.g. Div 2 Rank #412 / Real Madrid"
                    className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-3 py-2 font-body text-body-md text-dark-on-surface"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Result &amp; Score *
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={goalsFor}
                      onChange={(e) => updateScoreline(e.target.value, goalsAgainst)}
                      aria-label="Goals for"
                      className="w-14 text-center bg-dark-surface-container-high border border-dark-outline-variant rounded py-2 font-mono text-title-sm text-dark-primary"
                    />
                    <span className="font-mono text-dark-on-surface-variant">-</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={goalsAgainst}
                      onChange={(e) => updateScoreline(goalsFor, e.target.value)}
                      aria-label="Goals against"
                      className="w-14 text-center bg-dark-surface-container-high border border-dark-outline-variant rounded py-2 font-mono text-title-sm text-dark-tertiary"
                    />
                    <div className="flex rounded overflow-hidden border border-dark-outline-variant ml-auto">
                      {(['W', 'D', 'L'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setResult(r)}
                          className={`px-2.5 py-2 font-mono text-label-sm ${
                            result === r
                              ? 'bg-dark-primary text-dark-on-primary font-bold'
                              : 'bg-dark-surface-container text-dark-on-surface-variant'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Opponent Formation (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={opponentFormation}
                    onChange={(e) => setOpponentFormation(e.target.value)}
                    placeholder="e.g. 4-2-1-3 or 3-5-2"
                    className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-3 py-1.5 font-body text-body-sm text-dark-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                    Opponent Playstyle / Approach (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={opponentApproach}
                    onChange={(e) => setOpponentApproach(e.target.value)}
                    placeholder="e.g. Quick Counter / Long Ball Counter"
                    className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-3 py-1.5 font-body text-body-sm text-dark-on-surface"
                  />
                </label>
              </div>

              <div className="border-t border-dark-outline-variant pt-gutter-md flex flex-col gap-2">
                <span className="font-label text-label-sm text-dark-on-primary-container uppercase">
                  Optional Match Telemetry (Leave Blank If Unrecorded)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                  {(
                    [
                      ['Possession %', possessionPct, setPossessionPct, '54', '0.1', 100],
                      ['Shots', shots, setShots, '11', '1', 200],
                      ['Shots on Target', shotsOnTarget, setShotsOnTarget, '6', '1', 200],
                      ['Team Avg Rating', avgRating, setAvgRating, '7.1', '0.1', 10],
                      ['Total Passes', totalPasses, setTotalPasses, '132', '1', 2000],
                      ['Pass Accuracy %', passAccuracyPct, setPassAccuracyPct, '84', '0.1', 100],
                      ['Tackles', tackles, setTackles, '9', '1', 300],
                      ['Interceptions', interceptions, setInterceptions, '11', '1', 300],
                      ['Clearances', clearances, setClearances, '4', '1', 300],
                      ['Corners', corners, setCorners, '3', '1', 100],
                      ['Fouls', fouls, setFouls, '2', '1', 100],
                      ['xG For', xgFor, setXgFor, '2.1', '0.1', 50],
                      ['xG Against', xgAgainst, setXgAgainst, '0.9', '0.1', 50],
                    ] as Array<[string, string, (val: string) => void, string, string, number]>
                  ).map(([label, value, setter, placeholder, step, max]) => (
                    <label key={label} className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-dark-on-surface-variant">
                        {label}
                      </span>
                      <input
                        type="number"
                        step={step}
                        min={0}
                        max={max}
                        value={value}
                        onChange={(e) => setter(e.target.value)}
                        placeholder={placeholder}
                        className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-mono text-body-sm text-dark-on-surface"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'players' && (
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-dark-surface-dim border border-dark-outline-variant rounded p-3">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePlayerRatings}
                    onChange={(e) => setIncludePlayerRatings(e.target.checked)}
                    className="accent-[#1AE885]"
                  />
                  <span className="font-label text-label-lg text-dark-on-surface">
                    Save individual ratings &amp; notes for this match&apos;s 11 slots
                  </span>
                </label>
                {includePlayerRatings && (
                  <button
                    type="button"
                    onClick={() =>
                      setPlayerRows((prev) => prev.map((r) => ({ ...r, rating: 7.0 })))
                    }
                    className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
                  >
                    Preset All 7.0
                  </button>
                )}
              </div>

              {includePlayerRatings ? (
                <div className="flex flex-col gap-2">
                  {playerRows.map((row, idx) => (
                    <div
                      key={row.slotId}
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded p-2.5 grid grid-cols-1 md:grid-cols-[80px_78px_220px_130px_1fr] gap-2 items-center"
                    >
                      <span className="font-headline text-label-lg text-dark-primary">
                        #{row.slotId} {row.code}
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        step={0.5}
                        value={row.rating}
                        onChange={(e) => {
                          const rating = Math.max(1, Math.min(10, Number(e.target.value) || 6.5));
                          setPlayerRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, rating } : item))
                          );
                        }}
                        aria-label={`${row.code} rating`}
                        className="bg-dark-surface-container border border-dark-outline-variant rounded px-2 py-1 font-mono text-body-sm text-dark-on-surface"
                      />
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['G', 'goals'],
                            ['A', 'assists'],
                            ['KP', 'keyPasses'],
                          ] as const
                        ).map(([abbr, field]) => (
                          <label key={field} className="flex items-center gap-1 text-[11px] font-mono text-dark-on-surface-variant">
                            <span>{abbr}</span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              value={row[field] ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setPlayerRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, [field]: val } : item
                                  )
                                );
                              }}
                              className="w-11 bg-dark-surface-container border border-dark-outline-variant rounded px-1 py-0.5 text-dark-on-surface"
                            />
                          </label>
                        ))}
                      </div>
                      <select
                        value={row.performanceTag ?? 'neutral'}
                        onChange={(e) => {
                          const performanceTag = e.target.value as PlayerPerformanceTag;
                          setPlayerRows((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, performanceTag } : item
                            )
                          );
                        }}
                        className="bg-dark-surface-container border border-dark-outline-variant rounded px-2 py-1 font-label text-[11px] text-dark-on-surface"
                      >
                        <option value="standout">Standout</option>
                        <option value="neutral">Solid / Neutral</option>
                        <option value="underperformed">Underperformed</option>
                      </select>
                      <input
                        type="text"
                        maxLength={500}
                        value={row.observation ?? ''}
                        onChange={(e) => {
                          const observation = e.target.value;
                          setPlayerRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, observation } : item))
                          );
                        }}
                        placeholder="Quick note (optional)"
                        className="bg-dark-surface-container border border-dark-outline-variant rounded px-2.5 py-1 font-body text-body-sm text-dark-on-surface"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Individual player ratings are optional. Enable the checkbox above if you want to log
                  ratings, goals, assists, and observations per tactical slot.
                </p>
              )}
            </div>
          )}

          {tab === 'goals' && (
            <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-2 gap-1 bg-dark-surface-dim p-1 rounded-full border border-dark-outline-variant">
                  <button
                    type="button"
                    onClick={() => {
                      setGoalDraftKind('scored');
                      setGoalMethod('Half-space through ball');
                    }}
                    className={`py-1 rounded-full font-label text-label-sm ${
                      goalDraftKind === 'scored'
                        ? 'bg-dark-primary text-dark-on-primary font-semibold'
                        : 'text-dark-on-surface-variant'
                    }`}
                  >
                    Goal Scored
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGoalDraftKind('conceded');
                      setGoalMethod('Counterattack gap');
                    }}
                    className={`py-1 rounded-full font-label text-label-sm ${
                      goalDraftKind === 'conceded'
                        ? 'bg-dark-tertiary text-white font-semibold'
                        : 'text-dark-on-surface-variant'
                    }`}
                  >
                    Goal Conceded
                  </button>
                </div>

                <ZoneMiniPicker
                  selectedZoneId={goalZoneId}
                  accent={goalDraftKind === 'conceded' ? 'danger' : 'primary'}
                  onSelectZone={setGoalZoneId}
                />
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      Origin Zone (Optional)
                    </span>
                    <select
                      value={goalOriginZoneId}
                      onChange={(e) => setGoalOriginZoneId(Number(e.target.value))}
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                    >
                      {PITCH_ZONES.map((z) => (
                        <option key={z.id} value={z.id}>
                          Z{z.id} · {z.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {goalDraftKind === 'scored' ? (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                        Build-Up Pattern
                      </span>
                      <select
                        value={goalBuildUp}
                        onChange={(e) => setGoalBuildUp(e.target.value as BuildUpPattern)}
                        className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                      >
                        {BUILD_UP_PATTERNS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                        Concede Cause
                      </span>
                      <select
                        value={goalConcedeCause}
                        onChange={(e) => setGoalConcedeCause(e.target.value as ConcedeCause)}
                        className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                      >
                        {CONCEDE_CAUSES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      {goalDraftKind === 'scored' ? 'Scorer Slot' : 'Exposed Role'}
                    </span>
                    <select
                      value={goalScorerCode}
                      onChange={(e) => setGoalScorerCode(e.target.value)}
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                    >
                      {block.players.map((p) => (
                        <option key={p.id} value={p.code}>
                          #{p.id} {p.code}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      Assist / Link Slot
                    </span>
                    <select
                      value={goalAssistCode}
                      onChange={(e) => setGoalAssistCode(e.target.value)}
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                    >
                      <option value="">None / Solo</option>
                      {block.players.map((p) => (
                        <option key={p.id} value={p.code}>
                          #{p.id} {p.code}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      Minute
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={130}
                      step={1}
                      value={goalMinute}
                      onChange={(e) => setGoalMinute(e.target.value)}
                      placeholder="64"
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-mono text-body-sm text-dark-on-surface"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      Method / Finish Type
                    </span>
                    <input
                      type="text"
                      maxLength={120}
                      value={goalMethod}
                      onChange={(e) => setGoalMethod(e.target.value)}
                      placeholder="Cutback / Curler / Transition"
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-on-surface-variant uppercase">
                      Short Description
                    </span>
                    <input
                      type="text"
                      maxLength={500}
                      value={goalNotes}
                      onChange={(e) => setGoalNotes(e.target.value)}
                      placeholder="Optional context"
                      className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleAddGoalEvent}
                  className="self-start px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright"
                >
                  + Add {goalDraftKind === 'scored' ? 'Scored' : 'Conceded'} Event in Zone{' '}
                  {goalZoneId}
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-1">
                  <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-2.5 flex flex-col gap-1.5">
                    <span className="font-label text-[11px] text-dark-primary uppercase">
                      Scored Events ({scoredGoals.length})
                    </span>
                    {scoredGoals.length === 0 ? (
                      <span className="text-body-sm text-dark-on-surface-variant">None added yet.</span>
                    ) : (
                      scoredGoals.map((g, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[11px] font-mono bg-dark-surface-container px-2 py-1 rounded"
                        >
                          <span className="truncate">
                            {g.minute ? `${g.minute}' ` : ''}Z{g.zoneId} · {g.method}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setScoredGoals((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-dark-on-surface-variant hover:text-dark-error"
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-2.5 flex flex-col gap-1.5">
                    <span className="font-label text-[11px] text-dark-tertiary uppercase">
                      Conceded Events ({concededGoals.length})
                    </span>
                    {concededGoals.length === 0 ? (
                      <span className="text-body-sm text-dark-on-surface-variant">None added yet.</span>
                    ) : (
                      concededGoals.map((g, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 text-[11px] font-mono bg-dark-surface-container px-2 py-1 rounded"
                        >
                          <span className="truncate">
                            {g.minute ? `${g.minute}' ` : ''}Z{g.zoneId} · {g.method}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setConcededGoals((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-dark-on-surface-variant hover:text-dark-error"
                          >
                            ×
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'notes' && (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Tactical Match Observations (Qualitative Notes)
                </span>
                <textarea
                  rows={5}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="How did the formation feel? Did Zone 7 pivot get bypassed on transitions? Did Inverted LB overload help build-up?"
                  className="bg-dark-surface-container-high border border-dark-outline-variant rounded p-3 font-body text-body-md text-dark-on-surface"
                />
              </label>

              <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-3 font-body text-body-sm text-dark-on-surface-variant">
                PitchLab separates <strong>Confirmed Stats</strong> from{' '}
                <strong>Your Written Observations</strong> and <strong>AI Inferences</strong>. Any
                optional stat left blank here will be transparently marked as unrecorded rather than
                estimated.
              </div>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="mx-gutter-xl mb-gutter-sm px-3 py-2 rounded bg-dark-tertiary-container/40 border border-dark-tertiary text-dark-tertiary font-body text-body-sm">
            {errorMessage}
          </div>
        )}

        <footer className="px-gutter-xl py-gutter-md border-t border-dark-outline-variant flex items-center justify-between gap-gutter-sm shrink-0">
          <span className="font-mono text-[11px] text-dark-on-surface-variant">
            Match {activeMatchNum}/{block.targetMatches} · Only opponent &amp; scoreline are required
          </span>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-gutter-lg py-gutter-xs rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-gutter-lg py-gutter-xs rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold disabled:opacity-60"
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
