import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function GoalkeeperGloveIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {/* Goalkeeper glove silhouette with fingers, angled thumb, and wrist cuff */}
      <path d="M8 17V7.8a1.2 1.2 0 0 1 2.4 0V11" />
      <path d="M10.4 11V5.8a1.2 1.2 0 0 1 2.4 0V11" />
      <path d="M12.8 11V6.2a1.2 1.2 0 0 1 2.4 0V11.5" />
      <path d="M15.2 11.5V8.4a1.15 1.15 0 0 1 2.3 0V14c0 2.1-1.1 3.7-2.7 4.4" />
      <path d="M8 13.8 5.9 11.6a1.2 1.2 0 0 0-1.7 1.7l3 3.4c.5.6 1.1 1.1 1.6 1.4" />
      <rect x="8.2" y="18.2" width="6.8" height="3" rx="1" />
    </svg>
  );
}

export function DefenderShieldIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M12 3.2 18.8 6v5.4c0 4.6-2.9 8.2-6.8 9.6-3.9-1.4-6.8-5-6.8-9.6V6L12 3.2Z" />
      <path d="M12 7.2v9.5" />
      <path d="M8.5 11.2h7" />
    </svg>
  );
}

export function PivotAnchorIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="5.5" r="2.1" />
      <path d="M12 7.6V20.5" />
      <path d="M8.5 10.5h7" />
      <path d="M5 14.5a7 7 0 0 0 14 0" />
      <path d="M4.2 15.8 5 14.2l1.6.8" />
      <path d="M19.8 15.8 19 14.2l-1.6.8" />
    </svg>
  );
}

export function MidfielderSettingsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c0 .69.41 1.31 1.04 1.59.22.1.46.15.71.15H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function WingerSpeedIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M13.2 2.8 5.6 13h6l-1 8.2 7.8-10.4h-6l.8-8Z" />
    </svg>
  );
}

export function ForwardTargetIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {/* Shot-on-target crosshair bullseye */}
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v3" />
      <path d="M12 18.5v3" />
      <path d="M2.5 12h3" />
      <path d="M18.5 12h3" />
    </svg>
  );
}
