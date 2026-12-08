import { useState } from 'react';
import { analyzeMatchBlock } from '../../api/blocksApi';
import type {
  ClubTacticalReport,
  MatchBlockDetail,
  MatchBlockListItem,
  TacticalAnalysisReport,
} from '../../types/formation';
import { ExperimentGraphs } from './ExperimentGraphs';

interface ClubReportPanelProps {
  block: MatchBlockDetail;
  allBlocks: MatchBlockListItem[];
  onBlockUpdated: (next: MatchBlockDetail) => void;
  onCloneLinkedFormation: (formationId: string) => void;
  onNotify: (message: string) => void;
}

function buildMarkdownReport(block: MatchBlockDetail, report: TacticalAnalysisReport): string {
  const r = report.structuredReport;
  if (!r) {
    return `# ${block.name} — Tactical Summary\n\n${report.summary}\n`;
  }
  const s = r.sections;
  return [
    `# PitchLab Club Tactical Report — ${block.name}`,
    `**Formation:** ${block.formationName} | **Playstyle:** ${block.teamTactics.teamPlaystyle} | **Mode:** ${r.isPreliminary ? 'Interim Preview' : 'Completed 10/10'}`,
    '',
    `## 1. Experiment Overview\n${s.executiveSummary}`,
    `## 2. Formation and Playstyle Details\n${s.formationOverview}`,
    `## 3. 10-Match Results Summary\n${s.tenMatchResultsAnalysis}`,
    `## 4. Screenshot Extraction Summary\n${s.screenshotExtractionSummary}`,
    `## 5. Attacking Performance Analysis\n${s.attackingPerformance}`,
    `## 6. Defensive Performance Analysis\n${s.defensivePerformance}`,
    `## 7. Midfield Performance Analysis\n${s.midfieldPerformanceAnalysis}`,
    `## 8. Special Controls & Habits Analysis\n${s.specialControlsAndHabitsAnalysis}`,
    `## 9. Match-by-Match Breakdown\n${r.matchBreakdown
      .map(
        (m) =>
          `- **M${m.matchNumber} (${m.result} ${m.scoreline} vs ${m.opponent})**: ${m.assessment} Obs: ${m.observation}`
      )
      .join('\n')}`,
    `## 11. Formation Suitability Scorecard\n| Category | Score | Basis | Reasoning |\n|---|---|---|---|\n${r.scorecard
      .map(
        (c) =>
          `| ${c.category} | ${c.score !== null ? `${c.score}/100` : 'Insufficient Data'} | ${c.basis} | ${c.reasoning} |`
      )
      .join('\n')}`,
    `## 12. Major Tactical Weaknesses\n${s.weaknesses.map((x) => `- ${x}`).join('\n')}`,
    `## 13. Recommended Improvements\n${r.priorityRecommendations
      .map(
        (rec) =>
          `### Priority ${rec.priorityLevel} (${rec.priorityLabel}): ${rec.title}\n- **What:** ${rec.whatToChange}\n- **Why:** ${rec.whyNeeded}\n- **Weakness Addressed:** ${rec.weaknessAddressed}\n- **Expected Improvement:** ${rec.expectedImprovement}\n- **How to Verify:** ${rec.howToVerify}`
      )
      .join('\n\n')}`,
    `## 14. Final Verdict\n- **Suitable for Playstyle:** ${r.finalVerdictChecklist.suitableForPlaystyle}\n- **Continue Using:** ${r.finalVerdictChecklist.shouldContinueUsing}\n- **Overall:** ${s.overallVerdict}`,
  ].join('\n\n');
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ClubReportPanel({
  block,
  allBlocks,
  onBlockUpdated,
  onCloneLinkedFormation,
  onNotify,
}: ClubReportPanelProps) {
  const [previousBlockId, setPreviousBlockId] = useState<string>(
    block.previousComparison?.previousBlockId ?? ''
  );
  const [focus, setFocus] = useState('');
  const [generating, setGenerating] = useState(false);

  const isCompleted = block.summary.matchesPlayed >= block.targetMatches;
  const otherBlocks = allBlocks.filter((b) => b.id !== block.id);
  const analysis = block.latestAnalysis;
  const structured: ClubTacticalReport | null = analysis?.structuredReport ?? null;

  const handleGenerate = async (preliminary: boolean) => {
    setGenerating(true);
    try {
      const report = await analyzeMatchBlock(block.id, {
        previousBlockId: previousBlockId || undefined,
        focus: focus.trim() || undefined,
        preliminary,
      });
      onBlockUpdated({
        ...block,
        latestAnalysis: report,
      });
      onNotify(
        preliminary
          ? 'Generated Interim Preview Report'
          : 'Generated Combined 10/10 Club Tactical Intelligence Report'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate tactical report');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className="flex flex-col gap-gutter-md">
      {/* Control Header */}
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-title-sm text-dark-on-surface">
              Combined Tactical Intelligence &amp; 14-Section Report ({block.summary.matchesPlayed}/
              {block.targetMatches} Matches · {block.screenshots.length} Screens)
            </h3>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Synthesizes locked formation &amp; instructions + 10-match results + extracted eFootball
              Analysis screenshots. Regenerate anytime after verifying more screenshots.
            </p>
          </div>

          {analysis && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${block.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.md`,
                    buildMarkdownReport(block, analysis),
                    'text/markdown'
                  )
                }
                className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
              >
                Export .MD
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${block.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-report.json`,
                    JSON.stringify(analysis, null, 2),
                    'application/json'
                  )
                }
                className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
              >
                Export .JSON
              </button>
              {block.formationId && (
                <button
                  type="button"
                  onClick={() => onCloneLinkedFormation(block.formationId!)}
                  className="px-2.5 py-1 rounded bg-dark-primary-container border border-dark-primary/40 font-label text-label-sm text-dark-on-primary-container font-semibold"
                >
                  Apply Insights → Clone vNext
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)_auto] gap-gutter-sm items-end">
          <label className="flex flex-col gap-1">
            <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
              Baseline Block Comparison
            </span>
            <select
              value={previousBlockId}
              onChange={(e) => setPreviousBlockId(e.target.value)}
              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
            >
              <option value="">Auto / None</option>
              {otherBlocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.formationName})
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
              Analyst Focus Question (Optional)
            </span>
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g. Why did my last 5 matches drop off against stronger opponents?"
              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            {!isCompleted && (
              <button
                type="button"
                disabled={generating || block.summary.matchesPlayed === 0}
                onClick={() => handleGenerate(true)}
                className="px-3 py-1.5 rounded bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm font-semibold disabled:opacity-50"
              >
                {generating ? 'Analyzing...' : 'Interim Preview'}
              </button>
            )}
            <button
              type="button"
              disabled={generating || !isCompleted}
              onClick={() => handleGenerate(false)}
              title={
                isCompleted
                  ? 'Generate or regenerate combined 10/10 tactical report'
                  : `Log ${block.targetMatches - block.summary.matchesPlayed} more match(es) to unlock`
              }
              className="px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold disabled:opacity-45"
            >
              {generating
                ? 'Analyzing All Sources...'
                : analysis && isCompleted
                  ? 'Regenerate 10/10 Report'
                  : 'Generate 10/10 Final Report'}
            </button>
          </div>
        </div>
      </div>

      {!analysis ? (
        <div className="bg-dark-surface-dim border border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-sm text-dark-on-surface-variant">
          Your {block.summary.matchesPlayed}/{block.targetMatches} match results and{' '}
          {block.screenshots.length} uploaded Analysis screenshot(s) are ready. Click{' '}
          <strong>{isCompleted ? 'Generate 10/10 Final Report' : 'Interim Preview'}</strong> above.
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-lg">
          {/* Status + Provider */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="px-2.5 py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container">
              Analyst Engine: {analysis.provider.toUpperCase()}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full ${
                analysis.isPreliminary
                  ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                  : 'bg-dark-primary text-dark-on-primary font-semibold'
              }`}
            >
              {analysis.isPreliminary ? 'Interim Preview (<10 Matches)' : 'Completed 10/10 Report'}
            </span>
            <span className="text-dark-on-surface-variant">
              Generated {new Date(analysis.createdAt).toLocaleString()}
            </span>
          </div>

          {structured && (
            <>
              {/* Evidence Provenance Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-sm">
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <span className="font-label text-[11px] text-dark-primary uppercase font-semibold">
                    Confirmed Data Points ({structured.evidence.confirmedStats.length})
                  </span>
                  {structured.evidence.confirmedStats.map((line, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {line}
                    </span>
                  ))}
                </div>

                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[11px] text-dark-secondary uppercase font-semibold">
                      User Observations ({structured.evidence.userObservations.length})
                    </span>
                    {structured.evidence.userObservations.map((line, i) => (
                      <span key={i} className="font-body text-body-sm text-dark-on-surface">
                        • {line}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1 border-t border-dark-outline-variant pt-2">
                    <span className="font-label text-[11px] text-dark-on-primary-container uppercase font-semibold">
                      AI Tactical Inferences (Separated from Raw Data)
                    </span>
                    {structured.evidence.aiInferences.map((line, i) => (
                      <span key={i} className="font-body text-body-sm text-dark-on-surface-variant">
                        • {line}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {structured.evidence.missingDataWarnings.length > 0 && (
                <div className="bg-dark-secondary-container/35 border border-[#6E4B14] rounded p-3 flex flex-col gap-1">
                  <span className="font-label text-[11px] text-dark-on-secondary-container uppercase font-semibold">
                    Evidence Gaps &amp; Unverified Data Notices
                  </span>
                  {structured.evidence.missingDataWarnings.map((w, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {w}
                    </span>
                  ))}
                </div>
              )}

              {/* 11. Formation Suitability Scorecard (/100) */}
              {structured.scorecard && structured.scorecard.length > 0 && (
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-dark-on-surface">
                    11. Formation Suitability Scorecard
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-body-sm">
                      <thead>
                        <tr className="border-b border-dark-outline-variant font-label text-[10px] text-dark-on-surface-variant uppercase">
                          <th className="py-2 px-2.5">Category</th>
                          <th className="py-2 px-2.5 w-28">Score</th>
                          <th className="py-2 px-2.5 w-36">Basis</th>
                          <th className="py-2 px-2.5">Reasoning</th>
                        </tr>
                      </thead>
                      <tbody>
                        {structured.scorecard.map((row) => (
                          <tr
                            key={row.category}
                            className="border-b border-dark-outline-variant/60 last:border-b-0"
                          >
                            <td className="py-2 px-2.5 font-semibold text-dark-on-surface">
                              {row.category}
                            </td>
                            <td className="py-2 px-2.5 font-mono tabular-nums">
                              {row.score !== null ? (
                                <span
                                  className={
                                    row.score >= 70
                                      ? 'text-dark-primary font-bold'
                                      : row.score >= 50
                                        ? 'text-dark-secondary font-bold'
                                        : 'text-dark-tertiary font-bold'
                                  }
                                >
                                  {row.score}/100
                                </span>
                              ) : (
                                <span className="text-dark-on-surface-variant">N/A</span>
                              )}
                            </td>
                            <td className="py-2 px-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                                  row.basis === 'data_derived'
                                    ? 'bg-[#12291E] text-dark-primary'
                                    : row.basis === 'ai_assessed'
                                      ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                                      : 'bg-dark-surface-dim text-dark-on-surface-variant'
                                }`}
                              >
                                {row.basis === 'data_derived'
                                  ? 'Data-Derived'
                                  : row.basis === 'ai_assessed'
                                    ? 'AI-Assessed'
                                    : 'Insufficient Data'}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 text-dark-on-surface-variant">
                              {row.reasoning}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 14-Section Tactical Analysis Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {(
                  [
                    ['1. Experiment Overview', structured.sections.executiveSummary],
                    ['2. Formation & Playstyle Details', structured.sections.formationOverview],
                    ['3. 10-Match Results Summary', structured.sections.tenMatchResultsAnalysis],
                    [
                      '4. Screenshot Extraction Summary',
                      structured.sections.screenshotExtractionSummary,
                    ],
                    ['5. Attacking Performance Analysis', structured.sections.attackingPerformance],
                    ['6. Defensive Performance Analysis', structured.sections.defensivePerformance],
                    [
                      '7. Midfield Performance Analysis',
                      structured.sections.midfieldPerformanceAnalysis,
                    ],
                    [
                      '8. Special Controls & Habits Analysis',
                      structured.sections.specialControlsAndHabitsAnalysis,
                    ],
                    [
                      '20-Zone Positional Play Summary',
                      structured.sections.positionalPlay20ZoneAnalysis,
                    ],
                    [
                      'Goals Scored vs Conceded Breakdown',
                      structured.sections.goalsScoredAndConcededAnalysis,
                    ],
                    [
                      'Player Performance Overview',
                      structured.sections.playerPerformanceReview,
                    ],
                    [
                      'Experiment Comparison Summary',
                      structured.sections.experimentComparisonSummary,
                    ],
                  ] as const
                ).map(([heading, content]) => (
                  <article
                    key={heading}
                    className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1"
                  >
                    <h4 className="font-headline text-label-lg text-dark-primary">{heading}</h4>
                    <p className="font-body text-body-sm text-dark-on-surface leading-relaxed">
                      {content}
                    </p>
                  </article>
                ))}
              </div>

              {/* 9. Match-by-Match Breakdown Table */}
              {structured.matchBreakdown && structured.matchBreakdown.length > 0 && (
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-dark-on-surface">
                    9. Match-by-Match Tactical Breakdown
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-body-sm">
                      <thead>
                        <tr className="border-b border-dark-outline-variant font-label text-[10px] text-dark-on-surface-variant uppercase">
                          <th className="py-1.5 px-2">Match</th>
                          <th className="py-1.5 px-2">Score</th>
                          <th className="py-1.5 px-2">Opponent</th>
                          <th className="py-1.5 px-2">Stats</th>
                          <th className="py-1.5 px-2">Assessment &amp; Observations</th>
                        </tr>
                      </thead>
                      <tbody>
                        {structured.matchBreakdown.map((m) => (
                          <tr
                            key={m.matchNumber}
                            className="border-b border-dark-outline-variant/60 last:border-b-0"
                          >
                            <td className="py-1.5 px-2 font-mono text-dark-primary">
                              M{m.matchNumber}
                            </td>
                            <td className="py-1.5 px-2 font-mono font-semibold">
                              {m.result} {m.scoreline}
                            </td>
                            <td className="py-1.5 px-2 text-dark-on-surface">
                              {m.opponent} ({m.opponentFormation})
                            </td>
                            <td className="py-1.5 px-2 font-mono text-[11px] text-dark-on-surface-variant">
                              {m.extractedStatsSummary}
                            </td>
                            <td className="py-1.5 px-2 text-dark-on-surface-variant">
                              <div>{m.assessment}</div>
                              {m.observation !== 'No observation recorded' && (
                                <div className="text-[11px] text-dark-secondary">
                                  &ldquo;{m.observation}&rdquo;
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 10. Interactive Graphs & Extracted Screenshot Charts */}
              <ExperimentGraphs block={block} />

              {/* 12. Weaknesses + Strengths */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-primary">Strengths</h4>
                  {structured.sections.strengths.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-secondary">
                    12. Major Tactical Weaknesses
                  </h4>
                  {structured.sections.weaknesses.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-tertiary">
                    Core Tactical Problems
                  </h4>
                  {structured.sections.keyTacticalProblems.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
              </div>

              {/* 13. Priority 1 / 2 / 3 Recommended Improvements */}
              {structured.priorityRecommendations &&
                structured.priorityRecommendations.length > 0 && (
                  <div className="flex flex-col gap-gutter-sm">
                    <h4 className="font-headline text-title-sm text-dark-on-surface">
                      13. Recommended Improvements (Priority 1–3)
                    </h4>
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-gutter-sm">
                      {structured.priorityRecommendations.map((rec, i) => (
                        <article
                          key={i}
                          className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1.5 text-body-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold ${
                                rec.priorityLevel === 1
                                  ? 'bg-dark-tertiary-container/40 text-dark-tertiary'
                                  : rec.priorityLevel === 2
                                    ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                                    : 'bg-dark-primary-container text-dark-on-primary-container'
                              }`}
                            >
                              Priority {rec.priorityLevel} · {rec.priorityLabel}
                            </span>
                          </div>
                          <h5 className="font-headline text-title-sm text-dark-on-surface">
                            {rec.title}
                          </h5>
                          <p>
                            <strong className="text-dark-primary">What to change:</strong>{' '}
                            {rec.whatToChange}
                          </p>
                          <p>
                            <strong className="text-dark-on-surface-variant">Why:</strong>{' '}
                            {rec.whyNeeded}
                          </p>
                          <p>
                            <strong className="text-dark-on-surface-variant">
                              Weakness addressed:
                            </strong>{' '}
                            {rec.weaknessAddressed}
                          </p>
                          <p>
                            <strong className="text-dark-primary">Expected upside:</strong>{' '}
                            {rec.expectedImprovement}
                          </p>
                          <p>
                            <strong className="text-dark-secondary">How to verify:</strong>{' '}
                            {rec.howToVerify}
                          </p>
                        </article>
                      ))}
                    </div>
                  </div>
                )}

              {/* 14. Final Verdict Checklist */}
              {structured.finalVerdictChecklist && (
                <div className="bg-[#12291E] border border-dark-primary/45 rounded-md p-gutter-md flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-dark-primary">
                    14. Final Verdict
                  </h4>
                  <p className="font-body text-body-md text-dark-on-surface font-medium">
                    {structured.sections.overallVerdict}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-body text-body-sm pt-1">
                    <div>
                      <strong className="text-dark-primary">Suitable for playstyle: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.suitableForPlaystyle}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-primary">Should continue using: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.shouldContinueUsing}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-secondary">Biggest weakness: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.biggestWeakness}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-primary">Test vs alternative: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.worthTestingAlternative}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
