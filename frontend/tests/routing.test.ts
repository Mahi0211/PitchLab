import { describe, expect, it } from 'vitest';
import {
  buildCompareUrl,
  buildExperimentsUrl,
  buildLabUrl,
  clearOverlayKeys,
  cloneSearchParams,
  getWorkspaceTabFromPath,
} from '../src/utils/routing';

describe('routing helpers', () => {
  it('builds lab, experiments, and compare URLs with encoded segments and queries', () => {
    expect(buildLabUrl('4-2-1-2-1 (Midfield)')).toBe('/lab/4-2-1-2-1%20(Midfield)');
    expect(buildExperimentsUrl('block-1', 'report')).toBe('/experiments/block-1/report');
    expect(buildCompareUrl('formations')).toBe('/compare/formations');

    const sp = new URLSearchParams({ slot: '7' });
    expect(buildLabUrl('custom-1', sp)).toBe('/lab/custom-1?slot=7');
  });

  it('maps pathname prefixes to workspace tabs', () => {
    expect(getWorkspaceTabFromPath('/lab/4-2-1-3')).toBe('lab');
    expect(getWorkspaceTabFromPath('/experiments/b1/matches')).toBe('experiments');
    expect(getWorkspaceTabFromPath('/compare/experiments')).toBe('analytics');
    expect(getWorkspaceTabFromPath('/memory')).toBe('memory');
  });

  it('clones and updates URLSearchParams immutably', () => {
    const base = new URLSearchParams({ slot: '1', drawer: 'squad' });
    const next = cloneSearchParams(base, { drawer: null, tab: 'team', modal: '' });
    expect(base.get('drawer')).toBe('squad');
    expect(next.get('drawer')).toBeNull();
    expect(next.get('modal')).toBeNull();
    expect(next.get('slot')).toBe('1');
    expect(next.get('tab')).toBe('team');
  });

  it('clears all overlay query params including leaderboard and coach keys', () => {
    const sp = new URLSearchParams({
      slot: '7',
      modal: 'save',
      drawer: 'squad',
      leaderboard: 'top-scorer',
      labCoach: 'open',
      coach: 'open',
      zone: '14',
    });
    const cleared = clearOverlayKeys(sp);
    expect(cleared.get('slot')).toBe('7');
    expect(cleared.get('modal')).toBeNull();
    expect(cleared.get('drawer')).toBeNull();
    expect(cleared.get('leaderboard')).toBeNull();
    expect(cleared.get('labCoach')).toBeNull();
    expect(cleared.get('coach')).toBeNull();
    expect(cleared.get('zone')).toBeNull();
  });
});
