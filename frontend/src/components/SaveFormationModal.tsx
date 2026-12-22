import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { TEAM_PLAYSTYLES, applyPlaystylePreset } from '../data/tacticsCatalog';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type { TeamPlaystyle, TeamTacticsConfig } from '../types/formation';

interface SaveFormationModalProps {
  isOpen: boolean;
  currentTeamTactics: TeamTacticsConfig;
  onClose: () => void;
  onConfirmSave: (payload: { name: string; teamPlaystyle: TeamPlaystyle }) => void;
}

export function SaveFormationModal({
  isOpen,
  currentTeamTactics,
  onClose,
  onConfirmSave,
}: SaveFormationModalProps) {
  const [name, setName] = useState('');
  const [teamPlaystyle, setTeamPlaystyle] = useState<TeamPlaystyle>(
    currentTeamTactics.teamPlaystyle
  );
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
    setName('');
    setTeamPlaystyle(currentTeamTactics.teamPlaystyle);
    const frameId = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frameId);
  }, [currentTeamTactics.teamPlaystyle, isOpen]);

  if (!mounted) return null;

  const previewTactics =
    teamPlaystyle === currentTeamTactics.teamPlaystyle
      ? currentTeamTactics
      : applyPlaystylePreset(teamPlaystyle);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onConfirmSave({
      name: name.trim(),
      teamPlaystyle,
    });
  };

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-page-margin`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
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
          <h2 id="save-modal-title" className="font-headline text-headline-md text-dark-on-surface">
            Save Custom Formation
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
          Save your current formation layout, assigned skills, individual instructions, and team
          tactics to your PitchLab library.
        </p>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-dark-on-surface-variant">
            Formation Name
          </span>
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. 4-1-2-3 Attack or Balance"
            maxLength={32}
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
        </label>

        <div className="flex flex-col gap-gutter-xs">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-dark-on-surface-variant">
              Team Playstyle
            </span>
            <select
              value={teamPlaystyle}
              onChange={(e) => setTeamPlaystyle(e.target.value as TeamPlaystyle)}
              className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
            >
              {TEAM_PLAYSTYLES.map((style) => (
                <option key={style} value={style}>
                  {style}
                </option>
              ))}
            </select>
          </label>
          <span className="font-mono text-[11px] text-dark-on-surface-variant">
            {previewTactics.defensiveApproach} · Press {previewTactics.pressingIntensity} · Line{' '}
            {previewTactics.defensiveLine} · Width {previewTactics.width}
          </span>
        </div>

        <footer className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-gutter-lg py-gutter-sm rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant font-label text-label-lg"
          >
            <span>Cancel</span>
          </button>
          <button
            type="submit"
            className="px-gutter-lg py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg"
          >
            <span>Save Formation</span>
          </button>
        </footer>
      </form>
    </div>
  );
}
