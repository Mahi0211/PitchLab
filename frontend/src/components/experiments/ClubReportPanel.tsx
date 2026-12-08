import { useState } from 'react';
import { analyzeMatchBlock } from '../../api/blocksApi';
import type {
  ClubTacticalReport,
  MatchBlockDetail,
  MatchBlockListItem,
  TacticalAnalysisReport,
} from '../../types/formation';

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
    `## 1. Executive Summary\n${s.executiveSummary}`,
    `## 2. Formation & Team Instructions Overview\n${s.formationOverview}`,
    `## 3. 10-Match Results Summary\n${s.tenMatchResultsAnalysis}`,
    `## 4. Attacking Performance\n${s.attackingPerformance}`,
    `## 5. Defensive Performance\n${s.defensivePerformance}`,
    `## 6. 20-Zone Positional Play Analysis\n${s.positionalPlay20ZoneAnalysis}`,
    `## 7. Player Performance Review\n${s.playerPerformanceReview}`,
    `## 8. Goals Scored vs Conceded Analysis\n${s.goalsScoredAndConcededAnalysis}`,
    `## 9. Experiment Comparison Summary\n${s.experimentComparisonSummary}`,
    `## 10. Strengths\n${s.strengths.map((x) => `- ${x}`).join('\n')}`,
    `## 11. Weaknesses\n${s.weaknesses.map((x) => `- ${x}`).join('\n')}`,
    `## 12. Key Tactical Problems\n${s.keyTacticalProblems.map((x) => `- ${x}`).join('\n')}`,
    `## 13. Suggested Adjustments (6-Part Evidence Cards)\n${r.recommendations
      .map(
        (rec, i) =>
          `### ${i + 1}. [${rec.priority.toUpperCase()}] ${rec.title}\n- **What to Change:** ${rec.whatToChange}\n- **Why Needed:** ${rec.whyNeeded}\n- **Supporting Data:** ${rec.supportingEvidence}\n- **Affected Players/Zones:** ${rec.affectedPlayersAndZones}\n- **Expected Upside:** ${rec.expectedUpside}\n- **Potential Trade-Off:** ${rec.potentialTradeOff}`
      )
      .join('\n\n')}`,
    `## 14. Suggested Next Experiment & Verdict\n${s.suggestedNextExperiment}\n\n**Verdict:** ${s.overallVerdict}`,
    '',
    `### Evidence Provenance\n**Confirmed Stats:**\n${r.evidence.confirmedStats.map((x) => `- ${x}`).join('\n')}\n\n**User Observations:**\n${r.evidence.userObservations.map((x) => `- ${x}`).join('\n')}\n\n**AI Inferences:**\n${r.evidence.aiInferences.map((x) => `- ${x}`).join('\n')}`,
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
          : 'Unlocked Completed 10/10 Club Tactical Report'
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
              Club-Level Tactical Evaluation ({block.summary.matchesPlayed}/{block.targetMatches}{' '}
              Matches)
            </h3>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              {isCompleted
                ? 'All 10 matches logged. Final Club Tactical Report is unlocked.'
                : 'Matches 1–9 show interim trends. Complete 10/10 matches to unlock the full final report.'}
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
              Evaluation Focus (Optional)
            </span>
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g. Zone 7 transition defense & striker link-up"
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
                {generating ? 'Generating...' : 'Interim Preview'}
              </button>
            )}
            <button
              type="button"
              disabled={generating || !isCompleted}
              onClick={() => handleGenerate(false)}
              title={
                isCompleted
                  ? 'Generate completed 10/10 report'
                  : `Log ${block.targetMatches - block.summary.matchesPlayed} more match(es) to unlock`
              }
              className="px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold disabled:opacity-45"
            >
              {generating ? 'Analyzing...' : 'Generate 10/10 Final Report'}
            </button>
          </div>
        </div>
      </div>

      {!analysis ? (
        <div className="bg-dark-surface-dim border border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-sm text-dark-on-surface-variant">
          Log matches ({block.summary.matchesPlayed}/{block.targetMatches} done) and click{' '}
          <strong>{isCompleted ? 'Generate 10/10 Final Report' : 'Interim Preview'}</strong> to
          create your structured Club Tactical Report.
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {/* Status + Provider */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="px-2.5 py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container">
              Provider: {analysis.provider.toUpperCase()}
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
                    Confirmed Stats ({structured.evidence.confirmedStats.length})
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
                      AI Inferences (Correlation vs Causation)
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
                    Missing / Unverified Data Notices
                  </span>
                  {structured.evidence.missingDataWarnings.map((w, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {w}
                    </span>
                  ))}
                </div>
              )}

              {/* 14-Section Narrative Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {(
                  [
                    ['1. Executive Summary', structured.sections.executiveSummary],
                    ['2. Formation & Tactical Setup', structured.sections.formationOverview],
                    ['3. 10-Match Results Breakdown', structured.sections.tenMatchResultsAnalysis],
                    ['4. Attacking Performance', structured.sections.attackingPerformance],
                    ['5. Defensive Performance', structured.sections.defensivePerformance],
                    [
                      '6. 20-Zone Positional Play Analysis',
                      structured.sections.positionalPlay20ZoneAnalysis,
                    ],
                    ['7. Player Performance Review', structured.sections.playerPerformanceReview],
                    [
                      '8. Goals Scored & Conceded Analysis',
                      structured.sections.goalsScoredAndConcededAnalysis,
                    ],
                    [
                      '9. Experiment Comparison Summary',
                      structured.sections.experimentComparisonSummary,
                    ],
                    ['13. Suggested Next Experiment', structured.sections.suggestedNextExperiment],
                    ['14. Overall Verdict', structured.sections.overallVerdict],
                  ] as const
                ).map(([heading, content]) => (
                  <article
                    key={heading}
                    className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1"
                  >
                    <h4 className="font-headline text-label-lg text-dark-primary">{heading}</h4>
                    <p className="font-body text-body-sm text-dark-on-surface">{content}</p>
                  </article>
                ))}
              </div>

              {/* 10 / 11 / 12 Lists */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-primary">10. Strengths</h4>
                  {structured.sections.strengths.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-secondary">11. Weaknesses</h4>
                  {structured.sections.weaknesses.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-3 flex flex-col gap-1">
                  <h4 className="font-headline text-label-lg text-dark-tertiary">
                    12. Key Tactical Problems
                  </h4>
                  {structured.sections.keyTacticalProblems.map((item, i) => (
                    <span key={i} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
              </div>

              {/* 6-Part Recommendations */}
              <div className="flex flex-col gap-gutter-sm">
                <h4 className="font-headline text-title-sm text-dark-on-surface">
                  6-Part Evidenced Tactical Recommendations
                </h4>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-sm">
                  {structured.recommendations.map((rec, i) => (
                    <article
                      key={i}
                      className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-1.5 text-body-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="font-headline text-title-sm text-dark-on-surface">
                          {rec.title}
                        </h5>
                        <span
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] uppercase ${
                            rec.priority === 'high'
                              ? 'bg-dark-tertiary-container/40 text-dark-tertiary'
                              : rec.priority === 'medium'
                                ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                                : 'bg-dark-primary-container text-dark-on-primary-container'
                          }`}
                        >
                          {rec.priority} · Z{rec.targetZoneId}
                        </span>
                      </div>
                      <p>
                        <strong className="text-dark-primary">1. What to change:</strong>{' '}
                        {rec.whatToChange}
                      </p>
                      <p>
                        <strong className="text-dark-on-surface-variant">2. Why needed:</strong>{' '}
                        {rec.whyNeeded}
                      </p>
                      <p>
                        <strong className="text-dark-on-surface-variant">3. Supporting data:</strong>{' '}
                        {rec.supportingEvidence}
                      </p>
                      <p>
                        <strong className="text-dark-on-surface-variant">
                          4. Players &amp; zones:
                        </strong>{' '}
                        {rec.affectedPlayersAndZones} ({rec.recommendedRoles.join(', ')})
                      </p>
                      <p>
                        <strong className="text-dark-primary">5. Expected upside:</strong>{' '}
                        {rec.expectedUpside}
                      </p>
                      <p>
                        <strong className="text-dark-secondary">6. Potential trade-off:</strong>{' '}
                        {rec.potentialTradeOff}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
