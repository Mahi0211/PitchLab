import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

interface SaveFormationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmSave: (name: string) => void;
}

export function SaveFormationModal({
  isOpen,
  onClose,
  onConfirmSave,
}: SaveFormationModalProps) {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    const frameId = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onConfirmSave(name.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-dark-surface-container-lowest/80 flex items-center justify-center p-page-margin"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-xl max-w-md w-full flex flex-col gap-gutter-md"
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
          Save your current player coordinates and assigned skills to local storage so you can load
          them anytime.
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
            placeholder="e.g. 4-1-2-3 Quick Counter"
            maxLength={32}
            className="bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
        </label>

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
