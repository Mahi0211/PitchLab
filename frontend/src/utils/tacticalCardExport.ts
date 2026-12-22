import type { MatchBlockDetail } from '../types/formation';
import { computeExperimentLeaderboards } from './experimentLeaders';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates a crisp 1200x675 shareable PNG tactical card directly on HTML5 Canvas
 * using only real PitchLab experiment data.
 */
export function renderTacticalCardCanvas(block: MatchBlockDetail): HTMLCanvasElement {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#050C08');
  bg.addColorStop(0.55, '#091811');
  bg.addColorStop(1, '#040806');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle emerald radial glow
  const glow = ctx.createRadialGradient(260, 120, 40, 260, 120, 480);
  glow.addColorStop(0, 'rgba(26, 232, 133, 0.18)');
  glow.addColorStop(1, 'rgba(26, 232, 133, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Card border frame
  roundRect(ctx, 24, 24, width - 48, height - 48, 22);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Brand + Header
  ctx.fillStyle = '#1AE885';
  ctx.font = '700 13px "Source Code Pro", monospace';
  ctx.fillText('PITCHLAB · TACTICAL INTEL 2.0', 60, 74);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "Albert Sans", sans-serif';
  ctx.fillText(block.name, 60, 122);

  ctx.fillStyle = '#9FB2A7';
  ctx.font = '500 16px "Commissioner", sans-serif';
  ctx.fillText(
    `${block.formationName}  ·  ${block.teamTactics.teamPlaystyle}  ·  Press ${block.teamTactics.pressingIntensity}/10 · Line ${block.teamTactics.defensiveLine}/10`,
    60,
    154
  );

  // Left Pitch Diagram
  const px = 60;
  const py = 186;
  const pw = 360;
  const ph = 428;
  roundRect(ctx, px, py, pw, ph, 16);
  ctx.fillStyle = 'rgba(10, 46, 26, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(46, 114, 76, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pitch stripes & markings
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 12, py + ph / 2);
  ctx.lineTo(px + pw - 12, py + ph / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + pw / 2, py + ph / 2, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(px + pw * 0.24, py + 12, pw * 0.52, 54);
  ctx.strokeRect(px + pw * 0.24, py + ph - 66, pw * 0.52, 54);

  // Plot 11 starters
  for (const p of block.players) {
    const cx = px + (p.x / 100) * pw;
    const cy = py + (p.y / 100) * ph;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = p.code === 'GK' ? '#3B2B0B' : '#081810';
    ctx.fill();
    ctx.strokeStyle = p.code === 'GK' ? '#F5A623' : '#1AE885';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px "Source Code Pro", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.code, cx, cy);

    if (p.assignedPlayer?.name) {
      const short = p.assignedPlayer.name.split(/\s+/).slice(-1)[0].slice(0, 10);
      ctx.fillStyle = '#EDF3EF';
      ctx.font = '600 10px "Commissioner", sans-serif';
      ctx.fillText(short, cx, cy + 28);
    }
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Right KPI Grid
  const rx = 460;
  const rw = width - rx - 60;
  const pts = block.summary.wins * 3 + block.summary.draws;
  const kpis = [
    { label: 'RECORD', val: `${block.summary.wins}W-${block.summary.draws}D-${block.summary.losses}L`, color: '#1AE885' },
    { label: 'POINTS', val: `${pts} / ${block.targetMatches * 3}`, color: '#FFFFFF' },
    { label: 'WIN RATE', val: `${block.summary.winRatePct}%`, color: '#1AE885' },
    {
      label: 'GOAL DIFF',
      val: `${block.summary.goalDifference >= 0 ? '+' : ''}${block.summary.goalDifference} (${block.summary.goalsFor}:${block.summary.goalsAgainst})`,
      color: block.summary.goalDifference >= 0 ? '#1AE885' : '#F27988',
    },
  ];
  const kw = (rw - 18) / 2;
  kpis.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const kx = rx + col * (kw + 18);
    const ky = 186 + row * 94;
    roundRect(ctx, kx, ky, kw, 80, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#8D9F95';
    ctx.font = '600 11px "Source Code Pro", monospace';
    ctx.fillText(k.label, kx + 18, ky + 28);

    ctx.fillStyle = k.color;
    ctx.font = '700 24px "Albert Sans", sans-serif';
    ctx.fillText(k.val, kx + 18, ky + 60);
  });

  // Match Progression Pills
  ctx.fillStyle = '#8D9F95';
  ctx.font = '600 11px "Source Code Pro", monospace';
  ctx.fillText('MATCH PROGRESSION', rx, 398);

  const pillGap = 8;
  const pillW = (rw - pillGap * 9) / 10;
  for (let i = 0; i < Math.min(10, block.targetMatches); i += 1) {
    const m = block.matches[i];
    const mx = rx + i * (pillW + pillGap);
    const my = 412;
    roundRect(ctx, mx, my, pillW, 56, 10);
    ctx.fillStyle = !m
      ? 'rgba(255,255,255,0.03)'
      : m.result === 'W'
        ? 'rgba(22, 168, 98, 0.72)'
        : m.result === 'D'
          ? 'rgba(218, 128, 32, 0.72)'
          : 'rgba(214, 62, 80, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px "Source Code Pro", monospace';
    ctx.fillText(m ? `M${i + 1}·${m.result}` : `M${i + 1}`, mx + pillW / 2, my + 20);
    ctx.font = '700 14px "Albert Sans", sans-serif';
    ctx.fillText(m ? `${m.goalsFor}-${m.goalsAgainst}` : '—', mx + pillW / 2, my + 42);
  }
  ctx.textAlign = 'left';

  // Experiment Player Honours (real data only)
  const board = computeExperimentLeaderboards(block);
  if (board.cards.length > 0) {
    ctx.fillStyle = '#8D9F95';
    ctx.font = '600 11px "Source Code Pro", monospace';
    ctx.fillText('EXPERIMENT HONOURS', rx, 504);

    const cw = (rw - 12 * (board.cards.length - 1)) / board.cards.length;
    board.cards.forEach((c, idx) => {
      const cx = rx + idx * (cw + 12);
      roundRect(ctx, cx, 518, cw, 96, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle =
        c.tone === 'gold'
          ? '#FCD34D'
          : c.tone === 'sky'
            ? '#7DD3FC'
            : c.tone === 'emerald'
              ? '#1AE885'
              : '#FDA4AF';
      ctx.font = '700 10px "Source Code Pro", monospace';
      ctx.fillText(c.label.toUpperCase(), cx + 14, 544);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 16px "Albert Sans", sans-serif';
      ctx.fillText(c.playerName.slice(0, 14), cx + 14, 572);

      ctx.fillStyle = '#9FB2A7';
      ctx.font = '600 12px "Source Code Pro", monospace';
      ctx.fillText(c.statText, cx + 14, 596);
    });
  }

  return canvas;
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
