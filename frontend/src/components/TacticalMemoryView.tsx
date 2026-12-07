interface TacticalMemoryViewProps {
  experimentCount: number;
  savedFormationCount: number;
  onGoToLab: () => void;
}

export function TacticalMemoryView({
  experimentCount,
  savedFormationCount,
  onGoToLab,
}: TacticalMemoryViewProps) {
  const sampleQuestions = [
    'Which formation has produced the best attacking output?',
    'Which midfield structure conceded the fewest goals?',
    'Why did Formation B outperform Formation A?',
    'Which zones in the 20-zone grid need more cover next?',
  ];

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-xl flex items-center justify-center">
      <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-xl max-w-2xl w-full flex flex-col gap-gutter-md">
        <header className="flex items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              AI Tactical Memory
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Cross-experiment tactical knowledge base powered by your historical 10-match blocks
              and Gemini analysis (coming in Phase 4).
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-mono-sm tabular-nums">
            {savedFormationCount} formations · {experimentCount} experiments
          </span>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
          {sampleQuestions.map((q) => (
            <div
              key={q}
              className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md font-body text-body-sm text-dark-secondary"
            >
              “{q}”
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-gutter-xs">
          <button
            type="button"
            onClick={onGoToLab}
            className="px-gutter-lg py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold"
          >
            Back to Formation Lab
          </button>
        </div>
      </div>
    </main>
  );
}
