import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type {
  MatchBlockDetail,
  MatchEndType,
  PlayerPerformanceTag,
  PlayerRatingEntry,
} from '../../../types/formation';
import { EFOOTBALL_POSITIONS } from './postMatchHelpers';

export interface SquadPoolItem {
  key: string;
  playerId?: string;
  name: string;
  code: string;
  playstyle?: string;
  sourceLabel: string;
}

interface PlayerRatingsTabProps {
  block: MatchBlockDetail;
  includePlayerRatings: boolean;
  setIncludePlayerRatings: (next: boolean) => void;
  playerRows: PlayerRatingEntry[];
  setPlayerRows: Dispatch<SetStateAction<PlayerRatingEntry[]>>;
  squadPool: SquadPoolItem[];
  matchEndType?: MatchEndType;
  endedAtMinute?: string;
}

export function PlayerRatingsTab({
  block,
  includePlayerRatings,
  setIncludePlayerRatings,
  playerRows,
  setPlayerRows,
  squadPool,
  matchEndType = 'full_time',
  endedAtMinute = '',
}: PlayerRatingsTabProps) {
  const rowRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const pendingScrollSlotRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [recentlyAddedSlotId, setRecentlyAddedSlotId] = useState<number | null>(null);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const targetSlot = pendingScrollSlotRef.current;
    if (targetSlot === null) return;
    pendingScrollSlotRef.current = null;
    const raf = window.requestAnimationFrame(() => {
      const el = rowRefs.current.get(targetSlot);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [playerRows.length]);

  const handleAddBenchSub = () => {
    const nextSlotId = Math.min(30, Math.max(11, ...playerRows.map((r) => r.slotId)) + 1);
    const usedBenchNames = new Set(playerRows.map((r) => r.playerName).filter(Boolean));
    const unusedBench = (block.bench ?? []).find(
      (b) => b.assignedPlayer && !usedBenchNames.has(b.assignedPlayer.name)
    );
    const addedName = unusedBench?.assignedPlayer?.name?.trim() || '';

    pendingScrollSlotRef.current = nextSlotId;
    setRecentlyAddedSlotId(nextSlotId);
    setAddedBanner(
      addedName
        ? `Added ${addedName} (SUB #${nextSlotId}) below`
        : `Added SUB #${nextSlotId} below`
    );

    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setRecentlyAddedSlotId(null);
      setAddedBanner(null);
      highlightTimerRef.current = null;
    }, 2600);

    setPlayerRows((prev) => [
      ...prev,
      {
        slotId: nextSlotId,
        playerId: unusedBench?.assignedPlayer?.playerId,
        playerName: addedName,
        playerPlaystyle:
          unusedBench?.assignedPlayer?.attackingPlaystyle ??
          unusedBench?.assignedPlayer?.playerPlaystyle,
        code: unusedBench?.assignedPlayer?.naturalPosition ?? unusedBench?.code ?? 'CF',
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
  };

  const parsedQuitMinute = Number(endedAtMinute);
  const hasQuitMinute =
    matchEndType === 'in_game_forfeit' &&
    Number.isFinite(parsedQuitMinute) &&
    parsedQuitMinute >= 1 &&
    parsedQuitMinute <= 120;

  return (
    <div className="flex flex-col gap-gutter-md">
      {matchEndType === 'rage_quit_disconnect' && (
        <div className="rounded-lg border border-sky-400/35 bg-sky-500/[0.08] px-3.5 py-2.5 font-body text-[11.5px] text-slate-200">
          <strong className="font-mono text-[10px] uppercase tracking-wider text-sky-300 mr-1.5">
            Rage Quit / DC:
          </strong>
          Leave player ratings unchecked since eFootball didn&apos;t show post-match ratings — this
          keeps player rating averages and the 5M/320&apos; leaderboards clean.
        </div>
      )}

      <div className="flex flex-col gap-2 bg-dark-surface-dim border border-dark-outline-variant rounded-lg p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
              {hasQuitMinute && (
                <button
                  type="button"
                  onClick={() =>
                    setPlayerRows((prev) =>
                      prev.map((r) => ({
                        ...r,
                        minuteOff: Math.min(r.minuteOff ?? 90, Math.round(parsedQuitMinute)),
                      }))
                    )
                  }
                  className="px-2.5 py-1.5 sm:py-1 min-h-[38px] sm:min-h-0 rounded-lg sm:rounded bg-amber-400/15 border border-amber-400/45 font-label text-label-sm text-amber-200"
                >
                  Cap Minutes at {Math.round(parsedQuitMinute)}&apos;
                </button>
              )}
              <button
                type="button"
                onClick={() => setPlayerRows((prev) => prev.map((r) => ({ ...r, rating: 7.0 })))}
                className="px-2.5 py-1.5 sm:py-1 min-h-[38px] sm:min-h-0 rounded-lg sm:rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
              >
                Preset All 7.0
              </button>
              {playerRows.length < 23 && (
                <button
                  type="button"
                  onClick={handleAddBenchSub}
                  className="inline-flex items-center gap-1 px-3 py-1.5 sm:py-1 min-h-[38px] sm:min-h-0 rounded-lg sm:rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold active:scale-[0.98] transition-transform"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    person_add
                  </span>
                  <span>Add Bench Sub ({playerRows.length}/23)</span>
                </button>
              )}
            </div>
          )}
        </div>

        {addedBanner && (
          <div
            role="status"
            aria-live="polite"
            className="panel-fade-enter inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-full bg-dark-primary/15 border border-dark-primary/45 font-mono text-[11px] font-semibold text-dark-primary"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              check_circle
            </span>
            <span>{addedBanner}</span>
          </div>
        )}
      </div>

      {includePlayerRatings ? (
        <div className="flex flex-col gap-2">
          {playerRows.map((row, idx) => {
            const isSub = row.appearanceRole === 'sub_on';
            const isNewlyAdded = recentlyAddedSlotId === row.slotId;
            const hasSwitch = Boolean(row.switchedPositions && row.switchedPositions.length > 1);
            const secondPos = hasSwitch ? row.switchedPositions![1].position : '';
            const switchMin = hasSwitch ? row.switchedPositions![1].fromMinute ?? 46 : 46;

            return (
              <div
                key={row.slotId}
                ref={(el) => {
                  if (el) rowRefs.current.set(row.slotId, el);
                  else rowRefs.current.delete(row.slotId);
                }}
                className={`border rounded-lg p-2.5 flex flex-col gap-2 transition-all duration-300 ${
                  isNewlyAdded
                    ? 'panel-fade-enter bg-[#112A1E] border-dark-primary ring-2 ring-dark-primary/70'
                    : isSub
                      ? 'bg-[#0F1E17] border-dark-primary/40'
                      : 'bg-dark-surface-dim border-dark-outline-variant'
                }`}
              >
                {/* Row 1: Slot + Player From 23 + Position Played + Sub/Minutes + Rating */}
                <div className="grid grid-cols-1 md:grid-cols-[88px_minmax(150px,1.2fr)_88px_150px_70px_auto] gap-2 items-center">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                        isSub
                          ? 'bg-dark-primary text-dark-on-primary'
                          : 'bg-dark-surface-container-high text-dark-primary'
                      }`}
                    >
                      {isSub ? `SUB #${row.slotId}` : `XI #${row.slotId}`}
                    </span>
                    {isNewlyAdded && (
                      <span className="px-1.5 py-0.5 rounded-full bg-dark-primary/20 border border-dark-primary/50 font-mono text-[9.5px] font-bold text-dark-primary">
                        Added
                      </span>
                    )}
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
                                  ? {
                                      ...item,
                                      playerName: '',
                                      playerId: undefined,
                                      playerPlaystyle: undefined,
                                    }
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
                            prev.map((item, i) => (i === idx ? { ...item, playerName } : item))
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
                    {!EFOOTBALL_POSITIONS.includes(
                      row.code as (typeof EFOOTBALL_POSITIONS)[number]
                    ) && <option value={row.code}>{row.code}</option>}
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
                        const minVal = Math.max(
                          0,
                          Math.min(130, Math.round(Number(e.target.value) || 0))
                        );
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
                      title={
                        isSub ? 'Minute subbed on' : 'Minute subbed off (90 = full match)'
                      }
                      className="w-12 bg-dark-surface-container border border-dark-outline-variant rounded px-1 py-1 text-center text-dark-on-surface"
                    />
                    <span className="text-[10px] text-dark-on-surface-variant">
                      {isSub ? "on'" : "off'"}
                    </span>
                  </div>

                  {/* Rating */}
                          <input
                            type="number"
                            inputMode="decimal"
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
                            className="bg-dark-surface-container border border-dark-outline-variant rounded-lg sm:rounded px-2.5 sm:px-2 py-2 sm:py-1 min-h-[40px] sm:min-h-0 font-mono text-[16px] sm:text-body-sm text-dark-primary font-bold"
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
                                {
                                  position: item.code,
                                  fromMinute: item.minuteOn ?? 1,
                                  toMinute: 45,
                                },
                                {
                                  position: fallbackNext,
                                  fromMinute: 46,
                                  toMinute: item.minuteOff ?? 90,
                                },
                              ],
                            };
                          })
                        );
                      }}
                      title="Log an in-game / 2nd half position switch (e.g. RB -> CMF)"
                      className={`px-2 py-1 rounded border font-mono text-[10px] whitespace-nowrap ${
                        hasSwitch
                          ? 'bg-dark-secondary-container border-[#6E4B14] text-dark-on-secondary-container font-semibold'
                          : 'bg-dark-surface-container border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                      }`}
                    >
                      {hasSwitch ? '× Pos Switch' : '+ Pos Switch'}
                    </button>
                    {isSub && idx >= block.players.length && (
                      <button
                        type="button"
                        onClick={() => setPlayerRows((prev) => prev.filter((_, i) => i !== idx))}
                        title="Remove bench sub appearance"
                        className="px-1.5 py-1 rounded text-dark-on-surface-variant hover:text-dark-error font-mono text-[12px]"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional 2nd Half Position Switch Row */}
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
                        const m = Math.max(
                          2,
                          Math.min(125, Math.round(Number(e.target.value) || 46))
                        );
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
                          inputMode="numeric"
                          min={0}
                          max={50}
                          value={row[field] ?? 0}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            setPlayerRows((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
                            );
                          }}
                          className="w-12 sm:w-11 bg-dark-surface-container border border-dark-outline-variant rounded-lg sm:rounded px-1.5 sm:px-1 py-1.5 sm:py-0.5 min-h-[38px] sm:min-h-0 font-mono text-[15px] sm:text-[11px] text-dark-on-surface text-center"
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
                          ? 'bg-violet-400/20 border-violet-400 text-violet-300'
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
                    className="bg-dark-surface-container border border-dark-outline-variant rounded-lg sm:rounded px-2.5 py-2 sm:py-1 min-h-[40px] sm:min-h-0 font-body text-[15px] sm:text-body-sm text-dark-on-surface"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="font-body text-body-sm text-dark-on-surface-variant">
          Individual player ratings are optional. Enable the checkbox above to log starters, bench
          substitutes (16+ up to 23), and half-time position switches.
        </p>
      )}
    </div>
  );
}
