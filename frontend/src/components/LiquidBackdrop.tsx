export function LiquidBackdrop() {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#040705]"
      aria-hidden="true"
    >
      {/* Flowing Smoked Emerald & Platinum Silk Ribbons (visible through Liquid Glass cards) */}
      <div
        className="liquid-silk-a absolute -top-[22%] -left-[12%] w-[78vw] h-[72vh] rounded-full blur-[95px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse at 40% 45%, rgba(26, 232, 133, 0.22) 0%, rgba(18, 92, 54, 0.24) 38%, rgba(220, 240, 230, 0.08) 64%, transparent 78%)',
        }}
      />

      <div
        className="liquid-silk-b absolute -bottom-[24%] -right-[10%] w-[82vw] h-[74vh] rounded-full blur-[105px] opacity-55"
        style={{
          background:
            'radial-gradient(ellipse at 55% 55%, rgba(26, 232, 133, 0.20) 0%, rgba(12, 72, 44, 0.26) 42%, rgba(210, 235, 224, 0.07) 68%, transparent 80%)',
        }}
      />

      {/* Organic Curved Silk Light Caustics */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="liquid-silk-wave absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="silk-ribbon-1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="32%" stopColor="rgba(235,248,242,0.16)" />
            <stop offset="52%" stopColor="rgba(26,232,133,0.22)" />
            <stop offset="72%" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          <linearGradient id="silk-ribbon-2" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(26,232,133,0)" />
            <stop offset="40%" stopColor="rgba(26,232,133,0.18)" />
            <stop offset="65%" stopColor="rgba(220,238,228,0.14)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          <filter id="silk-soft-blur">
            <feGaussianBlur stdDeviation="24" />
          </filter>
        </defs>

        <g filter="url(#silk-soft-blur)">
          <path
            d="M -120 620 C 240 420, 480 680, 820 440 C 1100 240, 1280 390, 1580 180"
            fill="none"
            stroke="url(#silk-ribbon-1)"
            strokeWidth="120"
            strokeLinecap="round"
          />
          <path
            d="M -80 280 C 310 510, 560 190, 910 470 C 1180 690, 1340 460, 1560 660"
            fill="none"
            stroke="url(#silk-ribbon-2)"
            strokeWidth="95"
            strokeLinecap="round"
          />
          <path
            d="M 180 860 C 440 580, 690 760, 960 420 C 1140 190, 1320 260, 1500 120"
            fill="none"
            stroke="url(#silk-ribbon-1)"
            strokeWidth="44"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
      </svg>

      {/* Subtle top-down vignette to keep deep contrast crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 35%, rgba(2, 4, 3, 0.72) 100%)',
        }}
      />
    </div>
  );
}
