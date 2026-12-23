import { useRef } from 'react';
import { PITCH_ZONES } from '../../../data/zones';
import type {
  BuildUpPattern,
  ConcedeCause,
  GoalEvent,
  MatchBlockDetail,
} from '../../../types/formation';
import { ZoneMiniPicker } from '../ZoneMiniPicker';
import {
  BUILD_UP_PATTERNS,
  CONCEDE_CAUSES,
  formatGoalMinute,
  getGoalHalfBadge,
  getGoalHalfLabel,
  parseGoalMinuteInput,
} from './postMatchHelpers';

interface GoalZonesTabProps {
  block: MatchBlockDetail;
  goalDraftKind: 'scored' | 'conceded';
  setGoalDraftKind: (k: 'scored' | 'conceded') => void;
  goalZoneId: number;
  setGoalZoneId: (id: number) => void;
  goalOriginZoneId: number;
  setGoalOriginZoneId: (id: number) => void;
  goalBuildUp: BuildUpPattern;
  setGoalBuildUp: (p: BuildUpPattern) => void;
  goalConcedeCause: ConcedeCause;
  setGoalConcedeCause: (c: ConcedeCause) => void;
  goalScorerCode: string;
  setGoalScorerCode: (code: string) => void;
  goalAssistCode: string;
  setGoalAssistCode: (code: string) => void;
  goalMinute: string;
  setGoalMinute: (m: string) => void;
  goalMethod: string;
  setGoalMethod: (m: string) => void;
  goalNotes: string;
  setGoalNotes: (n: string) => void;
  scoredGoals: GoalEvent[];
  concededGoals: GoalEvent[];
  onAddGoalEvent: () => void;
  onRemoveScored: (idx: number) => void;
  onRemoveConceded: (idx: number) => void;
}

export function GoalZonesTab({
  block,
  goalDraftKind,
  setGoalDraftKind,
  goalZoneId,
  setGoalZoneId,
  goalOriginZoneId,
  setGoalOriginZoneId,
  goalBuildUp,
  setGoalBuildUp,
  goalConcedeCause,
  setGoalConcedeCause,
  goalScorerCode,
  setGoalScorerCode,
  goalAssistCode,
  setGoalAssistCode,
  goalMinute,
  setGoalMinute,
  goalMethod,
  setGoalMethod,
  goalNotes,
  setGoalNotes,
  scoredGoals,
  concededGoals,
  onAddGoalEvent,
  onRemoveScored,
  onRemoveConceded,
}: GoalZonesTabProps) {
  const minuteInputRef = useRef<HTMLInputElement>(null);
  const parsedMinute = parseGoalMinuteInput(goalMinute);
  const minuteHasText = goalMinute.trim().length > 0;
  const minuteInvalid = minuteHasText && parsedMinute === null;
  const minuteBadge = parsedMinute
    ? getGoalHalfBadge(parsedMinute.minute, parsedMinute.stoppageMinute)
    : '';
  const minuteLabel = parsedMinute
    ? getGoalHalfLabel(parsedMinute.minute, parsedMinute.stoppageMinute)
    : '';

  const applyStoppagePrefix = (base: '45+' | '90+') => {
    const trimmed = goalMinute.trim().replace(/'/g, '');
    if (/^\d{1,2}$/.test(trimmed) && Number(trimmed) <= 20) {
      setGoalMinute(`${base}${trimmed}`);
    } else if (/^(45|90|105|120)\+(\d{0,2})$/.test(trimmed)) {
      const added = trimmed.split('+')[1] ?? '';
      setGoalMinute(`${base}${added}`);
    } else {
      setGoalMinute(base);
    }
    minuteInputRef.current?.focus();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-gutter-lg">
      <div className="flex flex-col gap-gutter-sm">
        <div className="grid grid-cols-2 gap-1 bg-dark-surface-dim p-1 rounded-full border border-dark-outline-variant">
          <button
            type="button"
            onClick={() => setGoalDraftKind('scored')}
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
            onClick={() => setGoalDraftKind('conceded')}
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

        <div className="grid grid-cols-3 gap-gutter-sm items-start">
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

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="goal-minute-input"
                className="font-label text-[11px] text-dark-on-surface-variant uppercase"
              >
                Minute
              </label>
              {minuteBadge && (
                <span
                  title={minuteLabel}
                  className={`font-mono text-[9.5px] font-semibold px-1.5 py-px rounded ${
                    minuteBadge.includes('+')
                      ? 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                      : 'bg-white/[0.06] text-dark-primary'
                  }`}
                >
                  {minuteBadge}
                </span>
              )}
            </div>
            <input
              id="goal-minute-input"
              ref={minuteInputRef}
              type="text"
              autoComplete="off"
              maxLength={7}
              value={goalMinute}
              onChange={(e) => setGoalMinute(e.target.value)}
              placeholder="64 or 45+2"
              aria-invalid={minuteInvalid}
              className={`bg-dark-surface-dim border rounded-lg sm:rounded px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-mono text-[15px] sm:text-body-sm text-dark-on-surface ${
                minuteInvalid ? 'border-amber-400/70' : 'border-dark-outline-variant'
              }`}
            />
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {(['45+', '90+'] as const).map((prefix) => (
                  <button
                    key={prefix}
                    type="button"
                    onClick={() => applyStoppagePrefix(prefix)}
                    title={`Insert ${prefix} stoppage time`}
                    className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 hover:border-dark-primary/50 hover:text-dark-primary font-mono text-[10px] text-dark-on-surface-variant transition-colors"
                  >
                    {prefix}
                  </button>
                ))}
              </div>
              {minuteInvalid && (
                <span className="font-mono text-[9.5px] text-amber-300 truncate">
                  e.g. 45+2
                </span>
              )}
            </div>
          </div>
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
          disabled={minuteInvalid}
          onClick={onAddGoalEvent}
          className="w-full sm:w-auto sm:self-start px-4 sm:px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 rounded-full sm:rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-[13px] sm:text-label-sm font-semibold hover:bg-dark-surface-bright disabled:opacity-50"
        >
          + Add {goalDraftKind === 'scored' ? 'Scored' : 'Conceded'} Event in Zone {goalZoneId}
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
                  <span
                    className="truncate"
                    title={getGoalHalfLabel(g.minute, g.stoppageMinute) || undefined}
                  >
                    {g.minute !== undefined
                      ? `${formatGoalMinute(g.minute, g.stoppageMinute)} `
                      : ''}
                    {g.stoppageMinute ? `[${getGoalHalfBadge(g.minute, g.stoppageMinute)}] ` : ''}
                    Z{g.zoneId} · {g.method}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveScored(idx)}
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
                  <span
                    className="truncate"
                    title={getGoalHalfLabel(g.minute, g.stoppageMinute) || undefined}
                  >
                    {g.minute !== undefined
                      ? `${formatGoalMinute(g.minute, g.stoppageMinute)} `
                      : ''}
                    {g.stoppageMinute ? `[${getGoalHalfBadge(g.minute, g.stoppageMinute)}] ` : ''}
                    Z{g.zoneId} · {g.method}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveConceded(idx)}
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
  );
}
