import { useEffect, useRef, useState } from 'react';
import {
  createCustomPlayer,
  extractPlayerCardFromImage,
  fetchPlayers,
} from '../api/playersApi';
import { normalizeRoleCode } from '../data/zones';
import type { AssignedPlayerRef, PlayerCatalogRecord } from '../types/formation';

const EFOOTBALL_PLAYSTYLES = [
  'Goal Poacher',
  'Deep-lying Forward',
  'Fox in the Box',
  'Target Man',
  'Prolific Winger',
  'Roaming Flank',
  'Cross Specialist',
  'Creative Playmaker',
  'Hole Player',
  'Classic No. 10',
  'Box-to-Box',
  'Orchestrator',
  'The Destroyer',
  'Anchor Man',
  'Build Up',
  'Extra Frontman',
  'Offensive Full-back',
  'Defensive Full-back',
  'Full-back Finisher',
  'Attacking Full-back',
  'Offensive Goalkeeper',
  'Defensive Goalkeeper',
] as const;

const EFOOTBALL_POSITIONS = [
  'GK',
  'CB',
  'LB',
  'RB',
  'DMF',
  'CMF',
  'AMF',
  'LMF',
  'RMF',
  'LWF',
  'RWF',
  'SS',
  'CF',
] as const;

interface PlayerPickerModalProps {
  isOpen: boolean;
  slotTitle: string;
  targetPositionCode: string;
  currentAssigned?: AssignedPlayerRef;
  assignedIdsInSquad: Set<string>;
  onClose: () => void;
  onSelectPlayer: (player: PlayerCatalogRecord, applySkills: boolean) => void;
  onClearSlot: () => void;
}

export function PlayerPickerModal({
  isOpen,
  slotTitle,
  targetPositionCode,
  currentAssigned,
  assignedIdsInSquad,
  onClose,
  onSelectPlayer,
  onClearSlot,
}: PlayerPickerModalProps) {
  const canonicalTargetPos = normalizeRoleCode(targetPositionCode) || 'CMF';
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<string>(canonicalTargetPos);
  const [players, setPlayers] = useState<PlayerCatalogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [applySkills, setApplySkills] = useState(true);

  // Custom Card + Gemini Screenshot Scanner state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [scanningCard, setScanningCard] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPos, setCustomPos] = useState(canonicalTargetPos);
  const [customPlayable, setCustomPlayable] = useState(canonicalTargetPos);
  const [customPlaystyle, setCustomPlaystyle] = useState<string>('Box-to-Box');
  const [customOvr, setCustomOvr] = useState('88');
  const [customCardType, setCustomCardType] = useState('Standard');
  const [customClub, setCustomClub] = useState('');
  const [customSkills, setCustomSkills] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const scanFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setPosFilter(canonicalTargetPos);
    setShowCustomForm(false);
    setErrorMsg(null);
    setCustomPos(canonicalTargetPos);
    setCustomPlayable(canonicalTargetPos);

    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [canonicalTargetPos, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setErrorMsg(null);
      fetchPlayers({
        q: query,
        position: posFilter,
        limit: 80,
      })
        .then((res) => {
          if (active) setPlayers(res);
        })
        .catch((err) => {
          if (active) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Unable to query player database right now'
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, posFilter, query]);

  if (!isOpen) return null;

  const handleScanCardFile = async (file: File) => {
    setScanningCard(true);
    setErrorMsg(null);
    try {
      const res = await extractPlayerCardFromImage(file);
      const ex = res.extracted;
      setCustomName(ex.name);
      setCustomPos(ex.naturalPosition || canonicalTargetPos);
      setCustomPlayable((ex.playablePositions ?? [ex.naturalPosition]).join(', '));
      setCustomPlaystyle(ex.playerPlaystyle || 'Box-to-Box');
      setCustomOvr(String(ex.overallRating || 88));
      setCustomCardType(ex.cardType || 'Standard');
      setCustomClub(ex.club || '');
      setCustomSkills((ex.skills ?? []).join(', '));
      setShowCustomForm(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read player card image');
    } finally {
      setScanningCard(false);
    }
  };

  const handleSaveCustomAndAssign = async () => {
    if (!customName.trim()) {
      setErrorMsg('Enter player name before saving');
      return;
    }
    setSavingCustom(true);
    setErrorMsg(null);
    try {
      const created = await createCustomPlayer({
        name: customName.trim(),
        naturalPosition: customPos,
        playablePositions: customPlayable
          .split(/[,\s/]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        playerPlaystyle: customPlaystyle,
        overallRating: Math.max(40, Math.min(120, Number(customOvr) || 88)),
        cardType: customCardType,
        club: customClub.trim(),
        skills: customSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
      });
      onSelectPlayer(created, applySkills);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save custom player card');
    } finally {
      setSavingCustom(false);
    }
  };

  const pesdbUrl = `https://pesdb.net/efootball/${query.trim() ? `?name=${encodeURIComponent(query.trim())}` : ''}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-dark-surface-container-lowest/85 flex items-center justify-center p-page-margin"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-dark-surface-container border border-dark-outline-variant rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <header className="px-gutter-xl py-gutter-md border-b border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-col">
            <h2 id="player-picker-title" className="font-headline text-headline-md text-dark-on-surface">
              Assign Player · {slotTitle}
            </h2>
            <span className="font-mono text-[11px] text-dark-on-surface-variant">
              Search PitchLab eFootball DB (or scan any PESDB / eFHUB / eFootball screenshot)
            </span>
          </div>

          <div className="flex items-center gap-2">
            {currentAssigned && (
              <button
                type="button"
                onClick={onClearSlot}
                className="px-2.5 py-1 rounded bg-dark-tertiary-container/40 border border-dark-tertiary/40 font-label text-[11px] text-dark-tertiary hover:opacity-90"
              >
                Clear ({currentAssigned.name})
              </button>
            )}
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface"
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </header>

        {/* Search Controls & PESDB / Card Scan Toolbar */}
        <div className="px-gutter-xl py-gutter-md bg-dark-surface-dim border-b border-dark-outline-variant flex flex-col gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <span
                className="material-symbols-outlined text-[18px] text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search player name, club, or playstyle (e.g. Cancelo, Kante, Orchestrator)..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-dark-surface-container-high border border-dark-outline-variant font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:ring-1 focus:ring-dark-primary"
              />
            </div>

            <a
              href={pesdbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-dark-surface-container border border-dark-outline-variant font-label text-label-sm text-dark-on-surface hover:border-dark-primary/60"
            >
              <span>PESDB.net</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                open_in_new
              </span>
            </a>

            <input
              ref={scanFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleScanCardFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={scanningCard}
              onClick={() => scanFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-dark-secondary-container border border-[#6E4B14] text-dark-on-secondary-container font-label text-label-sm font-semibold disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                document_scanner
              </span>
              <span>{scanningCard ? 'Scanning...' : 'Scan Card'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-dark-primary-container border border-dark-primary/40 text-dark-on-primary-container font-label text-label-sm font-semibold"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                person_add
              </span>
              <span>{showCustomForm ? 'Hide Custom Form' : '+ Custom Card'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {[canonicalTargetPos, 'ALL', ...EFOOTBALL_POSITIONS.filter((p) => p !== canonicalTargetPos)].map(
                (pos) => {
                  const active = posFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setPosFilter(pos)}
                      className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors ${
                        active
                          ? 'bg-dark-primary text-dark-on-primary font-bold'
                          : 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                      }`}
                    >
                      {pos === canonicalTargetPos && pos !== 'ALL' ? `${pos} (Slot)` : pos}
                    </button>
                  );
                }
              )}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-body text-dark-on-surface-variant cursor-pointer">
              <input
                type="checkbox"
                checked={applySkills}
                onChange={(e) => setApplySkills(e.target.checked)}
                className="accent-[#1AE885]"
              />
              <span>Auto-sync player skills to slot</span>
            </label>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-gutter-xl mt-2 px-3 py-2 rounded bg-dark-tertiary-container/40 border border-dark-tertiary text-dark-tertiary font-body text-body-sm shrink-0">
            {errorMsg}
          </div>
        )}

        {/* Custom / Scanned Player Form */}
        {showCustomForm && (
          <div className="mx-gutter-xl mt-3 p-3 rounded-lg bg-[#0F2117] border border-dark-primary/40 flex flex-col gap-2 shrink-0">
            <span className="font-headline text-label-lg text-dark-primary">
              Add Custom eFootball / PESDB Card
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Player Name *"
                className="sm:col-span-2 bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              />
              <select
                value={customPos}
                onChange={(e) => setCustomPos(e.target.value)}
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-mono text-body-sm text-dark-on-surface"
              >
                {EFOOTBALL_POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    Nat: {p}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={40}
                max={120}
                value={customOvr}
                onChange={(e) => setCustomOvr(e.target.value)}
                placeholder="OVR"
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-mono text-body-sm text-dark-on-surface"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={customPlaystyle}
                onChange={(e) => setCustomPlaystyle(e.target.value)}
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              >
                <option value="">No Playstyle</option>
                {EFOOTBALL_PLAYSTYLES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customPlayable}
                onChange={(e) => setCustomPlayable(e.target.value)}
                placeholder="Compatible (e.g. RB, LB, CMF)"
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-mono text-body-sm text-dark-on-surface"
              />
              <input
                type="text"
                value={customCardType}
                onChange={(e) => setCustomCardType(e.target.value)}
                placeholder="Card Type (Epic, POTW...)"
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              />
              <input
                type="text"
                value={customClub}
                onChange={(e) => setCustomClub(e.target.value)}
                placeholder="Club / Team"
                className="bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={customSkills}
                onChange={(e) => setCustomSkills(e.target.value)}
                placeholder="Skills (comma-separated, e.g. Through Passing, One-touch Pass, Super-sub)"
                className="flex-1 min-w-[200px] bg-dark-surface-dim border border-dark-outline-variant rounded px-2.5 py-1.5 font-body text-body-sm text-dark-on-surface"
              />
              <button
                type="button"
                disabled={savingCustom}
                onClick={handleSaveCustomAndAssign}
                className="px-3.5 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold disabled:opacity-50"
              >
                {savingCustom ? 'Saving...' : 'Save & Assign Player'}
              </button>
            </div>
          </div>
        )}

        {/* Player Results List */}
        <div className="flex-1 overflow-y-auto skills-scrollbar p-gutter-xl flex flex-col gap-2">
          {loading ? (
            <div className="py-12 text-center font-body text-body-sm text-dark-on-surface-variant">
              Searching player database...
            </div>
          ) : players.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center gap-2">
              <span className="font-headline text-title-sm text-dark-on-surface">
                No matching player cards found
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Switch filter to <strong>ALL</strong>, click <strong>Scan Card</strong>, or click{' '}
                <strong>+ Custom Card</strong> to add any player in seconds.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {players.map((p) => {
                const alreadyInSquad = assignedIdsInSquad.has(p.id);
                const isNaturalFit = p.naturalPosition.toUpperCase() === canonicalTargetPos;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPlayer(p, applySkills)}
                    className={`text-left rounded-lg border p-3 transition-colors flex flex-col gap-1.5 ${
                      alreadyInSquad
                        ? 'bg-[#0F1E16] border-dark-primary/50 hover:border-dark-primary'
                        : 'bg-dark-surface-dim border-dark-outline-variant hover:border-dark-primary/70 hover:bg-dark-surface-container'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-8 h-8 rounded font-mono text-[13px] font-bold flex items-center justify-center shrink-0 ${
                            isNaturalFit
                              ? 'bg-dark-primary text-dark-on-primary'
                              : 'bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant'
                          }`}
                        >
                          {p.overallRating}
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-headline text-title-sm text-dark-on-surface truncate">
                            {p.name}
                          </span>
                          <span className="font-mono text-[10px] text-dark-on-surface-variant truncate">
                            {p.cardType}
                            {p.club ? ` · ${p.club}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-0.5 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-dark-primary-container text-dark-on-primary-container font-mono text-[10px] font-bold">
                          {p.naturalPosition}
                        </span>
                        {alreadyInSquad && (
                          <span className="font-mono text-[9px] text-dark-secondary uppercase">
                            In Squad
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {p.playerPlaystyle && (
                        <span className="px-2 py-0.5 rounded-full bg-[#12291E] border border-dark-primary/30 text-dark-primary font-label text-[10px] font-semibold">
                          {p.playerPlaystyle}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-dark-on-surface-variant">
                        Pos: {p.playablePositions.join(' / ')}
                      </span>
                    </div>

                    {p.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {p.skills.slice(0, 5).map((sk) => (
                          <span
                            key={sk}
                            className="px-1.5 py-0.2 rounded bg-dark-surface-container text-dark-on-surface-variant font-mono text-[9px]"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
