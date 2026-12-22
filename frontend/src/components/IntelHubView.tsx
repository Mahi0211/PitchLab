import { useEffect, useMemo, useState } from 'react';
import {
  fetchAllBlocksFull,
  scoutOpponentApi,
  type OpponentScoutBrief,
} from '../api/analyticsApi';
import { TEAM_PLAYSTYLES } from '../data/tacticsCatalog';
import type { MatchBlockDetail, MatchResult } from '../types/formation';
import {
  buildEvolutionTree,
  buildMatchupMatrix,
  buildSubImpactReport,
  type MatchupRow,
} from '../utils/tacticalInsights';
import { MatchupDetailModal } from './MatchupDetailModal';

type IntelTab = 'matchups' | 'subs' | 'evolution' | 'scout';

function Sparkline({ results }: { results: readonly MatchResult[] }) {
  if (results.length === 0) return null;
  const step = results.length > 1 ? 72 / (results.length - 1) : 0;
  const points = results
    .map((r, i) => {
      const x = results.length > 1 ? i * step + 4 : 40;
      const y = r === 'W' ? 4 : r === 'D' ? 12 : 20;
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <svg width="80" height="24" viewBox="0 0 80 24" className="shrink-0" aria-hidden="true">
      <line x1="2" y1="12" x2="78" y2="12" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      {results.length > 1 && (
        <polyline
          fill="none"
          stroke="rgba(26,232,133,0.65)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      )}
      {results.map((r, i) => {
        const x = results.length > 1 ? i * step + 4 : 40;
        const y = r === 'W' ? 4 : r === 'D' ? 12 : 20;
        const color = r === 'W' ? '#1AE885' : r === 'D' ? '#F5B041' : '#FB7185';
        return <circle key={i} cx={x} cy={y} r="2.2" fill={color} />;
      })}
    </svg>
  );
}

function MatchupTable({
  title,
  rows,
  onSelectRow,
}: {
  title: string;
  rows: MatchupRow[];
  onSelectRow: (row: MatchupRow) => void;
}) {
  return (
    <div className="liquid-glass rounded-lg p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-[14.5px] font-bold text-white">{title}</h3>
        {rows.length > 0 && (
          <span className="font-mono text-[10px] text-dark-on-surface-variant">
            Click any row for details
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="font-body text-[12px] text-dark-on-surface-variant">
          No logged opponent data for this category yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-white/10 font-mono text-[10px] uppercase text-dark-on-surface-variant">
                <th className="py-2 pr-3">Opponent</th>
                <th className="py-2 px-2">Record</th>
                <th className="py-2 px-2">Win %</th>
                <th className="py-2 px-2">GF/GA</th>
                <th className="py-2 px-2">Trend</th>
                <th className="py-2 pl-2 text-right">Signal</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.key}
                  onClick={() => onSelectRow(r)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectRow(r);
                    }
                  }}
                  className="group border-b border-white/[0.05] last:border-b-0 hover:bg-white/[0.045] focus:bg-white/[0.06] focus:outline-none cursor-pointer transition-colors"
                >
                  <td className="py-2.5 pr-3 font-headline font-semibold text-white group-hover:text-dark-primary whitespace-nowrap transition-colors">
                    {r.label}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11.5px] text-slate-200 tabular-nums whitespace-nowrap">
                    {r.wins}W-{r.draws}D-{r.losses}L
                  </td>
                  <td className="py-2.5 px-2 font-mono font-bold text-white tabular-nums">
                    {r.winRatePct}%
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11.5px] text-dark-on-surface-variant tabular-nums whitespace-nowrap">
                    {r.goalsFor}/{r.goalsAgainst}
                  </td>
                  <td className="py-2.5 px-2">
                    <Sparkline results={r.resultsTimeline} />
                  </td>
                  <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 justify-end">
                      {r.status === 'best' ? (
                        <span className="px-2 py-0.5 rounded-full bg-dark-primary/15 border border-dark-primary/45 font-mono text-[9.5px] font-bold text-dark-primary">
                          BEST VS
                        </span>
                      ) : r.status === 'struggle' ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/45 font-mono text-[9.5px] font-bold text-rose-300">
                          STRUGGLES
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 font-mono text-[9.5px] text-dark-on-surface-variant">
                          EVEN
                        </span>
                      )}
                      <span
                        className="material-symbols-outlined text-[15px] text-dark-on-surface-variant/50 group-hover:text-white group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      >
                        chevron_right
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function IntelHubView({
  onSelectExperiment,
}: {
  onSelectExperiment: (blockId: string) => void;
}) {
  const [tab, setTab] = useState<IntelTab>('matchups');
  const [blocks, setBlocks] = useState<MatchBlockDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMatchup, setSelectedMatchup] = useState<MatchupRow | null>(null);

  // Opponent scout state
  const [scoutForm, setScoutForm] = useState('');
  const [scoutStyle, setScoutStyle] = useState<string>('Quick Counter');
  const [scouting, setScouting] = useState(false);
  const [brief, setBrief] = useState<OpponentScoutBrief | null>(null);
  const [scoutError, setScoutError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAllBlocksFull()
      .then((list) => {
        if (active) setBlocks(list);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load Intel data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const matchup = useMemo(() => buildMatchupMatrix(blocks), [blocks]);
  const subReport = useMemo(() => buildSubImpactReport(blocks), [blocks]);
  const evolution = useMemo(() => buildEvolutionTree(blocks), [blocks]);

  const handleScout = async () => {
    if (!scoutForm.trim() && !scoutStyle.trim()) return;
    setScouting(true);
    setScoutError(null);
    try {
      const res = await scoutOpponentApi({
        opponentFormation: scoutForm.trim() || undefined,
        opponentPlaystyle: scoutStyle.trim() || undefined,
      });
      setBrief(res);
    } catch (err) {
      setScoutError(err instanceof Error ? err.message : 'Failed to generate scout brief');
    } finally {
      setScouting(false);
    }
  };

  return (
    <main className="panel-fade-enter flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-5 max-w-[1600px] mx-auto">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-headline text-[22px] font-bold text-white tracking-tight">
            Tactical Intel Hub
          </h2>
          <p className="font-body text-[12.5px] text-dark-on-surface-variant">
            Matchup counter-tactics, Super-Sub ROI, formation evolution tree, and AI pre-match scouting — computed strictly from your real experiments.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full liquid-glass-well border border-white/10 font-mono text-[11px] text-dark-primary tabular-nums">
          {blocks.length} experiment{blocks.length === 1 ? '' : 's'} analyzed
        </span>
      </header>

      <nav
        aria-label="Tactical Intel sections"
        className="flex flex-nowrap items-center gap-5 sm:gap-6 border-b border-dark-outline-variant overflow-x-auto no-scrollbar -mx-1 px-1"
      >
        {(
          [
            { id: 'matchups', label: 'Matchup Matrix' },
            { id: 'subs', label: 'Sub-Impact & Switches' },
            { id: 'evolution', label: 'Evolution Tree' },
            { id: 'scout', label: 'AI Opponent Scout' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`pb-2.5 shrink-0 whitespace-nowrap font-headline text-[13px] font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-dark-primary text-white'
                  : 'border-transparent text-dark-on-surface-variant hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {loading ? (
        <div className="liquid-glass rounded-lg p-8 font-mono text-[12px] text-dark-primary flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-dark-primary animate-pulse" aria-hidden="true" />
          <span>Aggregating historical experiments...</span>
        </div>
      ) : error ? (
        <div className="rounded-lg border border-rose-400/40 bg-rose-950/30 p-4 font-body text-[13px] text-rose-200">
          {error}
        </div>
      ) : (
        <div key={tab} className="panel-fade-enter flex flex-col gap-4">
          {tab === 'matchups' && (
            <>
              {(matchup.bestMatchup || matchup.worstMatchup) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {matchup.bestMatchup && (
                    <button
                      type="button"
                      onClick={() => setSelectedMatchup(matchup.bestMatchup)}
                      className="group liquid-glass-tint-emerald rounded-lg border p-4 flex items-center justify-between gap-3 text-left w-full hover:brightness-110 transition-all cursor-pointer"
                    >
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                          Best Matchup
                        </span>
                        <h4 className="font-headline text-[18px] font-bold text-white">
                          vs {matchup.bestMatchup.label}
                        </h4>
                        <span className="font-mono text-[11px] text-emerald-100/80">
                          {matchup.bestMatchup.wins}W-{matchup.bestMatchup.draws}D-{matchup.bestMatchup.losses}L · {matchup.bestMatchup.matches} matches · Click for details
                        </span>
                      </div>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[26px] font-bold text-emerald-200 tabular-nums">
                          {matchup.bestMatchup.winRatePct}%
                        </span>
                        <span
                          className="material-symbols-outlined text-[18px] text-emerald-200/70 group-hover:translate-x-0.5 transition-transform"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </span>
                    </button>
                  )}
                  {matchup.worstMatchup && (
                    <button
                      type="button"
                      onClick={() => setSelectedMatchup(matchup.worstMatchup)}
                      className="group liquid-glass-tint-gold rounded-lg border p-4 flex items-center justify-between gap-3 text-left w-full hover:brightness-110 transition-all cursor-pointer"
                    >
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                          Struggles Most Against
                        </span>
                        <h4 className="font-headline text-[18px] font-bold text-white">
                          vs {matchup.worstMatchup.label}
                        </h4>
                        <span className="font-mono text-[11px] text-amber-100/80">
                          {matchup.worstMatchup.wins}W-{matchup.worstMatchup.draws}D-{matchup.worstMatchup.losses}L · {matchup.worstMatchup.matches} matches · Click for details
                        </span>
                      </div>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[26px] font-bold text-amber-200 tabular-nums">
                          {matchup.worstMatchup.winRatePct}%
                        </span>
                        <span
                          className="material-symbols-outlined text-[18px] text-amber-200/70 group-hover:translate-x-0.5 transition-transform"
                          aria-hidden="true"
                        >
                          chevron_right
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <MatchupTable
                  title="By Opponent Formation"
                  rows={matchup.byFormation}
                  onSelectRow={setSelectedMatchup}
                />
                <MatchupTable
                  title="By Opponent Playstyle"
                  rows={matchup.byPlaystyle}
                  onSelectRow={setSelectedMatchup}
                />
              </div>
            </>
          )}

          {tab === 'subs' && (
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] gap-4">
              <section className="liquid-glass rounded-lg p-4 flex flex-col gap-3">
                <h3 className="font-headline text-[14.5px] font-bold text-white">
                  Super-Sub ROI (Sub vs Starter G+A per 90&apos;)
                </h3>
                {subReport.players.length === 0 ? (
                  <p className="font-body text-[12px] text-dark-on-surface-variant">
                    No bench substitute appearances logged yet. Add subs in Post-Match Player Ratings to track Super-Sub ROI.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-white/10 font-mono text-[10px] uppercase text-dark-on-surface-variant">
                          <th className="py-2 pr-3">Player</th>
                          <th className="py-2 px-2">Sub Apps</th>
                          <th className="py-2 px-2">Sub G+A/90</th>
                          <th className="py-2 px-2">Start G+A/90</th>
                          <th className="py-2 px-2">Sub Avg</th>
                          <th className="py-2 pl-2 text-right">Role Tag</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subReport.players.map((p) => (
                          <tr key={p.playerKey} className="border-b border-white/[0.05] last:border-b-0">
                            <td className="py-2.5 pr-3">
                              <span className="font-headline font-semibold text-white">{p.playerName}</span>
                              <span className="ml-1.5 font-mono text-[10px] text-dark-on-surface-variant">
                                {p.positionCode}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 font-mono tabular-nums text-slate-200">
                              {p.subApps} ({p.subMinutes}&apos;)
                            </td>
                            <td className="py-2.5 px-2 font-mono font-bold tabular-nums text-dark-primary">
                              {p.subGaPer90 !== null ? p.subGaPer90.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-2 font-mono tabular-nums text-dark-on-surface-variant">
                              {p.starterGaPer90 !== null ? p.starterGaPer90.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-2 font-mono tabular-nums text-white">
                              {p.subAvgRating !== null ? p.subAvgRating.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              {p.badge === 'super_sub' ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/45 font-mono text-[9.5px] font-bold text-amber-200">
                                  SUPER-SUB
                                </span>
                              ) : p.badge === 'starter_core' ? (
                                <span className="px-2 py-0.5 rounded-full bg-sky-400/15 border border-sky-400/45 font-mono text-[9.5px] font-bold text-sky-200">
                                  START CORE
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 font-mono text-[9.5px] text-dark-on-surface-variant">
                                  BALANCED
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="liquid-glass rounded-lg p-4 flex flex-col gap-3">
                <h3 className="font-headline text-[14.5px] font-bold text-white">
                  Mid-Match Position Switches
                </h3>
                {subReport.switches.length === 0 ? (
                  <p className="font-body text-[12px] text-dark-on-surface-variant">
                    No position switches logged yet (e.g. RB → CMF at 46&apos;). Use + Pos Switch in match player ratings.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {subReport.switches.map((sw) => (
                      <div
                        key={sw.id}
                        className="liquid-glass-well rounded-lg border border-white/10 p-2.5 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline text-[13px] font-bold text-white">
                            {sw.playerName}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-dark-primary">
                            {sw.rating.toFixed(1)} · {sw.result} {sw.scoreline}
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] text-amber-200">
                          {sw.fromPos} → {sw.toPos} at {sw.switchMinute}&apos;
                        </span>
                        <span className="font-mono text-[9.5px] text-dark-on-surface-variant">
                          {sw.blockName} · M{sw.matchNumber}
                          {sw.goals || sw.assists ? ` · ${sw.goals}G ${sw.assists}A` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'evolution' && (
            <section className="liquid-glass rounded-lg p-5 flex flex-col gap-4">
              <div>
                <h3 className="font-headline text-[15px] font-bold text-white">
                  Formation Evolution Tree
                </h3>
                <p className="font-body text-[12px] text-dark-on-surface-variant">
                  Chronological tactical lineage showing exact changes and win-rate / GF / GA deltas between consecutive experiments.
                </p>
              </div>
              {evolution.length === 0 ? (
                <p className="font-body text-[12.5px] text-dark-on-surface-variant">
                  Start an experiment in Formation Lab to begin tracking your tactical evolution tree.
                </p>
              ) : (
                <div className="relative flex flex-col gap-3 pl-7">
                  <div
                    aria-hidden="true"
                    className="absolute left-[11px] top-3 bottom-3 w-[2px] bg-gradient-to-b from-dark-primary/70 via-emerald-400/35 to-white/15"
                  />
                  {evolution.map((node, idx) => (
                    <article
                      key={node.blockId}
                      className="relative liquid-glass-well rounded-lg border border-white/10 hover:border-dark-primary/45 p-4 flex flex-col gap-2.5 transition-colors"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[22px] top-5 w-3.5 h-3.5 rounded-full border-2 ${
                          node.status === 'active'
                            ? 'bg-dark-primary border-[#06180E]'
                            : 'bg-[#0F2A1C] border-dark-primary'
                        }`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-dark-primary font-bold">
                            v{idx + 1}
                          </span>
                          <h4 className="font-headline text-[14.5px] font-bold text-white">
                            {node.name}
                          </h4>
                          <span className="font-mono text-[11px] text-dark-on-surface-variant">
                            {node.formationName} · {node.playstyle}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectExperiment(node.blockId)}
                          className="font-mono text-[10.5px] text-dark-primary hover:underline"
                        >
                          Open Experiment →
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 font-mono text-[11.5px] tabular-nums">
                        <span className="text-white font-bold">{node.record}</span>
                        <span className="text-dark-primary">
                          WR {node.winRatePct}%
                          {node.winRateDelta !== null && (
                            <span className={node.winRateDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {' '}({node.winRateDelta >= 0 ? '+' : ''}{node.winRateDelta}%)
                            </span>
                          )}
                        </span>
                        <span className="text-slate-200">
                          GF/G {node.goalsForPerGame}
                          {node.gfDelta !== null && (
                            <span className={node.gfDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {' '}({node.gfDelta >= 0 ? '+' : ''}{node.gfDelta})
                            </span>
                          )}
                        </span>
                        <span className="text-slate-200">
                          GA/G {node.goalsAgainstPerGame}
                          {node.gaDelta !== null && (
                            <span className={node.gaDelta <= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {' '}({node.gaDelta >= 0 ? '+' : ''}{node.gaDelta})
                            </span>
                          )}
                        </span>
                      </div>

                      {node.tacticalChanges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {node.tacticalChanges.map((chg) => (
                            <span
                              key={chg}
                              className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 font-mono text-[10px] text-sky-200"
                            >
                              {chg}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'scout' && (
            <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-4">
              <section className="liquid-glass rounded-lg p-4 flex flex-col gap-3 h-fit">
                <h3 className="font-headline text-[15px] font-bold text-white">
                  Pre-Match Opponent Input
                </h3>
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase text-dark-on-surface-variant">
                    Opponent Formation
                  </span>
                  <input
                    type="text"
                    value={scoutForm}
                    onChange={(e) => setScoutForm(e.target.value)}
                    placeholder="e.g. 4-2-2-2 or 4-2-1-3"
                    className="liquid-glass-well border border-white/10 rounded px-3 py-2 font-body text-[13px] text-white"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-mono text-[10px] uppercase text-dark-on-surface-variant">
                    Opponent Playstyle
                  </span>
                  <select
                    value={scoutStyle}
                    onChange={(e) => setScoutStyle(e.target.value)}
                    className="liquid-glass-well border border-white/10 rounded px-3 py-2 font-body text-[13px] text-white bg-[#0B120E]"
                  >
                    <option value="">Any playstyle</option>
                    {TEAM_PLAYSTYLES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={scouting}
                  onClick={() => void handleScout()}
                  className="w-full py-2.5 rounded-full liquid-pill-active font-label text-[12.5px] font-bold disabled:opacity-60"
                >
                  {scouting ? 'Generating Gameplan...' : 'Generate Scouting Brief'}
                </button>
                {scoutError && (
                  <p className="font-body text-[12px] text-rose-300">{scoutError}</p>
                )}
              </section>

              <section className="liquid-glass rounded-lg p-5 flex flex-col gap-4">
                {!brief ? (
                  <div className="p-6 text-center font-body text-[13px] text-dark-on-surface-variant">
                    Enter an opponent&apos;s formation and playstyle to generate a compact pre-match
                    gameplan grounded in your PitchLab experiment history.
                  </div>
                ) : (
                  <>
                    <header className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-headline text-[17px] font-bold text-white">
                            vs {brief.opponentFormation} · {brief.opponentPlaystyle}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full bg-white/10 font-mono text-[9.5px] uppercase text-dark-primary">
                            {brief.provider === 'gemini' ? `Gemini · ${brief.modelUsed}` : 'Data-Grounded'}
                          </span>
                        </div>
                        <p className="font-body text-[12.5px] text-slate-200 mt-1">
                          {brief.headline}
                        </p>
                      </div>
                      <span className="font-mono text-[12px] text-dark-primary font-bold tabular-nums">
                        {brief.record.wins}W-{brief.record.draws}D-{brief.record.losses}L ({brief.record.winRatePct}%)
                      </span>
                    </header>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="liquid-glass-well rounded-lg border border-white/10 p-3 flex flex-col gap-1.5">
                        <span className="font-mono text-[10px] uppercase text-dark-primary font-bold">
                          Recommended Instructions
                        </span>
                        <ul className="list-disc pl-4 font-body text-[12px] text-slate-200 space-y-1">
                          {brief.recommendedInstructions.map((inst) => (
                            <li key={inst}>{inst}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="liquid-glass-well rounded-lg border border-white/10 p-3 flex flex-col gap-2">
                        <div>
                          <span className="font-mono text-[10px] uppercase text-amber-300 font-bold block">
                            Press Trigger
                          </span>
                          <p className="font-body text-[12px] text-slate-200 mt-0.5">
                            {brief.pressTrigger}
                          </p>
                        </div>
                        <div>
                          <span className="font-mono text-[10px] uppercase text-sky-300 font-bold block">
                            Substitution Plan
                          </span>
                          <p className="font-body text-[12px] text-slate-200 mt-0.5">
                            {brief.subPlan}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                      {brief.zonesToAttack.length > 0 && (
                        <span className="px-2.5 py-1 rounded bg-emerald-500/15 border border-dark-primary/40 text-emerald-200">
                          Attack Zones: {brief.zonesToAttack.map((z) => `Z${z}`).join(', ')}
                        </span>
                      )}
                      {brief.zonesToProtect.length > 0 && (
                        <span className="px-2.5 py-1 rounded bg-rose-500/15 border border-rose-400/40 text-rose-200">
                          Protect Zones: {brief.zonesToProtect.map((z) => `Z${z}`).join(', ')}
                        </span>
                      )}
                      {brief.bestFormation && (
                        <span className="px-2.5 py-1 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200">
                          Best XI: {brief.bestFormation.name} ({brief.bestFormation.record})
                        </span>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      <MatchupDetailModal
        row={selectedMatchup}
        blocks={blocks}
        onClose={() => setSelectedMatchup(null)}
        onOpenExperiment={onSelectExperiment}
        onScoutOpponent={(r) => {
          const nextForm = r.kind === 'formation' ? r.label : '';
          const nextStyle = r.kind === 'playstyle' ? r.label : '';
          setScoutForm(nextForm);
          setScoutStyle(nextStyle);
          setTab('scout');
          setScouting(true);
          setScoutError(null);
          scoutOpponentApi({
            opponentFormation: nextForm || undefined,
            opponentPlaystyle: nextStyle || undefined,
          })
            .then(setBrief)
            .catch((err) =>
              setScoutError(err instanceof Error ? err.message : 'Failed to generate scout brief')
            )
            .finally(() => setScouting(false));
        }}
      />
    </main>
  );
}

export default IntelHubView;
