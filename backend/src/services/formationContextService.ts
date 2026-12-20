import { computeTacticalBreakdown, normalizePlayers, normalizeTeamTactics } from '../domain/tactics.js';
import type {
  BenchPlayerSlot,
  PlayerCatalogRecord,
  PlayerSlot,
  TacticalBreakdown,
  TeamTacticsConfig,
} from '../domain/types.js';
import { getZoneAtCoords } from '../domain/zones.js';
import { normalizePlayerSearchText, type PlayerRepository } from '../repositories/playerRepo.js';

export interface HydratedStarterSlot {
  slotId: number;
  code: string;
  role: string;
  zoneId: number;
  zoneName: string;
  x: number;
  y: number;
  defensiveShape?: {
    code: string;
    zoneId: number;
    x: number;
    y: number;
  };
  instructions: string[];
  assignedName?: string;
  overallRating?: number;
  naturalPosition?: string;
  playablePositions: string[];
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
  outOfPosition: boolean;
  catalogRecord?: PlayerCatalogRecord;
}

export interface HydratedBenchSlot {
  benchSlot: number;
  code: string;
  assignedName?: string;
  overallRating?: number;
  attackingPlaystyle?: string;
  defendingPlaystyle?: string;
  catalogRecord?: PlayerCatalogRecord;
}

export interface FormationContextSnapshot {
  formationKey: string;
  formationName: string;
  fluidFormationEnabled: boolean;
  teamTactics: TeamTacticsConfig;
  tacticalBreakdown: TacticalBreakdown;
  starters: HydratedStarterSlot[];
  bench: HydratedBenchSlot[];
  structuralNotes: string[];
  missingRoleSignals: string[];
  outOfPositionSlots: Array<{ slotId: number; code: string; playerName: string; naturalPosition: string }>;
}

export interface RawFormationContextInput {
  formationKey?: string;
  formationName?: string;
  players?: PlayerSlot[];
  bench?: BenchPlayerSlot[];
  fluidFormationEnabled?: boolean;
  teamTactics?: Partial<TeamTacticsConfig>;
}

export async function buildFormationContext(params: {
  input?: RawFormationContextInput;
  playerRepo: PlayerRepository;
}): Promise<FormationContextSnapshot> {
  const { input, playerRepo } = params;
  const catalog = await playerRepo.search({ limit: 200 });
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const byNormName = new Map<string, PlayerCatalogRecord>();
  for (const p of catalog) {
    const norm = normalizePlayerSearchText(p.name);
    if (norm && !byNormName.has(norm)) {
      byNormName.set(norm, p);
    }
  }

  const players = normalizePlayers(input?.players ?? []);
  const benchRaw = input?.bench ?? [];
  const teamTactics = normalizeTeamTactics(input?.teamTactics);
  const tacticalBreakdown = computeTacticalBreakdown(players);
  const fluidEnabled = Boolean(input?.fluidFormationEnabled);

  const starters: HydratedStarterSlot[] = players.map((p) => {
    const zone = getZoneAtCoords(p.x, p.y);
    const ap = p.assignedPlayer;
    const catalogRecord =
      (ap?.playerId ? byId.get(ap.playerId) : undefined) ??
      (ap?.name ? byNormName.get(normalizePlayerSearchText(ap.name)) : undefined);
    const naturalPos = catalogRecord?.naturalPosition ?? ap?.naturalPosition;
    const playablePositions = Array.from(
      new Set([
        ...(catalogRecord?.playablePositions ?? ap?.playablePositions ?? []),
        ...(naturalPos ? [naturalPos] : []),
      ])
    ).map((pos) => pos.toUpperCase());
    const outOfPosition =
      Boolean(ap) &&
      playablePositions.length > 0 &&
      !playablePositions.includes(p.code.trim().toUpperCase());

    const defPos =
      fluidEnabled && p.defensivePosition
        ? {
            code: p.defensivePosition.code,
            zoneId: getZoneAtCoords(p.defensivePosition.x, p.defensivePosition.y).id,
            x: p.defensivePosition.x,
            y: p.defensivePosition.y,
          }
        : undefined;

    return {
      slotId: p.id,
      code: p.code,
      role: p.role,
      zoneId: p.zoneId ?? zone.id,
      zoneName: zone.name,
      x: p.x,
      y: p.y,
      defensiveShape: defPos,
      instructions: p.instructions ?? [],
      assignedName: catalogRecord?.name ?? ap?.name,
      overallRating: catalogRecord?.overallRating ?? ap?.overallRating,
      naturalPosition: naturalPos,
      playablePositions,
      attackingPlaystyle:
        catalogRecord?.attackingPlaystyle || ap?.attackingPlaystyle || ap?.playerPlaystyle,
      defendingPlaystyle: catalogRecord?.defendingPlaystyle || ap?.defendingPlaystyle,
      outOfPosition,
      catalogRecord,
    };
  });

  const bench: HydratedBenchSlot[] = benchRaw
    .filter((b) => Boolean(b.assignedPlayer))
    .map((b) => {
      const ap = b.assignedPlayer!;
      const catalogRecord =
        (ap.playerId ? byId.get(ap.playerId) : undefined) ??
        byNormName.get(normalizePlayerSearchText(ap.name));
      return {
        benchSlot: b.benchSlot,
        code: b.code,
        assignedName: catalogRecord?.name ?? ap.name,
        overallRating: catalogRecord?.overallRating ?? ap.overallRating,
        attackingPlaystyle:
          catalogRecord?.attackingPlaystyle || ap.attackingPlaystyle || ap.playerPlaystyle,
        defendingPlaystyle: catalogRecord?.defendingPlaystyle || ap.defendingPlaystyle,
        catalogRecord,
      };
    });

  const structuralNotes: string[] = [];
  const missingRoleSignals: string[] = [];
  const outOfPositionSlots = starters
    .filter((s) => s.outOfPosition && s.assignedName && s.naturalPosition)
    .map((s) => ({
      slotId: s.slotId,
      code: s.code,
      playerName: s.assignedName!,
      naturalPosition: s.naturalPosition!,
    }));

  const dmfStarters = starters.filter((s) => s.code === 'DMF');
  const widePlayers = starters.filter((s) => ['LWF', 'RWF', 'LMF', 'RMF'].includes(s.code));
  const cbStarters = starters.filter((s) => s.code === 'CB');
  const amfStarters = starters.filter((s) => s.code === 'AMF');
  const cfStarters = starters.filter((s) => s.code === 'CF' || s.code === 'SS');
  const fullbacks = starters.filter((s) => s.code === 'LB' || s.code === 'RB');

  if (starters.length > 0) {
    if (dmfStarters.length === 0) {
      missingRoleSignals.push('No natural DMF pivot in the starting XI — central counterattack shield is thin.');
    } else if (dmfStarters.length === 1) {
      const lone = dmfStarters[0];
      const isAnchor = (lone.attackingPlaystyle ?? '').toLowerCase().includes('anchor');
      const hasProtectiveInst = lone.instructions.some((i) =>
        ['Anchored', 'Deep Line', 'Defensive'].includes(i)
      );
      if (!isAnchor && !hasProtectiveInst) {
        missingRoleSignals.push(
          `Single DMF pivot (${lone.assignedName ?? `Slot #${lone.slotId}`}) lacks Anchor Man playstyle or Anchored/Deep Line instruction.`
        );
      } else {
        structuralNotes.push(
          `Single DMF pivot (${lone.assignedName ?? `Slot #${lone.slotId}`}) is protected (${lone.attackingPlaystyle || lone.instructions.join(', ')}).`
        );
      }
    } else {
      structuralNotes.push(`Double-pivot DMF screen deployed (${dmfStarters.length} DMFs).`);
    }

    if (widePlayers.length === 0) {
      missingRoleSignals.push(
        'No wingers/wide midfielders (LWF/RWF/LMF/RMF) — width depends heavily on fullback overlaps.'
      );
    }

    if (cbStarters.length >= 2) {
      const cbStyles = cbStarters.map((cb) => (cb.attackingPlaystyle ?? '').toLowerCase());
      const allDestroyer = cbStyles.length >= 2 && cbStyles.every((st) => st.includes('destroyer'));
      const noStyle = cbStyles.every((st) => !st || st === 'none' || st === 'basic');
      if (allDestroyer) {
        missingRoleSignals.push(
          'All CBs are Destroyer playstyle — high risk of stepping out together and exposing central through-balls.'
        );
      } else if (!noStyle && cbStyles.some((s) => s.includes('build up')) && cbStyles.some((s) => s.includes('destroyer'))) {
        structuralNotes.push('Balanced Build Up + Destroyer centre-back pairing.');
      }
    }

    const creativeLink = starters.some((s) => {
      const st = (s.attackingPlaystyle ?? '').toLowerCase();
      return (
        st.includes('creative playmaker') ||
        st.includes('orchestrator') ||
        st.includes('classic no. 10') ||
        st.includes('hole player')
      );
    });
    if (!creativeLink && amfStarters.length === 0) {
      missingRoleSignals.push(
        'No Creative Playmaker / Orchestrator / Hole Player identified in XI — chance creation may rely purely on direct runs.'
      );
    }

    if (cfStarters.length >= 1) {
      const cfRoles = cfStarters.map((f) => f.attackingPlaystyle || 'Unassigned').join(', ');
      structuralNotes.push(`Forward line (${cfStarters.length} CF/SS): ${cfRoles}.`);
    }

    const offensiveFbs = fullbacks.filter(
      (fb) =>
        (fb.attackingPlaystyle ?? '').toLowerCase().includes('offensive') ||
        (fb.attackingPlaystyle ?? '').toLowerCase().includes('finisher')
    );
    if (offensiveFbs.length === 2 && !fullbacks.some((fb) => fb.instructions.includes('Defensive'))) {
      missingRoleSignals.push(
        'Both fullbacks are attacking profiles with no Defensive instruction — vulnerable behind flanks during transitions.'
      );
    }
  }

  return {
    formationKey: input?.formationKey || '',
    formationName: input?.formationName || 'Current Lab Formation',
    fluidFormationEnabled: fluidEnabled,
    teamTactics,
    tacticalBreakdown,
    starters,
    bench,
    structuralNotes,
    missingRoleSignals,
    outOfPositionSlots,
  };
}

export function formatFormationContextForPrompt(ctx: FormationContextSnapshot): string {
  const starterLines = ctx.starters.map((s) => {
    const defPart = s.defensiveShape
      ? ` | DEF:${s.defensiveShape.code}@Z${s.defensiveShape.zoneId}`
      : '';
    const styleStr = [
      s.attackingPlaystyle ? `ATK=${s.attackingPlaystyle}` : '',
      s.defendingPlaystyle ? `DEF=${s.defendingPlaystyle}` : '',
    ]
      .filter(Boolean)
      .join('/');
    const skillsStr =
      s.catalogRecord?.skills && s.catalogRecord.skills.length > 0
        ? ` | Skills=[${s.catalogRecord.skills.slice(0, 6).join(', ')}]`
        : '';
    const instStr = s.instructions.length > 0 ? ` | Inst=[${s.instructions.join(', ')}]` : '';
    const oopFlag = s.outOfPosition ? ' [OUT-OF-POSITION]' : '';
    return `  - #${s.slotId} ${s.code}@Z${s.zoneId}(${s.x.toFixed(0)}%,${s.y.toFixed(0)}%)${defPart}: ${
      s.assignedName ?? 'Unassigned'
    }${s.overallRating ? ` (OVR ${s.overallRating})` : ''}${styleStr ? ` · ${styleStr}` : ''}${
      s.naturalPosition ? ` · Nat ${s.naturalPosition}` : ''
    }${oopFlag}${instStr}${skillsStr}`;
  });

  const benchLines = ctx.bench.map(
    (b) =>
      `  - B${b.benchSlot} (${b.code}): ${b.assignedName ?? 'Empty'}${
        b.overallRating ? ` (OVR ${b.overallRating})` : ''
      }${b.attackingPlaystyle ? ` · ${b.attackingPlaystyle}` : ''}`
  );

  return [
    `FORMATION: ${ctx.formationName} (${ctx.teamTactics.teamPlaystyle}) | Fluid=${ctx.fluidFormationEnabled ? 'ON' : 'OFF'}`,
    `TACTICS: BuildUp=${ctx.teamTactics.buildUpApproach}, Attack=${ctx.teamTactics.attackingApproach}, Defense=${ctx.teamTactics.defensiveApproach}, Passing=${ctx.teamTactics.passingStyle}, Tempo=${ctx.teamTactics.tempo}, Press=${ctx.teamTactics.pressingIntensity}/10, Line=${ctx.teamTactics.defensiveLine}/10, Width=${ctx.teamTactics.width}/10`,
    `STARTING XI:\n${starterLines.join('\n') || '  (empty)'}`,
    benchLines.length > 0 ? `BENCH (${benchLines.length}/12):\n${benchLines.join('\n')}` : 'BENCH: none assigned',
    ctx.structuralNotes.length > 0 ? `STRUCTURAL POSITIVES: ${ctx.structuralNotes.join(' | ')}` : '',
    ctx.missingRoleSignals.length > 0
      ? `STRUCTURAL WARNINGS: ${ctx.missingRoleSignals.join(' | ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}
