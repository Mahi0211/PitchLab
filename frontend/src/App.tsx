import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createMatchBlock, fetchBlocks, syncBlockTactics } from './api/blocksApi';
import {
  ApiError,
  cloneCustomFormation,
  createCustomFormation,
  deleteCustomFormationById,
  fetchCustomFormations,
  updateCustomFormation,
} from './api/formationsApi';
import { updateCustomPlayer } from './api/playersApi';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CompareDiffView } from './components/CompareDiffView';
import { ExperimentsView } from './components/ExperimentsView';
import { HeaderBar } from './components/HeaderBar';
import type { CompareMode } from './components/HeaderBar';
import { LiquidBackdrop } from './components/LiquidBackdrop';
import { MergeExperimentModal } from './components/MergeExperimentModal';
import { PitchCanvas } from './components/PitchCanvas';
import { PlayerPickerModal } from './components/PlayerPickerModal';
import { SaveFormationModal } from './components/SaveFormationModal';
import { SkillSidebar } from './components/SkillSidebar';
import { SquadDrawer } from './components/SquadDrawer';
import { StartExperimentModal } from './components/StartExperimentModal';
import { TacticalMemoryView } from './components/TacticalMemoryView';
import { TacticalStatusBar } from './components/TacticalStatusBar';
import { Toast } from './components/Toast';
import {
  DEFAULT_FORMATION_KEY,
  DEFAULT_SELECTED_PLAYER_ID,
  PITCH_BOUNDS,
  STANDARD_FORMATIONS,
  clonePlayers,
} from './data/formations';
import {
  MAX_INSTRUCTIONS_PER_PLAYER,
  applyPlaystylePreset,
} from './data/tacticsCatalog';
import { getZoneAtCoords, resolveZonePosition } from './data/zones';
import type {
  BenchPlayerSlot,
  FormationMap,
  MatchBlockListItem,
  PlayerCatalogRecord,
  PlayerSlot,
  PositionCategory,
  TeamPlaystyle,
  TeamTacticsConfig,
  WorkspaceTab,
  ZonePositionOption,
} from './types/formation';
import { loadCustomFormations, persistCustomFormations } from './utils/storage';
import { normalizeTeamTactics } from './utils/tactics';

function cloneBench(items?: readonly BenchPlayerSlot[]): BenchPlayerSlot[] {
  return (items ?? []).map((b) => ({
    ...b,
    skills: b.skills ? [...b.skills] : undefined,
    assignedPlayer: b.assignedPlayer
      ? {
          ...b.assignedPlayer,
          playablePositions: b.assignedPlayer.playablePositions
            ? [...b.assignedPlayer.playablePositions]
            : undefined,
        }
      : undefined,
  }));
}

function inferPositionCategory(code: string): { role: string; cat: PositionCategory } {
  const upper = code.trim().toUpperCase();
  if (upper === 'GK') return { role: 'Goalkeeper', cat: 'GK' };
  if (upper === 'CB') return { role: 'Center Back', cat: 'DF' };
  if (upper === 'LB') return { role: 'Left Back', cat: 'DF' };
  if (upper === 'RB') return { role: 'Right Back', cat: 'DF' };
  if (upper === 'DMF') return { role: 'Defensive Midfielder', cat: 'MF' };
  if (upper === 'CMF') return { role: 'Center Midfielder', cat: 'MF' };
  if (upper === 'AMF') return { role: 'Attacking Midfielder', cat: 'MF' };
  if (upper === 'LMF') return { role: 'Left Midfielder', cat: 'MF' };
  if (upper === 'RMF') return { role: 'Right Midfielder', cat: 'MF' };
  if (upper === 'LWF') return { role: 'Left Winger', cat: 'FW' };
  if (upper === 'RWF') return { role: 'Right Winger', cat: 'FW' };
  if (upper === 'SS') return { role: 'Second Striker', cat: 'FW' };
  return { role: 'Center Forward', cat: 'FW' };
}

export function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lab');
  const [customFormations, setCustomFormations] = useState<FormationMap>(() =>
    loadCustomFormations()
  );
  const [blocks, setBlocks] = useState<MatchBlockListItem[]>([]);
  const [currentFormationKey, setCurrentFormationKey] = useState<string>(DEFAULT_FORMATION_KEY);
  const [players, setPlayers] = useState<PlayerSlot[]>(() =>
    clonePlayers(STANDARD_FORMATIONS[DEFAULT_FORMATION_KEY].players)
  );
  const [bench, setBench] = useState<BenchPlayerSlot[]>(() =>
    cloneBench(STANDARD_FORMATIONS[DEFAULT_FORMATION_KEY].bench)
  );
  const [teamTactics, setTeamTactics] = useState<TeamTacticsConfig>(() =>
    normalizeTeamTactics(STANDARD_FORMATIONS[DEFAULT_FORMATION_KEY].teamTactics)
  );
  const [selectedPlayerId, setSelectedPlayerId] = useState<number>(DEFAULT_SELECTED_PLAYER_ID);
  const [draggingPlayerId, setDraggingPlayerId] = useState<number | null>(null);
  const [pitchMode, setPitchMode] = useState<'add' | 'change'>('change');
  const [fluidEnabled, setFluidEnabled] = useState<boolean>(
    Boolean(STANDARD_FORMATIONS[DEFAULT_FORMATION_KEY].fluidFormationEnabled)
  );
  const [fluidPhase, setFluidPhase] = useState<'attacking' | 'defending'>('attacking');
  const [pickerTarget, setPickerTarget] = useState<
    { kind: 'starter'; slotId: number } | { kind: 'bench'; benchSlot: number } | null
  >(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingPositionSave, setPendingPositionSave] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isStartExperimentModalOpen, setIsStartExperimentModalOpen] = useState(false);
  const [isMergeExperimentModalOpen, setIsMergeExperimentModalOpen] = useState(false);
  const [isSquadDrawerOpen, setIsSquadDrawerOpen] = useState(false);
  const [isCommandSearchOpen, setIsCommandSearchOpen] = useState(false);
  const [compareMode, setCompareMode] = useState<CompareMode>('experiments');
  const [requestedExperimentBlockId, setRequestedExperimentBlockId] = useState<string | null>(null);
  const [mergingExperiment, setMergingExperiment] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  useEffect(() => {
    let rafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest(
        '.liquid-glass, .liquid-glass-emerald'
      ) as HTMLElement | null;
      if (!target) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = target.getBoundingClientRect();
        target.style.setProperty('--lg-x', `${Math.round(clientX - rect.left)}px`);
        target.style.setProperty('--lg-y', `${Math.round(clientY - rect.top)}px`);
      });
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchCustomFormations()
      .then((serverFormations) => {
        if (!active) return;
        setCustomFormations(serverFormations);
        persistCustomFormations(serverFormations);
      })
      .catch(() => {
        // Offline / static preview fallback: retain localStorage formations.
      });

    fetchBlocks()
      .then((serverBlocks) => {
        if (!active) return;
        setBlocks(serverBlocks);
        if (serverBlocks.length < 2) {
          setCompareMode('formations');
        }
      })
      .catch(() => {
        // Offline fallback: experiments list stays empty until backend is reachable.
      });

    return () => {
      active = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) ?? players[0],
    [players, selectedPlayerId]
  );

  const isCustomSelected = Boolean(customFormations[currentFormationKey]);
  const activeSource =
    STANDARD_FORMATIONS[currentFormationKey] ?? customFormations[currentFormationKey];
  const activeFormationName = activeSource?.name ?? currentFormationKey;
  const activeFormationVersion = activeSource?.version;

  const loadFormation = useCallback(
    (key: string, nextCustomMap?: FormationMap) => {
      const customSource = nextCustomMap ?? customFormations;
      const source = STANDARD_FORMATIONS[key] ?? customSource[key];
      if (!source) return;

      const nextPlayers = clonePlayers(source.players);
      const nextBench = cloneBench(source.bench);
      const nextSelected =
        nextPlayers.find((p) => p.id === selectedPlayerId) ?? nextPlayers[0];

      setCurrentFormationKey(key);
      setPlayers(nextPlayers);
      setBench(nextBench);
      setFluidEnabled(Boolean(source.fluidFormationEnabled));
      setFluidPhase('attacking');
      setTeamTactics(normalizeTeamTactics(source.teamTactics));
      setDraggingPlayerId(null);
      setIsDirty(false);
      setPendingPositionSave(false);
      if (nextSelected) {
        setSelectedPlayerId(nextSelected.id);
      }
    },
    [customFormations, selectedPlayerId]
  );

  const handleSelectPlayer = useCallback(
    (id: number) => {
      const target = players.find((p) => p.id === id);
      if (!target) return;
      setSelectedPlayerId(id);
    },
    [players]
  );

  const handleDragStart = useCallback((id: number) => {
    setDraggingPlayerId(id);
  }, []);

  const handleToggleFluid = useCallback(() => {
    setFluidEnabled((prev) => {
      const next = !prev;
      if (next) {
        setPlayers((curr) =>
          curr.map((player) =>
            player.defensivePosition
              ? player
              : {
                  ...player,
                  defensivePosition: {
                    x: player.x,
                    y: player.y,
                    code: player.code,
                    role: player.role,
                    cat: player.cat,
                    zoneId: player.zoneId ?? getZoneAtCoords(player.x, player.y).id,
                  },
                }
          )
        );
      } else {
        setFluidPhase('attacking');
      }
      setIsDirty(true);
      return next;
    });
  }, []);

  const handleMovePlayer = useCallback(
    (id: number, x: number, y: number) => {
      const zone = getZoneAtCoords(x, y);
      const isEditingDefense = fluidEnabled && fluidPhase === 'defending';

      setPlayers((prev) =>
        prev.map((player) => {
          if (player.id !== id) return player;
          if (isEditingDefense) {
            const currentDefCode = player.defensivePosition?.code ?? player.code;
            const resolvedDef =
              player.cat === 'GK'
                ? { code: 'GK', role: 'Goalkeeper', cat: 'GK' as const }
                : resolveZonePosition(zone, currentDefCode);
            return {
              ...player,
              defensivePosition: {
                x,
                y,
                code: resolvedDef.code,
                role: resolvedDef.role,
                cat: resolvedDef.cat,
                zoneId: zone.id,
              },
            };
          }
          if (player.cat === 'GK') {
            return { ...player, x, y, zoneId: zone.id };
          }
          const resolvedPos = resolveZonePosition(zone, player.code);
          return {
            ...player,
            x,
            y,
            code: resolvedPos.code,
            role: resolvedPos.role,
            cat: resolvedPos.cat,
            zoneId: zone.id,
          };
        })
      );
    },
    [fluidEnabled, fluidPhase]
  );

  const handlePlayerDragEnd = useCallback((didMove: boolean) => {
    setDraggingPlayerId(null);
    if (didMove) {
      setIsDirty(true);
      setPendingPositionSave(true);
    }
  }, []);

  const handleSetPlayerCoords = useCallback(
    (id: number, rawX: number, rawY: number) => {
      const clampedX = Math.max(
        PITCH_BOUNDS.minX,
        Math.min(PITCH_BOUNDS.maxX, Math.round(rawX * 10) / 10)
      );
      const clampedY = Math.max(
        PITCH_BOUNDS.minY,
        Math.min(PITCH_BOUNDS.maxY, Math.round(rawY * 10) / 10)
      );
      handleMovePlayer(id, clampedX, clampedY);
      setIsDirty(true);
      setPendingPositionSave(true);
    },
    [handleMovePlayer]
  );

  const handleChangePlayerRole = useCallback(
    (id: number, option: ZonePositionOption) => {
      const isEditingDefense = fluidEnabled && fluidPhase === 'defending';
      setPlayers((prev) =>
        prev.map((player) => {
          if (player.id !== id) return player;
          if (isEditingDefense) {
            const defX = player.defensivePosition?.x ?? player.x;
            const defY = player.defensivePosition?.y ?? player.y;
            return {
              ...player,
              defensivePosition: {
                x: defX,
                y: defY,
                code: option.code,
                role: option.role,
                cat: option.cat,
                zoneId: getZoneAtCoords(defX, defY).id,
              },
            };
          }
          return {
            ...player,
            code: option.code,
            role: option.role,
            cat: option.cat,
            zoneId: getZoneAtCoords(player.x, player.y).id,
          };
        })
      );
      setIsDirty(true);
      setPendingPositionSave(true);
      showToast(
        isEditingDefense
          ? `Assigned defending slot #${id} to ${option.code} (${option.role})`
          : `Assigned slot #${id} to ${option.code} (${option.role})`
      );
    },
    [fluidEnabled, fluidPhase, showToast]
  );

  const handleUpdatePlayerRating = useCallback(
    async (slotId: number, nextRating: number) => {
      const clamped = Math.max(40, Math.min(120, Math.round(nextRating)));
      const starter = players.find((p) => p.id === slotId);
      const catalogId = starter?.assignedPlayer?.playerId;

      setPlayers((prev) =>
        prev.map((player) =>
          player.id === slotId && player.assignedPlayer
            ? {
                ...player,
                assignedPlayer: {
                  ...player.assignedPlayer,
                  overallRating: clamped,
                },
              }
            : catalogId && player.assignedPlayer?.playerId === catalogId
              ? {
                  ...player,
                  assignedPlayer: {
                    ...player.assignedPlayer,
                    overallRating: clamped,
                  },
                }
              : player
        )
      );

      if (catalogId) {
        setBench((prev) =>
          prev.map((b) =>
            b.assignedPlayer?.playerId === catalogId
              ? {
                  ...b,
                  assignedPlayer: {
                    ...b.assignedPlayer,
                    overallRating: clamped,
                  },
                }
              : b
          )
        );
        try {
          await updateCustomPlayer(catalogId, { overallRating: clamped });
        } catch {
          // Keep local squad update even if player DB sync is offline
        }
      }

      setIsDirty(true);
      showToast(`Updated squad rating to ${clamped}`);
    },
    [players, showToast]
  );

  const assignedIdsInSquad = useMemo(() => {
    const ids = new Set<string>();
    for (const p of players) {
      if (p.assignedPlayer?.playerId) ids.add(p.assignedPlayer.playerId);
    }
    for (const b of bench) {
      if (b.assignedPlayer?.playerId) ids.add(b.assignedPlayer.playerId);
    }
    return ids;
  }, [bench, players]);

  const handleAssignCatalogPlayer = useCallback(
    (catalogPlayer: PlayerCatalogRecord) => {
      if (!pickerTarget) return;
      const assignedRef = {
        playerId: catalogPlayer.id,
        name: catalogPlayer.name,
        naturalPosition: catalogPlayer.naturalPosition,
        playablePositions: [...catalogPlayer.playablePositions],
        playerPlaystyle:
          catalogPlayer.attackingPlaystyle || catalogPlayer.playerPlaystyle || undefined,
        attackingPlaystyle:
          catalogPlayer.attackingPlaystyle || catalogPlayer.playerPlaystyle || undefined,
        defendingPlaystyle: catalogPlayer.defendingPlaystyle || undefined,
        overallRating: catalogPlayer.overallRating,
        cardType: catalogPlayer.cardType,
        club: catalogPlayer.club || undefined,
        imageUrl: catalogPlayer.imageUrl || undefined,
      };

      if (pickerTarget.kind === 'starter') {
        const slotId = pickerTarget.slotId;
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === slotId
              ? {
                  ...p,
                  assignedPlayer: assignedRef,
                }
              : p
          )
        );
        showToast(`Assigned ${catalogPlayer.name} to Starter #${slotId}`);
      } else {
        const benchSlot = pickerTarget.benchSlot;
        const posMeta = inferPositionCategory(catalogPlayer.naturalPosition);
        setBench((prev) => {
          const rest = prev.filter((b) => b.benchSlot !== benchSlot);
          return [
            ...rest,
            {
              benchSlot,
              code: catalogPlayer.naturalPosition,
              role: posMeta.role,
              cat: posMeta.cat,
              assignedPlayer: assignedRef,
              skills: [],
            },
          ].sort((a, b) => a.benchSlot - b.benchSlot);
        });
        showToast(`Added ${catalogPlayer.name} to Bench B${benchSlot}`);
      }
      setIsDirty(true);
      setPickerTarget(null);
    },
    [pickerTarget, showToast]
  );

  const handleClearPickerSlot = useCallback(() => {
    if (!pickerTarget) return;
    if (pickerTarget.kind === 'starter') {
      const slotId = pickerTarget.slotId;
      setPlayers((prev) =>
        prev.map((p) => (p.id === slotId ? { ...p, assignedPlayer: undefined } : p))
      );
      showToast(`Cleared player assignment on slot #${slotId}`);
    } else {
      const benchSlot = pickerTarget.benchSlot;
      setBench((prev) => prev.filter((b) => b.benchSlot !== benchSlot));
      showToast(`Cleared Bench B${benchSlot}`);
    }
    setIsDirty(true);
    setPickerTarget(null);
  }, [pickerTarget, showToast]);

  const handleSwapBenchWithSelectedStarter = useCallback(
    (benchSlot: number) => {
      const benchItem = bench.find((b) => b.benchSlot === benchSlot);
      if (!benchItem?.assignedPlayer || !selectedPlayer) return;

      const starterAssigned = selectedPlayer.assignedPlayer;
      const starterSkills = [...selectedPlayer.skills];
      const benchAssigned = benchItem.assignedPlayer;

      setPlayers((prev) =>
        prev.map((p) =>
          p.id === selectedPlayer.id
            ? {
                ...p,
                assignedPlayer: benchAssigned,
              }
            : p
        )
      );

      setBench((prev) => {
        const rest = prev.filter((b) => b.benchSlot !== benchSlot);
        if (!starterAssigned) {
          return rest;
        }
        const meta = inferPositionCategory(starterAssigned.naturalPosition || selectedPlayer.code);
        return [
          ...rest,
          {
            benchSlot,
            code: starterAssigned.naturalPosition || selectedPlayer.code,
            role: meta.role,
            cat: meta.cat,
            assignedPlayer: starterAssigned,
            skills: starterSkills,
          },
        ].sort((a, b) => a.benchSlot - b.benchSlot);
      });

      setIsDirty(true);
      showToast(`Swapped ${benchAssigned.name} into Starter #${selectedPlayer.id} (${selectedPlayer.code})`);
    },
    [bench, selectedPlayer, showToast]
  );

  const handleClearBenchSlot = useCallback(
    (benchSlot: number) => {
      setBench((prev) => prev.filter((b) => b.benchSlot !== benchSlot));
      setIsDirty(true);
    },
    []
  );

  const handleSavePosition = useCallback(async () => {
    if (isCustomSelected) {
      const nextPlayers = clonePlayers(players);
      const nextBench = cloneBench(bench);
      const existing = customFormations[currentFormationKey];
      let savedName = activeFormationName;
      let savedPlayers = nextPlayers;
      let savedBench = nextBench;
      let savedTactics = teamTactics;
      let savedVersion = existing?.version;
      let savedParentId = existing?.parentFormationId;
      let savedNotes = existing?.notes;

      let savedFluid = fluidEnabled;

      try {
        const updated = await updateCustomFormation(currentFormationKey, {
          name: activeFormationName,
          players: nextPlayers,
          bench: nextBench,
          fluidFormationEnabled: fluidEnabled,
          teamTactics,
        });
        savedName = updated.name;
        savedPlayers = updated.players;
        savedBench = updated.bench ?? nextBench;
        savedFluid = Boolean(updated.fluidFormationEnabled);
        savedTactics = updated.teamTactics;
        savedVersion = updated.version;
        savedParentId = updated.parentFormationId;
        savedNotes = updated.notes;
      } catch (err) {
        if (err instanceof ApiError) {
          showToast(err.message);
          return;
        }
        // Offline fallback: persist locally below.
      }
      const nextCustom: FormationMap = {
        ...customFormations,
        [currentFormationKey]: {
          name: savedName,
          players: savedPlayers,
          bench: savedBench,
          fluidFormationEnabled: savedFluid,
          teamTactics: savedTactics,
          version: savedVersion,
          parentFormationId: savedParentId,
          notes: savedNotes,
        },
      };
      setCustomFormations(nextCustom);
      persistCustomFormations(nextCustom);
      setIsDirty(false);
      const wasPendingMove = pendingPositionSave;
      setPendingPositionSave(false);
      showToast(
        wasPendingMove && selectedPlayer
          ? `Saved "${savedName}" & locked ${selectedPlayer.code} at ${selectedPlayer.x.toFixed(1)}%, ${selectedPlayer.y.toFixed(1)}%`
          : `Saved changes to "${savedName}"`
      );
      return;
    }
    setPendingPositionSave(false);
    showToast(
      selectedPlayer
        ? `Locked ${selectedPlayer.code} at ${selectedPlayer.x.toFixed(1)}%, ${selectedPlayer.y.toFixed(1)}%`
        : 'Position locked'
    );
  }, [
    activeFormationName,
    bench,
    currentFormationKey,
    customFormations,
    fluidEnabled,
    isCustomSelected,
    pendingPositionSave,
    players,
    selectedPlayer,
    showToast,
    teamTactics,
  ]);

  const handleToggleInstruction = useCallback(
    (instructionName: string) => {
      const target = players.find((p) => p.id === selectedPlayerId);
      if (!target) return;

      const current = target.instructions ?? [];
      const alreadyAssigned = current.includes(instructionName);
      if (!alreadyAssigned && current.length >= MAX_INSTRUCTIONS_PER_PLAYER) {
        showToast(`Maximum ${MAX_INSTRUCTIONS_PER_PLAYER} instructions per player`);
        return;
      }

      setPlayers((prev) =>
        prev.map((player) => {
          if (player.id !== selectedPlayerId) return player;
          const prevList = player.instructions ?? [];
          const nextInstructions = alreadyAssigned
            ? prevList.filter((item) => item !== instructionName)
            : [...prevList, instructionName];
          return { ...player, instructions: nextInstructions };
        })
      );
      setIsDirty(true);
    },
    [players, selectedPlayerId, showToast]
  );

  const handleChangeTeamTactics = useCallback((next: TeamTacticsConfig) => {
    setTeamTactics(next);
    setIsDirty(true);
  }, []);

  const handleResetPitch = useCallback(() => {
    loadFormation(currentFormationKey);
    showToast('Pitch positions reset');
  }, [currentFormationKey, loadFormation, showToast]);

  const handleConfirmSaveFormation = useCallback(
    async ({ name: rawName, teamPlaystyle }: { name: string; teamPlaystyle: TeamPlaystyle }) => {
      const name = rawName || `Custom ${Object.keys(customFormations).length + 1}`;
      const snapshot = clonePlayers(players);
      const benchSnapshot = cloneBench(bench);
      const effectiveTactics =
        teamPlaystyle === teamTactics.teamPlaystyle
          ? teamTactics
          : applyPlaystylePreset(teamPlaystyle);

      let key = `custom-${Date.now()}`;
      let savedName = name;
      let savedPlayers = snapshot;
      let savedBench = benchSnapshot;
      let savedTactics = effectiveTactics;
      let savedVersion = 1;
      let savedParentId: string | null = null;
      let savedNotes = '';

      let savedFluid = fluidEnabled;

      try {
        const saved = await createCustomFormation({
          name,
          players: snapshot,
          bench: benchSnapshot,
          fluidFormationEnabled: fluidEnabled,
          teamTactics: effectiveTactics,
        });
        key = saved.id;
        savedName = saved.name;
        savedPlayers = saved.players;
        savedBench = saved.bench ?? benchSnapshot;
        savedFluid = Boolean(saved.fluidFormationEnabled);
        savedTactics = saved.teamTactics;
        savedVersion = saved.version;
        savedParentId = saved.parentFormationId;
        savedNotes = saved.notes;
      } catch (err) {
        if (err instanceof ApiError) {
          showToast(err.message);
          return;
        }
        // Offline fallback: store with client-generated key in localStorage.
      }

      const nextCustom: FormationMap = {
        ...customFormations,
        [key]: {
          name: savedName,
          players: savedPlayers,
          bench: savedBench,
          fluidFormationEnabled: savedFluid,
          teamTactics: savedTactics,
          version: savedVersion,
          parentFormationId: savedParentId,
          notes: savedNotes,
        },
      };

      persistCustomFormations(nextCustom);
      setCustomFormations(nextCustom);
      loadFormation(key, nextCustom);
      setIsSaveModalOpen(false);
      showToast(`Saved "${savedName}"`);
    },
    [bench, customFormations, fluidEnabled, loadFormation, players, showToast, teamTactics]
  );

  const handleCloneTargetFormation = useCallback(
    async (targetId: string) => {
      try {
        const cloned = await cloneCustomFormation(targetId);
        const nextCustom: FormationMap = {
          ...customFormations,
          [cloned.id]: {
            name: cloned.name,
            players: cloned.players,
            bench: cloned.bench ?? [],
            fluidFormationEnabled: Boolean(cloned.fluidFormationEnabled),
            teamTactics: cloned.teamTactics,
            version: cloned.version,
            parentFormationId: cloned.parentFormationId,
            notes: cloned.notes,
          },
        };
        persistCustomFormations(nextCustom);
        setCustomFormations(nextCustom);
        loadFormation(cloned.id, nextCustom);
        setActiveTab('lab');
        showToast(`Cloned "${cloned.name}" v${cloned.version} into Formation Lab`);
      } catch (err) {
        if (err instanceof ApiError) {
          showToast(err.message);
          return;
        }
        showToast('Connect backend API to clone formation versions');
      }
    },
    [customFormations, loadFormation, showToast]
  );

  const handleCloneVersion = useCallback(async () => {
    if (!isCustomSelected) {
      setIsSaveModalOpen(true);
      showToast('Save this formation before creating a new version');
      return;
    }
    await handleCloneTargetFormation(currentFormationKey);
  }, [currentFormationKey, handleCloneTargetFormation, isCustomSelected, showToast]);

  const handleConfirmStartExperiment = useCallback(
    async ({ name, notes }: { name: string; notes: string }) => {
      try {
        const created = await createMatchBlock({
          formationId: isCustomSelected ? currentFormationKey : undefined,
          formationName: activeFormationName,
          name,
          targetMatches: 10,
          notes,
          players: clonePlayers(players),
          bench: cloneBench(bench),
          fluidFormationEnabled: fluidEnabled,
          teamTactics,
        });
        setBlocks((prev) => [created, ...prev]);
        setIsStartExperimentModalOpen(false);
        setActiveTab('experiments');
        showToast(`Started 10-match test "${created.name}"`);
      } catch (err) {
        if (err instanceof ApiError) {
          showToast(err.message);
          return;
        }
        showToast('Backend connection required to start tracked 10-match tests');
      }
    },
    [
      activeFormationName,
      bench,
      currentFormationKey,
      fluidEnabled,
      isCustomSelected,
      players,
      showToast,
      teamTactics,
    ]
  );

  const handleConfirmMergeExperiment = useCallback(
    async ({ blockId, alsoSaveFormation }: { blockId: string; alsoSaveFormation: boolean }) => {
      setMergingExperiment(true);
      try {
        const nextPlayers = clonePlayers(players);
        const nextBench = cloneBench(bench);
        if (alsoSaveFormation && isCustomSelected) {
          const existing = customFormations[currentFormationKey];
          try {
            const updatedForm = await updateCustomFormation(currentFormationKey, {
              name: activeFormationName,
              players: nextPlayers,
              bench: nextBench,
              fluidFormationEnabled: fluidEnabled,
              teamTactics,
            });
            const nextCustom: FormationMap = {
              ...customFormations,
              [currentFormationKey]: {
                name: updatedForm.name,
                players: updatedForm.players,
                bench: updatedForm.bench ?? nextBench,
                fluidFormationEnabled: Boolean(updatedForm.fluidFormationEnabled),
                teamTactics: updatedForm.teamTactics,
                version: updatedForm.version,
                parentFormationId: updatedForm.parentFormationId,
                notes: updatedForm.notes,
              },
            };
            persistCustomFormations(nextCustom);
            setCustomFormations(nextCustom);
            setIsDirty(false);
            setPendingPositionSave(false);
          } catch {
            // Proceed with experiment merge even if optional formation save hits offline state
          }
          void existing;
        }

        const updatedBlock = await syncBlockTactics(blockId, {
          formationId: isCustomSelected ? currentFormationKey : undefined,
          formationName: activeFormationName,
          players: nextPlayers,
          bench: nextBench,
          fluidFormationEnabled: fluidEnabled,
          teamTactics,
        });
        setBlocks((prev) =>
          prev.map((b) =>
            b.id === updatedBlock.id
              ? { ...updatedBlock, screenshotCount: updatedBlock.screenshots.length }
              : b
          )
        );
        setIsMergeExperimentModalOpen(false);
        showToast(
          `Merged changes into "${updatedBlock.name}" for future matches — saved match results unchanged.`
        );
      } catch (err) {
        if (err instanceof ApiError) {
          showToast(err.message);
          return;
        }
        showToast('Unable to merge changes into experiment');
      } finally {
        setMergingExperiment(false);
      }
    },
    [
      activeFormationName,
      bench,
      currentFormationKey,
      customFormations,
      fluidEnabled,
      isCustomSelected,
      players,
      showToast,
      teamTactics,
    ]
  );

  const handleDeleteCustomFormation = useCallback(async () => {
    const existing = customFormations[currentFormationKey];
    if (!existing) return;

    const deletedName = existing.name;
    try {
      await deleteCustomFormationById(currentFormationKey);
    } catch (err) {
      if (err instanceof ApiError && err.status !== 404) {
        showToast(err.message);
        return;
      }
      // Offline fallback or already absent on server: proceed with local cleanup.
    }

    const { [currentFormationKey]: _removed, ...rest } = customFormations;
    persistCustomFormations(rest);
    setCustomFormations(rest);
    loadFormation(DEFAULT_FORMATION_KEY, rest);
    showToast(`Deleted "${deletedName}"`);
  }, [currentFormationKey, customFormations, loadFormation, showToast]);

  return (
    <div className="min-h-screen flex flex-col bg-[#040705] text-dark-on-surface relative">
      <LiquidBackdrop />
      <div className="relative z-10 flex-1 flex flex-col">
        <HeaderBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        experimentCount={blocks.length}
        currentFormationKey={currentFormationKey}
        activeFormationVersion={activeFormationVersion}
        teamPlaystyle={teamTactics.teamPlaystyle}
        standardFormations={STANDARD_FORMATIONS}
        customFormations={customFormations}
        isCustomSelected={isCustomSelected}
        compareMode={compareMode}
        onChangeCompareMode={setCompareMode}
        onSelectFormation={(key) => {
          loadFormation(key);
          setActiveTab('lab');
        }}
        onResetPitch={handleResetPitch}
        onOpenSaveModal={() => setIsSaveModalOpen(true)}
        onDeleteCustomFormation={handleDeleteCustomFormation}
        onOpenStartExperiment={() => setIsStartExperimentModalOpen(true)}
        onOpenSquadDrawer={() => setIsSquadDrawerOpen(true)}
        onOpenCommandSearch={() => setIsCommandSearchOpen(true)}
      />

      {activeTab === 'lab' && (
        <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)_288px] xl:grid-cols-[312px_minmax(0,1fr)_304px] gap-gutter-md xl:gap-gutter-lg items-stretch">
          <SkillSidebar
            selectedPlayer={selectedPlayer}
            fluidEnabled={fluidEnabled}
            fluidPhase={fluidPhase}
            teamTactics={teamTactics}
            onOpenPlayerPicker={(slotId) => setPickerTarget({ kind: 'starter', slotId })}
            onOpenSquadDrawer={() => setIsSquadDrawerOpen(true)}
            onChangePlayerRole={handleChangePlayerRole}
            onUpdatePlayerRating={handleUpdatePlayerRating}
            onToggleInstruction={handleToggleInstruction}
            onChangeTeamTactics={handleChangeTeamTactics}
          />

          <section className="order-1 lg:order-2 flex flex-col gap-gutter-sm min-w-0 lg:h-[calc(100dvh-134px)] lg:min-h-[540px]">
            <PitchCanvas
              players={players}
              selectedPlayerId={selectedPlayer.id}
              draggingPlayerId={draggingPlayerId}
              pitchMode={pitchMode}
              fluidEnabled={fluidEnabled}
              fluidPhase={fluidPhase}
              onChangePitchMode={setPitchMode}
              onToggleFluid={handleToggleFluid}
              onSelectFluidPhase={setFluidPhase}
              onSelectPlayer={handleSelectPlayer}
              onDragStart={handleDragStart}
              onMovePlayer={handleMovePlayer}
              onPlayerDragEnd={handlePlayerDragEnd}
              onRequestAssignPlayer={(slotId) => setPickerTarget({ kind: 'starter', slotId })}
            />
          </section>

          <TacticalStatusBar
            formationVersion={activeFormationVersion}
            isCustomSelected={isCustomSelected}
            isDirty={isDirty}
            selectedPlayer={selectedPlayer}
            pendingPositionSave={pendingPositionSave}
            fluidEnabled={fluidEnabled}
            fluidPhase={fluidPhase}
            bench={bench}
            experimentCount={blocks.length}
            teamTactics={teamTactics}
            onSetPlayerCoords={handleSetPlayerCoords}
            onSavePosition={handleSavePosition}
            onCloneVersion={handleCloneVersion}
            onStartExperiment={() => setIsStartExperimentModalOpen(true)}
            onOpenMergeExperiment={() => setIsMergeExperimentModalOpen(true)}
            onClickBenchSlot={(benchSlot) => setPickerTarget({ kind: 'bench', benchSlot })}
            onSwapWithStarter={handleSwapBenchWithSelectedStarter}
            onClearBenchSlot={handleClearBenchSlot}
          />
        </main>
      )}

      {activeTab === 'experiments' && (
        <ExperimentsView
          blocks={blocks}
          requestedBlockId={requestedExperimentBlockId}
          onOpenStartModal={() => setIsStartExperimentModalOpen(true)}
          onGoToLab={() => setActiveTab('lab')}
          onBlockUpdated={(updated) =>
            setBlocks((prev) =>
              prev.map((b) =>
                b.id === updated.id
                  ? { ...updated, screenshotCount: updated.screenshots.length }
                  : b
              )
            )
          }
          onBlockDeleted={(blockId) =>
            setBlocks((prev) => prev.filter((b) => b.id !== blockId))
          }
          onCloneLinkedFormation={(formationId) => void handleCloneTargetFormation(formationId)}
          onNotify={showToast}
        />
      )}

      {activeTab === 'analytics' && (
        <CompareDiffView
          mode={compareMode}
          blocks={blocks}
          customFormations={customFormations}
          onGoToLab={() => setActiveTab('lab')}
        />
      )}

      {activeTab === 'memory' && (
        <TacticalMemoryView
          experimentCount={blocks.length}
          savedFormationCount={Object.keys(customFormations).length}
          onGoToLab={() => setActiveTab('lab')}
        />
      )}

      <SaveFormationModal
        isOpen={isSaveModalOpen}
        currentTeamTactics={teamTactics}
        onClose={() => setIsSaveModalOpen(false)}
        onConfirmSave={handleConfirmSaveFormation}
      />

      <StartExperimentModal
        isOpen={isStartExperimentModalOpen}
        formationName={activeFormationName}
        teamTactics={teamTactics}
        onClose={() => setIsStartExperimentModalOpen(false)}
        onConfirmStart={handleConfirmStartExperiment}
      />

      <MergeExperimentModal
        isOpen={isMergeExperimentModalOpen}
        formationName={activeFormationName}
        currentFormationKey={currentFormationKey}
        isCustomSelected={isCustomSelected}
        isDirty={isDirty}
        players={players}
        teamTactics={teamTactics}
        blocks={blocks}
        merging={mergingExperiment}
        onClose={() => setIsMergeExperimentModalOpen(false)}
        onConfirmMerge={handleConfirmMergeExperiment}
      />

      <PlayerPickerModal
        isOpen={pickerTarget !== null}
        slotTitle={
          pickerTarget?.kind === 'bench'
            ? `Bench Slot B${pickerTarget.benchSlot}`
            : pickerTarget?.kind === 'starter'
              ? `Starter #${pickerTarget.slotId} (${players.find((p) => p.id === pickerTarget.slotId)?.code ?? 'POS'})`
              : ''
        }
        targetPositionCode={
          pickerTarget?.kind === 'bench'
            ? bench.find((b) => b.benchSlot === pickerTarget.benchSlot)?.code ?? 'ALL'
            : pickerTarget?.kind === 'starter'
              ? players.find((p) => p.id === pickerTarget.slotId)?.code ?? 'ALL'
              : 'ALL'
        }
        currentAssigned={
          pickerTarget?.kind === 'bench'
            ? bench.find((b) => b.benchSlot === pickerTarget.benchSlot)?.assignedPlayer
            : pickerTarget?.kind === 'starter'
              ? players.find((p) => p.id === pickerTarget.slotId)?.assignedPlayer
              : undefined
        }
        assignedIdsInSquad={assignedIdsInSquad}
        onClose={() => setPickerTarget(null)}
        onSelectPlayer={handleAssignCatalogPlayer}
        onClearSlot={handleClearPickerSlot}
      />

      <SquadDrawer
        isOpen={isSquadDrawerOpen}
        formationName={activeFormationName}
        players={players}
        bench={bench}
        selectedPlayerId={selectedPlayer.id}
        fluidEnabled={fluidEnabled}
        fluidPhase={fluidPhase}
        onClose={() => setIsSquadDrawerOpen(false)}
        onSelectStarter={(slotId) => setSelectedPlayerId(slotId)}
        onEditStarter={(slotId) => setPickerTarget({ kind: 'starter', slotId })}
        onEditBench={(benchSlot) => setPickerTarget({ kind: 'bench', benchSlot })}
        onSwapWithStarter={handleSwapBenchWithSelectedStarter}
      />

      <CommandPaletteModal
        isOpen={isCommandSearchOpen}
        standardFormations={STANDARD_FORMATIONS}
        customFormations={customFormations}
        blocks={blocks}
        onClose={() => setIsCommandSearchOpen(false)}
        onSelectTab={setActiveTab}
        onSelectFormation={(key) => {
          loadFormation(key);
          setActiveTab('lab');
        }}
        onSelectExperiment={(blockId) => {
          setRequestedExperimentBlockId(blockId);
          setActiveTab('experiments');
        }}
      />

      <Toast message={toastMessage} />
      </div>
    </div>
  );
}

export default App;
