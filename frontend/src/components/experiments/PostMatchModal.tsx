import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TEAM_PLAYSTYLES } from '../../data/tacticsCatalog';
import { PITCH_ZONES } from '../../data/zones';
import { cloneSearchParams } from '../../utils/routing';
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

const EFOOTBALL_POSITIONS = [
  'GK',
  'CB',
  'LB',
  'RB',
  'DMF',
  'CMF',
  'AMF',
  'LMF',
  'RMF',
  'LWF',
  'RWF',
  'SS',
  'CF',
] as const;

const BUILD_UP_PATTERNS: Array<{ value: BuildUpPattern; label: string }> = [
  { value: 'unknown', label: 'No Matching Data / Unknown' },
  { value: 'positional', label: 'Positional Build-Up' },
  { value: 'through_ball', label: 'Ground Through Ball' },
  { value: 'lofted_through_ball', label: 'Lofted / Over-the-Top Through Ball' },
  { value: 'combination', label: '1-2 / Quick Combination Play' },
  { value: 'wing_play', label: 'Wing Progression / Overlap' },
  { value: 'crossing', label: 'Crossing / Whipped Ball' },
  { value: 'cutback', label: 'Low Cutback / Square Pass' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'quick_counter', label: 'Quick Counter / Direct Break' },
  { value: 'long_ball', label: 'Long Ball / Lofted Target' },
  { value: 'pressing_turnover', label: 'High Press / Turnover Won' },
  { value: 'long_shot', label: 'Long-Range Shot / Curler' },
  { value: 'set_piece', label: 'Set Piece (Corner / Free Kick)' },
  { value: 'penalty', label: 'Penalty Kick' },
  { value: 'rebound', label: 'Rebound / Second Ball' },
  { value: 'own_goal', label: 'Opponent Own Goal' },
  { value: 'individual', label: 'Individual Skill / Dribble' },
];

const CONCEDE_CAUSES: Array<{ value: ConcedeCause; label: string }> = [
  { value: 'unknown', label: 'No Matching Data / Unknown' },
  { value: 'transition', label: 'Defensive Transition Gap' },
  { value: 'counterattack', label: 'Counterattack' },
  { value: 'through_ball', label: 'Split by Through Ball / Lofted Ball' },
  { value: 'wing_overload', label: 'Wing / Fullback Space Exposed' },
  { value: 'crossing_header', label: 'Cross / Cutback / Back-Post Finish' },
  { value: 'positional_mistake', label: 'Positional Gap / Broken Line' },
  { value: 'marking_failure', label: 'Marking / Tracking Failure' },
  { value: 'defensive_error', label: 'Tackling / Clearance / Cursor Error' },
  { value: 'possession_loss', label: 'Loss in Build-Up' },
  { value: 'pressing_bypassed', label: 'Pressing Bypassed / Broken Press' },
  { value: 'long_shot', label: 'Unblocked Long Shot / Curler' },
  { value: 'set_piece', label: 'Set Piece (Corner / Free Kick)' },
  { value: 'penalty', label: 'Penalty Conceded' },
  { value: 'gk_error', label: 'Goalkeeper Error / Spill' },
  { value: 'rebound', label: 'Rebound / Deflection' },
  { value: 'individual_brilliance', label: 'Opponent Individual Skill / Dribble' },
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTabState] = useState<ModalTab>('stats');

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

  const setTab = (nextTab: ModalTab) => {
    setTabState(nextTab);
    if (isOpen) {
      setSearchParams(cloneSearchParams(searchParams, { matchTab: nextTab }));
    }
  };

  // Tab 1: Match & eFootball Full-Time Stats
  const [opponent, setOpponent] = useState('');
  const [opponentFormation, setOpponentFormation] = useState('');
  const [opponentApproach, setOpponentApproach] = useState('');
  const [opponentApproachCustomMode, setOpponentApproachCustomMode] = useState(false);
  const [goalsFor, setGoalsFor] = useState('2');
  const [goalsAgainst, setGoalsAgainst] = useState('1');
  const [result, setResult] = useState<MatchResult>('W');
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

  useEffect(() => {
    if (!isOpen) return;
    setTabState(initialTab);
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

  const squadPool = useMemo(() => {
    const items: Array<{
      key: string;
      playerId?: string;
      name: string;
      code: string;
      playstyle?: string;
      sourceLabel: string;
    }> = [];
    for (const p of block.players) {
      if (p.assignedPlayer) {
        items.push({
          key: `starter-${p.id}`,
          playerId: p.assignedPlayer.playerId,
          name: p.assignedPlayer.name,
          code: p.code,
          playstyle:
            p.assignedPlayer.attackingPlaystyle || p.assignedPlayer.playerPlaystyle,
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
          playstyle:
            b.assignedPlayer.attackingPlaystyle || b.assignedPlayer.playerPlaystyle,
          sourceLabel: `Bench B${b.benchSlot} (${b.assignedPlayer.naturalPosition})`,
        });
      }
    }
    return items;
  }, [block.bench, block.players]);

  if (!isOpen) return null;

  const activeMatchNum = initialMatch ? initialMatch.matchNumber : block.summary.matchesPlayed + 1;

  const handleAddGoalEvent = () => {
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

  return (
    <div
      className="backdrop-enter fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-page-margin"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-match-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="modal-enter liquid-glass border rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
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
                className={`px-3 py-1.5 rounded-full font-label text-label-sm transition-colors ${active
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
                          className={`px-2.5 py-2 font-mono text-label-sm ${result === r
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
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Opponent Playstyle / Approach (Optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpponentApproachCustomMode((prev) => !prev)}
                      className="font-label text-[10px] text-dark-primary hover:underline"
                    >
                      {opponentApproachCustomMode ? 'Use Playstyle List' : 'Custom Note'}
                    </button>
                  </div>
                  {opponentApproachCustomMode ? (
                    <input
                      type="text"
                      maxLength={120}
                      value={opponentApproach}
                      onChange={(e) => setOpponentApproach(e.target.value)}
                      placeholder="Custom approach note"
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-3 py-1.5 font-body text-body-sm text-dark-on-surface"
                    />
                  ) : (
                    <select
                      value={opponentApproach}
                      onChange={(e) => setOpponentApproach(e.target.value)}
                      aria-label="Opponent Playstyle / Approach"
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-3 py-1.5 font-body text-body-sm text-dark-on-surface"
                    >
                      <option value="">Not specified</option>
                      {TEAM_PLAYSTYLES.map((style) => (
                        <option key={style} value={style}>
                          {style}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="border-t border-dark-outline-variant pt-gutter-md flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-dark-on-primary-container uppercase">
                    eFootball Full Time Match Stats (Leave Blank If Unrecorded)
                  </span>
                  {livePassAccuracy !== undefined && (
                    <span className="px-2 py-0.5 rounded bg-dark-primary-container border border-dark-primary/35 font-mono text-[11px] font-semibold text-dark-on-primary-container">
                      Pass Accuracy: {livePassAccuracy}%
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                  {(
                    [
                      ['Possession %', possessionPct, setPossessionPct, '58', '0.1', 100],
                      ['Shots', shots, setShots, '11', '1', 200],
                      ['Shots on Target', shotsOnTarget, setShotsOnTarget, '8', '1', 200],
                      ['Fouls', fouls, setFouls, '1', '1', 100],
                      ['Offsides', offsides, setOffsides, '1', '1', 100],
                      ['Corner Kicks', corners, setCorners, '1', '1', 100],
                      ['Free Kicks', freeKicks, setFreeKicks, '0', '1', 100],
                      ['Passes', totalPasses, setTotalPasses, '94', '1', 2000],
                      ['Successful Passes', successfulPasses, setSuccessfulPasses, '81', '1', 2000],
                      ['Crosses', crosses, setCrosses, '1', '1', 200],
                      ['Interceptions', interceptions, setInterceptions, '17', '1', 300],
                      ['Tackles', tackles, setTackles, '4', '1', 300],
                      ['Saves', saves, setSaves, '1', '1', 100],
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
                    Save match appearances, subs &amp; position switches ({playerRows.length}/23 max)
                  </span>
                </label>
                {includePlayerRatings && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPlayerRows((prev) => prev.map((r) => ({ ...r, rating: 7.0 })))
                      }
                      className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
                    >
                      Preset All 7.0
                    </button>
                    {playerRows.length < 23 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextSlotId =
                            Math.max(11, ...playerRows.map((r) => r.slotId)) + 1;
                          const usedBenchNames = new Set(
                            playerRows.map((r) => r.playerName).filter(Boolean)
                          );
                          const unusedBench = (block.bench ?? []).find(
                            (b) => b.assignedPlayer && !usedBenchNames.has(b.assignedPlayer.name)
                          );
                          setPlayerRows((prev) => [
                            ...prev,
                            {
                              slotId: Math.min(30, nextSlotId),
                              playerId: unusedBench?.assignedPlayer?.playerId,
                              playerName: unusedBench?.assignedPlayer?.name ?? '',
                              playerPlaystyle:
                                unusedBench?.assignedPlayer?.attackingPlaystyle ??
                                unusedBench?.assignedPlayer?.playerPlaystyle,
                              code:
                                unusedBench?.assignedPlayer?.naturalPosition ??
                                unusedBench?.code ??
                                'CF',
                              appearanceRole: 'sub_on',
                              minuteOn: 60,
                              minuteOff: 90,
                              rating: 6.5,
                              goals: 0,
                              assists: 0,
                              keyPasses: 0,
                              isMom: false,
                              performanceTag: 'neutral',
                              observation: '',
                            },
                          ]);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          person_add
                        </span>
                        <span>+ Add Bench Sub ({playerRows.length}/23)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {includePlayerRatings ? (
                <div className="flex flex-col gap-2">
                  {playerRows.map((row, idx) => {
                    const isSub = row.appearanceRole === 'sub_on';
                    const hasSwitch = Boolean(row.switchedPositions && row.switchedPositions.length > 1);
                    const secondPos = hasSwitch ? row.switchedPositions![1].position : '';
                    const switchMin = hasSwitch ? row.switchedPositions![1].fromMinute ?? 46 : 46;

                    return (
                      <div
                        key={row.slotId}
                        className={`border rounded-lg p-2.5 flex flex-col gap-2 ${isSub
                            ? 'bg-[#0F1E17] border-dark-primary/40'
                            : 'bg-dark-surface-dim border-dark-outline-variant'
                          }`}
                      >
                        {/* Row 1: Slot + Player From 23 + Position Played + Sub/Minutes + Rating */}
                        <div className="grid grid-cols-1 md:grid-cols-[88px_minmax(150px,1.2fr)_88px_150px_70px_auto] gap-2 items-center">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${isSub
                                  ? 'bg-dark-primary text-dark-on-primary'
                                  : 'bg-dark-surface-container-high text-dark-primary'
                                }`}
                            >
                              {isSub ? `SUB #${row.slotId}` : `XI #${row.slotId}`}
                            </span>
                          </div>

                          {/* Player from 23-man Squad or free name */}
                          <div className="flex items-center gap-1 min-w-0">
                            {squadPool.length > 0 ? (
                              <select
                                value={
                                  squadPool.some((s) => s.name === row.playerName)
                                    ? row.playerName
                                    : '__custom__'
                                }
                                onChange={(e) => {
                                  const pickedName = e.target.value;
                                  if (pickedName === '__custom__') {
                                    setPlayerRows((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, playerName: '', playerId: undefined, playerPlaystyle: undefined }
                                          : item
                                      )
                                    );
                                    return;
                                  }
                                  const found = squadPool.find((s) => s.name === pickedName);
                                  if (found) {
                                    setPlayerRows((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                            ...item,
                                            playerId: found.playerId,
                                            playerName: found.name,
                                            playerPlaystyle: found.playstyle,
                                            code: isSub ? found.code : item.code,
                                          }
                                          : item
                                      )
                                    );
                                  }
                                }}
                                aria-label={`Player name for slot ${row.slotId}`}
                                className="w-full bg-dark-surface-container border border-dark-outline-variant rounded px-2 py-1 font-body text-[12px] text-dark-on-surface"
                              >
                                <option value="__custom__">
                                  {row.playerName ? row.playerName : `Slot #${row.slotId} (Unassigned)`}
                                </option>
                                {squadPool.map((sp) => (
                                  <option key={sp.key} value={sp.name}>
                                    {sp.name} · {sp.sourceLabel}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                maxLength={80}
                                value={row.playerName ?? ''}
                                onChange={(e) => {
                                  const playerName = e.target.value;
                                  setPlayerRows((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, playerName } : item
                                    )
                                  );
                                }}
                                placeholder={`Player #${row.slotId} name (opt)`}
                                className="w-full bg-dark-surface-container border border-dark-outline-variant rounded px-2 py-1 font-body text-[12px] text-dark-on-surface"
                              />
                            )}
                          </div>

                          {/* Position Played */}
                          <select
                            value={row.code}
                            onChange={(e) => {
                              const code = e.target.value;
                              setPlayerRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                      ...item,
                                      code,
                                      switchedPositions: item.switchedPositions?.length
                                        ? [
                                          { ...item.switchedPositions[0], position: code },
                                          ...item.switchedPositions.slice(1),
                                        ]
                                        : item.switchedPositions,
                                    }
                                    : item
                                )
                              );
                            }}
                            aria-label={`Position played for slot ${row.slotId}`}
                            className="bg-dark-surface-container border border-dark-outline-variant rounded px-1.5 py-1 font-mono text-[12px] text-dark-on-primary-container font-semibold"
                          >
                            {!EFOOTBALL_POSITIONS.includes(row.code as (typeof EFOOTBALL_POSITIONS)[number]) && (
                              <option value={row.code}>{row.code}</option>
                            )}
                            {EFOOTBALL_POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>
                                {pos}
                              </option>
                            ))}
                          </select>

                          {/* Participation role + On/Off minutes */}
                          <div className="flex items-center gap-1 font-mono text-[11px]">
                            <select
                              value={row.appearanceRole ?? 'starter'}
                              onChange={(e) => {
                                const appearanceRole = e.target.value as 'starter' | 'sub_on';
                                setPlayerRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                        ...item,
                                        appearanceRole,
                                        minuteOn: appearanceRole === 'sub_on' ? 60 : 1,
                                        minuteOff: 90,
                                      }
                                      : item
                                  )
                                );
                              }}
                              className="bg-dark-surface-container border border-dark-outline-variant rounded px-1 py-1 text-dark-on-surface"
                            >
                              <option value="starter">Start</option>
                              <option value="sub_on">Sub On</option>
                            </select>
                            <input
                              type="number"
                              min={0}
                              max={130}
                              value={isSub ? row.minuteOn ?? 60 : row.minuteOff ?? 90}
                              onChange={(e) => {
                                const minVal = Math.max(0, Math.min(130, Math.round(Number(e.target.value) || 0)));
                                setPlayerRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? isSub
                                        ? { ...item, minuteOn: minVal }
                                        : { ...item, minuteOff: minVal }
                                      : item
                                  )
                                );
                              }}
                              title={isSub ? "Minute subbed on" : "Minute subbed off (90 = full match)"}
                              className="w-12 bg-dark-surface-container border border-dark-outline-variant rounded px-1 py-1 text-center text-dark-on-surface"
                            />
                            <span className="text-[10px] text-dark-on-surface-variant">
                              {isSub ? "on'" : "off'"}
                            </span>
                          </div>

                          {/* Rating */}
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.5}
                            value={row.rating}
                            onChange={(e) => {
                              const rating = Math.max(0, Math.min(10, Number(e.target.value) || 6.5));
                              setPlayerRows((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, rating } : item))
                              );
                            }}
                            aria-label={`${row.code} rating`}
                            className="bg-dark-surface-container border border-dark-outline-variant rounded px-2 py-1 font-mono text-body-sm text-dark-primary font-bold"
                          />

                          {/* Switch Position / Remove Sub */}
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPlayerRows((prev) =>
                                  prev.map((item, i) => {
                                    if (i !== idx) return item;
                                    if (item.switchedPositions && item.switchedPositions.length > 1) {
                                      return { ...item, switchedPositions: undefined };
                                    }
                                    const fallbackNext = item.code === 'RB' ? 'CMF' : 'AMF';
                                    return {
                                      ...item,
                                      switchedPositions: [
                                        { position: item.code, fromMinute: item.minuteOn ?? 1, toMinute: 45 },
                                        { position: fallbackNext, fromMinute: 46, toMinute: item.minuteOff ?? 90 },
                                      ],
                                    };
                                  })
                                );
                              }}
                              title="Log an in-game / 2nd half position switch (e.g. RB -> CMF)"
                              className={`px-2 py-1 rounded border font-mono text-[10px] whitespace-nowrap ${hasSwitch
                                  ? 'bg-dark-secondary-container border-[#6E4B14] text-dark-on-secondary-container font-semibold'
                                  : 'bg-dark-surface-container border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                                }`}
                            >
                              {hasSwitch ? '× Pos Switch' : '+ Pos Switch'}
                            </button>
                            {isSub && idx >= block.players.length && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPlayerRows((prev) => prev.filter((_, i) => i !== idx))
                                }
                                title="Remove bench sub appearance"
                                className="px-1.5 py-1 rounded text-dark-on-surface-variant hover:text-dark-error font-mono text-[12px]"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Optional 2nd Half Position Switch Row (e.g. Cancelo RB 1'-45' -> CMF 46'-90') */}
                        {hasSwitch && (
                          <div className="bg-[#161E19] border border-[#6E4B14]/60 rounded px-2.5 py-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                            <span className="text-dark-secondary font-semibold">
                              Mid-Match Position Switch:
                            </span>
                            <span className="text-dark-on-surface-variant">
                              {row.code} (1&apos;–{Math.max(1, switchMin - 1)}&apos;) →
                            </span>
                            <select
                              value={secondPos}
                              onChange={(e) => {
                                const nextPos = e.target.value;
                                setPlayerRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx && item.switchedPositions
                                      ? {
                                        ...item,
                                        switchedPositions: [
                                          item.switchedPositions[0],
                                          { ...item.switchedPositions[1], position: nextPos },
                                        ],
                                      }
                                      : item
                                  )
                                );
                              }}
                              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-0.5 text-dark-primary font-bold"
                            >
                              {EFOOTBALL_POSITIONS.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos}
                                </option>
                              ))}
                            </select>
                            <span>from min</span>
                            <input
                              type="number"
                              min={1}
                              max={125}
                              value={switchMin}
                              onChange={(e) => {
                                const m = Math.max(2, Math.min(125, Math.round(Number(e.target.value) || 46)));
                                setPlayerRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx && item.switchedPositions
                                      ? {
                                        ...item,
                                        switchedPositions: [
                                          { ...item.switchedPositions[0], toMinute: m - 1 },
                                          { ...item.switchedPositions[1], fromMinute: m },
                                        ],
                                      }
                                      : item
                                  )
                                );
                              }}
                              className="w-12 bg-dark-surface-dim border border-dark-outline-variant rounded px-1 py-0.5 text-center text-dark-on-surface"
                            />
                          </div>
                        )}

                        {/* Row 2: G / A / MOM + Tag + Observation */}
                        <div className="grid grid-cols-1 md:grid-cols-[232px_140px_1fr] gap-2 items-center">
                          <div className="flex items-center gap-1.5">
                            {(
                              [
                                ['G', 'goals', 'text-amber-300'],
                                ['A', 'assists', 'text-sky-300'],
                              ] as const
                            ).map(([abbr, field, toneClass]) => (
                              <label key={field} className="flex items-center gap-1 text-[11px] font-mono">
                                <span className={`font-bold ${toneClass}`}>{abbr}</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={row[field] ?? 0}
                                  onChange={(e) => {
                                    const val = Math.max(0, Math.round(Number(e.target.value) || 0));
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
                            <button
                              type="button"
                              aria-pressed={Boolean(row.isMom)}
                              onClick={() => {
                                const nextMom = !row.isMom;
                                setPlayerRows((prev) =>
                                  prev.map((item, i) => ({
                                    ...item,
                                    isMom: i === idx ? nextMom : false,
                                  }))
                                );
                              }}
                              title="Mark as Man of the Match (MOM)"
                              className={`ml-0.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold transition-all inline-flex items-center gap-1 whitespace-nowrap ${
                                row.isMom
                                  ? 'bg-violet-400/20 border-violet-400 text-violet-300 shadow-[0_0_12px_rgba(167,139,250,0.28)]'
                                  : 'bg-dark-surface-container border-dark-outline-variant text-dark-on-surface-variant hover:text-violet-300 hover:border-violet-400/50'
                              }`}
                            >
                              <span aria-hidden="true">{row.isMom ? '★' : '☆'}</span>
                              <span>MOM</span>
                            </button>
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
                            placeholder="Note (e.g. Subbed in 60' & transformed midfield control)"
                            className="bg-dark-surface-container border border-dark-outline-variant rounded px-2.5 py-1 font-body text-body-sm text-dark-on-surface"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Individual player ratings are optional. Enable the checkbox above to log starters,
                  bench substitutes (16+ up to 23), and half-time position switches.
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
                    }}
                    className={`py-1 rounded-full font-label text-label-sm ${goalDraftKind === 'scored'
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
                    }}
                    className={`py-1 rounded-full font-label text-label-sm ${goalDraftKind === 'conceded'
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
                      placeholder="Optional (leave blank if no matching data)"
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
