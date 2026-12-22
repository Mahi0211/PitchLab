import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type { TeamTacticsConfig } from '../types/formation';

interface StartExperimentModalProps {
  isOpen: boolean;
  formationName: string;
  teamTactics: TeamTacticsConfig;
  onClose: () => void;
  onConfirmStart: (payload: { name: string; notes: string }) => void;
}

export function StartExperimentModal({
  isOpen,
  formationName,
  teamTactics,
  onClose,
  onConfirmStart,
}: StartExperimentModalProps) {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: dialogRef,
    onClose,
    autoFocusFallback: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    setName(`${formationName} — 10-Match Test`);
    setNotes('');
    const frameId = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(frameId);
  }, [formationName, isOpen]);

  if (!mounted) return null;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onConfirmStart({
      name: name.trim() || `${formationName} — 10-Match Test`,
      notes: notes.trim(),
    });
  };

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-page-margin`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-experiment-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleSubmit}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } liquid-glass border rounded-lg p-gutter-xl max-w-md w-full flex flex-col gap-gutter-md focus:outline-none`}
      >
        <header className="flex items-center justify-between">
          <h2
            id="start-experiment-title"
            className="font-headline text-headline-md text-dark-on-surface"
          >
            Start 10-Match Experiment
          </h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <p className="font-body text-body-sm text-dark-on-surface-variant">
          Lock a snapshot of your current 20-zone formation, skills, individual instructions, and
          team tactics to evaluate over 10 eFootball matches.
        </p>

        <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-gutter-md flex flex-col gap-1 text-body-sm">
          <span className="font-headline text-title-sm text-dark-on-surface">{formationName}</span>
          <span className="font-mono text-[11px] text-dark-on-primary-container">
            {teamTactics.teamPlaystyle} · {teamTactics.buildUpApproach} ·{' '}
            {teamTactics.defensiveApproach}
          </span>
          <span className="font-mono text-[11px] text-dark-secondary">
            Press {teamTactics.pressingIntensity}/10 · Line {teamTactics.defensiveLine}/10 · Width{' '}
            {teamTactics.width}/10
          </span>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-dark-on-surface-variant">
            Experiment Name
          </span>
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={64}
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-dark-on-surface-variant">
            Hypothesis / Tactical Goal (optional)
          </span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Testing inverted LB into Zone 6 to stop central counters"
            maxLength={500}
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
        </label>

        <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant font-label text-label-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold"
          >
            Lock &amp; Start (0/10)
          </button>
        </footer>
      </form>
    </div>
  );
}
