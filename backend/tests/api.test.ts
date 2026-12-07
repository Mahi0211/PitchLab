import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import type { PlayerSlot } from '../src/domain/types.js';
import { buildApp } from '../src/app.js';

const SAMPLE_PLAYERS: PlayerSlot[] = [
  { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: ['Offensive Goalkeeper'] },
  { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 21, y: 65, skills: ['Offensive Fullback'] },
  { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 41, y: 65, skills: ['Build Up'] },
  { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 59, y: 65, skills: ['The Destroyer'] },
  { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 79, y: 65, skills: ['Offensive Fullback'] },
  { id: 6, code: 'DMF', role: 'Defensive Midfielder', cat: 'MF', x: 50, y: 58, skills: ['Anchor Man'] },
  { id: 7, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 34, y: 38, skills: ['Box-to-Box'] },
  { id: 8, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 66, y: 38, skills: ['Orchestrator'] },
  { id: 9, code: 'LWF', role: 'Left Winger', cat: 'FW', x: 20, y: 24, skills: ['Prolific Winger'] },
  { id: 10, code: 'CF', role: 'Center Forward', cat: 'FW', x: 50, y: 12, skills: ['Goal Poacher'] },
  { id: 11, code: 'RWF', role: 'Right Winger', cat: 'FW', x: 80, y: 24, skills: ['Roaming Flank'] },
];

// Minimal 1x1 PNG buffer for multipart screenshot upload tests
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

describe('PitchLab Node.js API', () => {
  let app: FastifyInstance;
  let tempUploadDir: string;

  before(async () => {
    tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pitchlab-test-uploads-'));
    app = await buildApp({
      dbPath: ':memory:',
      uploadDir: tempUploadDir,
      geminiApiKey: '',
    });
  });

  after(async () => {
    await app.close();
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  });

  it('returns healthy status from GET /api/health', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'pitchlab-api');
    assert.equal(body.aiProvider, 'heuristic');
  });

  it('supports full custom formation CRUD with Zod validation', async () => {
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: { name: '', players: [] },
    });
    assert.equal(badRes.statusCode, 400);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: { name: '4-1-2-3 Guardiola', players: SAMPLE_PLAYERS },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json().formation;
    assert.match(created.id, /^custom-/);
    assert.equal(created.tacticalBreakdown.pivot, 1);
    assert.equal(created.tacticalBreakdown.wingers.total, 2);

    const listRes = await app.inject({ method: 'GET', url: '/api/formations' });
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.json().formations.length, 1);

    const updatedPlayers = SAMPLE_PLAYERS.map((p) =>
      p.id === 10 ? { ...p, x: 52.5, y: 11.2 } : p
    );
    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/formations/${created.id}`,
      payload: { players: updatedPlayers },
    });
    assert.equal(updateRes.statusCode, 200);
    assert.equal(updateRes.json().formation.players[9].x, 52.5);

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/formations/${created.id}`,
    });
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.json().deleted, true);

    const afterDel = await app.inject({ method: 'GET', url: '/api/formations' });
    assert.equal(afterDel.json().formations.length, 0);
  });

  it('tracks 10-match blocks, 6 screenshots, and block-vs-block AI tactical analysis', async () => {
    // Create Block 1 (previous 10-match campaign)
    const block1Res = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-4-2 Classic',
        name: 'Block 1 — Baseline',
        players: SAMPLE_PLAYERS.filter((p) => p.id !== 6).concat({
          id: 6,
          code: 'CMF',
          role: 'Center Midfielder',
          cat: 'MF',
          x: 42,
          y: 45,
          skills: [],
        }),
      },
    });
    assert.equal(block1Res.statusCode, 201);
    const block1Id = block1Res.json().block.id;

    // Log 1 match in Block 1 (50% win rate? 0W 1L)
    const b1MatchRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block1Id}/matches`,
      payload: {
        opponent: 'Test FC',
        result: 'L',
        goalsFor: 1,
        goalsAgainst: 2,
        possessionPct: 48,
        avgRating: 6.4,
        scoredGoals: [{ minute: 22, zoneId: 20, method: 'Cross' }],
        concededGoals: [
          { minute: 51, zoneId: 7, method: 'Through Ball' },
          { minute: 79, zoneId: 7, method: 'Counter' },
        ],
      },
    });
    assert.equal(b1MatchRes.statusCode, 201);

    // Create Block 2 (10-match campaign with 4-1-2-3 Pivot)
    const block2Res = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-1-2-3 Pivot',
        name: 'Block 2 — 20-Zone Test',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
      },
    });
    assert.equal(block2Res.statusCode, 201);
    const block2Id = block2Res.json().block.id;

    // Log all 10 matches
    for (let i = 1; i <= 10; i += 1) {
      const matchRes = await app.inject({
        method: 'POST',
        url: `/api/blocks/${block2Id}/matches`,
        payload: {
          opponent: `Opponent ${i}`,
          result: i <= 7 ? 'W' : i <= 9 ? 'D' : 'L',
          goalsFor: i <= 7 ? 2 : 1,
          goalsAgainst: i === 10 ? 2 : 1,
          possessionPct: 58,
          shots: 11,
          shotsOnTarget: 6,
          avgRating: 7.2,
          scoredGoals: [{ minute: 30, zoneId: 13, method: 'Half-space cutback' }],
          concededGoals: [{ minute: 68, zoneId: 6, method: 'Transition' }],
        },
      });
      assert.equal(matchRes.statusCode, 201);
      assert.equal(matchRes.json().blockCompleted, i === 10);
    }

    // 11th match must be rejected with 409 Conflict
    const overLimitRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/matches`,
      payload: { opponent: 'Extra FC', result: 'W', goalsFor: 1, goalsAgainst: 0 },
    });
    assert.equal(overLimitRes.statusCode, 409);

    // Upload 6 eFootball analysis screenshots via multipart/form-data
    const boundary = '----PitchLabBoundary789';
    const chunks: Buffer[] = [];
    for (let slot = 1; slot <= 6; slot += 1) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="slot${slot}"; filename="analysis-${slot}.png"\r\n` +
            `Content-Type: image/png\r\n\r\n`
        )
      );
      chunks.push(TINY_PNG);
      chunks.push(Buffer.from('\r\n'));
    }
    chunks.push(Buffer.from(`--${boundary}--\r\n`));

    const uploadRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/screenshots`,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: Buffer.concat(chunks),
    });
    assert.equal(uploadRes.statusCode, 201);
    assert.equal(uploadRes.json().screenshots.length, 6);

    // Run tactical analysis comparing Block 2 vs Block 1
    const analyzeRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/analyze`,
      payload: { previousBlockId: block1Id, focus: 'Evaluate half-space transitions' },
    });
    assert.equal(analyzeRes.statusCode, 201);
    const analysis = analyzeRes.json().analysis;
    assert.equal(analysis.provider, 'heuristic');
    assert.equal(analysis.previousBlockId, block1Id);
    assert.equal(analysis.comparison.winRateDelta, 70);
    assert.equal(analysis.comparison.possessionDelta, 10);
    assert.ok(analysis.zoneRecommendations.length >= 1);
    assert.equal(analysis.zoneRecommendations[0].targetZoneId, 6);

    // Check block detail aggregates
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${block2Id}`,
    });
    assert.equal(detailRes.statusCode, 200);
    const detail = detailRes.json().block;
    assert.equal(detail.status, 'completed');
    assert.equal(detail.summary.matchesPlayed, 10);
    assert.equal(detail.summary.trendSeries.length, 10);
    assert.equal(detail.screenshots.length, 6);
    assert.ok(detail.latestAnalysis);
  });
});
