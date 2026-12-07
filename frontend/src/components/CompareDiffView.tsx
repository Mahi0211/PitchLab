import { useEffect, useState } from 'react';
import { fetchFormationDiff } from '../api/formationsApi';
import type { FormationDiffSummary, FormationMap } from '../types/formation';

interface CompareDiffViewProps {
  customFormations: FormationMap;
  onGoToLab: () => void;
}

export function CompareDiffView({ customFormations, onGoToLab }: CompareDiffViewProps) {
  const keys = Object.keys(customFormations);
  const [fromId, setFromId] = useState<string>(keys[1] ?? keys[0] ?? '');
  const [toId, setToId] = useState<string>(keys[0] ?? '');
  const [diff, setDiff] = useState<FormationDiffSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (keys.length < 2) return;
    if (!fromId || !customFormations[fromId]) setFromId(keys[1]);
    if (!toId || !customFormations[toId]) setToId(keys[0]);
  }, [customFormations, fromId, keys, toId]);

  useEffect(() => {
    if (!fromId || !toId || fromId === toId) {
      setDiff(null);
      return;
    }
    let active = true;
    setError(null);
    fetchFormationDiff(fromId, toId)
      .then((res) => {
        if (active) setDiff(res);
      })
      .catch((err: unknown) => {
        if (active) {
          setDiff(null);
          setError(err instanceof Error ? err.message : 'Unable to compare formations');
        }
      });
    return () => {
      active = false;
    };
  }, [fromId, toId]);

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-gutter-md max-w-6xl mx-auto">
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Formation Version &amp; Tactical Diff
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Compare any two saved formation versions to track moved 20-zone positions, roles,
              skills, individual instructions, and team tactics.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToLab}
            className="px-gutter-md py-gutter-xs rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg"
          >
            Back to Formation Lab
          </button>
        </header>

        {keys.length < 2 ? (
          <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
            <span className="font-headline text-title-sm text-dark-on-surface">
              Save at least two custom formations (or clone v1 → v2) to view tactical diffs
            </span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              In Formation Lab, save a formation and click the <strong>v2</strong> clone button to
              create an iterated version.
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

            {error && <p className="font-body text-body-sm text-dark-error">{error}</p>}

            {diff && (
              <div className="flex flex-col gap-gutter-md">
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
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
