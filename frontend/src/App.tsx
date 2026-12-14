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
import { CompareDiffView } from './components/CompareDiffView';
import { ExperimentsView } from './components/ExperimentsView';
import { HeaderBar } from './components/HeaderBar';
import { MatchdayBenchStrip } from './components/MatchdayBenchStrip';
import { MergeExperimentModal } from './components/MergeExperimentModal';
import { PitchCanvas } from './components/PitchCanvas';
import { PlayerPickerModal } from './components/PlayerPickerModal';
import { SaveFormationModal } from './components/SaveFormationModal';
import { SkillSidebar } from './components/SkillSidebar';
import { StartExperimentModal } from './components/StartExperimentModal';
import { TacticalMemoryView } from './components/TacticalMemoryView';
import { TacticalStatusBar } from './components/TacticalStatusBar';
import { Toast } from './components/Toast';
import {
  DEFAULT_FORMATION_KEY,
  DEFAULT_SELECTED_PLAYER_ID,
  MAX_SKILLS_PER_PLAYER,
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
  SkillFilter,
  TacticalBreakdown,
  TeamPlaystyle,
  TeamTacticsConfig,
  WorkspaceTab,
  ZonePositionOption,
} from './types/formation';
import { loadCustomFormations, persistCustomFormations } from './utils/storage';
import { computeTacticalBreakdown, normalizeTeamTactics } from './utils/tactics';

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
  const [activeSkillFilter, setActiveSkillFilter] = useState<SkillFilter>('FW');
  const [pickerTarget, setPickerTarget] = useState<
    { kind: 'starter'; slotId: number } | { kind: 'bench'; benchSlot: number } | null
  >(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingPositionSave, setPendingPositionSave] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isStartExperimentModalOpen, setIsStartExperimentModalOpen] = useState(false);
  const [isMergeExperimentModalOpen, setIsMergeExperimentModalOpen] = useState(false);
  const [mergingExperiment, setMergingExperiment] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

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

  const tacticalBreakdown = useMemo<TacticalBreakdown>(
    () => computeTacticalBreakdown(players),
    [players]
  );

  const isCustomSelected = Boolean(customFormations[currentFormationKey]);
  const activeSource =
    STANDARD_FORMATIONS[currentFormationKey] ?? customFormations[currentFormationKey];
  const activeFormationName = activeSource?.name ?? currentFormationKey;
  const activeFormationVersion = activeSource?.version;
  const formationWatermark = isCustomSelected ? activeFormationName : currentFormationKey;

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
      setTeamTactics(normalizeTeamTactics(source.teamTactics));
      setDraggingPlayerId(null);
      setIsDirty(false);
      setPendingPositionSave(false);
      if (nextSelected) {
        setSelectedPlayerId(nextSelected.id);
        setActiveSkillFilter(nextSelected.cat);
      }
    },
    [customFormations, selectedPlayerId]
  );

  const handleSelectPlayer = useCallback(
    (id: number) => {
      const target = players.find((p) => p.id === id);
      if (!target) return;
      setSelectedPlayerId(id);
      setActiveSkillFilter(target.cat);
    },
    [players]
  );

  const handleDragStart = useCallback((id: number) => {
    setDraggingPlayerId(id);
  }, []);

  const handleMovePlayer = useCallback(
    (id: number, x: number, y: number) => {
      const zone = getZoneAtCoords(x, y);
      const target = players.find((p) => p.id === id);

      setPlayers((prev) =>
        prev.map((player) => {
          if (player.id !== id) return player;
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

      if (target && target.cat !== 'GK' && id === selectedPlayerId) {
        setActiveSkillFilter(resolveZonePosition(zone, target.code).cat);
      }
    },
    [players, selectedPlayerId]
  );

  const handlePlayerDragEnd = useCallback((didMove: boolean) => {
    setDraggingPlayerId(null);
    if (didMove) {
      setIsDirty(true);
      setPendingPositionSave(true);
    }
  }, []);

  const handleChangePlayerRole = useCallback(
    (id: number, option: ZonePositionOption) => {
      setPlayers((prev) =>
        prev.map((player) =>
          player.id === id
            ? {
                ...player,
                code: option.code,
                role: option.role,
                cat: option.cat,
                zoneId: getZoneAtCoords(player.x, player.y).id,
              }
            : player
        )
      );
      if (id === selectedPlayerId) {
        setActiveSkillFilter(option.cat);
      }
      setIsDirty(true);
      setPendingPositionSave(true);
      showToast(`Assigned slot #${id} to ${option.code} (${option.role})`);
    },
    [selectedPlayerId, showToast]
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
    (catalogPlayer: PlayerCatalogRecord, applySkills: boolean) => {
      if (!pickerTarget) return;
      const assignedRef = {
        playerId: catalogPlayer.id,
        name: catalogPlayer.name,
        naturalPosition: catalogPlayer.naturalPosition,
        playablePositions: [...catalogPlayer.playablePositions],
        playerPlaystyle: catalogPlayer.playerPlaystyle || undefined,
        overallRating: catalogPlayer.overallRating,
        cardType: catalogPlayer.cardType,
        club: catalogPlayer.club || undefined,
      };
      const syncedSkills =
        applySkills && catalogPlayer.skills.length > 0
          ? catalogPlayer.skills.slice(0, MAX_SKILLS_PER_PLAYER)
          : undefined;

      if (pickerTarget.kind === 'starter') {
        const slotId = pickerTarget.slotId;
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === slotId
              ? {
                  ...p,
                  assignedPlayer: assignedRef,
                  skills: syncedSkills ?? p.skills,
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
              skills: syncedSkills ?? [],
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
      const benchSkills = [...(benchItem.skills ?? [])];

      setPlayers((prev) =>
        prev.map((p) =>
          p.id === selectedPlayer.id
            ? {
                ...p,
                assignedPlayer: benchAssigned,
                skills: benchSkills.length > 0 ? benchSkills.slice(0, MAX_SKILLS_PER_PLAYER) : p.skills,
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

      try {
        const updated = await updateCustomFormation(currentFormationKey, {
          name: activeFormationName,
          players: nextPlayers,
          bench: nextBench,
          teamTactics,
        });
        savedName = updated.name;
        savedPlayers = updated.players;
        savedBench = updated.bench ?? nextBench;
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
    isCustomSelected,
    pendingPositionSave,
    players,
    selectedPlayer,
    showToast,
    teamTactics,
  ]);

  const handleToggleSkill = useCallback(
    (skillName: string) => {
      const target = players.find((p) => p.id === selectedPlayerId);
      if (!target) return;

      const alreadyAssigned = target.skills.includes(skillName);
      if (!alreadyAssigned && target.skills.length >= MAX_SKILLS_PER_PLAYER) {
        showToast(`Maximum ${MAX_SKILLS_PER_PLAYER} skills per player`);
        return;
      }

      setPlayers((prev) =>
        prev.map((player) => {
          if (player.id !== selectedPlayerId) return player;
          const nextSkills = alreadyAssigned
            ? player.skills.filter((s) => s !== skillName)
            : [...player.skills, skillName];
          return { ...player, skills: nextSkills };
        })
      );
      setIsDirty(true);
    },
    [players, selectedPlayerId, showToast]
  );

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

      try {
        const saved = await createCustomFormation({
          name,
          players: snapshot,
          bench: benchSnapshot,
          teamTactics: effectiveTactics,
        });
        key = saved.id;
        savedName = saved.name;
        savedPlayers = saved.players;
        savedBench = saved.bench ?? benchSnapshot;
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
    [bench, customFormations, loadFormation, players, showToast, teamTactics]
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
    [activeFormationName, bench, currentFormationKey, isCustomSelected, players, showToast, teamTactics]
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
              teamTactics,
            });
            const nextCustom: FormationMap = {
              ...customFormations,
              [currentFormationKey]: {
                name: updatedForm.name,
                players: updatedForm.players,
                bench: updatedForm.bench ?? nextBench,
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
    <div className="min-h-screen flex flex-col bg-dark-surface text-dark-on-surface">
      <HeaderBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        experimentCount={blocks.length}
        currentFormationKey={currentFormationKey}
        standardFormations={STANDARD_FORMATIONS}
        customFormations={customFormations}
        isCustomSelected={isCustomSelected}
        onSelectFormation={(key) => {
          loadFormation(key);
          setActiveTab('lab');
        }}
        onResetPitch={handleResetPitch}
        onOpenSaveModal={() => setIsSaveModalOpen(true)}
        onDeleteCustomFormation={handleDeleteCustomFormation}
      />

      {activeTab === 'lab' && (
        <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)_288px] xl:grid-cols-[312px_minmax(0,1fr)_304px] gap-gutter-md xl:gap-gutter-lg items-stretch">
          <SkillSidebar
            selectedPlayer={selectedPlayer}
            activeSkillFilter={activeSkillFilter}
            teamTactics={teamTactics}
            onOpenPlayerPicker={(slotId) => setPickerTarget({ kind: 'starter', slotId })}
            onChangePlayerRole={handleChangePlayerRole}
            onChangeSkillFilter={setActiveSkillFilter}
            onToggleSkill={handleToggleSkill}
            onToggleInstruction={handleToggleInstruction}
            onChangeTeamTactics={handleChangeTeamTactics}
          />

          <section className="order-1 lg:order-2 flex flex-col gap-gutter-sm min-w-0 lg:h-[calc(100dvh-92px)] lg:min-h-[540px]">
            <PitchCanvas
              formationWatermark={formationWatermark}
              players={players}
              selectedPlayerId={selectedPlayer.id}
              draggingPlayerId={draggingPlayerId}
              onSelectPlayer={handleSelectPlayer}
              onDragStart={handleDragStart}
              onMovePlayer={handleMovePlayer}
              onPlayerDragEnd={handlePlayerDragEnd}
              onRequestAssignPlayer={(slotId) => setPickerTarget({ kind: 'starter', slotId })}
            />
            <MatchdayBenchStrip
              bench={bench}
              selectedStarter={selectedPlayer}
              onClickBenchSlot={(benchSlot) => setPickerTarget({ kind: 'bench', benchSlot })}
              onSwapWithStarter={handleSwapBenchWithSelectedStarter}
              onClearBenchSlot={handleClearBenchSlot}
            />
          </section>

          <TacticalStatusBar
            activeFormationName={activeFormationName}
            formationVersion={activeFormationVersion}
            isCustomSelected={isCustomSelected}
            isDirty={isDirty}
            selectedPlayer={selectedPlayer}
            pendingPositionSave={pendingPositionSave}
            totalPlayers={players.length}
            experimentCount={blocks.length}
            teamTactics={teamTactics}
            breakdown={tacticalBreakdown}
            onChangePlayerRole={handleChangePlayerRole}
            onSavePosition={handleSavePosition}
            onCloneVersion={handleCloneVersion}
            onStartExperiment={() => setIsStartExperimentModalOpen(true)}
            onOpenMergeExperiment={() => setIsMergeExperimentModalOpen(true)}
          />
        </main>
      )}

      {activeTab === 'experiments' && (
        <ExperimentsView
          blocks={blocks}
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

      <Toast message={toastMessage} />
    </div>
  );
}

export default App;
