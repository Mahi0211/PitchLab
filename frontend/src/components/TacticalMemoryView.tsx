import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { queryTacticalMemoryApi } from '../api/analyticsApi';
import type { TacticalMemoryQueryResult } from '../types/formation';
import { cloneSearchParams } from '../utils/routing';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const [question, setQuestion] = useState(() => searchParams.get('q') ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<MemoryExchange[]>([]);

  useEffect(() => {
    const urlQ = searchParams.get('q') ?? '';
    if (urlQ) setQuestion(urlQ);
  }, [searchParams]);

  const askQuestion = async (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    if (!clean) return;
    setSearchParams(cloneSearchParams(searchParams, { q: clean }));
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
    <main className="panel-fade-enter flex-1 w-full px-page-margin py-gutter-md flex flex-col gap-gutter-md max-w-5xl mx-auto">
      <section className="liquid-glass rounded-lg p-6 flex flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-[20px] font-bold text-white">
              AI Tactical Memory
            </h2>
            <p className="font-body text-[12.5px] text-dark-on-surface-variant">
              Query your entire history of 10-match experiments, formation versions, and 20-zone
              results. Every answer cites verified stored experiments only.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-[#0D261A] border border-dark-primary/40 text-dark-primary font-mono text-[11px] tabular-nums">
              {savedFormationCount} formations · {experimentCount} experiments
            </span>
            <button
              type="button"
              onClick={onGoToLab}
              className="px-3 py-1.5 rounded-lg bg-[#151E19] border border-dark-outline-variant text-white font-label text-[12px]"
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
            className="flex-1 liquid-glass-well border border-white/10 rounded-full px-4 py-2 font-body text-[13px] text-white focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="px-4 py-2 rounded-full liquid-pill-active font-label text-[12px] font-bold disabled:opacity-50"
          >
            {loading ? 'Querying...' : 'Ask Memory'}
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void askQuestion(q)}
              className="text-left liquid-glass-well hover:border-dark-primary/50 border border-white/10 rounded-lg p-3 font-body text-[12px] text-dark-on-secondary-container transition-colors"
            >
              &ldquo;{q}&rdquo;
            </button>
          ))}
        </div>

        {error && <p className="font-body text-body-sm text-dark-error">{error}</p>}

        {history.length > 0 && (
          <div className="flex flex-col gap-3 pt-2">
            {history.map((item, idx) => (
              <article
                key={idx}
                className="liquid-glass-well border border-white/10 rounded-lg p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-headline text-[14px] font-bold text-white">
                    Q: {item.question}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#0D261A] border border-dark-primary/40 text-dark-primary font-mono text-[10px] uppercase">
                    {item.response.provider}
                  </span>
                </div>

                <p className="font-body text-[13px] text-dark-on-surface leading-relaxed">
                  {item.response.answer}
                </p>

                {item.response.citations.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                    {item.response.citations.map((c) => (
                      <div
                        key={c.blockId}
                        className="bg-[#0F1512] border border-dark-outline-variant rounded-lg p-2.5 flex flex-col gap-0.5 font-mono text-[11px]"
                      >
                        <span className="text-dark-primary font-semibold truncate">
                          {c.blockName}
                        </span>
                        <span className="text-dark-on-surface-variant truncate">
                          {c.formationName} · {c.teamPlaystyle}
                        </span>
                        <span className="text-white">{c.record}</span>
                        <span className="text-dark-on-secondary-container">{c.keyStat}</span>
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

export default TacticalMemoryView;
