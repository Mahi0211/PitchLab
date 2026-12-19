import type { FormationMap, WorkspaceTab } from '../types/formation';

export type CompareMode = 'experiments' | 'formations';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  onChangeTab: (tab: WorkspaceTab) => void;
  experimentCount: number;
  currentFormationKey: string;
  activeFormationVersion?: number;
  teamPlaystyle: string;
  standardFormations: FormationMap;
  customFormations: FormationMap;
  isCustomSelected: boolean;
  compareMode: CompareMode;
  onChangeCompareMode: (mode: CompareMode) => void;
  onSelectFormation: (key: string) => void;
  onResetPitch: () => void;
  onOpenSaveModal: () => void;
  onDeleteCustomFormation: () => void;
  onOpenStartExperiment: () => void;
  onOpenSquadDrawer: () => void;
  onOpenCommandSearch: () => void;
}

const PRIMARY_TABS: readonly { id: WorkspaceTab; label: string; icon: string }[] = [
  { id: 'lab', label: 'Formation Lab', icon: 'tune' },
  { id: 'experiments', label: 'Experiments', icon: 'science' },
  { id: 'analytics', label: 'Compare & Diff', icon: 'compare_arrows' },
];

export function HeaderBar({
  activeTab,
  onChangeTab,
  experimentCount,
  currentFormationKey,
  activeFormationVersion,
  teamPlaystyle,
  standardFormations,
  customFormations,
  isCustomSelected,
  compareMode,
  onChangeCompareMode,
  onSelectFormation,
  onResetPitch,
  onOpenSaveModal,
  onDeleteCustomFormation,
  onOpenStartExperiment,
  onOpenSquadDrawer,
  onOpenCommandSearch,
}: HeaderBarProps) {
  const customKeys = Object.keys(customFormations);

  return (
    <div className="z-20 sticky top-0">
      {/* Primary Liquid Glass Navigation Row */}
      <header className="liquid-glass-chrome border-b border-white/10 px-page-margin py-2">
        <div className="w-full flex flex-wrap items-center justify-between gap-gutter-md">
          {/* Left: Brand + Primary Pill Track */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg liquid-glass-emerald flex items-center justify-center shrink-0">
                <span
                  className="material-symbols-outlined text-dark-primary text-[19px]"
                  aria-hidden="true"
                >
                  sports_soccer
                </span>
              </div>
              <div className="flex flex-col leading-none">
                <h1 className="font-headline text-[14px] font-bold text-white tracking-tight">
                  eFootball Formation Maker
                </h1>
                <span className="font-mono text-[10px] font-semibold text-dark-primary tracking-wide mt-0.5">
                  Tactical Intel 2.0
                </span>
              </div>
            </div>

            <nav
              aria-label="PitchLab workspace sections"
              className="liquid-glass-well border border-white/10 rounded-full p-1 flex flex-wrap items-center gap-1"
            >
              {PRIMARY_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onChangeTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-[12px] transition-all duration-150 ${
                      isActive
                        ? 'liquid-pill-active font-bold'
                        : 'text-dark-on-surface-variant hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[15px] ${
                        isActive ? 'text-dark-on-primary' : ''
                      }`}
                      aria-hidden="true"
                    >
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                    {tab.id === 'experiments' && experimentCount > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-black/25 text-dark-on-primary'
                            : 'bg-white/10 text-dark-primary'
                        }`}
                      >
                        {experimentCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Global Search, Tactical Memory & Contextual Primary Action */}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onOpenCommandSearch}
              title="Search formations, experiments & players (Ctrl+K)"
              className="inline-flex items-center justify-between gap-3 px-3 py-1.5 rounded-full liquid-glass-well border border-white/10 text-dark-on-surface-variant hover:border-dark-primary/50 hover:text-white transition-colors min-w-[148px]"
            >
              <span className="inline-flex items-center gap-1.5 font-body text-[12px]">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  search
                </span>
                <span>Search...</span>
              </span>
              <kbd className="font-mono text-[10px] text-dark-on-surface-variant bg-white/[0.06] border border-white/10 rounded px-1.5 py-0.2">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('memory')}
              aria-label="Tactical Memory"
              aria-current={activeTab === 'memory' ? 'page' : undefined}
              title="AI Tactical Memory"
              className={`w-8 h-8 rounded-full border inline-flex items-center justify-center transition-all ${
                activeTab === 'memory'
                  ? 'liquid-pill-active border-dark-primary/60'
                  : 'liquid-glass-well border-white/10 text-dark-on-surface-variant hover:text-white hover:border-dark-primary/45'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                hourglass_top
              </span>
            </button>

            {activeTab === 'lab' && (
              <>
                <button
                  type="button"
                  onClick={onResetPitch}
                  title="Reset pitch positions"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full liquid-glass-well text-white border border-white/10 font-label text-[12px] font-medium hover:border-white/25 hover:bg-white/[0.07] transition-all"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    restart_alt
                  </span>
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSaveModal}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-pill-active font-label text-[12px] font-bold hover:brightness-105 active:scale-[0.98] transition-all"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    bookmark_add
                  </span>
                  <span>Save Formation</span>
                </button>
              </>
            )}

            {activeTab === 'experiments' && (
              <button
                type="button"
                onClick={onOpenStartExperiment}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full liquid-pill-active font-label text-[12px] font-bold hover:brightness-105 active:scale-[0.98] transition-all"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  add
                </span>
                <span>New Experiment</span>
              </button>
            )}

            {activeTab === 'analytics' && (
              <div className="liquid-glass-well border border-white/10 rounded-full p-0.5 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => onChangeCompareMode('experiments')}
                  className={`px-3 py-1 rounded-full font-label text-[12px] transition-all ${
                    compareMode === 'experiments'
                      ? 'liquid-pill-active font-bold'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Compare 2 Experiments
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCompareMode('formations')}
                  className={`px-3 py-1 rounded-full font-label text-[12px] transition-all ${
                    compareMode === 'formations'
                      ? 'liquid-pill-active font-bold'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Formation Version Diff
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Glass Context Strip for Formation Lab */}
      {activeTab === 'lab' && (
        <div className="border-b border-white/[0.08] bg-[#060A08]/65 backdrop-blur-xl px-page-margin py-2">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <select
                id="formation-select"
                aria-label="Select formation"
                value={currentFormationKey}
                onChange={(e) => onSelectFormation(e.target.value)}
                className="liquid-glass-well border border-white/10 text-white rounded-full px-3.5 py-1 font-headline text-[12px] font-semibold focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              >
                <optgroup label="Standard eFootball" className="bg-[#0B110E] text-white">
                  {Object.entries(standardFormations).map(([key, formation]) => (
                    <option key={key} value={key}>
                      {formation.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Custom Saved" className="bg-[#0B110E] text-white">
                  {customKeys.length === 0 ? (
                    <option disabled value="">
                      No custom formations saved
                    </option>
                  ) : (
                    customKeys.map((key) => {
                      const custom = customFormations[key];
                      const versionSuffix =
                        custom.version && custom.version > 1 ? ` (v${custom.version})` : '';
                      return (
                        <option key={key} value={key}>
                          {custom.name}
                          {versionSuffix}
                        </option>
                      );
                    })
                  )}
                </optgroup>
              </select>

              <span className="px-2.5 py-1 rounded-full liquid-glass-well border border-white/10 font-mono text-[11px] text-dark-on-surface-variant whitespace-nowrap">
                {isCustomSelected ? `v${activeFormationVersion ?? 1}` : 'Preset'} · {teamPlaystyle}
              </span>

              <span className="hidden xl:inline font-body text-[12px] text-dark-on-surface-variant/85">
                Click any player on the pitch to inspect or open the contextual drawer
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSquadDrawer}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full liquid-glass-well border border-white/10 hover:border-dark-primary/60 text-white font-label text-[12px] font-medium transition-colors"
              >
                <span
                  className="material-symbols-outlined text-[15px] text-dark-primary"
                  aria-hidden="true"
                >
                  view_sidebar
                </span>
                <span>Player &amp; Squad Drawer</span>
              </button>

              {isCustomSelected && (
                <button
                  type="button"
                  onClick={onDeleteCustomFormation}
                  title="Delete selected custom formation"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#240F14]/70 backdrop-blur-md border border-[#8E3244]/60 text-[#F48A97] hover:bg-[#38141D]/80 font-label text-[12px] font-medium transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    delete
                  </span>
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
