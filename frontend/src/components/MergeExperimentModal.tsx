import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { fetchBlockDetail } from '../api/blocksApi';
import { getZoneAtCoords } from '../data/zones';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type {
  MatchBlockDetail,
  MatchBlockListItem,
  PlayerSlot,
  TeamTacticsConfig,
} from '../types/formation';

interface MergeExperimentModalProps {
  isOpen: boolean;
  formationName: string;
  currentFormationKey: string;
  isCustomSelected: boolean;
  isDirty: boolean;
  players: PlayerSlot[];
  teamTactics: TeamTacticsConfig;
  blocks: MatchBlockListItem[];
  merging: boolean;
  onClose: () => void;
  onConfirmMerge: (payload: { blockId: string; alsoSaveFormation: boolean }) => void;
}

function summarizeChanges(
  fromPlayers: readonly PlayerSlot[],
  fromTactics: TeamTacticsConfig,
  toPlayers: readonly PlayerSlot[],
  toTactics: TeamTacticsConfig
): string[] {
  const lines: string[] = [];
  const fromById = new Map(fromPlayers.map((p) => [p.id, p]));

  for (const nextP of toPlayers) {
    const prevP = fromById.get(nextP.id);
    if (!prevP) continue;
    const prevZone = getZoneAtCoords(prevP.x, prevP.y).id;
    const nextZone = getZoneAtCoords(nextP.x, nextP.y).id;
    const dist = Math.hypot(nextP.x - prevP.x, nextP.y - prevP.y);
    const diffs: string[] = [];

    if (prevP.code !== nextP.code || prevZone !== nextZone) {
      diffs.push(`Z${prevZone} ${prevP.code} → Z${nextZone} ${nextP.code}`);
    } else if (dist >= 2) {
      diffs.push(`repositioned inside Z${nextZone}`);
    }
    if ((prevP.instructions ?? []).join(',') !== (nextP.instructions ?? []).join(',')) {
      diffs.push(
        `instructions: ${(nextP.instructions ?? []).length > 0 ? (nextP.instructions ?? []).join(', ') : 'none'}`
      );
    }
    if (prevP.skills.join(',') !== nextP.skills.join(',')) {
      diffs.push(`skills updated`);
    }

    if (diffs.length > 0) {
      lines.push(`Slot #${nextP.id}: ${diffs.join(' · ')}`);
    }
  }

  if (fromTactics.teamPlaystyle !== toTactics.teamPlaystyle) {
    lines.push(`Playstyle: ${fromTactics.teamPlaystyle} → ${toTactics.teamPlaystyle}`);
  }
  if (
    fromTactics.pressingIntensity !== toTactics.pressingIntensity ||
    fromTactics.defensiveLine !== toTactics.defensiveLine ||
    fromTactics.width !== toTactics.width
  ) {
    lines.push(
      `Sliders: P${fromTactics.pressingIntensity}/L${fromTactics.defensiveLine}/W${fromTactics.width} → P${toTactics.pressingIntensity}/L${toTactics.defensiveLine}/W${toTactics.width}`
    );
  }

  return lines;
}

export function MergeExperimentModal({
  isOpen,
  formationName,
  currentFormationKey,
  isCustomSelected,
  isDirty,
  players,
  teamTactics,
  blocks,
  merging,
  onClose,
  onConfirmMerge,
}: MergeExperimentModalProps) {
  const [selectedBlockId, setSelectedBlockId] = useState('');
  const [targetDetail, setTargetDetail] = useState<MatchBlockDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [alsoSaveFormation, setAlsoSaveFormation] = useState(true);
  const dialogRef = useRef<HTMLFormElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: dialogRef,
    onClose,
    disabled: merging,
  });

  useEffect(() => {
    if (!isOpen) return;
    const preferred =
      blocks.find(
        (b) =>
          b.status === 'active' &&
          ((isCustomSelected && b.formationId === currentFormationKey) ||
            b.formationName === formationName)
      ) ??
      blocks.find((b) => b.status === 'active') ??
      blocks[0];
    setSelectedBlockId(preferred?.id ?? '');
    setAlsoSaveFormation(isCustomSelected && isDirty);
  }, [blocks, currentFormationKey, formationName, isCustomSelected, isDirty, isOpen]);

  useEffect(() => {
    if (!isOpen || !selectedBlockId) {
      setTargetDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    fetchBlockDetail(selectedBlockId)
      .then((res) => {
        if (active) setTargetDetail(res);
      })
      .catch(() => {
        if (active) setTargetDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, selectedBlockId]);

  const selectedListBlock = blocks.find((b) => b.id === selectedBlockId) ?? null;

  const detectedDiffs = useMemo(() => {
    if (!targetDetail) return [];
    return summarizeChanges(targetDetail.players, targetDetail.teamTactics, players, teamTactics);
  }, [players, targetDetail, teamTactics]);

  if (!mounted) return null;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedBlockId) return;
    onConfirmMerge({
      blockId: selectedBlockId,
      alsoSaveFormation: isCustomSelected && isDirty && alsoSaveFormation,
    });
  };

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-page-margin`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="merge-experiment-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !merging) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleSubmit}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } liquid-glass border rounded-lg p-gutter-xl max-w-lg w-full flex flex-col gap-gutter-md focus:outline-none`}
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-8 h-8 rounded bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container flex items-center justify-center"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-title-sm">merge</span>
            </span>
            <h2
              id="merge-experiment-title"
              className="font-headline text-headline-md text-dark-on-surface"
            >
              Merge Changes to Experiment
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            disabled={merging}
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Impact Warning / Guarantee Notice */}
        <div className="bg-dark-secondary-container/30 border border-[#6E4B14] rounded p-3 flex flex-col gap-1.5 text-body-sm">
          <p className="text-dark-on-surface font-medium">
            This change will affect the selected experiment&apos;s tactical formation for future matches
            {selectedListBlock
              ? ` (Match #${Math.min(
                  selectedListBlock.summary.matchesPlayed + 1,
                  selectedListBlock.targetMatches
                )} onward)`
              : ''}.
          </p>
          <p className="text-dark-primary text-[12px]">
            <strong>Saved match results are protected:</strong> Previously logged match scorelines,
            stats, player ratings, and screenshots will remain unchanged.
          </p>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
            Target Experiment
          </span>
          <select
            value={selectedBlockId}
            onChange={(e) => setSelectedBlockId(e.target.value)}
            className="bg-dark-surface-dim border border-dark-outline-variant rounded px-3 py-2 font-body text-body-sm text-dark-on-surface"
          >
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.summary.matchesPlayed}/{b.targetMatches} matches ·{' '}
                {b.status === 'active' ? 'In Progress' : 'Completed'})
              </option>
            ))}
          </select>
        </label>

        {/* Detected Tactical Changes Preview */}
        <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-3 flex flex-col gap-1.5">
          <span className="font-label text-[10px] text-dark-on-primary-container uppercase tracking-wider">
            Formation Changes to Apply
          </span>
          {loadingDetail ? (
            <span className="font-mono text-[11px] text-dark-on-surface-variant">
              Comparing against experiment snapshot...
            </span>
          ) : detectedDiffs.length === 0 ? (
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              Experiment snapshot already matches this pitch layout and team tactics.
            </span>
          ) : (
            <div className="flex flex-col gap-1 max-h-36 overflow-y-auto skills-scrollbar">
              {detectedDiffs.map((line, i) => (
                <span key={i} className="font-mono text-[11px] text-dark-on-surface">
                  • {line}
                </span>
              ))}
            </div>
          )}
        </div>

        {isCustomSelected && isDirty && (
          <label className="inline-flex items-center gap-2 cursor-pointer text-body-sm text-dark-on-surface">
            <input
              type="checkbox"
              checked={alsoSaveFormation}
              onChange={(e) => setAlsoSaveFormation(e.target.checked)}
              className="accent-[#1AE885]"
            />
            <span>Also save unsaved changes to &ldquo;{formationName}&rdquo;</span>
          </label>
        )}

        <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            disabled={merging}
            onClick={onClose}
            className="px-gutter-lg py-gutter-xs rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={merging || !selectedBlockId}
            className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-xs rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              merge
            </span>
            <span>{merging ? 'Merging...' : 'Merge Into Experiment'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
