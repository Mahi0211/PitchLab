import { Link } from 'react-router-dom';
import type { FormationMap, WorkspaceTab } from '../types/formation';
import { buildCompareUrl, buildLabUrl } from '../utils/routing';

export type CompareMode = 'experiments' | 'formations';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  experimentCount: number;
  currentFormationKey: string;
  activeFormationVersion?: number;
  teamPlaystyle: string;
  standardFormations: FormationMap;
  customFormations: FormationMap;
  isCustomSelected: boolean;
  compareMode: CompareMode;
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
  { id: 'intel', label: 'Intel Hub', icon: 'radar' },
];

export function HeaderBar({
  activeTab,
  experimentCount,
  currentFormationKey,
  activeFormationVersion,
  teamPlaystyle,
  standardFormations,
  customFormations,
  isCustomSelected,
  compareMode,
  onSelectFormation,
  onResetPitch,
  onOpenSaveModal,
  onDeleteCustomFormation,
  onOpenStartExperiment,
  onOpenSquadDrawer,
  onOpenCommandSearch,
}: HeaderBarProps) {
  const customKeys = Object.keys(customFormations);

  const getTabTo = (tabId: WorkspaceTab): string => {
    if (tabId === 'lab') return buildLabUrl(currentFormationKey);
    if (tabId === 'experiments') return '/experiments';
    if (tabId === 'analytics') return buildCompareUrl(compareMode);
    if (tabId === 'intel') return '/intel';
    return '/memory';
  };

  return (
    <>
    <div className="z-20 sticky top-0">
      {/* Primary Liquid Glass Navigation Row */}
      <header className="liquid-glass-chrome border-b border-white/10 px-3 sm:px-page-margin py-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <div className="w-full flex items-center justify-between gap-2 md:gap-gutter-md">
          {/* Left: Brand + Desktop Primary Pill Track */}
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <Link to={buildLabUrl(currentFormationKey)} className="flex items-center gap-2 group shrink-0">
              <div className="w-8 h-8 rounded-lg liquid-glass-emerald flex items-center justify-center shrink-0 group-hover:brightness-110 transition-all">
                <span
                  className="material-symbols-outlined text-dark-primary text-[19px]"
                  aria-hidden="true"
                >
                  sports_soccer
                </span>
              </div>
              <div className="flex flex-col leading-none">
                <h1 className="font-headline text-[14px] font-bold text-white tracking-tight">
                  <span className="hidden sm:inline">eFootball Formation Maker</span>
                  <span className="sm:hidden">PitchLab</span>
                </h1>
                <span className="font-mono text-[9.5px] sm:text-[10px] font-semibold text-dark-primary tracking-wide mt-0.5">
                  Tactical Intel 2.0
                </span>
              </div>
            </Link>

            <nav
              aria-label="PitchLab workspace sections"
              className="hidden md:flex liquid-glass-well border border-white/10 rounded-full p-1 flex-wrap items-center gap-1"
            >
              {PRIMARY_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <Link
                    key={tab.id}
                    to={getTabTo(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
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
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Global Search, Tactical Memory & Contextual Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto shrink-0">
            <button
              type="button"
              onClick={onOpenCommandSearch}
              title="Search formations, experiments & players (Ctrl+K)"
              aria-label="Search formations, experiments & players"
              className="inline-flex items-center justify-center sm:justify-between gap-2 sm:gap-3 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-full liquid-glass-well border border-white/10 text-dark-on-surface-variant hover:border-dark-primary/50 hover:text-white transition-colors sm:min-w-[148px]"
            >
              <span className="inline-flex items-center gap-1.5 font-body text-[12px]">
                <span className="material-symbols-outlined text-[17px] sm:text-[15px]" aria-hidden="true">
                  search
                </span>
                <span className="hidden sm:inline">Search...</span>
              </span>
              <kbd className="hidden sm:inline font-mono text-[10px] text-dark-on-surface-variant bg-white/[0.06] border border-white/10 rounded px-1.5 py-0.2">
                ⌘K
              </kbd>
            </button>

            <Link
              to="/memory"
              aria-label="Tactical Memory"
              aria-current={activeTab === 'memory' ? 'page' : undefined}
              title="AI Tactical Memory"
              className={`hidden md:inline-flex w-8 h-8 rounded-full border items-center justify-center transition-all ${
                activeTab === 'memory'
                  ? 'liquid-pill-active border-dark-primary/60'
                  : 'liquid-glass-well border-white/10 text-dark-on-surface-variant hover:text-white hover:border-dark-primary/45'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                hourglass_top
              </span>
            </Link>

            {activeTab === 'lab' && (
              <>
                <button
                  type="button"
                  onClick={onResetPitch}
                  title="Reset pitch positions"
                  aria-label="Reset pitch positions"
                  className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-full liquid-glass-well text-white border border-white/10 font-label text-[12px] font-medium hover:border-white/25 hover:bg-white/[0.07] transition-all"
                >
                  <span className="material-symbols-outlined text-[16px] sm:text-[15px]" aria-hidden="true">
                    restart_alt
                  </span>
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSaveModal}
                  className="inline-flex items-center justify-center gap-1 px-3 sm:px-3.5 py-1.5 min-h-[36px] rounded-full liquid-pill-active font-label text-[12px] font-bold hover:brightness-105 active:scale-[0.98] transition-all"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    bookmark_add
                  </span>
                  <span className="hidden sm:inline">Save Formation</span>
                  <span className="sm:hidden">Save</span>
                </button>
              </>
            )}

            {activeTab === 'experiments' && (
              <button
                type="button"
                onClick={onOpenStartExperiment}
                className="inline-flex items-center justify-center gap-1 px-3 sm:px-3.5 py-1.5 min-h-[36px] rounded-full liquid-pill-active font-label text-[12px] font-bold hover:brightness-105 active:scale-[0.98] transition-all"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  add
                </span>
                <span className="hidden sm:inline">New Experiment</span>
                <span className="sm:hidden">New</span>
              </button>
            )}

            {activeTab === 'analytics' && (
              <div className="hidden sm:flex liquid-glass-well border border-white/10 rounded-full p-0.5 items-center gap-0.5">
                <Link
                  to={buildCompareUrl('experiments')}
                  className={`px-3 py-1 rounded-full font-label text-[12px] transition-all ${
                    compareMode === 'experiments'
                      ? 'liquid-pill-active font-bold'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Compare 2 Experiments
                </Link>
                <Link
                  to={buildCompareUrl('formations')}
                  className={`px-3 py-1 rounded-full font-label text-[12px] transition-all ${
                    compareMode === 'formations'
                      ? 'liquid-pill-active font-bold'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  Formation Version Diff
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Compare Mode Switcher */}
      {activeTab === 'analytics' && (
        <div className="sm:hidden border-b border-white/[0.08] bg-[#060A08]/75 backdrop-blur-xl px-3 py-2">
          <div className="liquid-glass-well border border-white/10 rounded-full p-0.5 grid grid-cols-2 gap-0.5">
            <Link
              to={buildCompareUrl('experiments')}
              className={`text-center px-2 py-1.5 rounded-full font-label text-[11.5px] transition-all ${
                compareMode === 'experiments'
                  ? 'liquid-pill-active font-bold'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              Experiments
            </Link>
            <Link
              to={buildCompareUrl('formations')}
              className={`text-center px-2 py-1.5 rounded-full font-label text-[11.5px] transition-all ${
                compareMode === 'formations'
                  ? 'liquid-pill-active font-bold'
                  : 'text-dark-on-surface-variant'
              }`}
            >
              Formations
            </Link>
          </div>
        </div>
      )}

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

      {/* Fixed iOS Liquid Glass Mobile Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 liquid-glass-chrome border-t border-white/12 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {(
            [
              { id: 'lab' as WorkspaceTab, label: 'Lab', icon: 'tune' },
              { id: 'experiments' as WorkspaceTab, label: 'Matches', icon: 'science' },
              { id: 'analytics' as WorkspaceTab, label: 'Compare', icon: 'compare_arrows' },
              { id: 'intel' as WorkspaceTab, label: 'Intel', icon: 'radar' },
              { id: 'memory' as WorkspaceTab, label: 'Memory', icon: 'hourglass_top' },
            ]
          ).map((item) => {
            const isActive = activeTab === item.id;
            return (
              <Link
                key={item.id}
                to={getTabTo(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl min-h-[48px] transition-all ${
                  isActive
                    ? 'bg-dark-primary/15 text-dark-primary'
                    : 'text-dark-on-surface-variant active:bg-white/[0.06]'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span className={`font-label text-[10px] leading-none ${isActive ? 'font-bold' : ''}`}>
                  {item.label}
                </span>
                {item.id === 'experiments' && experimentCount > 0 && (
                  <span className="absolute top-1 right-[calc(50%-18px)] px-1 min-w-[14px] h-[14px] rounded-full bg-dark-primary text-dark-on-primary font-mono text-[9px] font-bold flex items-center justify-center leading-none">
                    {experimentCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
