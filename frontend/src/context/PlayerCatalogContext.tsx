import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { fetchPlayers, resolvePlayerImageUrl } from '../api/playersApi';
import type { PlayerCatalogRecord } from '../types/formation';
import { normalizeTelemetryName } from '../utils/playerTelemetry';

export interface CatalogImageLookup {
  byId: Record<string, string>;
  byName: Record<string, string>;
  byLowerName: Record<string, string>;
}

interface PlayerCatalogContextValue {
  players: PlayerCatalogRecord[];
  loading: boolean;
  catalogImages: CatalogImageLookup;
  refreshCatalog: (force?: boolean) => Promise<PlayerCatalogRecord[]>;
  invalidateCatalog: () => void;
  upsertCatalogPlayer: (player: PlayerCatalogRecord) => void;
  removeCatalogPlayer: (playerId: string) => void;
}

const PlayerCatalogContext = createContext<PlayerCatalogContextValue | null>(null);

export function PlayerCatalogProvider({ children }: { children: ReactNode }) {
  const [players, setPlayers] = useState<PlayerCatalogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const loadedRef = useRef(false);
  const inFlightRef = useRef<Promise<PlayerCatalogRecord[]> | null>(null);

  const refreshCatalog = useCallback(async (force = false): Promise<PlayerCatalogRecord[]> => {
    if (!force && loadedRef.current) {
      return players;
    }
    if (inFlightRef.current) {
      return inFlightRef.current;
    }
    setLoading(true);
    const req = fetchPlayers({ limit: 200 })
      .then((list) => {
        loadedRef.current = true;
        setPlayers(list);
        return list;
      })
      .catch(() => {
        return players;
      })
      .finally(() => {
        inFlightRef.current = null;
        setLoading(false);
      });
    inFlightRef.current = req;
    return req;
  }, [players]);

  const invalidateCatalog = useCallback(() => {
    loadedRef.current = false;
    void refreshCatalog(true);
  }, [refreshCatalog]);

  const upsertCatalogPlayer = useCallback((player: PlayerCatalogRecord) => {
    loadedRef.current = true;
    setPlayers((prev) => {
      const idx = prev.findIndex((p) => p.id === player.id);
      if (idx === -1) return [player, ...prev];
      const next = [...prev];
      next[idx] = player;
      return next;
    });
  }, []);

  const removeCatalogPlayer = useCallback((playerId: string) => {
    setPlayers((prev) => prev.filter((p) => p.id !== playerId));
  }, []);

  // Load the shared player catalog once when the app mounts
  useEffect(() => {
    void refreshCatalog(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalogImages = useMemo<CatalogImageLookup>(() => {
    const byId: Record<string, string> = {};
    const byName: Record<string, string> = {};
    const byLowerName: Record<string, string> = {};
    for (const p of players) {
      const resolved = resolvePlayerImageUrl(p.imageUrl);
      if (!resolved) continue;
      if (p.imageUrl) {
        byId[p.id] = p.imageUrl;
      }
      const norm = normalizeTelemetryName(p.name);
      if (norm && !byName[norm] && p.imageUrl) {
        byName[norm] = p.imageUrl;
      }
      const lower = p.name.trim().toLowerCase();
      if (lower && !byLowerName[lower]) {
        byLowerName[lower] = resolved;
      }
    }
    return { byId, byName, byLowerName };
  }, [players]);

  const value = useMemo<PlayerCatalogContextValue>(
    () => ({
      players,
      loading,
      catalogImages,
      refreshCatalog,
      invalidateCatalog,
      upsertCatalogPlayer,
      removeCatalogPlayer,
    }),
    [
      players,
      loading,
      catalogImages,
      refreshCatalog,
      invalidateCatalog,
      upsertCatalogPlayer,
      removeCatalogPlayer,
    ]
  );

  return (
    <PlayerCatalogContext.Provider value={value}>
      {children}
    </PlayerCatalogContext.Provider>
  );
}

export function usePlayerCatalog(): PlayerCatalogContextValue {
  const ctx = useContext(PlayerCatalogContext);
  if (!ctx) {
    throw new Error('usePlayerCatalog must be used inside PlayerCatalogProvider');
  }
  return ctx;
}
