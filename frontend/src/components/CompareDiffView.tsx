import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchBlockComparison } from '../api/analyticsApi';
import { fetchFormationDiff } from '../api/formationsApi';
import type {
  CompareBlocksResponse,
  FormationDiffSummary,
  FormationMap,
  MatchBlockListItem,
} from '../types/formation';
import { cloneSearchParams } from '../utils/routing';
import { TacticalCharts } from './analytics/TacticalCharts';
import { ZoneAnalysisDrawer } from './analytics/ZoneAnalysisDrawer';
import type { CompareMode } from './HeaderBar';

interface CompareDiffViewProps {
  mode: CompareMode;
  blocks: MatchBlockListItem[];
  customFormations: FormationMap;
  onGoToLab: () => void;
}

function formatDelta(val: number | null, suffix = '', invertGood = false): {
  text: string;
  tone: 'good' | 'bad' | 'neutral';
} {
  if (val === null) return { text: '—', tone: 'neutral' };
  const sign = val > 0 ? '+' : '';
  const positiveGood = invertGood ? val < 0 : val > 0;
  const negativeBad = invertGood ? val > 0 : val < 0;
  return {
    text: `${sign}${val}${suffix}`,
    tone: positiveGood ? 'good' : negativeBad ? 'bad' : 'neutral',
  };
}

export function CompareDiffView({
  mode,
  blocks,
  customFormations,
  onGoToLab,
}: CompareDiffViewProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Experiment Comparison state (synced with ?a=...&b=...)
  const urlA = searchParams.get('a');
  const urlB = searchParams.get('b');
  const blockA =
    urlA && blocks.some((b) => b.id === urlA) ? urlA : blocks[1]?.id ?? blocks[0]?.id ?? '';
  const blockB =
    urlB && blocks.some((b) => b.id === urlB) ? urlB : blocks[0]?.id ?? '';

  const [comparison, setComparison] = useState<CompareBlocksResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Zone Drawer state (synced with ?drawer=zone&zone=14)
  const rawZone = Number(searchParams.get('zone'));
  const selectedZoneId =
    Number.isFinite(rawZone) && rawZone >= 1 && rawZone <= 20 ? rawZone : 14;
  const isZoneDrawerOpen = searchParams.get('drawer') === 'zone';

  // Formation Version Diff state (synced with ?from=...&to=...)
  const keys = Object.keys(customFormations);
  const urlFrom = searchParams.get('from');
  const urlTo = searchParams.get('to');
  const fromId = urlFrom && customFormations[urlFrom] ? urlFrom : keys[1] ?? keys[0] ?? '';
  const toId = urlTo && customFormations[urlTo] ? urlTo : keys[0] ?? '';

  const [diff, setDiff] = useState<FormationDiffSummary | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  const setBlockA = (id: string) => {
    setSearchParams(cloneSearchParams(searchParams, { a: id }));
  };
  const setBlockB = (id: string) => {
    setSearchParams(cloneSearchParams(searchParams, { b: id }));
  };
  const setFromId = (id: string) => {
    setSearchParams(cloneSearchParams(searchParams, { from: id }));
  };
  const setToId = (id: string) => {
    setSearchParams(cloneSearchParams(searchParams, { to: id }));
  };
  const openZoneDrawer = (zId: number) => {
    const next = cloneSearchParams(searchParams, { drawer: 'zone', zone: String(zId) });
    navigate(
      { pathname: location.pathname, search: next.toString() },
      { state: { isOverlay: 'drawer:zone' } }
    );
  };
  const closeZoneDrawer = () => {
    const usr = location.state as { isOverlay?: string } | null;
    if (usr?.isOverlay === 'drawer:zone' && location.key !== 'default') {
      navigate(-1);
      return;
    }
    setSearchParams(cloneSearchParams(searchParams, { drawer: null, zone: null }), {
      replace: true,
    });
  };

  useEffect(() => {
    if (mode !== 'experiments' || !blockA || !blockB || blockA === blockB) {
      setComparison(null);
      return;
    }
    let active = true;
    setLoadingCompare(true);
    setCompareError(null);
    fetchBlockComparison(blockA, blockB)
      .then((res) => {
        if (active) setComparison(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setComparison(null);
          setCompareError(err instanceof Error ? err.message : 'Unable to compare experiments');
        }
      })
      .finally(() => {
        if (active) setLoadingCompare(false);
      });
    return () => {
      active = false;
    };
  }, [blockA, blockB, mode]);

  useEffect(() => {
    if (mode !== 'formations' || !fromId || !toId || fromId === toId) {
      setDiff(null);
      return;
    }
    let active = true;
    setDiffError(null);
    fetchFormationDiff(fromId, toId)
      .then((res) => {
        if (active) setDiff(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setDiff(null);
          setDiffError(err instanceof Error ? err.message : 'Unable to compare formations');
        }
      });
    return () => {
      active = false;
    };
  }, [fromId, mode, toId]);

  const metaA = blocks.find((b) => b.id === blockA);
  const metaB = blocks.find((b) => b.id === blockB);

  const buildBaselineSummary = (comp: CompareBlocksResponse): string => {
    const a = comp.blockA;
    const mp = a.summary.matchesPlayed;
    if (mp === 0) {
      return `${a.name} currently has 0 matches logged. Log matches in Experiments to establish baseline telemetry.`;
    }
    const gfM = (a.summary.goalsFor / mp).toFixed(1);
    const gaM = (a.summary.goalsAgainst / mp).toFixed(1);
    const topScored = [...comp.zoneHeatmapDiff]
      .filter((z) => z.scoredA > 0)
      .sort((x, y) => y.scoredA - x.scoredA)
      .slice(0, 2)
      .map((z) => `Z${z.zoneId} (${z.scoredA})`);
    const topConceded = [...comp.zoneHeatmapDiff]
      .filter((z) => z.concededA > 0)
      .sort((x, y) => y.concededA - x.concededA)
      .slice(0, 2)
      .map((z) => `Z${z.zoneId} (${z.concededA})`);
    return `Across ${mp} match${mp === 1 ? '' : 'es'}, ${a.formationName} recorded ${a.summary.goalsFor} GF (${gfM}/match)${
      topScored.length > 0 ? ` led by ${topScored.join(' & ')}` : ''
    } and ${a.summary.goalsAgainst} GA (${gaM}/match)${
      topConceded.length > 0 ? ` centered around ${topConceded.join(' & ')}` : ''
    }.`;
  };

  const buildNextInvestigation = (comp: CompareBlocksResponse): string => {
    const b = comp.blockB;
    const diffCount = comp.formationDiff.summaryLines.length;
    if (b.summary.matchesPlayed < 3) {
      return `${b.name} currently has ${b.summary.matchesPlayed}/${b.targetMatches} matches logged. Log at least 3 matches in Experiments to unlock live Possession, Shot & 20-Zone comparison deltas${
        diffCount > 0 ? ` (${diffCount} tactical change${diffCount === 1 ? '' : 's'} detected vs Baseline A).` : '.'
      }`;
    }
    if (diffCount > 0) {
      return `${diffCount} tactical adjustment${diffCount === 1 ? '' : 's'} detected between A and B (${comp.formationDiff.summaryLines.slice(0, 2).join('; ')}). Inspect specific zones above to measure net scoring & conceded impact.`;
    }
    return `Both setups share identical player positions and team tactics across ${b.summary.matchesPlayed} compared matches. Click any zone in the 20-zone pitch map to review per-zone differences.`;
  };

  return (
    <main className="panel-fade-enter flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-5 max-w-[1600px] mx-auto">
      {/* Page Title & Action Row */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-[22px] font-bold text-white tracking-tight">
            Compare &amp; Diff
          </h2>
          <p className="font-body text-[12.5px] text-dark-on-surface-variant">
            {mode === 'experiments'
              ? 'Hover chart points for live telemetry · Click any zone for tactical breakdown'
              : 'Inspect exact positional, zone, instruction, and slider differences between saved formation versions'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'experiments' && comparison && (
            <button
              type="button"
              onClick={() => openZoneDrawer(selectedZoneId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full liquid-glass-well border border-white/10 hover:border-dark-primary/60 text-white font-label text-[12px] font-medium transition-colors"
            >
              <span
                className="material-symbols-outlined text-[15px] text-dark-primary"
                aria-hidden="true"
              >
                view_sidebar
              </span>
              <span>Zone Analysis Drawer</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToLab}
            className="px-3.5 py-2 rounded-full liquid-glass-well border border-white/10 hover:border-dark-primary/50 text-white font-label text-[12px] font-medium transition-colors"
          >
            Formation Lab
          </button>
        </div>
      </header>

      {mode === 'experiments' && (
        <>
          {blocks.length < 2 ? (
            <div className="liquid-glass rounded-lg p-10 text-center flex flex-col items-center gap-2.5">
              <span className="font-headline text-[15px] font-bold text-white">
                Create &amp; log at least 2 experiments to unlock visual graphs &amp; A/B compare
              </span>
              <span className="font-body text-[13px] text-dark-on-surface-variant">
                You currently have {blocks.length} experiment block(s). Launch a second block in
                Experiments or Formation Lab to compare performance charts.
              </span>
            </div>
          ) : (
            <>
              {/* Two Experiment Selector Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="liquid-glass rounded-lg p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-dark-on-secondary-container">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F5B041]" />
                      <span>Experiment A (Baseline)</span>
                    </span>
                    {metaA && (
                      <span className="font-mono text-[11px] text-dark-on-surface-variant">
                        {metaA.teamTactics.teamPlaystyle} · {metaA.summary.matchesPlayed}/
                        {metaA.targetMatches}
                      </span>
                    )}
                  </div>
                  <select
                    value={blockA}
                    onChange={(e) => setBlockA(e.target.value)}
                    aria-label="Experiment A Baseline"
                    className="liquid-glass-well border border-white/10 rounded-lg px-3 py-2 font-headline text-[13px] font-semibold text-white focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                  >
                    {blocks.map((b) => (
                      <option key={b.id} value={b.id} className="bg-[#0B110E] text-white">
                        {b.name} ({b.summary.matchesPlayed}/{b.targetMatches})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="liquid-glass-emerald rounded-lg p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-dark-primary">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1AE885]" />
                      <span>Experiment B (Compared)</span>
                    </span>
                    {metaB && (
                      <span className="font-mono text-[11px] text-dark-on-surface-variant">
                        {metaB.teamTactics.teamPlaystyle} · {metaB.summary.matchesPlayed}/
                        {metaB.targetMatches}
                      </span>
                    )}
                  </div>
                  <select
                    value={blockB}
                    onChange={(e) => setBlockB(e.target.value)}
                    aria-label="Experiment B Compared"
                    className="liquid-glass-well border border-white/10 rounded-lg px-3 py-2 font-headline text-[13px] font-semibold text-white focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
                  >
                    {blocks.map((b) => (
                      <option key={b.id} value={b.id} className="bg-[#0B110E] text-white">
                        {b.name} ({b.summary.matchesPlayed}/{b.targetMatches})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {blockA === blockB && (
                <p className="font-body text-body-sm text-dark-on-secondary-container">
                  Select two distinct experiments above to compute deltas and charts.
                </p>
              )}

              {compareError && (
                <p className="font-body text-body-sm text-dark-error">{compareError}</p>
              )}

              {loadingCompare && (
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Computing 20-zone heatmaps and tactical comparison...
                </p>
              )}

              {comparison && (
                <div className="flex flex-col gap-5">
                  {/* Unified 8-Column Liquid Glass Delta Strip */}
                  <div className="liquid-glass rounded-lg grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] overflow-hidden">
                    {(
                      [
                        ['Win Rate', formatDelta(comparison.deltas.winRateDelta, '%')],
                        ['Points', formatDelta(comparison.deltas.pointsDelta)],
                        ['GF / M', formatDelta(comparison.deltas.goalsForPerGameDelta)],
                        [
                          'GA / M',
                          formatDelta(comparison.deltas.goalsAgainstPerGameDelta, '', true),
                        ],
                        ['Possession', formatDelta(comparison.deltas.possessionDelta, '%')],
                        ['Shots / G', formatDelta(comparison.deltas.shotsPerGameDelta)],
                        ['Pass Acc', formatDelta(comparison.deltas.passAccuracyDelta, '%')],
                        ['Rating', formatDelta(comparison.deltas.avgRatingDelta)],
                      ] as const
                    ).map(([label, d]) => (
                      <div key={label} className="p-3.5 flex flex-col gap-1">
                        <span className="font-mono text-[10px] text-dark-on-surface-variant uppercase tracking-wider">
                          {label} Δ
                        </span>
                        <span
                          className={`font-headline text-[18px] font-bold tabular-nums leading-none ${
                            d.tone === 'good'
                              ? 'text-dark-primary'
                              : d.tone === 'bad'
                                ? 'text-[#F27988]'
                                : 'text-dark-on-surface-variant'
                          }`}
                        >
                          {d.text}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* 6-Chart Telemetry Grid */}
                  <TacticalCharts
                    data={comparison}
                    selectedZoneId={isZoneDrawerOpen ? selectedZoneId : undefined}
                    onSelectZone={openZoneDrawer}
                  />

                  {/* Bottom Two-Column Insight Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="liquid-glass rounded-lg p-4 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="material-symbols-outlined text-[16px] text-sky-400"
                          aria-hidden="true"
                        >
                          bar_chart
                        </span>
                        <h4 className="font-headline text-[13.5px] font-bold text-white">
                          Recorded Baseline Findings ({comparison.blockA.formationName})
                        </h4>
                      </div>
                      <p className="font-body text-[12.5px] text-dark-on-surface-variant leading-relaxed">
                        {buildBaselineSummary(comparison)}
                      </p>
                    </div>

                    <div className="liquid-glass rounded-lg p-4 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="material-symbols-outlined text-[16px] text-dark-primary"
                          aria-hidden="true"
                        >
                          lightbulb
                        </span>
                        <h4 className="font-headline text-[13.5px] font-bold text-white">
                          Next Investigation
                        </h4>
                      </div>
                      <p className="font-body text-[12.5px] text-dark-on-surface-variant leading-relaxed">
                        {buildNextInvestigation(comparison)}
                      </p>
                    </div>
                  </div>

                  {/* Detailed Diff Lines if any exist */}
                  {comparison.formationDiff.summaryLines.length > 0 && (
                    <div className="liquid-glass rounded-lg p-4 flex flex-col gap-2.5">
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-dark-primary">
                        Tactical Differences Applied (A → B) ({comparison.formationDiff.summaryLines.length})
                      </span>
                      <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 font-mono text-[11px] text-dark-on-surface">
                        {comparison.formationDiff.summaryLines.map((line, idx) => (
                          <li
                            key={idx}
                            className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-3 py-1.5"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <ZoneAnalysisDrawer
                    isOpen={isZoneDrawerOpen}
                    selectedZoneId={selectedZoneId}
                    labelA={comparison.blockA.name}
                    labelB={comparison.blockB.name}
                    zones={comparison.zoneHeatmapDiff}
                    onSelectZone={(zId) =>
                      setSearchParams(
                        cloneSearchParams(searchParams, { drawer: 'zone', zone: String(zId) })
                      )
                    }
                    onClose={closeZoneDrawer}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}

      {mode === 'formations' && (
        <section className="liquid-glass rounded-lg p-5 flex flex-col gap-4">
          {keys.length < 2 ? (
            <div className="liquid-glass-well border border-white/10 rounded-lg p-8 text-center flex flex-col items-center gap-2">
              <span className="font-headline text-[15px] font-bold text-white">
                Save at least two custom formations (or clone v1 → v2) to view tactical diffs
              </span>
              <span className="font-body text-[13px] text-dark-on-surface-variant">
                In Formation Lab, save a formation and click <strong>v2</strong> to create an
                iterated version.
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-dark-on-secondary-container">
                    Baseline Formation (A)
                  </span>
                  <select
                    value={fromId}
                    onChange={(e) => setFromId(e.target.value)}
                    className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-3 py-2 font-headline text-[13px] text-white"
                  >
                    {keys.map((id) => (
                      <option key={id} value={id}>
                        {customFormations[id].name} (v{customFormations[id].version ?? 1})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-dark-primary">
                    Compared Formation (B)
                  </span>
                  <select
                    value={toId}
                    onChange={(e) => setToId(e.target.value)}
                    className="bg-[#090E0C] border border-dark-outline-variant rounded-lg px-3 py-2 font-headline text-[13px] text-white"
                  >
                    {keys.map((id) => (
                      <option key={id} value={id}>
                        {customFormations[id].name} (v{customFormations[id].version ?? 1})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {fromId === toId && (
                <p className="font-body text-body-sm text-dark-on-secondary-container">
                  Select two different formation versions to inspect changes.
                </p>
              )}

              {diffError && <p className="font-body text-body-sm text-dark-error">{diffError}</p>}

              {diff && (
                <div className="bg-[#090E0C] border border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-dark-primary">
                    Tactical Changes ({diff.summaryLines.length})
                  </span>
                  {diff.summaryLines.length === 0 ? (
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      No differences detected between these two formation configurations.
                    </span>
                  ) : (
                    <ul className="flex flex-col gap-1.5 font-mono text-[12px] text-dark-on-surface">
                      {diff.summaryLines.map((line, i) => (
                        <li
                          key={i}
                          className="bg-[#0F1512] border border-dark-outline-variant rounded-lg px-3 py-2"
                        >
                          {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

export default CompareDiffView;
