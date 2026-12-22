import { useCallback, useEffect, useRef, useState } from 'react';

const NEAR_BOTTOM_THRESHOLD_PX = 120;

function readSavedScroll(key: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeSavedScroll(key: string, top: number): void {
  try {
    window.sessionStorage.setItem(key, String(Math.round(top)));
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
  const isNearBottomRef = useRef(true);
  const pendingSendScrollRef = useRef(false);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);

  const hasMessages = messageCount > 0;

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el || isRestoringRef.current) return;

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
      if (!el) return;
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
    if (!el) return;
    initializedKeysRef.current.add(nextKey);
    positionsRef.current.set(nextKey, el.scrollTop);
    writeSavedScroll(nextKey, el.scrollTop);
  }, []);

  // Reset saved offset when starting a brand-new conversation
  const resetForNewChat = useCallback((newKey: string) => {
    positionsRef.current.delete(newKey);
    initializedKeysRef.current.delete(newKey);
    try {
      window.sessionStorage.removeItem(newKey);
    } catch {
      // Ignore storage errors
    }
    isNearBottomRef.current = true;
    setShowJumpToBottom(false);
  }, []);

  // Restore exact saved scroll position when opening drawer, switching back to chat tab, or switching threads
  useEffect(() => {
    if (!isVisible) return;
    const el = containerRef.current;
    if (!el) return;

    if (!hasMessages) {
      setShowJumpToBottom(false);
      return;
    }

    const saved = positionsRef.current.get(storageKey) ?? readSavedScroll(storageKey);

    // First-ever visit to a thread with no saved offset: land cleanly at bottom once (no repeat jumps)
    if (saved === null && !initializedKeysRef.current.has(storageKey)) {
      initializedKeysRef.current.add(storageKey);
      const raf = window.requestAnimationFrame(() => {
        const node = containerRef.current;
        if (!node) return;
        isRestoringRef.current = true;
        const maxTop = Math.max(0, node.scrollHeight - node.clientHeight);
        node.scrollTop = maxTop;
        positionsRef.current.set(storageKey, maxTop);
        writeSavedScroll(storageKey, maxTop);
        isNearBottomRef.current = true;
        setShowJumpToBottom(false);
        window.requestAnimationFrame(() => {
          isRestoringRef.current = false;
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (saved !== null) {
      initializedKeysRef.current.add(storageKey);
      const raf = window.requestAnimationFrame(() => {
        const node = containerRef.current;
        if (!node) return;
        isRestoringRef.current = true;
        const maxTop = Math.max(0, node.scrollHeight - node.clientHeight);
        const clamped = Math.min(saved, maxTop);
        node.scrollTop = clamped;
        const nearBottom = maxTop - clamped <= NEAR_BOTTOM_THRESHOLD_PX;
        isNearBottomRef.current = nearBottom;
        setShowJumpToBottom(!nearBottom);
        window.requestAnimationFrame(() => {
          isRestoringRef.current = false;
        });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isVisible, storageKey, hasMessages]);

  // Only scroll down after explicit user send — never on refetch, tab switch, reopen, or while reading
  useEffect(() => {
    if (!isVisible) return;
    if (pendingSendScrollRef.current) {
      pendingSendScrollRef.current = false;
      const raf = window.requestAnimationFrame(() => {
        scrollToBottom('smooth');
      });
      return () => window.cancelAnimationFrame(raf);
    }
    const el = containerRef.current;
    if (!el || !hasMessages) return;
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
