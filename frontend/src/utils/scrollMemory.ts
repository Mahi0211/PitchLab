export const NEAR_BOTTOM_THRESHOLD_PX = 120;

export function getMaxScrollTop(scrollHeight: number, clientHeight: number): number {
  if (!Number.isFinite(scrollHeight) || !Number.isFinite(clientHeight)) return 0;
  return Math.max(0, scrollHeight - clientHeight);
}

export function clampScrollOffset(
  savedTop: number,
  scrollHeight: number,
  clientHeight: number
): number {
  const safeSaved = Number.isFinite(savedTop) && savedTop >= 0 ? savedTop : 0;
  return Math.min(safeSaved, getMaxScrollTop(scrollHeight, clientHeight));
}

export function isOffsetNearBottom(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  thresholdPx = NEAR_BOTTOM_THRESHOLD_PX
): boolean {
  const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
  return distanceFromBottom <= thresholdPx;
}

export function parseSavedScroll(raw: string | null): number | null {
  if (raw === null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
