import { useEffect, useState } from 'react';
import { fetchBlockComparison } from '../api/analyticsApi';
import { fetchFormationDiff } from '../api/formationsApi';
import type {
  CompareBlocksResponse,
  FormationDiffSummary,
  FormationMap,
  MatchBlockListItem,
} from '../types/formation';
import { TacticalCharts } from './analytics/TacticalCharts';

interface CompareDiffViewProps {
  blocks: MatchBlockListItem[];
  customFormations: FormationMap;
  onGoToLab: () => void;
}

type CompareMode = 'experiments' | 'formations';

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
  blocks,
  customFormations,
  onGoToLab,
}: CompareDiffViewProps) {
  const [mode, setMode] = useState<CompareMode>(blocks.length >= 2 ? 'experiments' : 'formations');

  // Experiment Comparison state
  const [blockA, setBlockA] = useState<string>(blocks[1]?.id ?? blocks[0]?.id ?? '');
  const [blockB, setBlockB] = useState<string>(blocks[0]?.id ?? '');
  const [comparison, setComparison] = useState<CompareBlocksResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Formation Version Diff state
  const keys = Object.keys(customFormations);
  const [fromId, setFromId] = useState<string>(keys[1] ?? keys[0] ?? '');
  const [toId, setToId] = useState<string>(keys[0] ?? '');
  const [diff, setDiff] = useState<FormationDiffSummary | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);

  useEffect(() => {
    if (blocks.length < 2) return;
    if (!blockA || !blocks.some((b) => b.id === blockA)) setBlockA(blocks[1].id);
    if (!blockB || !blocks.some((b) => b.id === blockB)) setBlockB(blocks[0].id);
  }, [blockA, blockB, blocks]);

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
    if (keys.length < 2) return;
    if (!fromId || !customFormations[fromId]) setFromId(keys[1]);
    if (!toId || !customFormations[toId]) setToId(keys[0]);
  }, [customFormations, fromId, keys, toId]);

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

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-gutter-md max-w-7xl mx-auto">
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Analytics, Graphs &amp; Tactical Compare
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Compare any two 10-match experiments across results, 20-zone heatmaps, tactical radar,
              and exact formation/instruction diffs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded-full p-1 flex gap-1">
              <button
                type="button"
                onClick={() => setMode('experiments')}
                className={`px-3 py-1 rounded-full font-label text-label-sm ${
                  mode === 'experiments'
                    ? 'bg-dark-primary text-dark-on-primary font-semibold'
                    : 'text-dark-on-surface-variant'
                }`}
              >
                Compare Any 2 Experiments
              </button>
              <button
                type="button"
                onClick={() => setMode('formations')}
                className={`px-3 py-1 rounded-full font-label text-label-sm ${
                  mode === 'formations'
                    ? 'bg-dark-primary text-dark-on-primary font-semibold'
                    : 'text-dark-on-surface-variant'
                }`}
              >
                Formation Version Diff
              </button>
            </div>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-gutter-md py-gutter-xs rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm"
            >
              Formation Lab
            </button>
          </div>
        </header>

        {mode === 'experiments' && (
          <>
            {blocks.length < 2 ? (
              <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-lg text-center flex flex-col items-center gap-2">
                <span className="font-headline text-title-sm text-dark-on-surface">
                  Create &amp; log at least 2 experiments to unlock visual graphs &amp; A/B compare
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  You currently have {blocks.length} experiment block(s). Launch a second block in
                  Experiments or Formation Lab to compare performance charts.
                </span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-secondary uppercase">
                      Experiment A (Baseline)
                    </span>
                    <select
                      value={blockA}
                      onChange={(e) => setBlockA(e.target.value)}
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
                    >
                      {blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} — {b.formationName} ({b.summary.matchesPlayed}/{b.targetMatches})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-primary uppercase">
                      Experiment B (Compared)
                    </span>
                    <select
                      value={blockB}
                      onChange={(e) => setBlockB(e.target.value)}
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
                    >
                      {blocks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} — {b.formationName} ({b.summary.matchesPlayed}/{b.targetMatches})
                        </option>
                      ))}
                    </select>
                  </label>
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
                  <div className="flex flex-col gap-gutter-md">
                    {/* Delta Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                      {(
                        [
                          ['Win Rate', formatDelta(comparison.deltas.winRateDelta, '%')],
                          ['Points', formatDelta(comparison.deltas.pointsDelta)],
                          ['GF / Match', formatDelta(comparison.deltas.goalsForPerGameDelta)],
                          [
                            'GA / Match',
                            formatDelta(comparison.deltas.goalsAgainstPerGameDelta, '', true),
                          ],
                          ['Possession', formatDelta(comparison.deltas.possessionDelta, '%')],
                          ['Shots / G', formatDelta(comparison.deltas.shotsPerGameDelta)],
                          ['Pass Acc', formatDelta(comparison.deltas.passAccuracyDelta, '%')],
                          ['Avg Rating', formatDelta(comparison.deltas.avgRatingDelta)],
                        ] as const
                      ).map(([label, d]) => (
                        <div
                          key={label}
                          className="bg-dark-surface-container border border-dark-outline-variant rounded p-2.5 flex flex-col gap-0.5"
                        >
                          <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
                            {label} Δ
                          </span>
                          <span
                            className={`font-mono text-title-sm font-semibold tabular-nums ${
                              d.tone === 'good'
                                ? 'text-dark-primary'
                                : d.tone === 'bad'
                                  ? 'text-dark-tertiary'
                                  : 'text-dark-on-surface-variant'
                            }`}
                          >
                            {d.text}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Charts Grid */}
                    <TacticalCharts data={comparison} />

                    {/* Automatic Tactical Diff between Locked Snapshots */}
                    <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-2">
                      <span className="font-label text-label-sm text-dark-on-primary-container uppercase">
                        Tactical Differences Applied (A → B) (
                        {comparison.formationDiff.summaryLines.length})
                      </span>
                      {comparison.formationDiff.summaryLines.length === 0 ? (
                        <span className="font-body text-body-sm text-dark-on-surface-variant">
                          Identical player positions, instructions, and team tactics between both
                          experiments.
                        </span>
                      ) : (
                        <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 font-mono text-[11px] text-dark-on-surface">
                          {comparison.formationDiff.summaryLines.map((line, idx) => (
                            <li
                              key={idx}
                              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5"
                            >
                              {line}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {mode === 'formations' && (
          <>
            {keys.length < 2 ? (
              <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                <span className="font-headline text-title-sm text-dark-on-surface">
                  Save at least two custom formations (or clone v1 → v2) to view tactical diffs
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  In Formation Lab, save a formation and click the <strong>v2</strong> clone button
                  to create an iterated version.
                </span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Baseline Formation (A)
                    </span>
                    <select
                      value={fromId}
                      onChange={(e) => setFromId(e.target.value)}
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
                    >
                      {keys.map((id) => (
                        <option key={id} value={id}>
                          {customFormations[id].name} (v{customFormations[id].version ?? 1})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Compared Formation (B)
                    </span>
                    <select
                      value={toId}
                      onChange={(e) => setToId(e.target.value)}
                      className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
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
                  <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
                    <span className="font-label text-label-sm text-dark-on-primary-container uppercase">
                      Tactical Changes ({diff.summaryLines.length})
                    </span>
                    {diff.summaryLines.length === 0 ? (
                      <span className="font-body text-body-sm text-dark-on-surface-variant">
                        No differences detected between these two formation configurations.
                      </span>
                    ) : (
                      <ul className="flex flex-col gap-1.5 font-mono text-mono-sm text-dark-on-surface">
                        {diff.summaryLines.map((line, i) => (
                          <li
                            key={i}
                            className="bg-dark-surface-dim border border-dark-outline-variant rounded px-3 py-1.5"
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
          </>
        )}
      </section>
    </main>
  );
}
