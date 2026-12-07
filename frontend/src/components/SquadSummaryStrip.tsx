import type { ComponentType, SVGProps } from 'react';
import type { RoleSubCount, TacticalBreakdown } from '../types/formation';
import {
  DefenderShieldIcon,
  ForwardTargetIcon,
  GoalkeeperGloveIcon,
  MidfielderSettingsIcon,
  PivotAnchorIcon,
  WingerSpeedIcon,
} from './icons/TacticalIcons';

type RoleIcon = ComponentType<SVGProps<SVGSVGElement>>;

interface CompactRoleCardProps {
  title: string;
  count: number;
  Icon: RoleIcon;
}

function CompactRoleCard({ title, count, Icon }: CompactRoleCardProps) {
  const isActive = count > 0;

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded p-gutter-md flex flex-col justify-between gap-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-xs">
        <span
          className={`flex items-center justify-center ${
            isActive ? 'text-dark-on-primary-container' : 'text-dark-outline'
          }`}
        >
          <Icon className="w-4 h-4" />
        </span>
        <span
          className={`font-headline text-title-sm font-bold tabular-nums leading-none ${
            isActive ? 'text-dark-on-surface' : 'text-dark-outline'
          }`}
        >
          {count}
        </span>
      </div>
      <span
        className={`font-body text-body-sm leading-tight ${
          isActive ? 'text-dark-secondary' : 'text-dark-outline'
        }`}
      >
        {title}
      </span>
    </div>
  );
}

interface HorizontalRoleCardProps {
  title: string;
  total: number;
  Icon: RoleIcon;
  roles: readonly RoleSubCount[];
}

function HorizontalRoleCard({ title, total, Icon, roles }: HorizontalRoleCardProps) {
  const isActive = total > 0;

  return (
    <div className="bg-dark-surface-container border border-dark-outline-variant rounded px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm">
      <div className="flex items-center gap-gutter-sm min-w-0">
        <span
          className={`w-8 h-8 rounded border flex items-center justify-center shrink-0 ${
            isActive
              ? 'bg-dark-primary-container border-dark-primary/30 text-dark-on-primary-container'
              : 'bg-dark-surface-container-high border-dark-outline-variant text-dark-outline'
          }`}
        >
          <Icon className="w-4 h-4" />
        </span>

        <div className="flex flex-col min-w-0">
          <span
            className={`font-headline text-body-md font-semibold leading-tight ${
              isActive ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
            }`}
          >
            {title}
          </span>
          <div className="flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] leading-tight mt-0.5 tabular-nums">
            {roles.map((role, index) => (
              <span key={role.label} className="inline-flex items-center gap-1">
                {index > 0 && <span className="text-dark-outline">·</span>}
                <span className={role.count > 0 ? 'text-dark-secondary' : 'text-dark-outline'}>
                  {role.label}
                </span>
                <span
                  className={
                    role.count > 0
                      ? 'text-dark-on-surface font-semibold'
                      : 'text-dark-outline'
                  }
                >
                  {role.count}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <span
        className={`font-headline text-headline-md font-bold tabular-nums shrink-0 ${
          isActive ? 'text-dark-on-surface' : 'text-dark-outline'
        }`}
      >
        {total}
      </span>
    </div>
  );
}

interface SquadSummaryStripProps {
  breakdown: TacticalBreakdown;
}

export function SquadSummaryStrip({ breakdown }: SquadSummaryStripProps) {
  return (
    <div className="flex flex-col gap-gutter-sm" aria-label="Tactical role counts">
      {/* Row 1: Goalkeeper + Pivot */}
      <div className="grid grid-cols-2 gap-gutter-sm">
        <CompactRoleCard
          title="Goalkeeper"
          count={breakdown.goalkeeper}
          Icon={GoalkeeperGloveIcon}
        />
        <CompactRoleCard
          title="Pivot"
          count={breakdown.pivot}
          Icon={PivotAnchorIcon}
        />
      </div>

      {/* Rows 2-5: Defenders, Midfielders, Wingers, Forwards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-gutter-sm">
        <HorizontalRoleCard
          title="Defenders"
          total={breakdown.defenders.total}
          Icon={DefenderShieldIcon}
          roles={breakdown.defenders.roles}
        />
        <HorizontalRoleCard
          title="Midfielders"
          total={breakdown.midfielders.total}
          Icon={MidfielderSettingsIcon}
          roles={breakdown.midfielders.roles}
        />
        <HorizontalRoleCard
          title="Wingers"
          total={breakdown.wingers.total}
          Icon={WingerSpeedIcon}
          roles={breakdown.wingers.roles}
        />
        <HorizontalRoleCard
          title="Forwards"
          total={breakdown.forwards.total}
          Icon={ForwardTargetIcon}
          roles={breakdown.forwards.roles}
        />
      </div>
    </div>
  );
}
