import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePlayerCatalog } from '../context/PlayerCatalogContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { usePresence } from '../hooks/usePresence';
import {
  createCustomPlayer,
  deleteCustomPlayer,
  fetchPlayers,
  resolvePlayerImageUrl,
  updateCustomPlayer,
  uploadPlayerCardImage,
} from '../api/playersApi';
import { cloneSearchParams } from '../utils/routing';
import {
  PLAYER_ATTACKING_PLAYSTYLES,
  PLAYER_DEFENDING_PLAYSTYLES,
} from '../data/tacticsCatalog';
import { normalizeRoleCode } from '../data/zones';
import type { AssignedPlayerRef, PlayerCatalogRecord } from '../types/formation';

interface PlayerPickerModalProps {
  isOpen: boolean;
  slotTitle: string;
  targetPositionCode: string;
  currentAssigned?: AssignedPlayerRef;
  assignedIdsInSquad: Set<string>;
  onClose: () => void;
  onSelectPlayer: (player: PlayerCatalogRecord) => void;
  onClearSlot: () => void;
}

const POSITION_FILTER_CHIPS = [
  'ALL',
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

interface ZonePositionCell {
  code: string;
  zoneLabel: string;
}

const PITCH_ZONE_ROWS: readonly {
  rowLabel: string;
  items: readonly ZonePositionCell[];
}[] = [
    {
      rowLabel: 'Final Third / Forward Line',
      items: [
        { code: 'LWF', zoneLabel: 'Z12 Left Wing' },
        { code: 'SS', zoneLabel: 'Z18/Z19/Z20' },
        { code: 'CF', zoneLabel: 'Z20 Striker' },
        { code: 'RWF', zoneLabel: 'Z17 Right Wing' },
      ],
    },
    {
      rowLabel: 'Advanced Midfield & Flanks',
      items: [
        { code: 'LMF', zoneLabel: 'Z5/Z11 Wide L' },
        { code: 'AMF', zoneLabel: 'Z13/Z14/Z15' },
        { code: 'CMF', zoneLabel: 'Z6-8 / Z13-15' },
        { code: 'RMF', zoneLabel: 'Z10/Z16 Wide R' },
      ],
    },
    {
      rowLabel: 'Build-Up Pivot & Fullbacks',
      items: [
        { code: 'LB', zoneLabel: 'Z1/Z4/Z5 L-Back' },
        { code: 'DMF', zoneLabel: 'Z6/Z7/Z8 Pivot' },
        { code: 'RB', zoneLabel: 'Z3/Z9/Z10 R-Back' },
      ],
    },
    {
      rowLabel: 'Box Defence & Goalkeeper',
      items: [
        { code: 'CB', zoneLabel: 'Z2 Central CB' },
        { code: 'GK', zoneLabel: 'Box GK' },
      ],
    },
  ];

const CARD_TYPE_OPTIONS = [
  'Show Time',
  'Epic',
  'Big Time',
  'Highlight / Featured',
  'POTW',
  'Standard',
];

function isPresetValue(val: string, list: readonly string[]): boolean {
  return val === '' || list.includes(val);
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
  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [players, setPlayers] = useState<PlayerCatalogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { upsertCatalogPlayer, removeCatalogPlayer } = usePlayerCatalog();
  const { mounted, closing } = usePresence(isOpen, 180);

  useDialogA11y({
    isOpen,
    containerRef: dialogRef,
    onClose,
  });

  // Add / Edit form state (mode backed by URL ?pickerMode=browse|form)
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: 'browse' | 'form' =
    searchParams.get('pickerMode') === 'form' ? 'form' : 'browse';
  const setMode = (nextMode: 'browse' | 'form') => {
    setSearchParams(
      cloneSearchParams(searchParams, { pickerMode: nextMode === 'form' ? 'form' : null })
    );
  };
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formRating, setFormRating] = useState<string>('99');
  const [formClub, setFormClub] = useState('');
  const [formCardType, setFormCardType] = useState('Show Time');
  const [formNaturalPos, setFormNaturalPos] = useState('RB');
  const [formPlayablePos, setFormPlayablePos] = useState<string[]>(['RB']);
  const [formAttackingStyle, setFormAttackingStyle] = useState('Full-back Finisher');
  const [formAttackingCustomMode, setFormAttackingCustomMode] = useState(false);
  const [formDefendingStyle, setFormDefendingStyle] = useState('Frontline Pressure');
  const [formDefendingCustomMode, setFormDefendingCustomMode] = useState(false);
  const [formImageFile, setFormImageFile] = useState<File | null>(null);
  const [formImagePreview, setFormImagePreview] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPlayers = async (qVal: string, posVal: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPlayers({
        q: qVal.trim() || undefined,
        position: posVal !== 'ALL' ? posVal : undefined,
        limit: 80,
      });
      setPlayers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load player database');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setEditingPlayerId(null);
    const defaultPos =
      targetPositionCode && targetPositionCode !== 'ALL'
        ? normalizeRoleCode(targetPositionCode)
        : 'ALL';
    setPosFilter(defaultPos === 'ALL' ? 'ALL' : 'ALL');
    void loadPlayers('', 'ALL');
  }, [isOpen, targetPositionCode]);

  useEffect(() => {
    return () => {
      if (formImagePreview && formImagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(formImagePreview);
      }
    };
  }, [formImagePreview]);

  useEffect(() => {
    if (!isOpen || mode !== 'browse') return;
    const handle = window.setTimeout(() => {
      void loadPlayers(query, posFilter);
    }, 180);
    return () => window.clearTimeout(handle);
  }, [isOpen, mode, posFilter, query]);

  if (!mounted) return null;

  const resetFormForCreate = () => {
    const initialPos =
      targetPositionCode && targetPositionCode !== 'ALL'
        ? normalizeRoleCode(targetPositionCode)
        : 'CMF';
    setEditingPlayerId(null);
    setFormName('');
    setFormRating('99');
    setFormClub('');
    setFormCardType('Show Time');
    setFormNaturalPos(initialPos);
    setFormPlayablePos([initialPos]);
    setFormAttackingStyle('Box-to-Box');
    setFormAttackingCustomMode(false);
    setFormDefendingStyle('Frontline Pressure');
    setFormDefendingCustomMode(false);
    setFormImageFile(null);
    setFormImagePreview(null);
    setError(null);
    setMode('form');
  };

  const openFormForEdit = (record: PlayerCatalogRecord) => {
    const nat = normalizeRoleCode(record.naturalPosition || 'CMF');
    const playable =
      record.playablePositions.length > 0 ? [...record.playablePositions] : [nat];
    if (!playable.includes(nat)) playable.unshift(nat);
    const atk = record.attackingPlaystyle || record.playerPlaystyle || '';
    const def = record.defendingPlaystyle || '';

    setEditingPlayerId(record.id);
    setFormName(record.name);
    setFormRating(String(record.overallRating ?? 85));
    setFormClub(record.club || '');
    setFormCardType(record.cardType || 'Standard');
    setFormNaturalPos(nat);
    setFormPlayablePos(playable);
    setFormAttackingStyle(atk);
    setFormAttackingCustomMode(!isPresetValue(atk, PLAYER_ATTACKING_PLAYSTYLES));
    setFormDefendingStyle(def);
    setFormDefendingCustomMode(!isPresetValue(def, PLAYER_DEFENDING_PLAYSTYLES));
    setFormImageFile(null);
    setFormImagePreview(resolvePlayerImageUrl(record.imageUrl) ?? null);
    setError(null);
    setMode('form');
  };

  const handleToggleZonePosition = (code: string) => {
    setFormPlayablePos((prev) => {
      const exists = prev.includes(code);
      if (exists) {
        if (prev.length === 1) return prev; // Keep at least one position
        const next = prev.filter((item) => item !== code);
        if (formNaturalPos === code) {
          setFormNaturalPos(next[0]);
        }
        return next;
      }
      return [...prev, code];
    });
  };

  const handleSelectNaturalPos = (code: string) => {
    setFormNaturalPos(code);
    setFormPlayablePos((prev) => (prev.includes(code) ? prev : [code, ...prev]));
  };

  const handlePickImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (formImagePreview && formImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(formImagePreview);
    }
    setFormImageFile(file);
    setFormImagePreview(URL.createObjectURL(file));
    event.target.value = '';
  };

  const handleSubmitPlayerForm = async (e: FormEvent, assignImmediately: boolean) => {
    e.preventDefault();
    if (!formName.trim()) {
      setError('Player name is required');
      return;
    }

    const numericRating = Math.max(40, Math.min(120, Math.round(Number(formRating) || 85)));
    const ensuredPlayable = formPlayablePos.includes(formNaturalPos)
      ? formPlayablePos
      : [formNaturalPos, ...formPlayablePos];

    setSavingForm(true);
    setError(null);

    try {
      const payload = {
        name: formName.trim(),
        naturalPosition: formNaturalPos,
        playablePositions: ensuredPlayable,
        playerPlaystyle: formAttackingStyle.trim(),
        attackingPlaystyle: formAttackingStyle.trim(),
        defendingPlaystyle: formDefendingStyle.trim(),
        overallRating: numericRating,
        cardType: formCardType.trim() || 'Standard',
        club: formClub.trim(),
      };

      let saved = editingPlayerId
        ? await updateCustomPlayer(editingPlayerId, payload)
        : await createCustomPlayer(payload);

      if (formImageFile) {
        saved = await uploadPlayerCardImage(saved.id, formImageFile);
      }

      upsertCatalogPlayer(saved);

      if (assignImmediately) {
        onSelectPlayer(saved);
      } else {
        setMode('browse');
        await loadPlayers(query, posFilter);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save player card');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeleteRecord = async (record: PlayerCatalogRecord) => {
    setDeletingId(record.id);
    setError(null);
    try {
      await deleteCustomPlayer(record.id);
      removeCatalogPlayer(record.id);
      setPlayers((prev) => prev.filter((item) => item.id !== record.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete player');
    } finally {
      setDeletingId(null);
    }
  };

  const targetHint =
    targetPositionCode && targetPositionCode !== 'ALL'
      ? `Target slot: ${normalizeRoleCode(targetPositionCode)}`
      : 'All positions';

  return (
    <div
      className={`${
        closing ? 'backdrop-exit pointer-events-none' : 'backdrop-enter'
      } fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={`Assign player for ${slotTitle}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`${
          closing ? 'modal-exit' : 'modal-enter'
        } w-full max-w-3xl max-h-[90vh] flex flex-col liquid-glass border rounded-lg overflow-hidden focus:outline-none`}
      >
        {/* Modal Header */}
        <header className="px-5 py-3.5 border-b border-dark-outline-variant flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-headline text-title-md text-dark-on-surface">
              {mode === 'form'
                ? editingPlayerId
                  ? `Edit Player Card`
                  : `Add Player Card (eFHUB / Manual)`
                : `Select Player · ${slotTitle}`}
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              {mode === 'form'
                ? 'Store eFHUB photo, squad OVR rating, Attacking & Defending playstyles, and playable pitch zones.'
                : `${targetHint} · Search your saved squad database or add a new card manually.`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {currentAssigned && mode === 'browse' && (
              <button
                type="button"
                onClick={onClearSlot}
                className="px-2.5 py-1.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-300 font-label text-label-sm hover:bg-rose-500/20"
              >
                Clear Slot
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-dark-on-surface-variant hover:text-dark-on-surface hover:bg-dark-surface-bright"
              aria-label="Close player picker"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>
        </header>

        {/* Action Strip */}
        <div className="px-5 py-2.5 bg-dark-surface-dim border-b border-dark-outline-variant flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode('browse');
              }}
              className={`px-3 py-1 rounded-full font-label text-label-sm transition-colors ${mode === 'browse'
                  ? 'bg-dark-primary text-dark-on-primary font-semibold'
                  : 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
            >
              My Player DB ({players.length})
            </button>
            <button
              type="button"
              onClick={resetFormForCreate}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-label-sm transition-colors ${mode === 'form' && !editingPlayerId
                  ? 'bg-dark-primary text-dark-on-primary font-semibold'
                  : 'bg-dark-primary-container border border-dark-primary/40 text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary'
                }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                add_photo_alternate
              </span>
              <span>+ Add Player Card</span>
            </button>
          </div>

          {currentAssigned && (
            <span className="font-mono text-[11px] text-dark-on-surface-variant truncate max-w-[260px]">
              Current: <strong className="text-dark-primary">{currentAssigned.name}</strong>
              {currentAssigned.overallRating ? ` (${currentAssigned.overallRating})` : ''}
            </span>
          )}
        </div>

        {error && (
          <div className="mx-5 mt-3 rounded border border-rose-500/40 bg-rose-950/35 px-3 py-2 font-body text-body-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Mode: Manual Add / Edit Player Form */}
        {mode === 'form' ? (
          <form
            onSubmit={(e) => void handleSubmitPlayerForm(e, true)}
            className="p-5 overflow-y-auto skills-scrollbar flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-[170px_minmax(0,1fr)] gap-4">
              {/* Left Column: Image Upload & Preview */}
              <div className="flex flex-col items-center gap-2.5 bg-dark-surface-container border border-dark-outline-variant rounded-md p-3">
                <div className="w-[120px] h-[160px] rounded-md overflow-hidden border border-dark-outline-variant bg-dark-surface-dim flex items-center justify-center relative">
                  {formImagePreview ? (
                    <img
                      src={formImagePreview}
                      alt={formName || 'Player card preview'}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-center px-2">
                      <span
                        className="material-symbols-outlined text-3xl text-dark-primary/75"
                        aria-hidden="true"
                      >
                        add_a_photo
                      </span>
                      <span className="font-mono text-[10px] text-dark-on-surface-variant">
                        Upload eFHUB Card Photo
                      </span>
                    </div>
                  )}
                </div>

                <label className="w-full cursor-pointer inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-dark-primary-container border border-dark-primary/40 text-dark-on-primary-container font-label text-label-sm font-semibold hover:bg-dark-primary hover:text-dark-on-primary transition-colors">
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    upload
                  </span>
                  <span>{formImagePreview ? 'Change Photo' : 'Choose Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePickImage}
                    className="hidden"
                  />
                </label>

                {formImagePreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormImageFile(null);
                      setFormImagePreview(null);
                    }}
                    className="font-label text-[11px] text-dark-on-surface-variant hover:text-rose-300"
                  >
                    Clear preview
                  </button>
                )}
              </div>

              {/* Right Column: Basic Info + Attacking/Defending Playstyles */}
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_120px] gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Player Name *
                    </span>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="e.g. Joao Cancelo"
                      className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Squad Rating *
                    </span>
                    <input
                      type="number"
                      min={40}
                      max={120}
                      required
                      value={formRating}
                      onChange={(e) => setFormRating(e.target.value)}
                      className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2 font-mono text-body-sm font-bold text-dark-primary focus:border-dark-primary"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Attacking Playstyle */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-rose-300 uppercase">
                        Attacking Playstyle
                      </span>
                      <button
                        type="button"
                        onClick={() => setFormAttackingCustomMode((v) => !v)}
                        className="font-label text-[10px] text-dark-on-surface-variant hover:text-dark-primary underline"
                      >
                        {formAttackingCustomMode ? 'Use presets' : 'Custom text'}
                      </button>
                    </div>
                    {formAttackingCustomMode ? (
                      <input
                        type="text"
                        value={formAttackingStyle}
                        onChange={(e) => setFormAttackingStyle(e.target.value)}
                        placeholder="Enter attacking playstyle"
                        className="bg-dark-surface-container border border-rose-500/40 rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                      />
                    ) : (
                      <select
                        value={formAttackingStyle}
                        onChange={(e) => setFormAttackingStyle(e.target.value)}
                        className="bg-dark-surface-container border border-rose-500/40 rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                      >
                        {PLAYER_ATTACKING_PLAYSTYLES.map((style) => (
                          <option key={style} value={style}>
                            {style}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Defending Playstyle */}
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-sm text-blue-300 uppercase">
                        Defending Playstyle
                      </span>
                      <button
                        type="button"
                        onClick={() => setFormDefendingCustomMode((v) => !v)}
                        className="font-label text-[10px] text-dark-on-surface-variant hover:text-dark-primary underline"
                      >
                        {formDefendingCustomMode ? 'Use presets' : 'Custom text'}
                      </button>
                    </div>
                    {formDefendingCustomMode ? (
                      <input
                        type="text"
                        value={formDefendingStyle}
                        onChange={(e) => setFormDefendingStyle(e.target.value)}
                        placeholder="Enter defending playstyle"
                        className="bg-dark-surface-container border border-blue-500/40 rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                      />
                    ) : (
                      <select
                        value={formDefendingStyle}
                        onChange={(e) => setFormDefendingStyle(e.target.value)}
                        className="bg-dark-surface-container border border-blue-500/40 rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                      >
                        {PLAYER_DEFENDING_PLAYSTYLES.map((style) => (
                          <option key={style} value={style}>
                            {style}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Club / Card Note
                    </span>
                    <input
                      type="text"
                      value={formClub}
                      onChange={(e) => setFormClub(e.target.value)}
                      placeholder="e.g. FC Barcelona"
                      className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                      Card Tier
                    </span>
                    <select
                      value={formCardType}
                      onChange={(e) => setFormCardType(e.target.value)}
                      className="bg-dark-surface-container border border-dark-outline-variant rounded px-3 py-2 font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                    >
                      {CARD_TYPE_OPTIONS.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>

            {/* Interactive Zone-Based Playable Positions Selector */}
            <div className="bg-dark-surface-container border border-dark-outline-variant rounded-md p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-label text-label-sm text-dark-on-surface uppercase">
                    Playable Positions (Select from Pitch Zones)
                  </span>
                  <p className="font-body text-[11px] text-dark-on-surface-variant">
                    Click zones to toggle where this player can play (e.g. RB, LMF, CMF).
                  </p>
                </div>

                <label className="flex items-center gap-2">
                  <span className="font-label text-[11px] text-dark-secondary uppercase">
                    Natural Pos:
                  </span>
                  <select
                    value={formNaturalPos}
                    onChange={(e) => handleSelectNaturalPos(e.target.value)}
                    className="bg-dark-surface-dim border border-dark-primary/50 rounded px-2 py-1 font-mono text-xs font-bold text-dark-primary"
                  >
                    {POSITION_FILTER_CHIPS.filter((p) => p !== 'ALL').map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded border border-emerald-500/25 bg-[#0A1E15] p-3 flex flex-col gap-2">
                {PITCH_ZONE_ROWS.map((row) => (
                  <div key={row.rowLabel} className="flex flex-col gap-1">
                    <span className="font-mono text-[9px] uppercase tracking-wider text-emerald-300/70">
                      {row.rowLabel}
                    </span>
                    <div
                      className="grid gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${row.items.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {row.items.map((cell) => {
                        const isSelected = formPlayablePos.includes(cell.code);
                        const isNatural = formNaturalPos === cell.code;
                        return (
                          <button
                            key={cell.code}
                            type="button"
                            onClick={() => handleToggleZonePosition(cell.code)}
                            className={`rounded px-2 py-1.5 border text-left transition-all flex flex-col gap-0.5 ${isSelected
                                ? isNatural
                                  ? 'bg-dark-primary text-dark-on-primary border-dark-primary shadow-sm'
                                  : 'bg-[#123826] text-dark-on-surface border-dark-primary/80'
                                : 'bg-dark-surface-dim/80 text-dark-on-surface-variant border-dark-outline-variant hover:border-dark-primary/45'
                              }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-headline text-xs font-bold">
                                {cell.code}
                              </span>
                              {isNatural && (
                                <span className="font-mono text-[9px] font-bold uppercase px-1 rounded bg-black/20">
                                  Nat
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono text-[9px] truncate ${isSelected
                                  ? isNatural
                                    ? 'text-dark-on-primary/80'
                                    : 'text-emerald-200/80'
                                  : 'text-dark-on-surface-variant/75'
                                }`}
                            >
                              {cell.zoneLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode('browse')}
                className="px-4 py-2 rounded border border-dark-outline-variant text-dark-on-surface-variant font-label text-label-sm hover:text-dark-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingForm}
                onClick={(e) => void handleSubmitPlayerForm(e, false)}
                className="px-4 py-2 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-label text-label-sm font-semibold hover:bg-dark-surface-bright disabled:opacity-50"
              >
                {savingForm ? 'Saving...' : 'Save to DB Only'}
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="px-4 py-2 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {savingForm
                  ? 'Saving...'
                  : editingPlayerId
                    ? 'Save Changes & Assign'
                    : 'Save & Assign to Slot'}
              </button>
            </div>
          </form>
        ) : (
          /* Mode: Search / Browse Stored Players */
          <div className="flex flex-col flex-1 min-h-0">
            {/* Search + Position Filter */}
            <div className="p-4 border-b border-dark-outline-variant flex flex-col gap-2.5 shrink-0">
              <div className="relative">
                <span
                  className="material-symbols-outlined text-[18px] text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search saved players by name, playstyle, or club..."
                  className="w-full pl-9 pr-3 py-2 rounded bg-dark-surface-container border border-dark-outline-variant font-body text-body-sm text-dark-on-surface focus:border-dark-primary"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {POSITION_FILTER_CHIPS.map((pos) => {
                  const active = posFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setPosFilter(pos)}
                      className={`px-2 py-0.5 rounded font-mono text-[10px] transition-colors ${active
                          ? 'bg-dark-primary text-dark-on-primary font-bold'
                          : 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                        }`}
                    >
                      {pos}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Player List */}
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 skills-scrollbar min-h-[260px]">
              {loading && (
                <p className="text-center py-6 font-body text-body-sm text-dark-on-surface-variant">
                  Loading player cards...
                </p>
              )}

              {!loading && players.length === 0 && (
                <div className="text-center py-8 px-4 rounded-md border border-dashed border-dark-outline-variant flex flex-col items-center gap-2.5">
                  <span
                    className="material-symbols-outlined text-3xl text-dark-primary/70"
                    aria-hidden="true"
                  >
                    person_add
                  </span>
                  <p className="font-headline text-title-sm text-dark-on-surface">
                    No matching players in your database yet
                  </p>
                  <p className="font-body text-body-sm text-dark-on-surface-variant max-w-md">
                    Add your players manually with eFHUB card images, squad OVR ratings,
                    Attacking &amp; Defending playstyles, and playable zones.
                  </p>
                  <button
                    type="button"
                    onClick={resetFormForCreate}
                    className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      add_photo_alternate
                    </span>
                    <span>Add First Player Card</span>
                  </button>
                </div>
              )}

              {!loading &&
                players.map((p) => {
                  const alreadyInSquad = assignedIdsInSquad.has(p.id);
                  const isCompatible =
                    targetPositionCode === 'ALL' ||
                    p.playablePositions.some(
                      (pos) => normalizeRoleCode(pos) === normalizeRoleCode(targetPositionCode)
                    );
                  const imgSrc = resolvePlayerImageUrl(p.imageUrl);
                  const atk = p.attackingPlaystyle || p.playerPlaystyle;
                  const def = p.defendingPlaystyle;

                  return (
                    <div
                      key={p.id}
                      className={`rounded border p-3 flex items-center justify-between gap-3 transition-colors ${alreadyInSquad
                          ? 'border-dark-secondary/40 bg-dark-surface-container/60'
                          : 'border-dark-outline-variant bg-dark-surface-container hover:border-dark-primary/60'
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={p.name}
                            className="w-11 h-14 rounded object-cover object-top border border-dark-primary/50 shrink-0 bg-dark-surface-dim"
                          />
                        ) : (
                          <div className="w-11 h-14 rounded bg-dark-primary-container/70 border border-dark-primary/40 flex flex-col items-center justify-center shrink-0">
                            <span className="font-mono text-sm font-bold text-dark-on-primary-container">
                              {p.overallRating}
                            </span>
                            <span className="font-mono text-[9px] text-dark-on-primary-container/80">
                              {p.naturalPosition}
                            </span>
                          </div>
                        )}

                        <div className="flex flex-col min-w-0 gap-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-headline text-title-sm text-dark-on-surface truncate">
                              {p.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-dark-primary-container font-mono text-[10px] font-bold text-dark-on-primary-container">
                              {p.overallRating} {p.naturalPosition}
                            </span>
                            {p.cardType && (
                              <span className="px-1.5 py-0.5 rounded bg-dark-surface-dim border border-dark-outline-variant font-mono text-[10px] text-dark-on-surface-variant">
                                {p.cardType}
                              </span>
                            )}
                            {alreadyInSquad && (
                              <span className="px-1.5 py-0.5 rounded bg-dark-secondary-container font-mono text-[10px] text-dark-on-secondary-container">
                                In Squad
                              </span>
                            )}
                            {!isCompatible && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 font-mono text-[10px] text-amber-300">
                                Out of Natural Zone
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-body text-[11px] text-dark-on-surface-variant">
                            {atk && (
                              <span>
                                <strong className="text-rose-300">ATK:</strong> {atk}
                              </span>
                            )}
                            {def && (
                              <span>
                                <strong className="text-blue-300">DEF:</strong> {def}
                              </span>
                            )}
                            {p.club && <span>{p.club}</span>}
                          </div>

                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {p.playablePositions.map((pos) => (
                              <span
                                key={pos}
                                className="px-1.5 py-0.2 rounded bg-dark-surface-dim font-mono text-[10px] text-dark-primary"
                              >
                                {pos}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openFormForEdit(p)}
                          title="Edit rating, playstyles, image, or zones"
                          className="p-1.5 rounded bg-dark-surface-dim border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-primary hover:border-dark-primary/50"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === p.id}
                          onClick={() => void handleDeleteRecord(p)}
                          title="Delete from My Player DB"
                          className="p-1.5 rounded bg-dark-surface-dim border border-dark-outline-variant text-dark-on-surface-variant hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-40"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(p)}
                          className="px-3 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm font-semibold hover:opacity-90"
                        >
                          Assign
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
