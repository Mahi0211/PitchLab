import { useState } from 'react';
import type { FormEvent } from 'react';
import { queryTacticalMemoryApi } from '../api/analyticsApi';
import type { TacticalMemoryQueryResult } from '../types/formation';

interface TacticalMemoryViewProps {
  experimentCount: number;
  savedFormationCount: number;
  onGoToLab: () => void;
}

interface MemoryExchange {
  question: string;
  response: TacticalMemoryQueryResult;
}

const PRESET_QUESTIONS = [
  'Which formation has produced the best attacking output?',
  'Which midfield structure conceded the fewest goals?',
  'Which 20-zone corridors created or conceded the most goals?',
  'Which experiment currently leads by win rate?',
];

export function TacticalMemoryView({
  experimentCount,
  savedFormationCount,
  onGoToLab,
}: TacticalMemoryViewProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MemoryExchange[]>([]);

  const askQuestion = async (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const response = await queryTacticalMemoryApi(clean);
      setHistory((prev) => [{ question: clean, response }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query AI Tactical Memory');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void askQuestion(question);
  };

  return (
    <main className="flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-gutter-md max-w-5xl mx-auto">
      <section className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              AI Tactical Memory
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Query your entire history of 10-match experiments, formation versions, and 20-zone
              results. Every answer cites verified stored experiments only.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-mono-sm tabular-nums">
              {savedFormationCount} formations · {experimentCount} experiments
            </span>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-gutter-md py-gutter-xs rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm"
            >
              Formation Lab
            </button>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your historical setups (e.g. Which setup gave better defensive stability?)"
            className="flex-1 bg-dark-surface-container-high border border-dark-outline-variant rounded px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="px-gutter-lg py-gutter-sm rounded bg-dark-primary text-dark-on-primary font-label text-label-lg font-semibold disabled:opacity-50"
          >
            {loading ? 'Querying...' : 'Ask Memory'}
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
          {PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void askQuestion(q)}
              className="text-left bg-dark-surface-container hover:bg-dark-surface-bright border border-dark-outline-variant rounded p-2.5 font-body text-body-sm text-dark-secondary transition-colors"
            >
              “{q}”
            </button>
          ))}
        </div>

        {error && <p className="font-body text-body-sm text-dark-error">{error}</p>}

        {history.length > 0 && (
          <div className="flex flex-col gap-gutter-md pt-2">
            {history.map((item, idx) => (
              <article
                key={idx}
                className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-headline text-title-sm text-dark-on-surface">
                    Q: {item.question}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container font-mono text-[10px] uppercase">
                    {item.response.provider}
                  </span>
                </div>

                <p className="font-body text-body-md text-dark-on-surface leading-relaxed">
                  {item.response.answer}
                </p>

                {item.response.citations.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                    {item.response.citations.map((c) => (
                      <div
                        key={c.blockId}
                        className="bg-dark-surface-dim border border-dark-outline-variant rounded p-2 flex flex-col gap-0.5 font-mono text-[11px]"
                      >
                        <span className="text-dark-primary font-semibold truncate">
                          {c.blockName}
                        </span>
                        <span className="text-dark-on-surface-variant truncate">
                          {c.formationName} · {c.teamPlaystyle}
                        </span>
                        <span className="text-dark-on-surface">{c.record}</span>
                        <span className="text-dark-secondary">{c.keyStat}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
