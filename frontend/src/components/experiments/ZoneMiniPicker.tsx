import { PITCH_ZONES } from '../../data/zones';

interface ZoneMiniPickerProps {
  selectedZoneId: number;
  accent?: 'primary' | 'danger';
  onSelectZone: (zoneId: number) => void;
}

export function ZoneMiniPicker({
  selectedZoneId,
  accent = 'primary',
  onSelectZone,
}: ZoneMiniPickerProps) {
  const selectedZone = PITCH_ZONES.find((z) => z.id === selectedZoneId);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px] font-mono">
        <span className="text-dark-on-surface-variant">Attacking Upward ↑ (20-Zone Pitch)</span>
        <span className={accent === 'danger' ? 'text-dark-tertiary' : 'text-dark-primary'}>
          {selectedZone ? `Z${selectedZone.id} · ${selectedZone.name}` : `Zone ${selectedZoneId}`}
        </span>
      </div>

      <div
        className="relative w-full aspect-[4/3] rounded border border-[#2C6B43] overflow-hidden select-none"
        style={{
          background: 'linear-gradient(180deg, #113220 0%, #0D2518 50%, #113220 100%)',
        }}
      >
        {/* Halfway & penalty box guidelines */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-[#2C6B43]/60 pointer-events-none" />
        <div className="absolute left-[24%] right-[24%] top-0 h-[16.8%] border-b border-x border-[#2C6B43]/60 pointer-events-none" />
        <div className="absolute left-[24%] right-[24%] bottom-0 h-[16.8%] border-t border-x border-[#2C6B43]/60 pointer-events-none" />

        {PITCH_ZONES.map((zone) => {
          const active = zone.id === selectedZoneId;
          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onSelectZone(zone.id)}
              title={`Z${zone.id} · ${zone.name} (${zone.channel})`}
              style={{
                left: `${zone.rect.left}%`,
                top: `${zone.rect.top}%`,
                width: `${zone.rect.width}%`,
                height: `${zone.rect.height}%`,
              }}
              className={`absolute border border-[#2C6B43]/40 flex items-center justify-center font-mono text-[10px] transition-colors ${
                active
                  ? accent === 'danger'
                    ? 'bg-dark-tertiary/45 text-white border-dark-tertiary font-bold z-10'
                    : 'bg-dark-primary/40 text-white border-dark-primary font-bold z-10'
                  : 'text-white/55 hover:bg-white/10 hover:text-white'
              }`}
            >
              {zone.id}
            </button>
          );
        })}
      </div>
    </div>
  );
}
