import { useEffect, useState } from 'react';

/**
 * Keeps an overlay mounted briefly while its CSS exit animation plays.
 */
export function usePresence(isOpen: boolean, exitDurationMs = 190): {
  mounted: boolean;
  closing: boolean;
} {
  const [mounted, setMounted] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, exitDurationMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, exitDurationMs]);

  return {
    mounted: isOpen || mounted,
    closing: !isOpen && mounted,
  };
}
