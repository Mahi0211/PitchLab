import { useState } from 'react';
import {
  extractBlockScreenshots,
  updateBlockScreenshot,
  uploadBlockScreenshots,
} from '../../api/blocksApi';
import type {
  BlockScreenshotRecord,
  MatchBlockDetail,
  ScreenshotScreenType,
} from '../../types/formation';

interface ScreenshotWorkbenchProps {
  block: MatchBlockDetail;
  onBlockUpdated: (next: MatchBlockDetail) => void;
  onNotify: (message: string) => void;
}

const SCREEN_TYPE_OPTIONS: Array<{ value: ScreenshotScreenType; label: string }> = [
  { value: 'match_record', label: 'Last 10 Matches / Results' },
  { value: 'attacking', label: 'Attacking & Shooting' },
  { value: 'possession_passing', label: 'Possession & Passing' },
  { value: 'defensive', label: 'Defensive Actions' },
  { value: 'heatmap_zones', label: 'Heatmap & Channels' },
  { value: 'player_ratings', label: 'Player Ratings' },
  { value: 'unknown', label: 'Unclassified' },
];

const EDITABLE_METRIC_FIELDS: Array<{ key: string; label: string; step?: string }> = [
  { key: 'goalsFor', label: 'Goals For' },
  { key: 'goalsAgainst', label: 'Goals Against' },
  { key: 'possessionPct', label: 'Possession %', step: '0.1' },
  { key: 'shots', label: 'Shots' },
  { key: 'shotsOnTarget', label: 'Shots on Target' },
  { key: 'passAccuracyPct', label: 'Pass Accuracy %', step: '0.1' },
  { key: 'avgRating', label: 'Avg Rating', step: '0.1' },
];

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
  const [metricsDraft, setMetricsDraft] = useState<Record<string, unknown>>(
    shot.extractedMetrics ?? {}
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (confirm: boolean) => {
    setSaving(true);
    try {
      const res = await updateBlockScreenshot(blockId, shot.id, {
        screenType,
        extractedMetrics: metricsDraft,
        userConfirmed: confirm,
      });
      if (res.block) {
        onBlockUpdated(res.block);
      }
      onNotify(
        confirm
          ? `Verified Slot #${shot.slotIndex} (${shot.originalFilename})`
          : `Saved draft metrics for Slot #${shot.slotIndex}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save screenshot verification');
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-dark-surface-container-high font-mono text-[11px] text-dark-primary">
            Slot #{shot.slotIndex}
          </span>
          <span className="font-headline text-title-sm text-dark-on-surface truncate">
            {shot.originalFilename}
          </span>
          <span className="font-mono text-[11px] text-dark-on-surface-variant">
            ({Math.round(shot.sizeBytes / 1024)} KB)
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
            {shot.userConfirmed ? 'Verified' : 'Needs Review'}
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] gap-gutter-sm items-start">
        <label className="flex flex-col gap-1">
          <span className="font-label text-[10px] text-dark-on-surface-variant uppercase">
            Detected eFootball Screen Type
          </span>
          <select
            value={screenType}
            onChange={(e) => setScreenType(e.target.value as ScreenshotScreenType)}
            className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
          >
            {SCREEN_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {EDITABLE_METRIC_FIELDS.map((field) => {
            const rawVal = metricsDraft[field.key];
            const strVal =
              typeof rawVal === 'number' || typeof rawVal === 'string' ? String(rawVal) : '';
            return (
              <label key={field.key} className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] text-dark-on-surface-variant">
                  {field.label}
                </span>
                <input
                  type="number"
                  step={field.step ?? '1'}
                  value={strVal}
                  onChange={(e) => {
                    const nextStr = e.target.value.trim();
                    setMetricsDraft((prev) => ({
                      ...prev,
                      [field.key]: nextStr === '' ? null : Number(nextStr),
                    }));
                  }}
                  placeholder="—"
                  className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2 py-1 font-mono text-[12px] text-dark-on-surface"
                />
              </label>
            );
          })}
        </div>
      </div>

      {shot.discrepancies.length > 0 && (
        <div className="bg-dark-tertiary-container/30 border border-dark-tertiary/50 rounded p-2.5 flex flex-col gap-1">
          <span className="font-label text-[11px] text-dark-tertiary uppercase font-semibold">
            Discrepancies vs Manual Match Logs
          </span>
          {shot.discrepancies.map((msg, i) => (
            <span key={i} className="font-body text-body-sm text-dark-on-surface">
              • {msg}
            </span>
          ))}
        </div>
      )}

      {shot.clarificationQuestions.length > 0 && (
        <div className="bg-dark-secondary-container/40 border border-[#6E4B14] rounded p-2.5 flex flex-col gap-1">
          <span className="font-label text-[11px] text-dark-on-secondary-container uppercase font-semibold">
            Verification Questions
          </span>
          {shot.clarificationQuestions.map((q, i) => (
            <span key={i} className="font-body text-body-sm text-dark-on-surface">
              • {q}
            </span>
          ))}
        </div>
      )}

      <footer className="flex items-center justify-end gap-2 pt-1">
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

  const handleFilePick = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 6);

    const usedSlots = new Set(block.screenshots.map((s) => s.slotIndex));
    const payload: Array<{ slotIndex: number; file: File }> = [];
    let candidate = 1;
    for (const file of files) {
      while (usedSlots.has(candidate) && candidate < 6) {
        candidate += 1;
      }
      payload.push({ slotIndex: Math.min(6, candidate), file });
      usedSlots.add(candidate);
      if (candidate < 6) candidate += 1;
    }

    setUploading(true);
    try {
      const res = await uploadBlockScreenshots(block.id, payload);
      if (res.block) {
        onBlockUpdated(res.block);
      }
      onNotify(`Uploaded ${files.length} screenshot(s). Click "Extract With AI Vision" to classify & verify.`);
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
      onNotify(`Processed ${res.extractedCount} screenshot(s) — review discrepancies & confirm below.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Vision extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const confirmedCount = block.screenshots.filter((s) => s.userConfirmed).length;

  return (
    <section className="flex flex-col gap-gutter-md">
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-col gap-0.5">
          <span className="font-headline text-title-sm text-dark-on-surface">
            6-Screenshot eFootball Verification ({block.screenshots.length}/6 uploaded ·{' '}
            {confirmedCount} verified)
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Upload your 6 post-block eFootball screens; AI classifies each screen, flags unreadable
            fields, and cross-checks values against your match logs before verification.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              upload_file
            </span>
            <span>{uploading ? 'Uploading...' : 'Upload Screens (Max 6)'}</span>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              document_scanner
            </span>
            <span>{extracting ? 'Extracting...' : 'Extract With AI Vision'}</span>
          </button>
        </div>
      </div>

      {block.screenshots.length === 0 ? (
        <div className="bg-dark-surface-dim border border-dashed border-dark-outline-variant rounded-md p-gutter-xl text-center font-body text-body-sm text-dark-on-surface-variant">
          No screenshots uploaded for this block yet. Upload up to 6 eFootball Last-10-Matches summary
          screens above.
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
