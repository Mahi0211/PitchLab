import { useState } from 'react';
import {
  extractBlockScreenshots,
  getScreenshotImageUrl,
  updateBlockScreenshot,
  uploadBlockScreenshots,
} from '../../api/blocksApi';
import type {
  BlockScreenshotRecord,
  ExtractedScreenshotEntry,
  MatchBlockDetail,
  ScreenshotScope,
  ScreenshotScreenType,
} from '../../types/formation';

interface ScreenshotWorkbenchProps {
  block: MatchBlockDetail;
  onBlockUpdated: (next: MatchBlockDetail) => void;
  onNotify: (message: string) => void;
}

const SCREEN_TYPE_OPTIONS: Array<{ value: ScreenshotScreenType; label: string; title: string }> = [
  {
    value: 'dribbling',
    label: '1/6 · Dribbling (Command Usage %)',
    title: 'Dribbling — Command Usage (Last 10 Matches)',
  },
  {
    value: 'defending',
    label: '2/6 · Defending (Command Usage %)',
    title: 'Defending — Defensive Command Usage (Last 10 Matches)',
  },
  {
    value: 'shooting',
    label: '3/6 · Shooting (Command Usage %)',
    title: 'Shooting — Command Usage (Last 10 Matches)',
  },
  {
    value: 'goal_type',
    label: '4/6 · Goal Type (Scoring Ratio %)',
    title: 'Goal Type — Scoring Ratio (Last 10 Matches)',
  },
  {
    value: 'passing',
    label: '5/6 · Passing (Command Usage %)',
    title: 'Passing — Command Usage (Last 10 Matches)',
  },
  {
    value: 'special_controls',
    label: '6/6 · Special Controls (Avg / Match)',
    title: 'Special Controls — Avg Usage (Last 10 Matches)',
  },
  {
    value: 'conceded_goal_type',
    label: 'Extra · Goals Conceded Type Ratio (%)',
    title: 'Goals Conceded Type Ratio',
  },
  {
    value: 'heatmap_zones',
    label: 'Extra · Attacking / Action Areas (%)',
    title: 'Attacking / Action Areas',
  },
  {
    value: 'match_record',
    label: 'Extra · Match Record / Results',
    title: 'Match Record Summary',
  },
  {
    value: 'player_ratings',
    label: 'Extra · Player Ratings',
    title: 'Player Ratings',
  },
  {
    value: 'unknown',
    label: 'Unclassified',
    title: 'Pending eFootball Screen Classification',
  },
];

const QUICK_SIX_SCREENS: ScreenshotScreenType[] = [
  'dribbling',
  'defending',
  'shooting',
  'goal_type',
  'passing',
  'special_controls',
];

const CATEGORY_TEMPLATES: Partial<Record<ScreenshotScreenType, ExtractedScreenshotEntry[]>> = {
  dribbling: [
    { key: 'normalDribblePct', label: 'Normal', value: null, unit: '%' },
    { key: 'dashDribblePct', label: 'Dash', value: null, unit: '%' },
    { key: 'finesseDribblePct', label: 'Finesse Dribble', value: null, unit: '%' },
    { key: 'neutralDribblePct', label: 'Neutral', value: null, unit: '%' },
  ],
  defending: [
    { key: 'pressurePct', label: 'Pressure', value: null, unit: '%' },
    { key: 'matchUpPct', label: 'Match-up', value: null, unit: '%' },
    { key: 'movePct', label: 'Move', value: null, unit: '%' },
  ],
  shooting: [
    { key: 'normalShotPct', label: 'Normal', value: null, unit: '%' },
    { key: 'controlledShotPct', label: 'Controlled Shot', value: null, unit: '%' },
    { key: 'chipShotPct', label: 'Chip Shot', value: null, unit: '%' },
    { key: 'stunningShotPct', label: 'Stunning Shot', value: null, unit: '%' },
  ],
  goal_type: [
    { key: 'lowThroughBallPct', label: 'Low Through Ball', value: null, unit: '%' },
    { key: 'chippedThroughBallPct', label: 'Chipped Through Ball', value: null, unit: '%' },
    { key: 'crossPct', label: 'Cross', value: null, unit: '%' },
    { key: 'lowCrossPct', label: 'Low Cross', value: null, unit: '%' },
    { key: 'lowPassPct', label: 'Low Pass', value: null, unit: '%' },
    { key: 'dribblingGoalPct', label: 'Dribbling', value: null, unit: '%' },
    { key: 'setPiecePct', label: 'Set Piece', value: null, unit: '%' },
    { key: 'rightAfterStealingPct', label: 'Right After Stealing', value: null, unit: '%' },
    { key: 'reboundPct', label: 'Rebound', value: null, unit: '%' },
    { key: 'othersPct', label: 'Others', value: null, unit: '%' },
  ],
  passing: [
    { key: 'lowPassUsagePct', label: 'Low Pass', value: null, unit: '%' },
    { key: 'loftedPassUsagePct', label: 'Lofted Pass', value: null, unit: '%' },
    { key: 'lowThroughBallUsagePct', label: 'Low Through Ball', value: null, unit: '%' },
    { key: 'chippedThroughBallUsagePct', label: 'Chipped Through Ball', value: null, unit: '%' },
    { key: 'lowCrossUsagePct', label: 'Low Cross', value: null, unit: '%' },
    { key: 'crossUsagePct', label: 'Cross', value: null, unit: '%' },
  ],
  special_controls: [
    { key: 'callForPressure', label: 'Call for Pressure', value: null, unit: 'avg' },
    { key: 'cursorChange', label: 'Cursor Change', value: null, unit: 'avg' },
    { key: 'oneTwoPassForwards', label: '1-2 Pass (Forwards)', value: null, unit: 'avg' },
    { key: 'bringOutGk', label: 'Bring Out the GK', value: null, unit: 'avg' },
  ],
  conceded_goal_type: [
    { key: 'lowThroughBallPct', label: 'Low Through Ball', value: null, unit: '%' },
    { key: 'crossPct', label: 'Cross', value: null, unit: '%' },
    { key: 'lowPassPct', label: 'Low Pass', value: null, unit: '%' },
    { key: 'setPiecePct', label: 'Set Piece', value: null, unit: '%' },
    { key: 'reboundPct', label: 'Rebound', value: null, unit: '%' },
  ],
  heatmap_zones: [
    { key: 'leftAttackPct', label: 'Left Side', value: null, unit: '%' },
    { key: 'centerAttackPct', label: 'Center', value: null, unit: '%' },
    { key: 'rightAttackPct', label: 'Right Side', value: null, unit: '%' },
  ],
  match_record: [
    { key: 'wins', label: 'Wins', value: null, unit: 'matches' },
    { key: 'draws', label: 'Draws', value: null, unit: 'matches' },
    { key: 'losses', label: 'Losses', value: null, unit: 'matches' },
    { key: 'goalsFor', label: 'Goals For', value: null, unit: 'goals' },
    { key: 'goalsAgainst', label: 'Goals Against', value: null, unit: 'goals' },
  ],
  player_ratings: [
    { key: 'avgRating', label: 'Average Player Rating', value: null, unit: 'rating' },
  ],
};

function deriveEntriesFromShot(shot: BlockScreenshotRecord): ExtractedScreenshotEntry[] {
  if (shot.entries.length > 0) return shot.entries;
  if (shot.extractedMetrics && Object.keys(shot.extractedMetrics).length > 0) {
    return Object.entries(shot.extractedMetrics)
      .filter(([k]) => k !== 'screenHint')
      .map(([key, val]) => ({
        key,
        label: key,
        value: typeof val === 'number' || typeof val === 'string' ? val : null,
      }));
  }
  return CATEGORY_TEMPLATES[shot.screenType]?.map((t) => ({ ...t })) ?? [];
}

function ScreenshotCard({
  blockId,
  shot,
  onBlockUpdated,
  onNotify,
}: {
  blockId: string;
  shot: BlockScreenshotRecord;
  onBlockUpdated: (next: MatchBlockDetail) => void;
  onNotify: (message: string) => void;
}) {
  const [screenType, setScreenType] = useState<ScreenshotScreenType>(shot.screenType);
  const [screenTitle, setScreenTitle] = useState<string>(shot.screenTitle);
  const [scope, setScope] = useState<ScreenshotScope>(shot.scope ?? 'last_10_matches');
  const [matchNumber, setMatchNumber] = useState<string>(
    shot.matchNumber ? String(shot.matchNumber) : ''
  );
  const [entries, setEntries] = useState<ExtractedScreenshotEntry[]>(() =>
    deriveEntriesFromShot(shot)
  );
  const [saving, setSaving] = useState(false);
  const [extractingOne, setExtractingOne] = useState(false);
  const [newRowLabel, setNewRowLabel] = useState('');
  const [newRowUnit, setNewRowUnit] = useState('%');

  const hasUncertain = entries.some((e) => e.uncertain);

  const handleCategoryChange = (nextType: ScreenshotScreenType) => {
    setScreenType(nextType);
    const opt = SCREEN_TYPE_OPTIONS.find((o) => o.value === nextType);
    if (opt) setScreenTitle(opt.title);
    const tpl = CATEGORY_TEMPLATES[nextType];
    if (tpl && (entries.length === 0 || entries.every((e) => e.value === null))) {
      setEntries(tpl.map((item) => ({ ...item })));
    }
  };

  const handleReExtract = async () => {
    setExtractingOne(true);
    try {
      const res = await extractBlockScreenshots(blockId, shot.id);
      if (res.block) onBlockUpdated(res.block);
      onNotify(`Re-scanned Slot #${shot.slotIndex} with AI Vision`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to extract screenshot');
    } finally {
      setExtractingOne(false);
    }
  };

  const handleAddCustomRow = () => {
    const label = newRowLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+(.)/g, (_, c: string) => c.toUpperCase())
      .replace(/[^a-z0-9]/gi, '');
    setEntries((prev) => [
      ...prev,
      {
        key: key || `metric${prev.length + 1}`,
        label,
        value: null,
        unit: newRowUnit.trim() || undefined,
      },
    ]);
    setNewRowLabel('');
  };

  const handleSave = async (confirm: boolean) => {
    if (confirm && screenType === 'unknown') {
      onNotify('Select an eFootball Analysis screen category before marking verified');
      return;
    }
    if (confirm && hasUncertain) {
      onNotify('Resolve all "Uncertain" rows before confirming verification');
      return;
    }
    setSaving(true);
    try {
      const cleanMatchNum =
        scope === 'single_match' && Number(matchNumber) >= 1 ? Number(matchNumber) : null;
      const res = await updateBlockScreenshot(blockId, shot.id, {
        screenType,
        screenTitle: screenTitle || undefined,
        scope,
        matchNumber: cleanMatchNum,
        entries,
        userConfirmed: confirm,
      });
      if (res.block) {
        onBlockUpdated(res.block);
      }
      onNotify(
        confirm
          ? `Confirmed Slot #${shot.slotIndex} (${screenTitle || screenType})`
          : `Saved draft metrics for Slot #${shot.slotIndex}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save screenshot verification');
    } finally {
      setSaving(false);
    }
  };

  const imageUrl = getScreenshotImageUrl(blockId, shot.id);
  const displayTitle =
    screenTitle && screenTitle !== 'Pending eFootball Screen Classification'
      ? screenTitle
      : SCREEN_TYPE_OPTIONS.find((o) => o.value === screenType)?.title ?? shot.originalFilename;

  return (
    <article className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-dark-outline-variant pb-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-dark-surface-container-high font-mono text-[11px] text-dark-primary">
            Slot #{shot.slotIndex}
          </span>
          <span className="font-headline text-title-sm text-dark-on-surface truncate">
            {displayTitle}
          </span>
          <span className="font-mono text-[11px] text-dark-on-surface-variant">
            {shot.originalFilename} · {Math.round(shot.sizeBytes / 1024)} KB
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {shot.confidence && (
            <span
              className={`px-2 py-0.5 rounded-full font-mono text-[10px] uppercase ${
                shot.confidence === 'high'
                  ? 'bg-[#12291E] text-dark-primary border border-dark-primary/40'
                  : shot.confidence === 'medium'
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                    : 'bg-dark-tertiary-container/40 text-dark-tertiary'
              }`}
            >
              {shot.confidence} conf
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full font-label text-[10px] ${
              shot.userConfirmed
                ? 'bg-dark-primary text-dark-on-primary font-semibold'
                : 'bg-dark-surface-dim border border-dark-outline-variant text-dark-on-surface-variant'
            }`}
          >
            {shot.userConfirmed ? 'Verified' : 'Awaiting Review'}
          </span>
          <button
            type="button"
            disabled={extractingOne}
            onClick={handleReExtract}
            title="Re-run AI Vision extraction on this screenshot"
            className="px-2 py-0.5 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-[10px] text-dark-on-surface hover:bg-dark-surface-bright"
          >
            {extractingOne ? 'Reading...' : 'Re-Scan AI'}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-gutter-md items-start">
        <div className="flex flex-col gap-2">
          <a
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            title="Open full-size uploaded eFootball screenshot"
            className="block rounded border border-dark-outline-variant overflow-hidden bg-dark-surface-dim"
          >
            <img
              src={imageUrl}
              alt={`Slot ${shot.slotIndex} eFootball screenshot`}
              className="w-full h-36 object-cover hover:opacity-90 transition-opacity"
            />
          </a>

          <label className="flex flex-col gap-1">
            <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
              Analysis Screen Category
            </span>
            <select
              value={screenType}
              onChange={(e) => handleCategoryChange(e.target.value as ScreenshotScreenType)}
              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-body text-body-sm text-dark-on-surface"
            >
              {SCREEN_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
                Dataset Scope
              </span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ScreenshotScope)}
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-body text-[11px] text-dark-on-surface"
              >
                <option value="last_10_matches">10-Match Summary</option>
                <option value="single_match">Single Match</option>
              </select>
            </label>
            {scope === 'single_match' && (
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
                  Match #
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={matchNumber}
                  onChange={(e) => setMatchNumber(e.target.value)}
                  placeholder="1"
                  className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-mono text-[11px] text-dark-on-surface"
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] text-dark-on-primary-container uppercase">
              Your Extracted Metrics ({entries.length})
            </span>
            {screenType !== 'unknown' && CATEGORY_TEMPLATES[screenType] && (
              <button
                type="button"
                onClick={() =>
                  setEntries(CATEGORY_TEMPLATES[screenType]!.map((t) => ({ ...t })))
                }
                className="font-mono text-[10px] text-dark-secondary hover:underline"
              >
                Reset to {screenType.replace(/_/g, ' ')} rows
              </button>
            )}
          </div>

          {entries.length === 0 ? (
            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-3 flex flex-col gap-2">
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Quick-pick the matching eFootball Analysis page to load its exact fields (or click{' '}
                <strong>Re-Scan AI</strong>):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SIX_SCREENS.map((typeKey, idx) => (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => handleCategoryChange(typeKey)}
                    className="px-2.5 py-1 rounded bg-dark-surface-container border border-dark-outline-variant hover:border-dark-primary font-label text-[11px] text-dark-on-surface"
                  >
                    {idx + 1}. {typeKey.replace(/_/g, ' ')}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto border border-dark-outline-variant rounded">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="bg-dark-surface-dim border-b border-dark-outline-variant font-label text-[10px] text-dark-on-surface-variant uppercase">
                    <th className="py-1.5 px-2.5">Metric</th>
                    <th className="py-1.5 px-2.5 w-24">Your Value</th>
                    <th className="py-1.5 px-2 w-14">Unit</th>
                    <th className="py-1.5 px-2.5">Div. 4–1 Bar Context</th>
                    <th className="py-1.5 px-2 w-20 text-center">Uncertain</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, idx) => (
                    <tr
                      key={`${entry.key}-${idx}`}
                      className="border-b border-dark-outline-variant/60 last:border-b-0"
                    >
                      <td className="py-1.5 px-2.5 font-medium text-dark-on-surface">
                        {entry.label}
                      </td>
                      <td className="py-1 px-2">
                        <input
                          type="text"
                          value={
                            entry.value === null || entry.value === undefined
                              ? ''
                              : String(entry.value)
                          }
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            const nextVal =
                              raw === ''
                                ? null
                                : Number.isFinite(Number(raw))
                                  ? Number(raw)
                                  : raw;
                            setEntries((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, value: nextVal, uncertain: false } : row
                              )
                            );
                          }}
                          placeholder="—"
                          className="w-full bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-0.5 font-mono text-[12px] text-dark-primary"
                        />
                      </td>
                      <td className="py-1 px-2 font-mono text-[11px] text-dark-on-surface-variant">
                        {entry.unit || '—'}
                      </td>
                      <td className="py-1 px-2">
                        <input
                          type="text"
                          value={entry.divisionComparison ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEntries((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, divisionComparison: val } : row
                              )
                            );
                          }}
                          placeholder="vs Div 4/3/2/1 bars"
                          className="w-full bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-0.5 font-body text-[11px] text-dark-on-surface-variant"
                        />
                      </td>
                      <td className="py-1 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(entry.uncertain)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEntries((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, uncertain: checked } : row
                              )
                            );
                          }}
                          className="accent-[#F5B041]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newRowLabel}
              onChange={(e) => setNewRowLabel(e.target.value)}
              placeholder="Add custom metric (optional)"
              className="flex-1 min-w-[160px] bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1 font-body text-[11px] text-dark-on-surface"
            />
            <input
              type="text"
              value={newRowUnit}
              onChange={(e) => setNewRowUnit(e.target.value)}
              placeholder="%"
              className="w-16 bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-mono text-[11px] text-dark-on-surface"
            />
            <button
              type="button"
              onClick={handleAddCustomRow}
              className="px-2.5 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-[11px] text-dark-on-surface"
            >
              + Add Row
            </button>
          </div>

          {shot.divisionBenchmarks.length > 0 && (
            <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-2 flex flex-col gap-0.5">
              <span className="font-label text-[10px] text-dark-secondary uppercase">
                Division Benchmark Comparison (Separated from Your Values)
              </span>
              {shot.divisionBenchmarks.map((b, i) => (
                <span key={i} className="font-body text-[11px] text-dark-on-surface-variant">
                  • {b}
                </span>
              ))}
            </div>
          )}

          {shot.discrepancies.length > 0 && (
            <div className="bg-dark-tertiary-container/30 border border-dark-tertiary/50 rounded p-2 flex flex-col gap-0.5">
              <span className="font-label text-[10px] text-dark-tertiary uppercase font-semibold">
                Discrepancies vs Manual Match Logs
              </span>
              {shot.discrepancies.map((msg, i) => (
                <span key={i} className="font-body text-[11px] text-dark-on-surface">
                  • {msg}
                </span>
              ))}
            </div>
          )}

          {shot.clarificationQuestions.length > 0 && (
            <div className="bg-dark-secondary-container/35 border border-[#6E4B14] rounded p-2 flex flex-col gap-0.5">
              <span className="font-label text-[10px] text-dark-on-secondary-container uppercase font-semibold">
                Vision Diagnostics / Review Notes
              </span>
              {shot.clarificationQuestions.map((q, i) => (
                <span key={i} className="font-body text-[11px] text-dark-on-surface">
                  • {q}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-end gap-2 pt-1 border-t border-dark-outline-variant">
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave(false)}
          className="px-3 py-1 rounded bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm text-dark-on-surface"
        >
          Save Draft
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave(true)}
          className="px-3 py-1 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold"
        >
          {saving ? 'Saving...' : 'Confirm & Mark Verified'}
        </button>
      </footer>
    </article>
  );
}

export function ScreenshotWorkbench({
  block,
  onBlockUpdated,
  onNotify,
}: ScreenshotWorkbenchProps) {
  const [uploading, setUploading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [maxSlots, setMaxSlots] = useState(6);
  const [uploadMatchNum, setUploadMatchNum] = useState<string>('');

  const handleFilePick = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, maxSlots);

    const usedSlots = new Set(block.screenshots.map((s) => s.slotIndex));
    const payload: Array<{ slotIndex: number; file: File }> = [];
    let candidate = 1;
    for (const file of files) {
      while (usedSlots.has(candidate) && candidate < maxSlots) {
        candidate += 1;
      }
      payload.push({ slotIndex: Math.min(maxSlots, candidate), file });
      usedSlots.add(candidate);
      if (candidate < maxSlots) candidate += 1;
    }

    setUploading(true);
    try {
      const parsedMatch = Number(uploadMatchNum);
      const res = await uploadBlockScreenshots(block.id, payload, {
        maxSlots,
        matchNumber: Number.isFinite(parsedMatch) && parsedMatch >= 1 ? parsedMatch : null,
        autoExtract: true,
      });
      if (res.block) {
        onBlockUpdated(res.block);
      }
      onNotify(
        `Uploaded & scanned ${files.length} screenshot(s). Review the 6 eFootball Analysis screens below.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Screenshot upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleExtractAll = async () => {
    setExtracting(true);
    try {
      const res = await extractBlockScreenshots(block.id);
      if (res.block) {
        onBlockUpdated(res.block);
      }
      onNotify(`Re-scanned ${res.extractedCount} screenshot(s) with AI Vision.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Vision extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const confirmedCount = block.screenshots.filter((s) => s.userConfirmed).length;

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <span className="font-headline text-title-sm text-dark-on-surface">
              eFootball 6-Screen Analysis Pipeline ({block.screenshots.length}/{maxSlots} uploaded ·{' '}
              {confirmedCount} verified)
            </span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              Supports all 6 Analysis screens (1. Dribbling, 2. Defending, 3. Shooting, 4. Goal Type,
              5. Passing, 6. Special Controls) — extracting &ldquo;You&rdquo; vs Div. 4–1 separately.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                upload_file
              </span>
              <span>
                {uploading ? 'Uploading & Scanning...' : `Upload Screens (Max ${maxSlots})`}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={uploading}
                onChange={(e) => {
                  void handleFilePick(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={extracting || block.screenshots.length === 0}
              onClick={handleExtractAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                document_scanner
              </span>
              <span>{extracting ? 'Scanning...' : 'Re-Scan All AI'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-dark-outline-variant/60 text-[11px] font-mono text-dark-on-surface-variant">
          <label className="inline-flex items-center gap-1.5">
            <span>Limit per set:</span>
            <select
              value={maxSlots}
              onChange={(e) => setMaxSlots(Number(e.target.value))}
              className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-0.5 text-dark-on-surface"
            >
              <option value={6}>6 screens (Default)</option>
              <option value={8}>8 screens</option>
              <option value={12}>12 screens</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>Link to Match # (blank = 10-Match Set):</span>
            <input
              type="number"
              min={1}
              max={20}
              value={uploadMatchNum}
              onChange={(e) => setUploadMatchNum(e.target.value)}
              placeholder="10-Match Set"
              className="w-24 bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-0.5 text-dark-on-surface"
            />
          </label>
        </div>
      </div>

      {block.screenshots.length === 0 ? (
        <div className="bg-dark-surface-dim border border-dashed border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-sm text-dark-on-surface-variant">
          Upload screenshots from eFootball&apos;s Last 10 Matches <strong>Analysis</strong> section
          (Dribbling, Defending, Shooting, Goal Type, Passing, Special Controls).
        </div>
      ) : (
        <div className="flex flex-col gap-gutter-sm">
          {block.screenshots.map((shot) => (
            <ScreenshotCard
              key={`${shot.id}-${shot.updatedAt ?? shot.createdAt}`}
              blockId={block.id}
              shot={shot}
              onBlockUpdated={onBlockUpdated}
              onNotify={onNotify}
            />
          ))}
        </div>
      )}
    </section>
  );
}
