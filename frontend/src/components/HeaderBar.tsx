import type { FormationMap, WorkspaceTab } from '../types/formation';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  experimentCount: number;
  currentFormationKey: string;
  standardFormations: FormationMap;
  customFormations: FormationMap;
  isCustomSelected: boolean;
  onSelectFormation: (key: string) => void;
  onResetPitch: () => void;
  onOpenSaveModal: () => void;
  onDeleteCustomFormation: () => void;
}

const WORKSPACE_TABS: readonly { id: WorkspaceTab; label: string; icon: string }[] = [
  { id: 'lab', label: 'Formation Lab', icon: 'tune' },
  { id: 'experiments', label: 'Experiments', icon: 'science' },
  { id: 'analytics', label: 'Compare & Diff', icon: 'compare_arrows' },
  { id: 'memory', label: 'Tactical Memory', icon: 'psychology' },
];

export function HeaderBar({
  activeTab,
  onChangeTab,
  experimentCount,
  currentFormationKey,
  standardFormations,
  customFormations,
  isCustomSelected,
  onSelectFormation,
  onResetPitch,
  onOpenSaveModal,
  onDeleteCustomFormation,
}: HeaderBarProps) {
  const customKeys = Object.keys(customFormations);

  return (
    <header className="bg-dark-surface-container-low border-b border-dark-outline-variant px-page-margin py-gutter-sm z-20">
      <div className="w-full flex flex-wrap items-center justify-between gap-gutter-md">
        {/* Brand */}
        <div className="flex items-center gap-gutter-md">
          <div className="w-9 h-9 rounded-lg bg-[#0D261A] border border-dark-primary/45 flex items-center justify-center shrink-0">
            <span
              className="material-symbols-outlined text-dark-primary text-headline-md"
              aria-hidden="true"
            >
              sports_soccer
            </span>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-gutter-sm">
              <h1 className="font-headline text-headline-md text-dark-on-surface leading-tight">
                eFootball Formation Maker
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#0E291C] border border-dark-primary/35 font-mono text-[10px] font-semibold tracking-wider text-dark-primary uppercase">
                Tactical Intelligence
              </span>
            </div>
            <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
              Drag players to customize tactics and assign position skills
            </p>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <nav
          aria-label="PitchLab workspace sections"
          className="bg-dark-surface-dim border border-dark-outline-variant rounded-full p-1 flex flex-wrap items-center gap-1"
        >
          {WORKSPACE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                  isActive
                    ? 'bg-dark-primary text-dark-on-primary font-semibold'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {tab.id === 'experiments' && experimentCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] tabular-nums ${
                      isActive
                        ? 'bg-dark-on-primary/15 text-dark-on-primary'
                        : 'bg-dark-surface-container-high text-dark-on-primary-container'
                    }`}
                  >
                    {experimentCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Formation Controls */}
        {activeTab === 'lab' && (
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                Formation
              </span>
              <select
                id="formation-select"
                value={currentFormationKey}
                onChange={(e) => onSelectFormation(e.target.value)}
                className="bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface rounded px-gutter-md py-gutter-xs font-label text-label-lg focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                <optgroup label="Standard eFootball">
                  {Object.entries(standardFormations).map(([key, formation]) => (
                    <option key={key} value={key}>
                      {formation.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Custom Saved">
                  {customKeys.length === 0 ? (
                    <option disabled value="">
                      No custom formations saved
                    </option>
                  ) : (
                    customKeys.map((key) => {
                      const custom = customFormations[key];
                      const versionSuffix = custom.version && custom.version > 1 ? ` (v${custom.version})` : '';
                      return (
                        <option key={key} value={key}>
                          {custom.name}{versionSuffix}
                        </option>
                      );
                    })
                  )}
                </optgroup>
              </select>
            </label>

            <button
              type="button"
              onClick={onResetPitch}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant font-label text-label-lg hover:bg-dark-surface-bright transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                restart_alt
              </span>
              <span>Reset Pitch</span>
            </button>

            <button
              type="button"
              onClick={onOpenSaveModal}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-dark-primary text-dark-on-primary font-label text-label-lg hover:opacity-90 active:scale-95 transition-transform duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                bookmark_add
              </span>
              <span>Save Formation</span>
            </button>

            {isCustomSelected && (
              <button
                type="button"
                onClick={onDeleteCustomFormation}
                title="Delete selected custom formation"
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  delete
                </span>
                <span>Delete</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
