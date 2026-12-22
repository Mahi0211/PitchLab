import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const NEAR_BOTTOM_THRESHOLD_PX = 120;

function readSavedScroll(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeSavedScroll(key: string, top: number): void {
  try {
    window.localStorage.setItem(key, String(Math.round(top)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useChatScrollMemory({
  storageKey,
  isVisible,
  messageCount,
  sending,
}: {
  storageKey: string;
  isVisible: boolean;
  messageCount: number;
  sending: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const positionsRef = useRef<Map<string, number>>(new Map());
  const initializedKeysRef = useRef<Set<string>>(new Set());
  const isRestoringRef = useRef(false);
  const restoreTimerRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const pendingSendScrollRef = useRef(false);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  const hasMessages = messageCount > 0;

  const scheduleEndRestore = useCallback(() => {
    if (restoreTimerRef.current !== null) {
      window.cancelAnimationFrame(restoreTimerRef.current);
    }
    restoreTimerRef.current = window.requestAnimationFrame(() => {
      isRestoringRef.current = false;
      restoreTimerRef.current = null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (restoreTimerRef.current !== null) {
        window.cancelAnimationFrame(restoreTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el || isRestoringRef.current || el.clientHeight === 0) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD_PX;
    isNearBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom && hasMessages);

    if (hasMessages) {
      positionsRef.current.set(storageKey, el.scrollTop);
      writeSavedScroll(storageKey, el.scrollTop);
    }
  }, [storageKey, hasMessages]);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const el = containerRef.current;
      if (!el || el.clientHeight === 0) return;
      el.scrollTo({ top: el.scrollHeight, behavior });
      isNearBottomRef.current = true;
      setShowJumpToBottom(false);
      if (hasMessages) {
        const targetTop = Math.max(0, el.scrollHeight - el.clientHeight);
        positionsRef.current.set(storageKey, targetTop);
        writeSavedScroll(storageKey, targetTop);
      }
    },
    [storageKey, hasMessages]
  );

  // Trigger a scroll only when the user explicitly submits a new message
  const requestScrollOnSend = useCallback(() => {
    pendingSendScrollRef.current = true;
  }, []);

  // Preserve current viewport position when a newly created draft session receives its real DB id
  const carryPositionToKey = useCallback((nextKey: string) => {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    initializedKeysRef.current.add(nextKey);
    positionsRef.current.set(nextKey, el.scrollTop);
    writeSavedScroll(nextKey, el.scrollTop);
  }, []);

  // Reset saved offset when starting a brand-new conversation
  const resetForNewChat = useCallback((newKey: string) => {
    positionsRef.current.delete(newKey);
    initializedKeysRef.current.delete(newKey);
    try {
      window.localStorage.removeItem(newKey);
    } catch {
      // Ignore storage errors
    }
    isNearBottomRef.current = true;
    setShowJumpToBottom(false);
  }, []);

  // Apply saved scroll position synchronously BEFORE browser paint (zero top flash / delayed jump)
  useLayoutEffect(() => {
    if (!isVisible) return;
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;

    if (!hasMessages) {
      setShowJumpToBottom(false);
      return;
    }

    const saved = positionsRef.current.get(storageKey) ?? readSavedScroll(storageKey);

    isRestoringRef.current = true;
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);

    if (saved === null && !initializedKeysRef.current.has(storageKey)) {
      initializedKeysRef.current.add(storageKey);
      el.scrollTop = maxTop;
      positionsRef.current.set(storageKey, maxTop);
      writeSavedScroll(storageKey, maxTop);
      isNearBottomRef.current = true;
      setShowJumpToBottom(false);
      scheduleEndRestore();
      return;
    }

    if (saved !== null) {
      initializedKeysRef.current.add(storageKey);
      const clamped = Math.min(saved, maxTop);
      el.scrollTop = clamped;
      const nearBottom = maxTop - clamped <= NEAR_BOTTOM_THRESHOLD_PX;
      isNearBottomRef.current = nearBottom;
      setShowJumpToBottom(!nearBottom);
      scheduleEndRestore();
      return;
    }

    isRestoringRef.current = false;
  }, [isVisible, storageKey, hasMessages, scheduleEndRestore]);

  // Only scroll down after explicit user send — never on refetch, tab switch, reopen, or while reading
  useEffect(() => {
    if (!isVisible) return;
    if (pendingSendScrollRef.current) {
      pendingSendScrollRef.current = false;
      scrollToBottom('smooth');
      return;
    }
    const el = containerRef.current;
    if (!el || !hasMessages || el.clientHeight === 0) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD_PX;
    isNearBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom);
  }, [isVisible, messageCount, sending, hasMessages, scrollToBottom]);

  return {
    containerRef,
    handleScroll,
    scrollToBottom,
    requestScrollOnSend,
    carryPositionToKey,
    resetForNewChat,
    showJumpToBottom,
  };
}
