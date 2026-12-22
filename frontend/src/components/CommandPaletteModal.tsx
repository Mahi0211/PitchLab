import { useEffect, useMemo, useRef, useState } from 'react';
import { usePlayerCatalog } from '../context/PlayerCatalogContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import type {
  FormationMap,
  MatchBlockListItem,
  WorkspaceTab,
} from '../types/formation';

interface CommandPaletteModalProps {
  isOpen: boolean;
  standardFormations: FormationMap;
  customFormations: FormationMap;
  blocks: MatchBlockListItem[];
  onClose: () => void;
  onSelectTab: (tab: WorkspaceTab) => void;
  onSelectFormation: (key: string) => void;
  onSelectExperiment: (blockId: string) => void;
}

export function CommandPaletteModal({
  isOpen,
  standardFormations,
  customFormations,
  blocks,
  onClose,
  onSelectTab,
  onSelectFormation,
  onSelectExperiment,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const { players: catalogPlayers, refreshCatalog } = usePlayerCatalog();
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { mounted, closing } = usePresence(isOpen, 160);

  useDialogA11y({
    isOpen,
    containerRef: dialogRef,
    onClose,
    autoFocusFallback: false,
  });

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    const timer = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    void refreshCatalog(false);
    return () => window.clearTimeout(timer);
  }, [isOpen, refreshCatalog]);

  const q = query.trim().toLowerCase();

  const matchingTabs = useMemo(() => {
    const tabs: Array<{ id: WorkspaceTab; label: string; desc: string; icon: string }> = [
      { id: 'lab', label: 'Formation Lab', desc: 'Interactive 20-zone pitch & 23-man squad builder', icon: 'tune' },
      { id: 'experiments', label: 'Experiments', desc: '10-match test blocks, screenshots & AI report', icon: 'science' },
      { id: 'analytics', label: 'Compare & Diff', desc: 'Cross-block telemetry charts, radar & 20-zone diff', icon: 'compare_arrows' },
      { id: 'intel', label: 'Intel Hub', desc: 'Matchup matrix, Super-Sub ROI, evolution tree & AI scout', icon: 'radar' },
      { id: 'memory', label: 'Tactical Memory', desc: 'Query stored experiments with AI evidence', icon: 'psychology' },
    ];
    if (!q) return tabs;
    return tabs.filter(
      (t) => t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q)
    );
  }, [q]);

  const matchingFormations = useMemo(() => {
    const customEntries = Object.entries(customFormations).map(([key, f]) => ({
      key,
      label: f.version && f.version > 1 ? `${f.name} (v${f.version})` : f.name,
      sub: `Custom · ${f.teamTactics?.teamPlaystyle ?? 'Possession Game'}`,
      isCustom: true,
    }));
    const standardEntries = Object.entries(standardFormations).map(([key, f]) => ({
      key,
      label: f.name,
      sub: `Preset · ${f.teamTactics?.teamPlaystyle ?? 'Balanced'}`,
      isCustom: false,
    }));
    const all = [...customEntries, ...standardEntries];
    if (!q) return all.slice(0, 6);
    return all.filter(
      (f) => f.label.toLowerCase().includes(q) || f.sub.toLowerCase().includes(q)
    );
  }, [customFormations, q, standardFormations]);

  const matchingBlocks = useMemo(() => {
    if (!q) return blocks.slice(0, 4);
    return blocks.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.formationName.toLowerCase().includes(q) ||
        b.teamTactics.teamPlaystyle.toLowerCase().includes(q)
    );
  }, [blocks, q]);

  const matchingPlayers = useMemo(() => {
    if (!q) return [];
    return catalogPlayers
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.naturalPosition.toLowerCase().includes(q) ||
          (p.attackingPlaystyle ?? '').toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [catalogPlayers, q]);

  if (!mounted) return null;

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global Tactical Search"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`${
          closing ? 'palette-exit' : 'palette-enter'
        } w-full max-w-xl liquid-glass border rounded-lg overflow-hidden flex flex-col focus:outline-none`}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-dark-outline-variant">
          <span className="material-symbols-outlined text-[18px] text-dark-primary" aria-hidden="true">
            search
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search formations, experiments, workspace views, or saved players..."
            className="flex-1 bg-transparent border-0 p-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:ring-0 focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-dark-surface-container-high border border-dark-outline-variant font-mono text-[10px] text-dark-on-surface-variant">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto skills-scrollbar p-2 flex flex-col gap-3">
          {matchingTabs.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="px-2.5 font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Workspaces
              </span>
              {matchingTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-dark-surface-container-high flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[17px] text-dark-primary" aria-hidden="true">
                      {tab.icon}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-label-lg text-dark-on-surface">
                        {tab.label}
                      </span>
                      <span className="font-body text-[11px] text-dark-on-surface-variant truncate">
                        {tab.desc}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-dark-on-surface-variant shrink-0">
                    Jump
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchingBlocks.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="px-2.5 font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Experiments
              </span>
              {matchingBlocks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelectExperiment(b.id);
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-dark-surface-container-high flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[17px] text-dark-secondary" aria-hidden="true">
                      science
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-label-lg text-dark-on-surface truncate">
                        {b.name}
                      </span>
                      <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                        {b.formationName} · {b.teamTactics.teamPlaystyle} · {b.summary.wins}W-{b.summary.draws}D-{b.summary.losses}L
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-dark-primary-container font-mono text-[10px] text-dark-primary shrink-0">
                    {b.summary.matchesPlayed}/{b.targetMatches}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchingFormations.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="px-2.5 font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                Formations
              </span>
              {matchingFormations.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    onSelectFormation(f.key);
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-dark-surface-container-high flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-outlined text-[17px] text-dark-on-surface-variant" aria-hidden="true">
                      schema
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-label-lg text-dark-on-surface truncate">
                        {f.label}
                      </span>
                      <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                        {f.sub}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-dark-primary shrink-0">
                    {f.isCustom ? 'Custom' : 'Preset'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {matchingPlayers.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="px-2.5 font-mono text-[10px] uppercase tracking-wider text-dark-on-surface-variant">
                My Player DB Matches
              </span>
              {matchingPlayers.map((p) => (
                <div
                  key={p.id}
                  className="px-3 py-2 rounded-lg bg-dark-surface-container border border-dark-outline-variant/70 flex items-center justify-between gap-3"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-headline text-label-lg text-dark-on-surface truncate">
                      {p.name}
                    </span>
                    <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                      Nat {p.naturalPosition}
                      {p.attackingPlaystyle ? ` · ${p.attackingPlaystyle}` : ''}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-dark-primary-container font-mono text-[11px] font-bold text-dark-primary">
                    {p.overallRating ?? '—'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {matchingTabs.length === 0 &&
            matchingBlocks.length === 0 &&
            matchingFormations.length === 0 &&
            matchingPlayers.length === 0 && (
              <p className="py-8 text-center font-body text-body-sm text-dark-on-surface-variant">
                No matching workspaces, experiments, formations, or players found for &ldquo;{query}&rdquo;.
              </p>
            )}
        </div>
      </div>
    </div>
  );
}
