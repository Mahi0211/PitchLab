import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  createCustomFormation,
  deleteCustomFormationById,
  fetchCustomFormations,
  updateCustomFormation,
} from './api/formationsApi';
import { HeaderBar } from './components/HeaderBar';
import { PitchCanvas } from './components/PitchCanvas';
import { SaveFormationModal } from './components/SaveFormationModal';
import { SkillSidebar } from './components/SkillSidebar';
import { TacticalStatusBar } from './components/TacticalStatusBar';
import { Toast } from './components/Toast';
import {
  DEFAULT_FORMATION_KEY,
  DEFAULT_SELECTED_PLAYER_ID,
  MAX_SKILLS_PER_PLAYER,
  STANDARD_FORMATIONS,
  clonePlayers,
} from './data/formations';
import { getZoneAtCoords } from './data/zones';
import type { FormationMap, PlayerSlot, SkillFilter, TacticalBreakdown } from './types/formation';
import { loadCustomFormations, persistCustomFormations } from './utils/storage';
import { computeTacticalBreakdown } from './utils/tactics';

export function App() {
  const [customFormations, setCustomFormations] = useState<FormationMap>(() =>
    loadCustomFormations()
  );
  const [currentFormationKey, setCurrentFormationKey] = useState<string>(DEFAULT_FORMATION_KEY);
  const [players, setPlayers] = useState<PlayerSlot[]>(() =>
    clonePlayers(STANDARD_FORMATIONS[DEFAULT_FORMATION_KEY].players)
  );
  const [selectedPlayerId, setSelectedPlayerId] = useState<number>(DEFAULT_SELECTED_PLAYER_ID);
  const [draggingPlayerId, setDraggingPlayerId] = useState<number | null>(null);
  const [activeSkillFilter, setActiveSkillFilter] = useState<SkillFilter>('FW');
  const [isDirty, setIsDirty] = useState(false);
  const [pendingPositionSave, setPendingPositionSave] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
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
  const formationWatermark = isCustomSelected ? activeFormationName : currentFormationKey;

  const loadFormation = useCallback(
    (key: string, nextCustomMap?: FormationMap) => {
      const customSource = nextCustomMap ?? customFormations;
      const source = STANDARD_FORMATIONS[key] ?? customSource[key];
      if (!source) return;

      const nextPlayers = clonePlayers(source.players);
      const nextSelected =
        nextPlayers.find((p) => p.id === selectedPlayerId) ?? nextPlayers[0];

      setCurrentFormationKey(key);
      setPlayers(nextPlayers);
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
            return { ...player, x, y };
          }
          return {
            ...player,
            x,
            y,
            code: zone.position.code,
            role: zone.position.role,
            cat: zone.position.cat,
          };
        })
      );

      if (target && target.cat !== 'GK' && id === selectedPlayerId) {
        setActiveSkillFilter(zone.position.cat);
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

  const handleSavePosition = useCallback(async () => {
    if (isCustomSelected) {
      const nextPlayers = clonePlayers(players);
      try {
        await updateCustomFormation(currentFormationKey, {
          name: activeFormationName,
          players: nextPlayers,
        });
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
          name: activeFormationName,
          players: nextPlayers,
        },
      };
      setCustomFormations(nextCustom);
      persistCustomFormations(nextCustom);
      setIsDirty(false);
    }
    setPendingPositionSave(false);
    showToast(
      selectedPlayer
        ? `Locked ${selectedPlayer.code} at ${selectedPlayer.x.toFixed(1)}%, ${selectedPlayer.y.toFixed(1)}%`
        : 'Position locked'
    );
  }, [
    activeFormationName,
    currentFormationKey,
    customFormations,
    isCustomSelected,
    players,
    selectedPlayer,
    showToast,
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

  const handleResetPitch = useCallback(() => {
    loadFormation(currentFormationKey);
    showToast('Pitch positions reset');
  }, [currentFormationKey, loadFormation, showToast]);

  const handleConfirmSaveFormation = useCallback(
    async (rawName: string) => {
      const name = rawName || `Custom ${Object.keys(customFormations).length + 1}`;
      const snapshot = clonePlayers(players);

      let key = `custom-${Date.now()}`;
      let savedName = name;
      let savedPlayers = snapshot;

      try {
        const saved = await createCustomFormation({ name, players: snapshot });
        key = saved.id;
        savedName = saved.name;
        savedPlayers = saved.players;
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
        },
      };

      persistCustomFormations(nextCustom);
      setCustomFormations(nextCustom);
      loadFormation(key, nextCustom);
      setIsSaveModalOpen(false);
      showToast(`Saved "${savedName}"`);
    },
    [customFormations, loadFormation, players, showToast]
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
        currentFormationKey={currentFormationKey}
        standardFormations={STANDARD_FORMATIONS}
        customFormations={customFormations}
        isCustomSelected={isCustomSelected}
        onSelectFormation={(key) => loadFormation(key)}
        onResetPitch={handleResetPitch}
        onOpenSaveModal={() => setIsSaveModalOpen(true)}
        onDeleteCustomFormation={handleDeleteCustomFormation}
      />

      <main className="flex-1 w-full px-page-margin py-gutter-md grid grid-cols-1 lg:grid-cols-[296px_minmax(0,1fr)_288px] xl:grid-cols-[312px_minmax(0,1fr)_304px] gap-gutter-md xl:gap-gutter-lg items-stretch">
        <SkillSidebar
          selectedPlayer={selectedPlayer}
          activeSkillFilter={activeSkillFilter}
          onChangeSkillFilter={setActiveSkillFilter}
          onToggleSkill={handleToggleSkill}
        />

        <section className="order-1 lg:order-2 flex flex-col min-w-0 lg:h-[calc(100dvh-92px)] lg:min-h-[540px]">
          <PitchCanvas
            formationWatermark={formationWatermark}
            players={players}
            selectedPlayerId={selectedPlayer.id}
            draggingPlayerId={draggingPlayerId}
            onSelectPlayer={handleSelectPlayer}
            onDragStart={handleDragStart}
            onMovePlayer={handleMovePlayer}
            onPlayerDragEnd={handlePlayerDragEnd}
          />
        </section>

        <TacticalStatusBar
          activeFormationName={activeFormationName}
          isDirty={isDirty}
          selectedPlayer={selectedPlayer}
          pendingPositionSave={pendingPositionSave}
          totalPlayers={players.length}
          breakdown={tacticalBreakdown}
          onSavePosition={handleSavePosition}
        />
      </main>

      <SaveFormationModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onConfirmSave={handleConfirmSaveFormation}
      />

      <Toast message={toastMessage} />
    </div>
  );
}

export default App;
