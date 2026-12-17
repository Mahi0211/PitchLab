import { useEffect, useState } from 'react';
import {
  createAiPrompt,
  deleteAiPrompt,
  fetchAiPrompts,
  updateAiPrompt,
} from '../../api/analyticsApi';
import { analyzeMatchBlock } from '../../api/blocksApi';
import type {
  AiPromptProfile,
  ClubTacticalReport,
  MatchBlockDetail,
  MatchBlockListItem,
  TacticalAnalysisReport,
} from '../../types/formation';
import { ExperimentGraphs } from './ExperimentGraphs';
import { MarkdownReportRenderer } from './MarkdownReportRenderer';
import { AiCoachDrawer } from './AiCoachDrawer';

const MAX_PROMPT_CHARS = 65000;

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
    return `# ${block.name} — Tactical Coaching Report\n\n${report.summary}\n`;
  }

  return [
    `# ${block.name} — eFootball Tactical Coaching Report`,
    `**Formation:** ${block.formationName} · **Playstyle:** ${block.teamTactics.teamPlaystyle} · **Prompt:** ${r.promptUsedName ?? 'Default'}`,
    r.customPromptResponse ? r.customPromptResponse : `## Executive Verdict\n${r.sections.overallVerdict}`,
    r.priorityRecommendations.length > 0
      ? `## Priority Action Plan\n${r.priorityRecommendations
          .map(
            (rec) =>
              `### Priority ${rec.priorityLevel} (${rec.priorityLabel}): ${rec.title}\n- **Change:** ${rec.whatToChange}\n- **Why:** ${rec.whyNeeded}\n- **Upside:** ${rec.expectedImprovement}\n- **Verify:** ${rec.howToVerify}`
          )
          .join('\n\n')}`
      : '',
    `## Final Verdict\n- **Suitable for Playstyle:** ${r.finalVerdictChecklist.suitableForPlaystyle}\n- **Continue Using:** ${r.finalVerdictChecklist.shouldContinueUsing}\n- **Primary Weakness:** ${r.finalVerdictChecklist.biggestWeakness}\n- **Next Test:** ${r.finalVerdictChecklist.worthTestingAlternative}`,
    r.scorecard.length > 0
      ? `## Formation Suitability Scorecard\n| Category | Score | Reasoning |\n|---|---|---|\n${r.scorecard
          .map(
            (c) =>
              `| ${c.category} | ${c.score !== null ? `${c.score}/100` : 'N/A'} | ${c.reasoning} |`
          )
          .join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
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
  const [showCharts, setShowCharts] = useState(false);

  // Prompt Training Studio state
  const [showPromptTrainer, setShowPromptTrainer] = useState(false);
  const [prompts, setPrompts] = useState<AiPromptProfile[]>([]);
  const [selectedPromptId, setSelectedPromptId] = useState<string>('default-pitchlab-analyst');
  const [promptNameDraft, setPromptNameDraft] = useState('');
  const [promptBodyDraft, setPromptBodyDraft] = useState('');
  const [savingPrompt, setSavingPrompt] = useState(false);

  useEffect(() => {
    let active = true;
    fetchAiPrompts()
      .then((list) => {
        if (!active || list.length === 0) return;
        setPrompts(list);
        const firstCustom = list.find((p) => !p.isDefault);
        const initial = firstCustom ?? list[0];
        setSelectedPromptId(initial.id);
        setPromptNameDraft(initial.isDefault ? 'My Custom Tactical Analyst Prompt' : initial.name);
        setPromptBodyDraft(initial.systemPrompt);
      })
      .catch(() => {
        // Offline / preview fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedPromptObj = prompts.find((p) => p.id === selectedPromptId);
  const isNewDraftMode = selectedPromptId === '__new__';
  const promptCharCount = promptBodyDraft.length;
  const promptLineCount = promptBodyDraft ? promptBodyDraft.split(/\r\n|\r|\n/).length : 0;
  const promptOverLimit = promptCharCount > MAX_PROMPT_CHARS;

  const handleSelectPrompt = (id: string) => {
    setSelectedPromptId(id);
    if (id === '__new__') {
      setPromptNameDraft('My 500-Line Analyst Prompt');
      setPromptBodyDraft('');
      return;
    }
    const found = prompts.find((p) => p.id === id);
    if (found) {
      setPromptNameDraft(found.isDefault ? 'My Custom Tactical Analyst Prompt' : found.name);
      setPromptBodyDraft(found.systemPrompt);
    }
  };

  const handleNewBlankPrompt = () => {
    setSelectedPromptId('__new__');
    setPromptNameDraft('My Custom Analyst Prompt');
    setPromptBodyDraft('');
  };

  const handleSavePrompt = async () => {
    const cleanName = promptNameDraft.trim() || 'Custom eFootball Analyst Prompt';
    const cleanBody = promptBodyDraft.trim();
    if (cleanBody.length < 10) {
      onNotify('Enter at least 10 characters for your AI training prompt');
      return;
    }
    if (cleanBody.length > MAX_PROMPT_CHARS) {
      onNotify(`Prompt exceeds ${MAX_PROMPT_CHARS.toLocaleString()} character limit`);
      return;
    }
    setSavingPrompt(true);
    try {
      let saved: AiPromptProfile;
      if (selectedPromptObj && !selectedPromptObj.isDefault && !isNewDraftMode) {
        saved = await updateAiPrompt(selectedPromptObj.id, {
          name: cleanName,
          systemPrompt: cleanBody,
        });
        setPrompts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      } else {
        saved = await createAiPrompt({ name: cleanName, systemPrompt: cleanBody });
        setPrompts((prev) =>
          prev.length > 0
            ? [prev[0], saved, ...prev.slice(1).filter((p) => !p.isDefault || p.id !== prev[0].id)]
            : [saved]
        );
        setSelectedPromptId(saved.id);
      }
      onNotify(`Saved AI prompt profile "${saved.name}" — ready for reports.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save prompt');
    } finally {
      setSavingPrompt(false);
    }
  };

  const handleDeletePrompt = async () => {
    if (!selectedPromptObj || selectedPromptObj.isDefault) return;
    try {
      await deleteAiPrompt(selectedPromptObj.id);
      const nextList = prompts.filter((p) => p.id !== selectedPromptObj.id);
      setPrompts(nextList);
      const fallback = nextList[0];
      if (fallback) {
        setSelectedPromptId(fallback.id);
        setPromptNameDraft('My Custom Tactical Analyst Prompt');
        setPromptBodyDraft(fallback.systemPrompt);
      }
      onNotify(`Deleted prompt "${selectedPromptObj.name}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete prompt');
    }
  };

  const isCompleted = block.summary.matchesPlayed >= block.targetMatches;
  const otherBlocks = allBlocks.filter((b) => b.id !== block.id);
  const analysis = block.latestAnalysis;
  const structured: ClubTacticalReport | null = analysis?.structuredReport ?? null;

  const handleGenerate = async (preliminary: boolean) => {
    if (promptOverLimit) {
      onNotify(`Prompt exceeds ${MAX_PROMPT_CHARS.toLocaleString()} characters — shorten slightly and retry.`);
      return;
    }
    setGenerating(true);
    try {
      const report = await analyzeMatchBlock(block.id, {
        previousBlockId: previousBlockId || undefined,
        focus: focus.trim() || undefined,
        preliminary,
        customPrompt: promptBodyDraft.trim() || undefined,
        promptId: isNewDraftMode ? undefined : selectedPromptId,
        promptName:
          isNewDraftMode || (selectedPromptObj && !selectedPromptObj.isDefault)
            ? promptNameDraft.trim() || selectedPromptObj?.name || 'Custom Trained Prompt'
            : promptBodyDraft.trim() &&
                selectedPromptObj?.isDefault &&
                promptBodyDraft.trim() !== selectedPromptObj.systemPrompt
              ? promptNameDraft.trim() || 'Edited Custom Prompt'
              : selectedPromptObj?.name,
      });
      onBlockUpdated({
        ...block,
        latestAnalysis: report,
      });
      onNotify(
        report.provider === 'gemini'
          ? `Generated report with Gemini (${report.modelUsed ?? 'gemini'})`
          : `Report generated with fallback (${report.providerReason ?? 'check Gemini settings'})`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to generate tactical report');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section
      className={`flex flex-col gap-gutter-md ${analysis ? 'pb-20' : ''}`}
    >
      {/* Control Header */}
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-title-sm text-dark-on-surface">
              Executive AI Tactical Report ({block.summary.matchesPlayed}/{block.targetMatches} Matches ·{' '}
              {block.screenshots.length}/6 Screens)
            </h3>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              High-signal coaching diagnosis &amp; actionable adjustments — zero raw table repetition.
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

        <div className="grid grid-cols-1 md:grid-cols-[230px_minmax(0,1fr)_auto] gap-gutter-sm items-end">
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
              Specific Question / Focus (Optional)
            </span>
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g. Why did my defence collapse in the last 5 games?"
              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPromptTrainer((prev) => !prev)}
              className={`px-3 py-1.5 rounded border font-label text-label-sm ${
                showPromptTrainer
                  ? 'bg-[#12291E] border-dark-primary text-dark-primary font-semibold'
                  : 'bg-dark-surface-container-high border-dark-outline-variant text-dark-on-surface'
              }`}
            >
              {showPromptTrainer ? 'Hide AI Prompt Trainer' : 'Train AI Prompt'}
            </button>
            {!isCompleted && (
              <button
                type="button"
                disabled={generating || block.summary.matchesPlayed === 0 || promptOverLimit}
                onClick={() => handleGenerate(true)}
                className="px-3 py-1.5 rounded bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm font-semibold disabled:opacity-50"
              >
                {generating ? 'Synthesizing...' : 'Interim Preview'}
              </button>
            )}
            <button
              type="button"
              disabled={generating || !isCompleted || promptOverLimit}
              onClick={() => handleGenerate(false)}
              title={
                isCompleted
                  ? 'Generate or regenerate tactical coaching report'
                  : `Log ${block.targetMatches - block.summary.matchesPlayed} more match(es) to unlock`
              }
              className="px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold disabled:opacity-45"
            >
              {generating
                ? 'Generating Report...'
                : analysis && isCompleted
                  ? 'Regenerate Report'
                  : 'Generate 10/10 Report'}
            </button>
          </div>
        </div>

        {/* AI Analyst Prompt Training Drawer */}
        {showPromptTrainer && (
          <div className="border-t border-dark-outline-variant pt-gutter-sm mt-1 flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-headline text-label-lg text-dark-primary">
                  Custom AI Analyst Training Prompt (Supports 500+ Lines)
                </span>
                <span className="font-body text-[11px] text-dark-on-surface-variant">
                  Paste your full coaching prompt below (up to 65,000 characters). Whatever is in this box
                  is automatically sent to Gemini when you click Generate or Regenerate Report.
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={selectedPromptId}
                  onChange={(e) => handleSelectPrompt(e.target.value)}
                  className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1 font-body text-[12px] text-dark-on-surface"
                >
                  {prompts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {isNewDraftMode && <option value="__new__">New Unsaved Profile</option>}
                </select>
                <button
                  type="button"
                  onClick={handleNewBlankPrompt}
                  className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-[11px] text-dark-on-surface"
                >
                  + New Blank
                </button>
                {selectedPromptObj && !selectedPromptObj.isDefault && !isNewDraftMode && (
                  <button
                    type="button"
                    onClick={handleDeletePrompt}
                    className="px-2 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-[11px] text-dark-error"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[260px_minmax(0,1fr)_auto] gap-2 items-center">
              <input
                type="text"
                value={promptNameDraft}
                onChange={(e) => setPromptNameDraft(e.target.value)}
                placeholder="Prompt profile name"
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              />
              <span
                className={`font-mono text-[11px] ${
                  promptOverLimit
                    ? 'text-dark-error font-semibold'
                    : promptCharCount > MAX_PROMPT_CHARS * 0.85
                      ? 'text-dark-secondary'
                      : 'text-dark-on-surface-variant'
                }`}
              >
                {promptLineCount.toLocaleString()} lines · {promptCharCount.toLocaleString()} /{' '}
                {MAX_PROMPT_CHARS.toLocaleString()} chars
              </span>
              <button
                type="button"
                disabled={savingPrompt || promptOverLimit}
                onClick={handleSavePrompt}
                className="px-3 py-1.5 rounded bg-dark-primary-container border border-dark-primary/40 text-dark-on-primary-container font-label text-label-sm font-semibold disabled:opacity-50"
              >
                {savingPrompt
                  ? 'Saving...'
                  : selectedPromptObj && !selectedPromptObj.isDefault && !isNewDraftMode
                    ? 'Update Prompt Profile'
                    : 'Save As Custom Profile'}
              </button>
            </div>

            <textarea
              rows={12}
              value={promptBodyDraft}
              onChange={(e) => setPromptBodyDraft(e.target.value)}
              placeholder="Paste your 500+ line tactical analyst system prompt here..."
              className={`w-full bg-dark-surface-dim border rounded p-3 font-mono text-[12px] text-dark-on-surface leading-relaxed resize-y min-h-[240px] focus:ring-1 ${
                promptOverLimit
                  ? 'border-dark-error focus:border-dark-error focus:ring-dark-error'
                  : 'border-dark-outline-variant focus:border-dark-primary focus:ring-dark-primary'
              }`}
            />
          </div>
        )}
      </div>

      {!analysis ? (
        <div className="bg-dark-surface-dim border border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-sm text-dark-on-surface-variant">
          Your {block.summary.matchesPlayed}/{block.targetMatches} match results and{' '}
          {block.screenshots.length} uploaded Analysis screenshot(s) are ready. Click{' '}
          <strong>{isCompleted ? 'Generate 10/10 Report' : 'Interim Preview'}</strong> above (or open{' '}
          <strong>Train AI Prompt</strong> to paste your custom prompt).
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {/* Status Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full ${
                  analysis.provider === 'gemini'
                    ? 'bg-[#12291E] border border-dark-primary/40 text-dark-primary'
                    : 'bg-dark-secondary-container text-dark-on-secondary-container'
                }`}
              >
                Analyst Engine: {analysis.provider.toUpperCase()}
                {analysis.modelUsed ? ` (${analysis.modelUsed})` : ''}
              </span>
              {structured?.promptUsedName && (
                <span className="px-2.5 py-0.5 rounded-full bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface">
                  Prompt: {structured.promptUsedName}
                </span>
              )}
              <span className="text-dark-on-surface-variant">
                {new Date(analysis.createdAt).toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowCharts((prev) => !prev)}
              className="px-2.5 py-1 rounded bg-dark-surface-container border border-dark-outline-variant font-label text-[11px] text-dark-on-surface-variant hover:text-dark-on-surface"
            >
              {showCharts ? 'Hide Visual Charts' : 'Show Visual Charts & Graphs'}
            </button>
          </div>

          {analysis.provider === 'heuristic' && analysis.providerReason && (
            <div className="bg-dark-tertiary-container/30 border border-dark-tertiary/50 rounded p-3 font-body text-body-sm text-dark-on-surface">
              <strong className="text-dark-tertiary">Gemini Fallback Notice:</strong>{' '}
              {analysis.providerReason}
            </div>
          )}

          {structured &&
            block.screenshots.length < 6 &&
            structured.evidence.missingDataWarnings.length > 0 && (
              <div className="bg-dark-secondary-container/25 border border-[#6E4B14] rounded px-3 py-2 font-body text-[12px] text-dark-on-secondary-container">
                <strong>Incomplete Screen Coverage ({block.screenshots.length}/6):</strong>{' '}
                {structured.evidence.missingDataWarnings[0]}
              </div>
            )}

          {/* Optional Collapsible Charts */}
          {showCharts && <ExperimentGraphs block={block} />}

          {/* Hero Report Content */}
          {structured?.customPromptResponse ? (
            <article className="bg-dark-surface-container border border-dark-primary/35 rounded-md p-gutter-lg flex flex-col gap-3 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dark-outline-variant pb-2">
                <h4 className="font-headline text-title-md text-dark-primary">
                  Tactical Assessment · {structured.promptUsedName ?? 'Trained Prompt'}
                </h4>
                <span className="font-mono text-[10px] text-dark-primary uppercase tracking-wider">
                  Synthesized Insights
                </span>
              </div>
              <MarkdownReportRenderer content={structured.customPromptResponse} />
            </article>
          ) : (
            <article className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-3">
              <h4 className="font-headline text-title-sm text-dark-primary">
                Executive Tactical Summary
              </h4>
              <p className="font-body text-body-md text-dark-on-surface leading-relaxed">
                {analysis.summary}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm pt-2 border-t border-dark-outline-variant/60">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-dark-primary font-semibold">
                    Key Strengths
                  </span>
                  {(structured?.sections.strengths ?? analysis.strengths).map((item, idx) => (
                    <span key={idx} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-dark-secondary font-semibold">
                    Primary Vulnerabilities
                  </span>
                  {(structured?.sections.weaknesses ?? analysis.weaknesses).map((item, idx) => (
                    <span key={idx} className="font-body text-body-sm text-dark-on-surface">
                      • {item}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          )}

          {structured && (
            <>
              {/* Final Verdict Decision Card */}
              {structured.finalVerdictChecklist && (
                <div className="bg-[#10241A] border border-dark-primary/40 rounded-md p-gutter-md flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-headline text-title-sm text-dark-primary">Final Verdict</h4>
                    {structured.scorecard.find((s) => s.category === 'Overall Formation Suitability')
                      ?.score !== null && (
                      <span className="px-2.5 py-0.5 rounded-full bg-dark-primary text-dark-on-primary font-mono text-[12px] font-bold">
                        Overall Suitability:{' '}
                        {
                          structured.scorecard.find(
                            (s) => s.category === 'Overall Formation Suitability'
                          )?.score
                        }
                        /100
                      </span>
                    )}
                  </div>
                  <p className="font-body text-body-md text-dark-on-surface font-medium">
                    {structured.sections.overallVerdict}
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-body text-body-sm pt-1 border-t border-dark-primary/20">
                    <div>
                      <strong className="text-dark-primary">Playstyle Fit: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.suitableForPlaystyle}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-primary">Continue Using: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.shouldContinueUsing}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-secondary">Core Bottleneck: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.biggestWeakness}
                      </span>
                    </div>
                    <div>
                      <strong className="text-dark-primary">Next Experiment: </strong>
                      <span className="text-dark-on-surface">
                        {structured.finalVerdictChecklist.worthTestingAlternative}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Priority 1 / 2 / 3 Action Plan */}
              {structured.priorityRecommendations &&
                structured.priorityRecommendations.length > 0 && (
                  <div className="flex flex-col gap-gutter-sm">
                    <h4 className="font-headline text-title-sm text-dark-on-surface">
                      Priority Tactical Adjustments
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
                            <strong className="text-dark-primary">Change:</strong> {rec.whatToChange}
                          </p>
                          <p>
                            <strong className="text-dark-on-surface-variant">Why:</strong>{' '}
                            {rec.whyNeeded}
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

              {/* Compact Suitability Scorecard */}
              {structured.scorecard && structured.scorecard.length > 0 && (
                <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-2">
                  <h4 className="font-headline text-title-sm text-dark-on-surface">
                    Formation Suitability Scorecard
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-body-sm">
                      <thead>
                        <tr className="border-b border-dark-outline-variant font-label text-[10px] text-dark-on-surface-variant uppercase">
                          <th className="py-2 px-2.5">Category</th>
                          <th className="py-2 px-2.5 w-24">Score</th>
                          <th className="py-2 px-2.5">Takeaway</th>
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
            </>
          )}
        </div>
      )}

      {/* Floating Interactive AI Coach Assistant (unlocks once report is generated) */}
      {analysis && <AiCoachDrawer block={block} onNotify={onNotify} />}
    </section>
  );
}
