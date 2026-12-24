import { useRef, useState } from 'react';
import { TEAM_PLAYSTYLES } from '../../../data/tacticsCatalog';
import type { MatchEndType, MatchResult } from '../../../types/formation';

export interface MatchStatsTabProps {
  opponent: string;
  setOpponent: (v: string) => void;
  opponentFormation: string;
  setOpponentFormation: (v: string) => void;
  opponentApproach: string;
  setOpponentApproach: (v: string) => void;
  opponentApproachCustomMode: boolean;
  setOpponentApproachCustomMode: (updater: (prev: boolean) => boolean) => void;
  goalsFor: string;
  goalsAgainst: string;
  result: MatchResult;
  setResult: (r: MatchResult) => void;
  onUpdateScoreline: (nextGf: string, nextGa: string) => void;
  matchEndType: MatchEndType;
  setMatchEndType: (t: MatchEndType) => void;
  endedAtMinute: string;
  setEndedAtMinute: (m: string) => void;
  possessionPct: string;
  setPossessionPct: (v: string) => void;
  shots: string;
  setShots: (v: string) => void;
  shotsOnTarget: string;
  setShotsOnTarget: (v: string) => void;
  fouls: string;
  setFouls: (v: string) => void;
  offsides: string;
  setOffsides: (v: string) => void;
  corners: string;
  setCorners: (v: string) => void;
  freeKicks: string;
  setFreeKicks: (v: string) => void;
  totalPasses: string;
  setTotalPasses: (v: string) => void;
  successfulPasses: string;
  setSuccessfulPasses: (v: string) => void;
  crosses: string;
  setCrosses: (v: string) => void;
  interceptions: string;
  setInterceptions: (v: string) => void;
  tackles: string;
  setTackles: (v: string) => void;
  saves: string;
  setSaves: (v: string) => void;
  livePassAccuracy: number | undefined;
  autofilling?: boolean;
  autofillStatus?: string | null;
  onAutofillScreenshot?: (file: File) => void;
}

export function MatchStatsTab({
  opponent,
  setOpponent,
  opponentFormation,
  setOpponentFormation,
  opponentApproach,
  setOpponentApproach,
  opponentApproachCustomMode,
  setOpponentApproachCustomMode,
  goalsFor,
  goalsAgainst,
  result,
  setResult,
  onUpdateScoreline,
  matchEndType,
  setMatchEndType,
  endedAtMinute,
  setEndedAtMinute,
  possessionPct,
  setPossessionPct,
  shots,
  setShots,
  shotsOnTarget,
  setShotsOnTarget,
  fouls,
  setFouls,
  offsides,
  setOffsides,
  corners,
  setCorners,
  freeKicks,
  setFreeKicks,
  totalPasses,
  setTotalPasses,
  successfulPasses,
  setSuccessfulPasses,
  crosses,
  setCrosses,
  interceptions,
  setInterceptions,
  tackles,
  setTackles,
  saves,
  setSaves,
  livePassAccuracy,
  autofilling = false,
  autofillStatus = null,
  onAutofillScreenshot,
}: MatchStatsTabProps) {
  const shotInputRef = useRef<HTMLInputElement>(null);
  const [showDcStatsOverride, setShowDcStatsOverride] = useState(false);
  const isRageQuit = matchEndType === 'rage_quit_disconnect';
  const isForfeit = matchEndType === 'in_game_forfeit';
  const statFields: Array<[string, string, (val: string) => void, string, string, number]> = [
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
  ];

  return (
    <>
      {onAutofillScreenshot && (
        <div className="liquid-glass-well border border-dashed border-dark-primary/40 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-wider text-dark-primary font-bold">
              One-Click Screenshot Autofill (AI Vision)
            </span>
            <span className="font-body text-[11.5px] text-dark-on-surface-variant truncate">
              {autofillStatus || 'Upload an eFootball full-time stats screenshot to pre-fill fields automatically.'}
            </span>
          </div>
          <input
            ref={shotInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onAutofillScreenshot(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={autofilling}
            onClick={() => shotInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full liquid-pill-active font-label text-[11.5px] font-bold disabled:opacity-60 shrink-0"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              document_scanner
            </span>
            <span>{autofilling ? 'Scanning...' : 'Scan Screenshot'}</span>
          </button>
        </div>
      )}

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
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded px-3 py-2.5 sm:py-2 font-body text-[16px] sm:text-body-md text-dark-on-surface"
          />
        </label>

        <div className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
            Result &amp; Score *
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              value={goalsFor}
              onChange={(e) => onUpdateScoreline(e.target.value, goalsAgainst)}
              aria-label="Goals for"
              className="w-16 sm:w-14 text-center bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded py-2.5 sm:py-2 font-mono text-[17px] sm:text-title-sm text-dark-primary font-bold"
            />
            <span className="font-mono text-dark-on-surface-variant">-</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={30}
              value={goalsAgainst}
              onChange={(e) => onUpdateScoreline(goalsFor, e.target.value)}
              aria-label="Goals against"
              className="w-16 sm:w-14 text-center bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded py-2.5 sm:py-2 font-mono text-[17px] sm:text-title-sm text-dark-tertiary font-bold"
            />
            <div className="flex rounded-lg sm:rounded overflow-hidden border border-dark-outline-variant ml-auto">
              {(['W', 'D', 'L'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setResult(r)}
                  className={`px-3.5 sm:px-2.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 font-mono text-[13px] sm:text-label-sm ${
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
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 font-body text-[16px] sm:text-body-sm text-dark-on-surface"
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
              className="bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 font-body text-[16px] sm:text-body-sm text-dark-on-surface"
            />
          ) : (
            <select
              value={opponentApproach}
              onChange={(e) => setOpponentApproach(e.target.value)}
              aria-label="Opponent Playstyle / Approach"
              className="bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 font-body text-[16px] sm:text-body-sm text-dark-on-surface"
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

      <div className="liquid-glass-well border border-white/10 rounded-lg px-3.5 py-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
              Match Completion Status
            </span>
            <span className="font-body text-[11px] text-dark-on-surface-variant/85">
              Tag forfeits or app-close disconnects so missing stats never skew averages.
            </span>
          </div>
          <div className="inline-flex rounded-full bg-black/40 border border-white/10 p-0.5 gap-0.5">
            {(
              [
                { id: 'full_time', label: 'Full Time', active: 'bg-dark-primary text-dark-on-primary font-bold' },
                { id: 'in_game_forfeit', label: 'In-Game Quit', active: 'bg-amber-400/25 text-amber-200 border border-amber-400/50 font-bold' },
                { id: 'rage_quit_disconnect', label: 'Rage Quit / DC', active: 'bg-sky-400/25 text-sky-200 border border-sky-400/50 font-bold' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMatchEndType(opt.id);
                  if (opt.id === 'full_time') setEndedAtMinute('');
                }}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] transition-all whitespace-nowrap ${
                  matchEndType === opt.id
                    ? opt.active
                    : 'text-dark-on-surface-variant hover:text-white border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {(isForfeit || isRageQuit) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
            <label className="inline-flex items-center gap-2">
              <span className="font-label text-[11px] text-dark-on-surface-variant">
                Approx. Quit Minute (Optional)
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                value={endedAtMinute}
                onChange={(e) => setEndedAtMinute(e.target.value)}
                placeholder="e.g. 38"
                className="w-20 bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-mono text-[13px] text-white tabular-nums"
              />
            </label>
            <span className="font-mono text-[10.5px] text-dark-on-surface-variant">
              {isRageQuit
                ? 'Only scoreline, opponent formation & playstyle count toward completeness.'
                : 'Stats & ratings are available — early end minute is passed to AI analysis.'}
            </span>
          </div>
        )}
      </div>

      <div className="border-t border-dark-outline-variant pt-gutter-md flex flex-col gap-2">
        {isRageQuit && (
          <div className="rounded-lg border border-sky-400/35 bg-sky-500/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Stats Unavailable · Excluded From Averages
              </span>
              <span className="font-body text-[11.5px] text-slate-200">
                Leave stats, ratings &amp; highlights blank (never enter 0) — PitchLab skips this
                match in stat averages and still counts the result and opponent matchup.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDcStatsOverride((prev) => !prev)}
              className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/15 font-mono text-[10px] text-white hover:border-sky-400/50 shrink-0"
            >
              {showDcStatsOverride ? 'Hide Stat Fields' : 'Enter Manually'}
            </button>
          </div>
        )}

        {(!isRageQuit || showDcStatsOverride) && (
          <>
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-gutter-sm">
              {statFields.map(([label, value, setter, placeholder, step, max]) => (
                <label key={label} className="flex flex-col gap-1">
                  <span className="font-label text-[11px] text-dark-on-surface-variant">{label}</span>
                  <input
                    type="number"
                    inputMode={step === '1' ? 'numeric' : 'decimal'}
                    step={step}
                    min={0}
                    max={max}
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={placeholder}
                    className="bg-dark-surface-dim border border-dark-outline-variant rounded-lg sm:rounded px-3 sm:px-2.5 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 font-mono text-[16px] sm:text-body-sm text-dark-on-surface"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
