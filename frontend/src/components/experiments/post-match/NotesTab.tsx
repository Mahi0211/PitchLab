export function NotesTab({
  notes,
  setNotes,
}: {
  notes: string;
  setNotes: (next: string) => void;
}) {
  return (
    <div className="flex flex-col gap-gutter-md">
      <label className="flex flex-col gap-1">
        <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
          Tactical Match Observations (Qualitative Notes)
        </span>
        <textarea
          rows={6}
          maxLength={2000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="How did the formation feel? Did Zone 7 pivot get bypassed on transitions? Did Inverted LB overload help build-up?"
          className="bg-dark-surface-container-high border border-dark-outline-variant rounded-lg sm:rounded p-3 font-body text-[16px] sm:text-body-md text-dark-on-surface"
        />
      </label>

      <div className="bg-dark-surface-dim border border-dark-outline-variant rounded p-3 font-body text-body-sm text-dark-on-surface-variant">
        PitchLab separates <strong>Confirmed Stats</strong> from{' '}
        <strong>Your Written Observations</strong> and <strong>AI Inferences</strong>. Any optional
        stat left blank here will be transparently marked as unrecorded rather than estimated.
      </div>
    </div>
  );
}
