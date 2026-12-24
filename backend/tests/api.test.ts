import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import type { PlayerSlot, TeamTacticsConfig } from '../src/domain/types.js';
import { buildApp } from '../src/app.js';
import {
  calculateCategoryPointCost,
  validateProgressionBuild,
} from '../src/domain/efootballProgression.js';
import { getZoneAllowedPositions, getZoneById, resolveZonePosition } from '../src/domain/zones.js';
import { callGeminiGenerateContent } from '../src/services/geminiClient.js';

const SAMPLE_PLAYERS: PlayerSlot[] = [
  { id: 1, code: 'GK', role: 'Goalkeeper', cat: 'GK', x: 50, y: 84, skills: ['Offensive Goalkeeper'], instructions: [] },
  { id: 2, code: 'LB', role: 'Left Back', cat: 'DF', x: 21, y: 65, skills: ['Offensive Fullback'], instructions: ['Defensive'] },
  { id: 3, code: 'CB', role: 'Center Back', cat: 'DF', x: 41, y: 65, skills: ['Build Up'], instructions: [] },
  { id: 4, code: 'CB', role: 'Center Back', cat: 'DF', x: 59, y: 65, skills: ['The Destroyer'], instructions: [] },
  { id: 5, code: 'RB', role: 'Right Back', cat: 'DF', x: 79, y: 65, skills: ['Offensive Fullback'], instructions: ['Offensive'] },
  { id: 6, code: 'DMF', role: 'Defensive Midfielder', cat: 'MF', x: 50, y: 58, skills: ['Anchor Man'], instructions: ['Anchored'] },
  { id: 7, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 34, y: 38, skills: ['Box-to-Box'], instructions: [] },
  { id: 8, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 66, y: 38, skills: ['Orchestrator'], instructions: [] },
  { id: 9, code: 'LWF', role: 'Left Winger', cat: 'FW', x: 20, y: 24, skills: ['Prolific Winger'], instructions: [] },
  { id: 10, code: 'CF', role: 'Center Forward', cat: 'FW', x: 50, y: 12, skills: ['Goal Poacher'], instructions: ['Counter Target'] },
  { id: 11, code: 'RWF', role: 'Right Winger', cat: 'FW', x: 80, y: 24, skills: ['Roaming Flank'], instructions: [] },
];

const SAMPLE_TACTICS: TeamTacticsConfig = {
  teamPlaystyle: 'Possession Game',
  attackingApproach: 'Half-Space Overloads',
  defensiveApproach: 'High Counter-Press',
  buildUpApproach: 'Short Passing',
  passingStyle: 'Short',
  tempo: 'Balanced',
  pressingIntensity: 8,
  defensiveLine: 7,
  width: 7,
};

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
      databaseUrl: '',
      supabaseUrl: '',
      supabaseServiceRoleKey: '',
      dbPath: ':memory:',
      uploadDir: tempUploadDir,
      geminiApiKey: '',
    });
  });

  after(async () => {
    await app.close();
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  });

  it('returns healthy status from GET / and GET /api/health', async () => {
    const rootRes = await app.inject({ method: 'GET', url: '/' });
    assert.equal(rootRes.statusCode, 200);
    assert.equal(rootRes.json().service, 'pitchlab-api');

    const res = await app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.dbDriver, 'sqlite');
    assert.equal(body.storageDriver, 'local');
    assert.equal(body.aiProvider, 'heuristic');
  });

  it('supports formation CRUD, team tactics, instructions, cloning, and diffing', async () => {
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: { name: '', players: [] },
    });
    assert.equal(badRes.statusCode, 400);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: {
        name: '4-1-2-3 Guardiola',
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
        notes: 'Initial possession setup',
      },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json().formation;
    assert.match(created.id, /^custom-/);
    assert.equal(created.version, 1);
    assert.equal(created.teamTactics.teamPlaystyle, 'Possession Game');
    assert.deepEqual(created.players[9].instructions, ['Counter Target']);

    // Clone into v2 and modify tactics + move LB into Zone 6 (Inverted Fullback -> DMF)
    const cloneRes = await app.inject({
      method: 'POST',
      url: `/api/formations/${created.id}/clone`,
      payload: { notes: 'Inverted LB experiment' },
    });
    assert.equal(cloneRes.statusCode, 201);
    const cloned = cloneRes.json().formation;
    assert.equal(cloned.version, 2);
    assert.equal(cloned.parentFormationId, created.id);
    assert.equal(cloned.name, '4-1-2-3 Guardiola v2');

    const updatedPlayers = cloned.players.map((p: PlayerSlot) =>
      p.id === 2
        ? { ...p, code: 'DMF', role: 'Defensive Midfielder', cat: 'MF', x: 31, y: 60 }
        : p
    );
    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/formations/${cloned.id}`,
      payload: {
        players: updatedPlayers,
        teamTactics: { ...SAMPLE_TACTICS, teamPlaystyle: 'Quick Counter', pressingIntensity: 9 },
      },
    });
    assert.equal(updateRes.statusCode, 200);

    // Compare v1 vs v2 diff
    const diffRes = await app.inject({
      method: 'GET',
      url: `/api/formations/${created.id}/diff/${cloned.id}`,
    });
    assert.equal(diffRes.statusCode, 200);
    const diff = diffRes.json().diff;
    assert.equal(diff.playerChanges.length, 1);
    assert.equal(diff.playerChanges[0].toCode, 'DMF');
    assert.equal(diff.tacticChanges.length, 2);

    // Cleanup both formations
    assert.equal(
      (await app.inject({ method: 'DELETE', url: `/api/formations/${cloned.id}` })).statusCode,
      200
    );
    assert.equal(
      (await app.inject({ method: 'DELETE', url: `/api/formations/${created.id}` })).statusCode,
      200
    );
  });

  it('tracks 10-match blocks, 6 screenshots, and block-vs-block AI tactical analysis', async () => {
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
          instructions: [],
        }),
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(block1Res.statusCode, 201);
    const block1Id = block1Res.json().block.id;

    const b1MatchRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block1Id}/matches`,
      payload: {
        opponent: 'Test FC',
        opponentFormation: '4-2-1-3',
        opponentApproach: 'Quick Counter',
        result: 'L',
        goalsFor: 1,
        goalsAgainst: 2,
        possessionPct: 48,
        totalPasses: 118,
        passAccuracyPct: 81,
        tackles: 7,
        interceptions: 9,
        avgRating: 6.4,
        playerRatings: [
          {
            slotId: 10,
            code: 'CF',
            rating: 7.0,
            goals: 1,
            assists: 0,
            keyPasses: 2,
            performanceTag: 'standout',
            observation: 'Sharp runs behind CBs',
          },
        ],
        scoredGoals: [
          {
            minute: 22,
            zoneId: 20,
            originZoneId: 14,
            buildUpPattern: 'through_ball',
            scorerCode: 'CF',
            method: 'Cross',
          },
        ],
        concededGoals: [
          { minute: 51, zoneId: 7, concedeCause: 'transition', method: 'Through Ball' },
          { minute: 79, zoneId: 7, concedeCause: 'counterattack', method: 'Counter' },
        ],
        notes: 'Midfield bypassed twice on late counters',
      },
    });
    assert.equal(b1MatchRes.statusCode, 201);
    assert.ok(b1MatchRes.json().match.completenessScore >= 70);

    // 10/10 gate rejects final report when < 10 matches, unless preliminary=true
    const gatedAnalyzeRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block1Id}/analyze`,
      payload: {},
    });
    assert.equal(gatedAnalyzeRes.statusCode, 409);

    const prelimRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block1Id}/analyze`,
      payload: { preliminary: true },
    });
    assert.equal(prelimRes.statusCode, 201);
    assert.equal(prelimRes.json().analysis.isPreliminary, true);
    assert.ok(prelimRes.json().analysis.structuredReport);

    const block2Res = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-1-2-3 Pivot',
        name: 'Block 2 — 20-Zone Test',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(block2Res.statusCode, 201);
    const block2Id = block2Res.json().block.id;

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

    const overLimitRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/matches`,
      payload: { opponent: 'Extra FC', result: 'W', goalsFor: 1, goalsAgainst: 0 },
    });
    assert.equal(overLimitRes.statusCode, 409);

    const boundary = '----PitchLabBoundary789';
    const chunks: Buffer[] = [];
    const filenames = [
      'dribbling-1.png',
      'defending-2.png',
      'shooting-3.png',
      'goal-type-4.png',
      'passing-5.png',
      'special-controls-6.png',
    ];
    for (let slot = 1; slot <= 6; slot += 1) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\n` +
            `Content-Disposition: form-data; name="slot${slot}"; filename="${filenames[slot - 1]}"\r\n` +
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
    const uploadedShots = uploadRes.json().screenshots;
    assert.equal(uploadedShots.length, 6);
    assert.equal(uploadedShots[0].screenType, 'dribbling');
    assert.equal(uploadedShots[1].screenType, 'defending');
    assert.equal(uploadedShots[2].screenType, 'shooting');
    assert.equal(uploadedShots[3].screenType, 'goal_type');
    assert.equal(uploadedShots[4].screenType, 'passing');
    assert.equal(uploadedShots[5].screenType, 'special_controls');

    // Original image preview endpoint preserves uploaded image bytes
    const imgRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${block2Id}/screenshots/${uploadedShots[0].id}/image`,
    });
    assert.equal(imgRes.statusCode, 200);
    assert.equal(imgRes.headers['content-type'], 'image/png');

    // Verify dynamic category-specific entries (Special Controls / Dribbling) before report synthesis
    const scPatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${block2Id}/screenshots/${uploadedShots[5].id}`,
      payload: {
        screenType: 'special_controls',
        screenTitle: 'Special Controls (Last 10 Matches)',
        entries: [
          { key: 'callForPressure', label: 'Call for Pressure', value: 8, unit: 'avg', divisionComparison: 'Above Div 1-4 avg' },
          { key: 'cursorChange', label: 'Cursor Change', value: 12, unit: 'avg' },
          { key: 'oneTwoPassForwards', label: '1-2 Pass (Forwards)', value: 6, unit: 'avg' },
          { key: 'bringOutGk', label: 'Bring Out the GK', value: 0, unit: 'avg' },
        ],
        divisionBenchmarks: ['Higher Call for Pressure than Div. 4 average.'],
        userConfirmed: true,
      },
    });
    assert.equal(scPatchRes.statusCode, 200);
    assert.equal(scPatchRes.json().screenshot.entries.length, 4);
    assert.equal(scPatchRes.json().screenshot.userConfirmed, true);

    const dribPatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${block2Id}/screenshots/${uploadedShots[0].id}`,
      payload: {
        screenType: 'dribbling',
        entries: [
          { key: 'normalDribblePct', label: 'Normal', value: 47, unit: '%' },
          { key: 'dashDribblePct', label: 'Dash', value: 47, unit: '%' },
          { key: 'finesseDribblePct', label: 'Finesse Dribble', value: 0, unit: '%' },
        ],
        userConfirmed: true,
      },
    });
    assert.equal(dribPatchRes.statusCode, 200);

    const analyzeRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/analyze`,
      payload: { previousBlockId: block1Id, focus: 'Combine 10-match results with Dribbling & Special Controls' },
    });
    assert.equal(analyzeRes.statusCode, 201);
    const analysis = analyzeRes.json().analysis;
    assert.equal(analysis.provider, 'heuristic');
    assert.equal(analysis.previousBlockId, block1Id);
    assert.equal(analysis.comparison.winRateDelta, 70);
    assert.equal(analysis.comparison.possessionDelta, 10);
    assert.ok(analysis.zoneRecommendations.length >= 1);
    assert.ok(analysis.structuredReport.scorecard.length === 7);
    assert.equal(analysis.structuredReport.matchBreakdown.length, 10);
    assert.ok(analysis.structuredReport.priorityRecommendations.length >= 2);
    assert.ok(analysis.structuredReport.sections.specialControlsAndHabitsAnalysis.includes('Dash: 47%'));

    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${block2Id}`,
    });
    assert.equal(detailRes.statusCode, 200);
    const detail = detailRes.json().block;
    assert.equal(detail.status, 'completed');
    assert.equal(detail.teamTactics.teamPlaystyle, 'Possession Game');
    assert.equal(detail.summary.matchesPlayed, 10);
    assert.equal(detail.summary.trendSeries.length, 10);
    assert.equal(detail.screenshots.length, 6);
    assert.equal(detail.screenshotCount, 6);
    assert.ok(detail.latestAnalysis);
    assert.equal(detail.latestAnalysis.isPreliminary, false);
    assert.ok(detail.latestAnalysis.structuredReport.sections.executiveSummary);
    assert.ok(detail.latestAnalysis.structuredReport.recommendations.length >= 1);

    // Screenshot re-scan & discrepancy detection + confirmation
    const extractRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/screenshots/extract`,
      payload: { screenshotId: uploadedShots[5].id },
    });
    assert.equal(extractRes.statusCode, 200);
    assert.equal(extractRes.json().extractedCount, 1);

    const firstShot = uploadedShots[0];
    const conflictPatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${block2Id}/screenshots/${firstShot.id}`,
      payload: {
        extractedMetrics: { goalsFor: 99 },
      },
    });
    assert.equal(conflictPatchRes.statusCode, 200);
    assert.ok(conflictPatchRes.json().screenshot.discrepancies.length >= 1);

    const resolvedPatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${block2Id}/screenshots/${firstShot.id}`,
      payload: {
        extractedMetrics: { goalsFor: detail.summary.goalsFor },
        userConfirmed: true,
      },
    });
    assert.equal(resolvedPatchRes.statusCode, 200);
    assert.equal(resolvedPatchRes.json().screenshot.discrepancies.length, 0);
    assert.equal(resolvedPatchRes.json().screenshot.userConfirmed, true);

    // Any-2 Experiment comparison & Tactical Memory (Phase 4)
    const compareRes = await app.inject({
      method: 'GET',
      url: `/api/compare?blockA=${block1Id}&blockB=${block2Id}`,
    });
    assert.equal(compareRes.statusCode, 200);
    const comparison = compareRes.json().comparison;
    assert.equal(comparison.zoneHeatmapDiff.length, 20);
    assert.equal(comparison.radarSeries.length, 6);
    assert.equal(comparison.deltas.winRateDelta, 70);

    const memoryRes = await app.inject({
      method: 'POST',
      url: '/api/memory/query',
      payload: { question: 'Which formation has produced the best attacking output?' },
    });
    assert.equal(memoryRes.statusCode, 200);
    assert.ok(memoryRes.json().answer.includes('Block 2'));
    assert.ok(memoryRes.json().citations.length >= 2);

    // Match update (edit observations/stats in place without deleting/renumbering)
    const firstMatchId = detail.matches[0].id;
    const patchMatchRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${block2Id}/matches/${firstMatchId}`,
      payload: {
        opponent: 'Opponent 1 Updated',
        result: 'W',
        goalsFor: 3,
        goalsAgainst: 0,
        notes: 'Added missed observation after initial scorecard entry',
      },
    });
    assert.equal(patchMatchRes.statusCode, 200);
    assert.equal(patchMatchRes.json().match.matchNumber, 1);
    assert.equal(
      patchMatchRes.json().match.notes,
      'Added missed observation after initial scorecard entry'
    );

    // Match delete reopens block to active; block delete cleans up cleanly
    const delMatchRes = await app.inject({
      method: 'DELETE',
      url: `/api/blocks/${block2Id}/matches/${firstMatchId}`,
    });
    assert.equal(delMatchRes.statusCode, 200);
    assert.equal(delMatchRes.json().block.status, 'active');
    assert.equal(delMatchRes.json().block.matches.length, 9);

    const delBlockRes = await app.inject({
      method: 'DELETE',
      url: `/api/blocks/${block1Id}`,
    });
    assert.equal(delBlockRes.statusCode, 200);
  });

  it('automatically falls back to suggested Gemini model when primary returns HTTP 404', async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      if (url.includes('gemini-2.5-flash:')) {
        return new Response(
          JSON.stringify({
            error: {
              message:
                'This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const res = await callGeminiGenerateContent({
        apiKey: 'test-key',
        preferredModel: 'gemini-2.5-flash',
        parts: [{ text: 'ping' }],
      });
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.modelUsed, 'gemini-3.5-flash-lite');
      }
      assert.equal(requestedUrls.length, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('automatically fails over to the next Gemini model when primary keeps returning HTTP 503', async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      if (url.includes('gemini-3.5-flash-lite:')) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const res = await callGeminiGenerateContent({
        apiKey: 'test-key',
        preferredModel: 'gemini-3.5-flash-lite',
        parts: [{ text: 'ping' }],
      });
      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.modelUsed, 'gemini-2.5-flash-lite');
      }
      // Tried primary twice (initial + 1 retry), then failed over to fallback model
      assert.equal(requestedUrls.length, 3);
      assert.ok(requestedUrls[0].includes('gemini-3.5-flash-lite:'));
      assert.ok(requestedUrls[1].includes('gemini-3.5-flash-lite:'));
      assert.ok(requestedUrls[2].includes('gemini-2.5-flash-lite:'));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('supports custom AI prompt profile CRUD and protects the built-in default', async () => {
    const initialListRes = await app.inject({ method: 'GET', url: '/api/prompts' });
    assert.equal(initialListRes.statusCode, 200);
    const initialPrompts = initialListRes.json().prompts;
    assert.ok(initialPrompts.length >= 1);
    assert.equal(initialPrompts[0].id, 'default-pitchlab-analyst');
    assert.equal(initialPrompts[0].isDefault, true);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/prompts',
      payload: {
        name: 'Strict eFootball Coach',
        systemPrompt: 'Audit every shot selection, pressure trigger, and single-pivot transition vulnerability.',
      },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json().prompt;
    assert.equal(created.name, 'Strict eFootball Coach');
    assert.equal(created.isDefault, false);

    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/prompts/${created.id}`,
      payload: {
        name: 'Strict eFootball Coach v2',
        systemPrompt: 'Prioritize explaining conceded goals, Division comparison gaps, and actionable player instructions.',
      },
    });
    assert.equal(updateRes.statusCode, 200);
    assert.equal(updateRes.json().prompt.name, 'Strict eFootball Coach v2');

    // Built-in default prompt is read-only
    const protectUpdateRes = await app.inject({
      method: 'PUT',
      url: '/api/prompts/default-pitchlab-analyst',
      payload: {
        name: 'Overwrite Attempt',
        systemPrompt: 'Attempting to mutate built-in default analyst prompt.',
      },
    });
    assert.equal(protectUpdateRes.statusCode, 404);

    const protectDeleteRes = await app.inject({
      method: 'DELETE',
      url: '/api/prompts/default-pitchlab-analyst',
    });
    assert.equal(protectDeleteRes.statusCode, 404);

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/prompts/${created.id}`,
    });
    assert.equal(deleteRes.statusCode, 200);
    assert.equal(deleteRes.json().deleted, true);

    // 550-line (~30k character) prompt saves cleanly; >65k rejects cleanly
    const largePrompt = Array.from(
      { length: 550 },
      (_, idx) => `Rule ${idx + 1}: Analyze tactical pattern without repeating raw user inputs.`
    ).join('\n');
    const largeCreateRes = await app.inject({
      method: 'POST',
      url: '/api/prompts',
      payload: {
        name: '550-Line Tactical Rubric',
        systemPrompt: largePrompt,
      },
    });
    assert.equal(largeCreateRes.statusCode, 201);
    assert.equal(largeCreateRes.json().prompt.systemPrompt.length, largePrompt.length);

    const largeDeleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/prompts/${largeCreateRes.json().prompt.id}`,
    });
    assert.equal(largeDeleteRes.statusCode, 200);

    const oversizedRes = await app.inject({
      method: 'POST',
      url: '/api/prompts',
      payload: {
        name: 'Oversized Prompt',
        systemPrompt: 'x'.repeat(65001),
      },
    });
    assert.equal(oversizedRes.statusCode, 400);
  });

  it('merges partial Gemini synthesis with customPromptResponse and surfaces fallback reasons', async () => {
    const localUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pitchlab-gemini-test-'));
    const originalFetch = globalThis.fetch;
    const localApp = await buildApp({
      databaseUrl: '',
      supabaseUrl: '',
      supabaseServiceRoleKey: '',
      dbPath: ':memory:',
      uploadDir: localUploadDir,
      geminiApiKey: 'test-key',
      geminiModel: 'gemini-3.5-flash-lite',
    });

    try {
      const formRes = await localApp.inject({
        method: 'POST',
        url: '/api/formations',
        payload: {
          name: '4-1-2-3 Prompt Test',
          shape: '4-1-2-3',
          playstyle: 'Long Ball Counter',
          players: SAMPLE_PLAYERS,
          teamTactics: SAMPLE_TACTICS,
        },
      });
      assert.equal(formRes.statusCode, 201);
      const formationId = formRes.json().formation.id;

      const blockRes = await localApp.inject({
        method: 'POST',
        url: '/api/blocks',
        payload: {
          formationId,
          formationName: '4-1-2-3 Prompt Test',
          name: 'Prompt Synthesis Block',
          targetMatches: 10,
          players: SAMPLE_PLAYERS,
          teamTactics: SAMPLE_TACTICS,
        },
      });
      assert.equal(blockRes.statusCode, 201);
      const blockId = blockRes.json().block.id;

      const matchRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/matches`,
        payload: {
          opponent: 'Division 2 Opponent',
          opponentFormation: '4-2-2-2',
          opponentApproach: 'Quick Counter',
          result: 'L',
          goalsFor: 1,
          goalsAgainst: 3,
          possessionPct: 44,
          shots: 7,
          shotsOnTarget: 2,
          totalPasses: 90,
          successfulPasses: 71,
          tackles: 6,
          interceptions: 11,
          playerRatings: [
            {
              slotId: 3,
              playerName: 'Marc Guehi',
              code: 'CB',
              appearanceRole: 'starter',
              rating: 5.5,
              performanceTag: 'neutral',
              observation: 'Caught high on first two through balls',
            },
            {
              slotId: 10,
              playerName: 'Adama Traore',
              code: 'CF',
              appearanceRole: 'starter',
              rating: 7.5,
              goals: 1,
              keyPasses: 2,
              performanceTag: 'neutral',
              observation: 'Consistent attacking threat',
            },
          ],
          scoredGoals: [
            {
              minute: 72,
              originZoneId: 13,
              zoneId: 20,
              method: 'Low cutback finish',
              scorerCode: 'CF',
              assistCode: 'CMF',
              buildUpPattern: 'cutback',
            },
          ],
          concededGoals: [
            {
              minute: 28,
              originZoneId: 10,
              zoneId: 2,
              method: 'Wide counter behind advancing RB',
              concedeCause: 'wing_overload',
              involvedPlayerCodes: ['RB'],
            },
          ],
        },
      });
      assert.equal(matchRes.statusCode, 201);

      const savedPromptRes = await localApp.inject({
        method: 'POST',
        url: '/api/prompts',
        payload: {
          name: 'Deep Counter Diagnostics',
          systemPrompt: 'Diagnose why shots fail and how the DMF shields transitions.',
        },
      });
      assert.equal(savedPromptRes.statusCode, 201);
      const savedPromptId = savedPromptRes.json().prompt.id;

      // 1) Partial Gemini JSON response merges safely onto structured scorecard without failing validation
      let capturedGeminiPrompt = '';
      globalThis.fetch = (async (_url, init) => {
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
          contents?: Array<{ parts?: Array<{ text?: string }> }>;
        };
        capturedGeminiPrompt = parsedBody.contents?.[0]?.parts?.[0]?.text ?? '';
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        customPromptResponse: '## Verdict\nSwitch LWF to Counter Target and drop Press from 8 to 6.',
                        summary: 'Gemini diagnosed transitional exposure behind the single DMF.',
                        strengths: ['Strong central progression in the opening phase'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const geminiAnalyzeRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/analyze`,
        payload: {
          preliminary: true,
          promptId: savedPromptId,
          focus: 'Test custom trained rubric',
        },
      });
      assert.equal(geminiAnalyzeRes.statusCode, 201);
      assert.ok(capturedGeminiPrompt.includes('POSITION & PLAYER PERFORMANCE AGGREGATE ACROSS MATCHES'));
      assert.ok(capturedGeminiPrompt.includes('Marc Guehi'));
      assert.ok(capturedGeminiPrompt.includes('Caught high on first two through balls'));
      assert.ok(capturedGeminiPrompt.includes('SCORED GOAL SUMMARY:'));
      assert.ok(capturedGeminiPrompt.includes('cutback'));
      assert.ok(capturedGeminiPrompt.includes('CONCEDED GOAL SUMMARY:'));
      assert.ok(capturedGeminiPrompt.includes('wing_overload'));
      assert.ok(capturedGeminiPrompt.includes('ExposedPositions=[RB×1]'));
      const geminiAnalysis = geminiAnalyzeRes.json().analysis;
      assert.equal(geminiAnalysis.provider, 'gemini');
      assert.equal(geminiAnalysis.modelUsed, 'gemini-3.5-flash-lite');
      assert.equal(geminiAnalysis.providerReason, undefined);
      assert.equal(geminiAnalysis.summary, 'Gemini diagnosed transitional exposure behind the single DMF.');
      assert.deepEqual(geminiAnalysis.strengths, ['Strong central progression in the opening phase']);
      assert.equal(
        geminiAnalysis.structuredReport.customPromptResponse,
        '## Verdict\nSwitch LWF to Counter Target and drop Press from 8 to 6.'
      );
      assert.equal(geminiAnalysis.structuredReport.promptUsedName, 'Deep Counter Diagnostics');
      assert.equal(geminiAnalysis.structuredReport.scorecard.length, 7);
      assert.equal(geminiAnalysis.structuredReport.matchBreakdown.length, 1);

      // 2) Upstream Gemini error surfaces explicit providerReason during heuristic fallback
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({ error: { message: 'GEMINI_UPSTREAM_FAILURE' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const fallbackRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/analyze`,
        payload: {
          preliminary: true,
          customPrompt: 'Explain defensive line vulnerability',
          promptName: 'Ad-hoc Rubric',
        },
      });
      assert.equal(fallbackRes.statusCode, 201);
      const fallbackAnalysis = fallbackRes.json().analysis;
      assert.equal(fallbackAnalysis.provider, 'heuristic');
      assert.ok(fallbackAnalysis.providerReason);
      assert.ok(fallbackAnalysis.providerReason.includes('500') || fallbackAnalysis.providerReason.includes('GEMINI_UPSTREAM_FAILURE'));
    } finally {
      globalThis.fetch = originalFetch;
      await localApp.close();
      await fs.rm(localUploadDir, { recursive: true, force: true });
    }
  });

  it('supports shared multi-role mappings in zones 5, 6, 7, 8, 10, 13, 14, and 15', async () => {
    const zone5 = getZoneById(5)!;
    const zone6 = getZoneById(6)!;
    const zone7 = getZoneById(7)!;
    const zone8 = getZoneById(8)!;
    const zone10 = getZoneById(10)!;
    const zone13 = getZoneById(13)!;
    const zone14 = getZoneById(14)!;
    const zone15 = getZoneById(15)!;

    assert.deepEqual(
      getZoneAllowedPositions(zone6).map((p) => p.code),
      ['DMF', 'CMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone7).map((p) => p.code),
      ['DMF', 'CMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone8).map((p) => p.code),
      ['DMF', 'CMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone13).map((p) => p.code),
      ['CMF', 'AMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone14).map((p) => p.code),
      ['AMF', 'CMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone15).map((p) => p.code),
      ['CMF', 'AMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone5).map((p) => p.code),
      ['LB', 'LMF']
    );
    assert.deepEqual(
      getZoneAllowedPositions(zone10).map((p) => p.code),
      ['RB', 'RMF']
    );

    // Kante DMF -> CMF in Z6/Z7/Z8; CMF/AMF in Z13/Z14/Z15; LB/LMF in Z5; RB/RMF in Z10
    assert.equal(resolveZonePosition(zone6, 'CMF').code, 'CMF');
    assert.equal(resolveZonePosition(zone7, 'CMF').code, 'CMF');
    assert.equal(resolveZonePosition(zone7, 'CF').code, 'DMF');
    assert.equal(resolveZonePosition(zone8, 'DMF').code, 'DMF');
    assert.equal(resolveZonePosition(zone6, 'CF').code, 'DMF');
    assert.equal(resolveZonePosition(zone13, 'AMF').code, 'AMF');
    assert.equal(resolveZonePosition(zone14, 'CMF').code, 'CMF');
    assert.equal(resolveZonePosition(zone14, 'CF').code, 'AMF');
    assert.equal(resolveZonePosition(zone15, 'CAM').code, 'AMF');
    assert.equal(resolveZonePosition(zone5, 'LMF').code, 'LMF');
    assert.equal(resolveZonePosition(zone10, 'RM').code, 'RMF');

    // Saving a formation with switched roles inside shared zones preserves codes & updates breakdown
    const sharedPlayers: PlayerSlot[] = SAMPLE_PLAYERS.map((p) => {
      if (p.id === 5) {
        return { ...p, code: 'RMF', role: 'Right Midfielder', cat: 'MF', x: 84, y: 58 }; // Zone 10 as RMF
      }
      if (p.id === 6) {
        return { ...p, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 50, y: 58 }; // Zone 7 as CMF
      }
      if (p.id === 7) {
        return { ...p, code: 'AMF', role: 'Attacking Midfielder', cat: 'MF', x: 32, y: 38 }; // Zone 13 as AMF
      }
      if (p.id === 8) {
        return { ...p, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 66, y: 58 }; // Zone 8 as CMF
      }
      if (p.id === 9) {
        return { ...p, code: 'CMF', role: 'Center Midfielder', cat: 'MF', x: 50, y: 34 }; // Zone 14 as CMF
      }
      return p;
    });

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: {
        name: 'Shared Zone Hybrid',
        players: sharedPlayers,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(createRes.statusCode, 201);
    const saved = createRes.json().formation;
    const savedRmf = saved.players.find((p: PlayerSlot) => p.id === 5);
    const savedZ7Cmf = saved.players.find((p: PlayerSlot) => p.id === 6);
    const savedAmf = saved.players.find((p: PlayerSlot) => p.id === 7);
    const savedCmf = saved.players.find((p: PlayerSlot) => p.id === 8);
    const savedZ14Cmf = saved.players.find((p: PlayerSlot) => p.id === 9);
    assert.equal(savedRmf.zoneId, 10);
    assert.equal(savedRmf.code, 'RMF');
    assert.equal(savedZ7Cmf.zoneId, 7);
    assert.equal(savedZ7Cmf.code, 'CMF');
    assert.equal(savedAmf.zoneId, 13);
    assert.equal(savedAmf.code, 'AMF');
    assert.equal(savedCmf.zoneId, 8);
    assert.equal(savedCmf.code, 'CMF');
    assert.equal(savedZ14Cmf.zoneId, 14);
    assert.equal(savedZ14Cmf.code, 'CMF');
    assert.equal(saved.tacticalBreakdown.midfielders.roles[2].count, 1); // L-RMF = 1

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/formations/${saved.id}`,
    });
    assert.equal(delRes.statusCode, 200);
  });

  it('accepts full realistic match log payloads and reports field details on 400 validation errors', async () => {
    const blockRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-1-2-3 Payload Check',
        name: 'Full Match Fields Test',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(blockRes.statusCode, 201);
    const blockId = blockRes.json().block.id;

    // 1) All fields populated with extended descriptions, 0 minute/rating, and rounded decimal counters
    const fullMatchRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'Div 1 Full Telemetry Opponent',
        opponentFormation: '4-2-1-3 switching to 5-3-2 low block with tight marking on LWF',
        opponentApproach: 'Long Ball Counter with deep compact defensive line and overlapping RB',
        result: 'W',
        goalsFor: 3,
        goalsAgainst: 1,
        possessionPct: 58,
        shots: 11,
        shotsOnTarget: 8,
        fouls: 1,
        offsides: 1,
        corners: 1,
        freeKicks: 0,
        totalPasses: 94,
        successfulPasses: 81,
        crosses: 1,
        interceptions: 17,
        tackles: 4,
        saves: 1,
        avgRating: 0,
        playerRatings: SAMPLE_PLAYERS.map((p) => ({
          slotId: p.id,
          code: p.code,
          rating: p.id === 1 ? 0 : 7.5,
          goals: p.id === 10 ? 3 : 0,
          assists: p.id === 9 ? 2 : 0,
          keyPasses: 18,
          defensiveContributions: 12,
          performanceTag: 'standout',
          observation: 'Held half-space shape reliably for 90 minutes and supported counter transitions effectively. '.repeat(3),
        })),
        scoredGoals: [
          {
            minute: 0,
            zoneId: 20,
            originZoneId: 13,
            method: 'Quick 1-2 low through ball cutback inside the near post under defensive pressure',
            scorerCode: 'CF',
            assistCode: 'CMF',
            buildUpPattern: 'cutback',
            notes: 'Triggered immediately after Match-up interception in Zone 6.',
          },
          {
            zoneId: 20,
            method: 'Goal (no pattern data)',
            buildUpPattern: 'unknown',
          },
        ],
        concededGoals: [
          {
            minute: 88,
            zoneId: 6,
            originZoneId: 10,
            method: 'Fast counter down empty right flank behind overlapping RB into back post gap',
            concedeCause: 'wing_overload',
            involvedPlayerCodes: ['RB'],
          },
          {
            zoneId: 2,
            method: 'Conceded (no cause data)',
            concedeCause: 'unknown',
          },
        ],
        notes: 'Long tactical match observation note explaining how first-half possession felt sharp but late fatigue dropped midfield pressing reliability. '.repeat(5),
      },
    });
    assert.equal(fullMatchRes.statusCode, 201);
    const savedMatch = fullMatchRes.json().match;
    assert.equal(savedMatch.shots, 11);
    assert.equal(savedMatch.totalPasses, 94);
    assert.equal(savedMatch.successfulPasses, 81);
    assert.equal(savedMatch.passAccuracyPct, 86.2);
    assert.equal(savedMatch.crosses, 1);
    assert.equal(savedMatch.offsides, 1);
    assert.equal(savedMatch.freeKicks, 0);
    assert.equal(savedMatch.saves, 1);
    assert.equal(savedMatch.playerRatings.length, 11);

    // 2) Truly invalid value returns 400 with exact failing field details
    const invalidMatchRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'Invalid Payload Opponent',
        result: 'W',
        goalsFor: -2,
        goalsAgainst: 0,
      },
    });
    assert.equal(invalidMatchRes.statusCode, 400);
    assert.ok(invalidMatchRes.json().error.includes('goalsFor'));

    await app.inject({ method: 'DELETE', url: `/api/blocks/${blockId}` });
  });

  it('merges updated formation into an active experiment for future matches without affecting saved match results', async () => {
    // Double pivot initially (Slot #6 DMF in Zone 6 + Slot #7 DMF in Zone 7)
    const doublePivotPlayers: PlayerSlot[] = SAMPLE_PLAYERS.map((p) => {
      if (p.id === 6) {
        return { ...p, code: 'DMF', role: 'Defensive Midfielder', cat: 'MF', x: 32, y: 58 }; // Zone 6
      }
      if (p.id === 7) {
        return { ...p, code: 'DMF', role: 'Defensive Midfielder', cat: 'MF', x: 52, y: 58 }; // Zone 7
      }
      return p;
    });

    const createBlockRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-2-1-3 Double Pivot',
        name: 'Experiment Merge Test',
        targetMatches: 10,
        players: doublePivotPlayers,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(createBlockRes.statusCode, 201);
    const blockId = createBlockRes.json().block.id;
    assert.equal(createBlockRes.json().block.tacticalBreakdown.pivot, 2);

    // Log Match 1 under the original double-pivot setup
    const m1Res = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'Saved Result Opponent',
        result: 'W',
        goalsFor: 2,
        goalsAgainst: 0,
        playerRatings: [{ slotId: 6, code: 'DMF', rating: 7.5 }],
        notes: 'Original Match 1 saved before merge',
      },
    });
    assert.equal(m1Res.statusCode, 201);

    // Change Slot #6 in Z6 from DMF -> CMF and merge into the active experiment
    const mergedPlayers = doublePivotPlayers.map((p) =>
      p.id === 6
        ? { ...p, code: 'CMF', role: 'Center Midfielder', cat: 'MF' as const, x: 32, y: 58 }
        : p
    );
    const mergeRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${blockId}/tactics`,
      payload: {
        formationName: '4-1-2-3 Merged',
        players: mergedPlayers,
        teamTactics: { ...SAMPLE_TACTICS, pressingIntensity: 6 },
      },
    });
    assert.equal(mergeRes.statusCode, 200);

    const updatedBlock = mergeRes.json().block;
    const updatedSlot6 = updatedBlock.players.find((p: PlayerSlot) => p.id === 6);
    assert.equal(updatedSlot6.zoneId, 6);
    assert.equal(updatedSlot6.code, 'CMF');
    assert.equal(updatedBlock.tacticalBreakdown.pivot, 1);
    assert.equal(updatedBlock.teamTactics.pressingIntensity, 6);
    assert.equal(updatedBlock.formationName, '4-1-2-3 Merged');

    // Previously saved Match 1 must remain completely untouched
    assert.equal(updatedBlock.matches.length, 1);
    assert.equal(updatedBlock.matches[0].goalsFor, 2);
    assert.equal(updatedBlock.matches[0].notes, 'Original Match 1 saved before merge');
    assert.equal(updatedBlock.matches[0].playerRatings[0].code, 'DMF');
    assert.equal(updatedBlock.summary.matchesPlayed, 1);
    assert.equal(updatedBlock.summary.wins, 1);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${blockId}` });
  });

  it('supports manual eFootball player DB CRUD, card image upload, rating updates, and search', async () => {
    // Catalog begins empty (no automatic PESDB or seed dump)
    const emptyRes = await app.inject({
      method: 'GET',
      url: '/api/players',
    });
    assert.equal(emptyRes.statusCode, 200);
    assert.equal(emptyRes.json().players.length, 0);

    // Manually create Joao Cancelo with attacking & defending playstyles + playable zones
    const canceloCreateRes = await app.inject({
      method: 'POST',
      url: '/api/players',
      payload: {
        name: 'João Cancelo',
        naturalPosition: 'RB',
        playablePositions: ['RB', 'LB', 'RMF', 'LMF', 'CMF'],
        attackingPlaystyle: 'Full-back Finisher',
        defendingPlaystyle: 'Attacking Full-back',
        overallRating: 103,
        cardType: 'Show Time',
        club: 'FC Barcelona',
      },
    });
    assert.equal(canceloCreateRes.statusCode, 201);
    const createdCancelo = canceloCreateRes.json().player;
    assert.equal(createdCancelo.attackingPlaystyle, 'Full-back Finisher');
    assert.equal(createdCancelo.defendingPlaystyle, 'Attacking Full-back');
    assert.equal(createdCancelo.overallRating, 103);

    // Upload eFHUB card image to /api/players/:id/image
    const boundary = '----PlayerCardBoundary123';
    const imageMultipart = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\n` +
          'Content-Disposition: form-data; name="image"; filename="cancelo-103.png"\r\n' +
          'Content-Type: image/png\r\n\r\n'
      ),
      TINY_PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const imgUploadRes = await app.inject({
      method: 'POST',
      url: `/api/players/${createdCancelo.id}/image`,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: imageMultipart,
    });
    assert.equal(imgUploadRes.statusCode, 200);
    const withImage = imgUploadRes.json().player;
    assert.ok(withImage.imageUrl);

    const imgGetRes = await app.inject({
      method: 'GET',
      url: withImage.imageUrl,
    });
    assert.equal(imgGetRes.statusCode, 200);
    assert.equal(imgGetRes.headers['content-type'], 'image/png');

    // Update current squad rating & defending playstyle later via PATCH
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/players/${createdCancelo.id}`,
      payload: {
        overallRating: 104,
        defendingPlaystyle: 'Defensive Full-back',
      },
    });
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.json().player.overallRating, 104);
    assert.equal(patchRes.json().player.defendingPlaystyle, 'Defensive Full-back');

    // Search stored player by name & playable zone position
    const searchRes = await app.inject({
      method: 'GET',
      url: '/api/players?q=Cancelo&position=CMF',
    });
    assert.equal(searchRes.statusCode, 200);
    const foundList = searchRes.json().players;
    assert.equal(foundList.length, 1);
    assert.equal(foundList[0].overallRating, 104);
    assert.ok(foundList[0].playablePositions.includes('CMF'));

    const delCustomRes = await app.inject({
      method: 'DELETE',
      url: `/api/players/${createdCancelo.id}`,
    });
    assert.equal(delCustomRes.statusCode, 200);

    const missingImgRes = await app.inject({
      method: 'GET',
      url: withImage.imageUrl,
    });
    assert.equal(missingImgRes.statusCode, 404);

    const bulkRes = await app.inject({
      method: 'POST',
      url: '/api/players/import',
      payload: {
        players: [
          {
            name: 'Imported Test Striker',
            naturalPosition: 'CF',
            playablePositions: ['CF', 'SS'],
            attackingPlaystyle: 'Goal Poacher',
            defendingPlaystyle: 'Balanced',
            overallRating: 92,
          },
        ],
      },
    });
    assert.equal(bulkRes.statusCode, 201);
    assert.equal(bulkRes.json().importedCount, 1);
    await app.inject({
      method: 'DELETE',
      url: `/api/players/${bulkRes.json().players[0].id}`,
    });
  });

  it('tracks full 23-man squads, fluid attacking/defending formations, and 16-player match logs with position switches', async () => {
    const squadPlayers: PlayerSlot[] = SAMPLE_PLAYERS.map((p) => {
      if (p.id === 5) {
        return {
          ...p,
          assignedPlayer: {
            playerId: 'custom-cancelo',
            name: 'João Cancelo',
            naturalPosition: 'RB',
            playablePositions: ['RB', 'LB', 'RMF', 'LMF', 'CMF'],
            playerPlaystyle: 'Full-back Finisher',
            attackingPlaystyle: 'Full-back Finisher',
            defendingPlaystyle: 'Attacking Full-back',
            overallRating: 103,
          },
        };
      }
      if (p.id === 6) {
        return {
          ...p,
          assignedPlayer: {
            playerId: 'custom-kante',
            name: "N'Golo Kanté",
            naturalPosition: 'DMF',
            playablePositions: ['DMF', 'CMF'],
            playerPlaystyle: 'Box-to-Box',
            attackingPlaystyle: 'Box-to-Box',
            defendingPlaystyle: 'Destroyer',
            overallRating: 98,
          },
        };
      }
      if (p.id === 8) {
        return {
          ...p,
          defensivePosition: {
            x: 68,
            y: 62,
            code: 'DMF',
            role: 'Defensive Midfielder',
            cat: 'MF',
            zoneId: 8,
          },
        };
      }
      return p;
    });

    const bench12 = Array.from({ length: 12 }, (_, i) => ({
      benchSlot: i + 1,
      code: i < 4 ? 'DF' : i < 8 ? 'CMF' : 'CF',
      role: i < 4 ? 'Center Back' : i < 8 ? 'Center Midfielder' : 'Center Forward',
      cat: (i < 4 ? 'DF' : i < 8 ? 'MF' : 'FW') as 'DF' | 'MF' | 'FW',
      assignedPlayer: {
        playerId: `bench-plr-${i + 1}`,
        name: `Bench Player ${i + 1}`,
        naturalPosition: i < 4 ? 'CB' : i < 8 ? 'CMF' : 'CF',
        playerPlaystyle: i >= 8 ? 'Goal Poacher' : 'Box-to-Box',
        attackingPlaystyle: i >= 8 ? 'Goal Poacher' : 'Box-to-Box',
        defendingPlaystyle: 'Balanced',
        overallRating: 86 + (i % 5),
      },
    }));

    const formRes = await app.inject({
      method: 'POST',
      url: '/api/formations',
      payload: {
        name: '23-Man Fluid Squad',
        players: squadPlayers,
        bench: bench12,
        fluidFormationEnabled: true,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(formRes.statusCode, 201);
    const savedForm = formRes.json().formation;
    assert.equal(savedForm.bench.length, 12);
    assert.equal(savedForm.fluidFormationEnabled, true);
    assert.equal(savedForm.players[4].assignedPlayer.name, 'João Cancelo');
    assert.equal(savedForm.players[7].code, 'CMF');
    assert.equal(savedForm.players[7].defensivePosition.code, 'DMF');
    assert.equal(savedForm.players[7].defensivePosition.zoneId, 8);

    const blockRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationId: savedForm.id,
        formationName: savedForm.name,
        name: '23-Man Fluid & Switch Test',
        targetMatches: 10,
        players: savedForm.players,
        bench: savedForm.bench,
        fluidFormationEnabled: true,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(blockRes.statusCode, 201);
    const createdBlock = blockRes.json().block;
    const blockId = createdBlock.id;
    assert.equal(createdBlock.bench.length, 12);
    assert.equal(createdBlock.fluidFormationEnabled, true);
    assert.equal(createdBlock.players[7].defensivePosition.code, 'DMF');

    // Log 16 players used (11 starters + 5 subs) with Cancelo switching RB -> CMF at 46'
    const sixteenAppearances = [
      ...savedForm.players.map((p: PlayerSlot) => ({
        slotId: p.id,
        playerId: p.assignedPlayer?.playerId,
        playerName: p.assignedPlayer?.name ?? `Starter #${p.id}`,
        playerPlaystyle: p.assignedPlayer?.playerPlaystyle,
        code: p.code,
        appearanceRole: 'starter' as const,
        minuteOn: 1,
        minuteOff: p.id >= 7 ? 65 : 90,
        switchedPositions:
          p.id === 5
            ? [
                { position: 'RB', fromMinute: 1, toMinute: 45 },
                { position: 'CMF', fromMinute: 46, toMinute: 90 },
              ]
            : undefined,
        rating: p.id === 5 ? 8.0 : 7.0,
        goals: p.id === 5 ? 1 : 0,
        assists: 0,
        performanceTag: (p.id === 5 ? 'standout' : 'neutral') as 'standout' | 'neutral',
      })),
      ...savedForm.bench.slice(0, 5).map((b: { benchSlot: number; code: string; assignedPlayer?: { name: string; playerPlaystyle?: string } }, idx: number) => ({
        slotId: 12 + idx,
        playerName: b.assignedPlayer?.name,
        playerPlaystyle: b.assignedPlayer?.playerPlaystyle,
        code: idx === 0 ? 'CMF' : 'CF',
        appearanceRole: 'sub_on' as const,
        minuteOn: 65,
        minuteOff: 90,
        rating: 7.5,
        goals: idx === 4 ? 1 : 0,
        performanceTag: 'standout' as const,
      })),
    ];

    const matchRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: '16-Player Test Opponent',
        result: 'W',
        goalsFor: 2,
        goalsAgainst: 0,
        playerRatings: sixteenAppearances,
      },
    });
    assert.equal(matchRes.statusCode, 201);
    const savedMatch = matchRes.json().match;
    assert.equal(savedMatch.playerRatings.length, 16);
    assert.equal(savedMatch.playerRatings[4].playerName, 'João Cancelo');
    assert.equal(savedMatch.playerRatings[4].switchedPositions.length, 2);
    assert.equal(savedMatch.playerRatings[4].switchedPositions[1].position, 'CMF');
    assert.equal(savedMatch.playerRatings[15].appearanceRole, 'sub_on');

    const analyzeRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/analyze`,
      payload: { preliminary: true },
    });
    assert.equal(analyzeRes.statusCode, 201);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${blockId}` });
    await app.inject({ method: 'DELETE', url: `/api/formations/${savedForm.id}` });
  });

  it('unlocks report-aware multi-turn AI Coach chat only after report generation', async () => {
    const localUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pitchlab-coach-test-'));
    const originalFetch = globalThis.fetch;
    const localApp = await buildApp({
      databaseUrl: '',
      supabaseUrl: '',
      supabaseServiceRoleKey: '',
      dbPath: ':memory:',
      uploadDir: localUploadDir,
      geminiApiKey: 'test-key',
      geminiModel: 'gemini-3.5-flash-lite',
    });

    try {
      const playersWithGavi: PlayerSlot[] = SAMPLE_PLAYERS.map((p) =>
        p.id === 7
          ? {
              ...p,
              assignedPlayer: {
                playerId: 'plr-gavi',
                name: 'Gavi',
                naturalPosition: 'CMF',
                playablePositions: ['CMF', 'AMF', 'DMF'],
                attackingPlaystyle: 'Box-to-Box',
                defendingPlaystyle: 'Aggressive Pressing',
                overallRating: 96,
              },
            }
          : p
      );

      const blockRes = await localApp.inject({
        method: 'POST',
        url: '/api/blocks',
        payload: {
          formationName: '4-1-2-3 AI Coach Test',
          name: 'Coach Context Experiment',
          targetMatches: 10,
          players: playersWithGavi,
          teamTactics: SAMPLE_TACTICS,
        },
      });
      assert.equal(blockRes.statusCode, 201);
      const blockId = blockRes.json().block.id;

      await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/matches`,
        payload: {
          opponent: 'Division 1 Press Test',
          opponentFormation: '4-2-1-3',
          opponentApproach: 'Quick Counter',
          result: 'L',
          goalsFor: 1,
          goalsAgainst: 3,
          possessionPct: 48,
          shots: 8,
          shotsOnTarget: 4,
          totalPasses: 98,
          successfulPasses: 80,
          playerRatings: [
            {
              slotId: 7,
              playerName: 'Gavi',
              code: 'CMF',
              appearanceRole: 'starter',
              rating: 7.4,
              goals: 0,
              assists: 1,
              keyPasses: 3,
              performanceTag: 'standout',
              observation: 'Covered transitions nonstop but lacked pivot partner',
            },
          ],
          concededGoals: [
            {
              minute: 64,
              originZoneId: 15,
              zoneId: 2,
              method: 'Central counter through single pivot gap',
              concedeCause: 'transition',
              involvedPlayerCodes: ['DMF'],
            },
          ],
        },
      });

      // 1) Coach endpoint rejects cleanly before report is generated
      const lockedRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/coach`,
        payload: { message: 'How did Gavi perform?' },
      });
      assert.equal(lockedRes.statusCode, 409);

      // 2) Generate report first (falls back deterministically when mock throws 400 or succeeds with Gemini)
      let capturedCoachPayload: Record<string, unknown> = {};
      globalThis.fetch = (async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        if (body.systemInstruction) {
          capturedCoachPayload = body;
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: '### 1. Direct Verdict\n**Situational** — Moving to a 4-3-2-1 with 2 DMFs directly shields your Zone 7 transition leak while keeping Gavi active in midfield.',
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        customPromptResponse: '## Executive Report\nGavi averaged 7.4 while Zone 2 conceded from central transition gaps.',
                        summary: 'Good attacking creation but vulnerable single pivot in transitions.',
                        weaknesses: ['Single Zone 7 pivot exposed in transitions'],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const analyzeRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/analyze`,
        payload: { preliminary: true },
      });
      assert.equal(analyzeRes.statusCode, 201);

      // 3) Ask multi-turn follow-up Coach question and confirm systemInstruction carries report cleanly without duplicating in contents
      const coachRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/coach`,
        payload: {
          message: 'Would a 4-3-2-1 formation work with 2 DMFs, 1 CMF, and 2 AMFs?',
          history: [
            { role: 'user', content: 'How did Gavi perform? Was he good or average?' },
            { role: 'assistant', content: 'Gavi posted a strong 7.4 rating with 1 assist and 3 key passes.' },
          ],
        },
      });
      assert.equal(coachRes.statusCode, 200);
      const coachJson = coachRes.json();
      assert.equal(coachJson.provider, 'gemini');
      assert.ok(coachJson.reply.includes('Situational'));
      assert.equal(coachJson.suggestedQuestions.length, 4);
      assert.ok(coachJson.suggestedQuestions[0].includes('Gavi'));

      const sysInstructionText = String(
        ((capturedCoachPayload.systemInstruction as { parts?: Array<{ text?: string }> })?.parts?.[0]?.text) ?? ''
      );
      assert.ok(sysInstructionText.includes('Gavi averaged 7.4'));
      assert.ok(sysInstructionText.includes('Central counter through single pivot gap'));
      const sentContents = capturedCoachPayload.contents as Array<{ role: string; parts: Array<{ text: string }> }>;
      assert.equal(sentContents.length, 3);
      assert.equal(sentContents[0].role, 'user');
      assert.equal(sentContents[1].role, 'model');
      assert.equal(sentContents[2].role, 'user');
      assert.ok(sentContents[2].parts[0].text.includes('4-3-2-1'));

      // 3b) Multimodal Coach request with player build PNG image + text notes file
      const coachBoundary = '----CoachAttachmentBoundary777';
      const coachMultipart = Buffer.concat([
        Buffer.from(
          `--${coachBoundary}\r\n` +
            'Content-Disposition: form-data; name="message"\r\n\r\n' +
            'Does this Cancelo eFHUB build fit my right CMF/DMF fluid role?\r\n'
        ),
        Buffer.from(
          `--${coachBoundary}\r\n` +
            'Content-Disposition: form-data; name="history"\r\n\r\n' +
            JSON.stringify([
              { role: 'user', content: 'How did Gavi perform?' },
              { role: 'assistant', content: 'Gavi averaged 7.4 cleanly.' },
            ]) +
            '\r\n'
        ),
        Buffer.from(
          `--${coachBoundary}\r\n` +
            'Content-Disposition: form-data; name="files"; filename="cancelo-build.png"\r\n' +
            'Content-Type: image/png\r\n\r\n'
        ),
        TINY_PNG,
        Buffer.from('\r\n'),
        Buffer.from(
          `--${coachBoundary}\r\n` +
            'Content-Disposition: form-data; name="files"; filename="build-notes.txt"\r\n' +
            'Content-Type: text/plain\r\n\r\n' +
            'Dexterity 8, Lower Body 10, Defending 8\r\n'
        ),
        Buffer.from(`--${coachBoundary}--\r\n`),
      ]);

      const mediaCoachRes = await localApp.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/coach`,
        headers: {
          'content-type': `multipart/form-data; boundary=${coachBoundary}`,
        },
        payload: coachMultipart,
      });
      assert.equal(mediaCoachRes.statusCode, 200);
      const mediaJson = mediaCoachRes.json();
      assert.equal(mediaJson.attachments.length, 2);
      assert.equal(mediaJson.attachments[0].isImage, true);
      assert.equal(mediaJson.attachments[1].name, 'build-notes.txt');

      const mediaContents = capturedCoachPayload.contents as Array<{
        role: string;
        parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
      }>;
      const latestTurnParts = mediaContents[mediaContents.length - 1].parts;
      assert.equal(latestTurnParts.length, 3);
      assert.equal(latestTurnParts[1].inlineData?.mimeType, 'image/png');
      assert.ok(latestTurnParts[2].text?.includes('Lower Body 10'));
    } finally {
      globalThis.fetch = originalFetch;
      await localApp.close();
      await fs.rm(localUploadDir, { recursive: true, force: true });
    }

    // 4) Offline report-grounded Coach fallback without GEMINI_API_KEY
    const offlineBlockRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-1-2-3 Offline Coach',
        name: 'Offline Coach Block',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    const offlineBlockId = offlineBlockRes.json().block.id;
    await app.inject({
      method: 'POST',
      url: `/api/blocks/${offlineBlockId}/matches`,
      payload: {
        opponent: 'Offline Test',
        result: 'L',
        goalsFor: 0,
        goalsAgainst: 2,
        playerRatings: [{ slotId: 7, playerName: 'Gavi', code: 'CMF', rating: 6.2, observation: 'Struggled against double press' }],
      },
    });
    await app.inject({
      method: 'POST',
      url: `/api/blocks/${offlineBlockId}/analyze`,
      payload: { preliminary: true },
    });
    const offlineCoachRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${offlineBlockId}/coach`,
      payload: { message: 'How did Gavi perform?' },
    });
    assert.equal(offlineCoachRes.statusCode, 200);
    const offlineCoachJson = offlineCoachRes.json();
    assert.equal(offlineCoachJson.provider, 'heuristic');
    assert.ok(offlineCoachJson.reply.includes('Gavi'));
    assert.ok(offlineCoachJson.reply.includes('6.2'));
    assert.ok(offlineCoachJson.sessionId);
    const session1Id = offlineCoachJson.sessionId as string;
    assert.equal(offlineCoachJson.session.messages.length, 2);

    // 5) Multi-session persistence: continue existing session, start a second chat, recall & delete
    const continueRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${offlineBlockId}/coach`,
      payload: {
        sessionId: session1Id,
        message: 'What defensive change helps Gavi most?',
      },
    });
    assert.equal(continueRes.statusCode, 200);
    assert.equal(continueRes.json().sessionId, session1Id);
    assert.equal(continueRes.json().session.messages.length, 4);

    const newChatRes = await app.inject({
      method: 'POST',
      url: `/api/blocks/${offlineBlockId}/coach`,
      payload: {
        message: 'Compare Quick Counter vs Possession for this XI',
      },
    });
    assert.equal(newChatRes.statusCode, 200);
    const session2Id = newChatRes.json().sessionId as string;
    assert.notEqual(session2Id, session1Id);

    const listSessionsRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${offlineBlockId}/coach/sessions`,
    });
    assert.equal(listSessionsRes.statusCode, 200);
    const listed = listSessionsRes.json();
    assert.equal(listed.sessions.length, 2);
    assert.equal(listed.latestSession.id, session2Id);

    const recallRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${offlineBlockId}/coach/sessions/${session1Id}`,
    });
    assert.equal(recallRes.statusCode, 200);
    assert.equal(recallRes.json().session.messages.length, 4);
    assert.equal(recallRes.json().session.messages[0].content, 'How did Gavi perform?');

    const renameRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${offlineBlockId}/coach/sessions/${session1Id}`,
      payload: { title: 'Gavi Midfield Audit' },
    });
    assert.equal(renameRes.statusCode, 200);
    assert.equal(renameRes.json().session.title, 'Gavi Midfield Audit');

    const deleteChatRes = await app.inject({
      method: 'DELETE',
      url: `/api/blocks/${offlineBlockId}/coach/sessions/${session2Id}`,
    });
    assert.equal(deleteChatRes.statusCode, 200);

    const afterDeleteRes = await app.inject({
      method: 'GET',
      url: `/api/blocks/${offlineBlockId}/coach/sessions`,
    });
    assert.equal(afterDeleteRes.json().sessions.length, 1);
    assert.equal(afterDeleteRes.json().sessions[0].id, session1Id);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${offlineBlockId}` });
  });

  it('aggregates player career telemetry, experiment vs overall avg ratings, MOM counts, and top scorer crowns across experiments', async () => {
    const pAgueroRes = await app.inject({
      method: 'POST',
      url: '/api/players',
      payload: {
        name: 'Sergio Aguero',
        naturalPosition: 'CF',
        playablePositions: ['CF', 'SS'],
        attackingPlaystyle: 'Goal Poacher',
        overallRating: 104,
      },
    });
    assert.equal(pAgueroRes.statusCode, 201);
    const agueroId = pAgueroRes.json().player.id as string;

    const pMessiRes = await app.inject({
      method: 'POST',
      url: '/api/players',
      payload: {
        name: 'Lionel Messi',
        naturalPosition: 'AMF',
        playablePositions: ['AMF', 'RWF', 'SS'],
        attackingPlaystyle: 'Creative Playmaker',
        overallRating: 104,
      },
    });
    assert.equal(pMessiRes.statusCode, 201);
    const messiId = pMessiRes.json().player.id as string;

    const b1Res = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: 'Telemetry Exp 1',
        name: 'Telemetry Run 1',
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(b1Res.statusCode, 201);
    const block1Id = b1Res.json().block.id as string;

    const b2Res = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: 'Telemetry Exp 2',
        name: 'Telemetry Run 2',
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(b2Res.statusCode, 201);
    const block2Id = b2Res.json().block.id as string;

    // Exp 1: 5 full matches so Aguero qualifies (5M & 450') with avg 8.0 and Messi qualifies (5M & 450') with avg 7.0
    for (let i = 0; i < 5; i += 1) {
      const mRes = await app.inject({
        method: 'POST',
        url: `/api/blocks/${block1Id}/matches`,
        payload: {
          opponent: `Telemetry Opponent A${i + 1}`,
          result: 'W',
          goalsFor: 2,
          goalsAgainst: 0,
          playerRatings: [
            {
              slotId: 10,
              playerId: agueroId,
              playerName: 'Sergio Aguero',
              code: 'CF',
              rating: 8.0,
              goals: i === 0 ? 4 : 1,
              assists: i === 0 ? 1 : 0,
              isMom: i === 0,
            },
            {
              slotId: 8,
              playerId: messiId,
              playerName: 'Lionel Messi',
              code: 'AMF',
              rating: 7.0,
              goals: i === 0 ? 2 : 0,
              assists: i === 0 ? 4 : 0,
              isMom: false,
            },
          ],
        },
      });
      assert.equal(mRes.statusCode, 201);
    }

    // Exp 2: 1 cameo match (sub/short sample): Messi gets 9.5 (1M, 90') which must NOT crown rating leader
    // (below 5+ matches & 320+ minutes), while Messi still leads goals in Exp 2 & overall assists (6A)
    const m2Res = await app.inject({
      method: 'POST',
      url: `/api/blocks/${block2Id}/matches`,
      payload: {
        opponent: 'Telemetry Opponent B',
        result: 'W',
        goalsFor: 6,
        goalsAgainst: 2,
        playerRatings: [
          {
            slotId: 10,
            playerId: agueroId,
            playerName: 'Sergio Aguero',
            code: 'CF',
            rating: 6.5,
            goals: 1,
            assists: 0,
            isMom: false,
          },
          {
            slotId: 8,
            playerId: messiId,
            playerName: 'Lionel Messi',
            code: 'AMF',
            rating: 9.5,
            goals: 5,
            assists: 2,
            isMom: true,
          },
        ],
      },
    });
    assert.equal(m2Res.statusCode, 201);

    const teleRes = await app.inject({
      method: 'GET',
      url: '/api/analytics/player-telemetry',
    });
    assert.equal(teleRes.statusCode, 200);
    const { telemetry } = teleRes.json();

    const aguero = telemetry.players.find((p: { playerId?: string }) => p.playerId === agueroId);
    const messi = telemetry.players.find((p: { playerId?: string }) => p.playerId === messiId);
    assert.ok(aguero);
    assert.ok(messi);

    // Aguero: qualifies in Block 1 (5M & 450') -> top scorer & highest rated in Block 1; leads overall goals (9G) & rating (7.75)
    assert.equal(aguero.byBlock[block1Id].isTopGoalScorer, true);
    assert.equal(aguero.byBlock[block1Id].isTopAvgRating, true);
    assert.equal(aguero.byBlock[block2Id].goals, 1);
    assert.equal(aguero.byBlock[block2Id].avgRating, 6.5);
    assert.equal(aguero.byBlock[block2Id].isTopGoalScorer, false);
    assert.equal(aguero.byBlock[block2Id].isTopAvgRating, false);
    assert.equal(aguero.overall.goals, 9);
    assert.equal(aguero.overall.momCount, 1);
    assert.equal(aguero.overall.avgRating, 7.75);
    assert.equal(aguero.overall.isTopGoalScorer, true);
    assert.equal(aguero.overall.isTopAvgRating, true);

    // Messi: top scorer & MOM in Block 2, NOT crowned highest rated in Block 2 (only 1M / 90' < 5M & 320')
    assert.equal(messi.byBlock[block2Id].goals, 5);
    assert.equal(messi.byBlock[block2Id].momCount, 1);
    assert.equal(messi.byBlock[block2Id].isTopGoalScorer, true);
    assert.equal(messi.byBlock[block2Id].isTopAvgRating, false);
    assert.equal(messi.overall.assists, 6);
    assert.equal(messi.overall.isTopAssister, true);
    assert.equal(messi.overall.isTopAvgRating, false);
    assert.equal(messi.overall.isTopGoalScorer, false);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${block1Id}` });
    await app.inject({ method: 'DELETE', url: `/api/blocks/${block2Id}` });
    await app.inject({ method: 'DELETE', url: `/api/players/${agueroId}` });
    await app.inject({ method: 'DELETE', url: `/api/players/${messiId}` });
  });

  it('powers AI Formation Coach with exact 4-level band progression math, cross-experiment knowledge, pack scoring, and persistent sessions', async () => {
    // 1) Exact eFootball 4-level band cost math
    assert.equal(calculateCategoryPointCost(0), 0);
    assert.equal(calculateCategoryPointCost(4), 4);
    assert.equal(calculateCategoryPointCost(8), 12);
    assert.equal(calculateCategoryPointCost(12), 24);
    assert.equal(calculateCategoryPointCost(16), 40);

    const overCheck = validateProgressionBuild({ shooting: 16, dexterity: 12 }, 56);
    assert.equal(overCheck.pointsUsed, 64);
    assert.equal(overCheck.valid, false);
    assert.equal(overCheck.overflowPoints, 8);
    assert.equal(overCheck.inefficiencies.length, 1);

    // 2) Seed experiment with weak DMF rating & conceded through-balls
    const expRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-1-2-3 Lab Coach Test',
        name: 'Coach Memory Block 1',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(expRes.statusCode, 201);
    const blockId = expRes.json().block.id as string;

    for (const num of [1, 2]) {
      await app.inject({
        method: 'POST',
        url: `/api/blocks/${blockId}/matches`,
        payload: {
          opponent: `Div 2 Opp ${num}`,
          result: 'L',
          goalsFor: 1,
          goalsAgainst: 3,
          playerRatings: [
            { slotId: 6, playerName: 'Weak Pivot', code: 'DMF', rating: 5.5 },
            { slotId: 10, playerName: 'Star Striker', code: 'CF', rating: 7.4, goals: 1 },
          ],
          concededGoals: [
            {
              zoneId: 2,
              originZoneId: 7,
              method: 'Central through ball',
              concedeCause: 'through_ball',
              involvedPlayerCodes: ['DMF'],
            },
          ],
        },
      });
    }

    // 3) Knowledge endpoint surfaces DMF as priority weakness
    const knowRes = await app.inject({
      method: 'GET',
      url: '/api/formation-coach/knowledge',
    });
    assert.equal(knowRes.statusCode, 200);
    const knowledge = knowRes.json().knowledge;
    assert.ok(knowledge.totalExperiments >= 1);
    assert.ok(knowledge.totalMatchesLogged >= 2);
    assert.ok(
      knowledge.priorityUpgradePositions.some((u: { code: string }) => u.code === 'DMF'),
      'Expected DMF to be flagged as priority upgrade position'
    );

    // 4) Validate-build detects over-budget + optimizes strictly within budget
    const buildRes = await app.inject({
      method: 'POST',
      url: '/api/formation-coach/validate-build',
      payload: {
        playerName: 'Test CF',
        position: 'CF',
        playstyle: 'Goal Poacher',
        budget: 56,
        allocation: { shooting: 16, dexterity: 12 },
        baseAttributes: { Finishing: 80, 'Offensive Awareness': 80, Speed: 80 },
        formationContext: {
          formationKey: '4-1-2-3',
          formationName: '4-1-2-3 Lab Coach Test',
          players: SAMPLE_PLAYERS,
          teamTactics: SAMPLE_TACTICS,
        },
      },
    });
    assert.equal(buildRes.statusCode, 200);
    const buildReport = buildRes.json().buildReport;
    assert.equal(buildReport.originalValid, false);
    assert.equal(buildReport.recommendedValid, true);
    assert.ok(buildReport.recommendedPointsUsed <= 56);
    assert.equal(buildReport.verdict, 'rebuild');
    assert.ok(buildReport.attributeDeltas.length > 0);

    // 5) Pack evaluation ranks tactical Anchor Man DMF ABOVE higher-OVR non-priority player
    const chatRes = await app.inject({
      method: 'POST',
      url: '/api/formation-coach/chat',
      payload: {
        message: 'Which player from the Festive Season pack does my formation need most?',
        mode: 'pack_eval',
        formationContext: {
          formationKey: '4-1-2-3',
          formationName: '4-1-2-3 Lab Coach Test',
          players: SAMPLE_PLAYERS,
          teamTactics: SAMPLE_TACTICS,
        },
        candidatePlayers: [
          {
            name: 'High OVR Winger',
            naturalPosition: 'LWF',
            overallRating: 106,
            attackingPlaystyle: 'Prolific Winger',
            attributes: { Speed: 94, Acceleration: 95, Dribbling: 93 },
          },
          {
            name: 'Festive Anchor DMF',
            naturalPosition: 'DMF',
            overallRating: 101,
            attackingPlaystyle: 'Anchor Man',
            attributes: {
              'Defensive Awareness': 92,
              Tackling: 91,
              'Defensive Engagement': 90,
              'Low Pass': 86,
              Stamina: 89,
              'Physical Contact': 88,
              Speed: 82,
            },
          },
        ],
      },
    });
    assert.equal(chatRes.statusCode, 200);
    const chatJson = chatRes.json();
    assert.ok(chatJson.sessionId);
    assert.equal(chatJson.structuredPayload.playerEvaluations.length, 2);
    assert.equal(chatJson.structuredPayload.playerEvaluations[0].candidate.name, 'Festive Anchor DMF');
    assert.equal(chatJson.structuredPayload.playerEvaluations[0].verdict, 'top_pick');

    // 6) Persistent Formation Coach session recall, rename & delete
    const listRes = await app.inject({ method: 'GET', url: '/api/formation-coach/sessions' });
    assert.equal(listRes.statusCode, 200);
    assert.ok(listRes.json().sessions.some((s: { id: string }) => s.id === chatJson.sessionId));

    const renameRes = await app.inject({
      method: 'PATCH',
      url: `/api/formation-coach/sessions/${chatJson.sessionId}`,
      payload: { title: 'Festive Season Pack Audit' },
    });
    assert.equal(renameRes.statusCode, 200);
    assert.equal(renameRes.json().session.title, 'Festive Season Pack Audit');

    const delSessionRes = await app.inject({
      method: 'DELETE',
      url: `/api/formation-coach/sessions/${chatJson.sessionId}`,
    });
    assert.equal(delSessionRes.statusCode, 200);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${blockId}` });
  });

  it('tracks full_time, in_game_forfeit, and rage_quit_disconnect matches without skewing averages or completeness', async () => {
    const createBlockRes = await app.inject({
      method: 'POST',
      url: '/api/blocks',
      payload: {
        formationName: '4-2-1-3',
        name: 'Rage Quit Handling Test',
        targetMatches: 10,
        players: SAMPLE_PLAYERS,
        teamTactics: SAMPLE_TACTICS,
      },
    });
    assert.equal(createBlockRes.statusCode, 201);
    const blockId = createBlockRes.json().block.id;

    // 1) Normal full-time match with stats
    const m1Res = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'Full Time Opp',
        opponentFormation: '4-3-3',
        opponentApproach: 'Quick Counter',
        result: 'W',
        goalsFor: 2,
        goalsAgainst: 1,
        possessionPct: 60,
        shots: 10,
        shotsOnTarget: 6,
      },
    });
    assert.equal(m1Res.statusCode, 201);
    assert.equal(m1Res.json().match.matchEndType, 'full_time');

    // 2) Rage quit / app close disconnect — no stats, only scoreline + opponent setup
    const m2Res = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'DC Opp',
        opponentFormation: '4-2-2-2',
        opponentApproach: 'Long Ball Counter',
        result: 'W',
        goalsFor: 2,
        goalsAgainst: 0,
        matchEndType: 'rage_quit_disconnect',
        endedAtMinute: 38,
        notes: 'App closed after second goal.',
      },
    });
    assert.equal(m2Res.statusCode, 201);
    const m2 = m2Res.json().match;
    assert.equal(m2.matchEndType, 'rage_quit_disconnect');
    assert.equal(m2.endedAtMinute, 38);
    assert.equal(m2.completenessScore, 100);
    assert.deepEqual(m2.missingFields, []);

    // 3) In-game forfeit with stats and quit minute
    const m3Res = await app.inject({
      method: 'POST',
      url: `/api/blocks/${blockId}/matches`,
      payload: {
        opponent: 'Forfeit Opp',
        opponentFormation: '4-2-1-3',
        opponentApproach: 'Possession Game',
        result: 'W',
        goalsFor: 3,
        goalsAgainst: 0,
        matchEndType: 'in_game_forfeit',
        endedAtMinute: 62,
        possessionPct: 50,
        shots: 8,
        shotsOnTarget: 4,
      },
    });
    assert.equal(m3Res.statusCode, 201);
    const summary = m3Res.json().block.summary;
    assert.equal(summary.matchesPlayed, 3);
    assert.equal(summary.wins, 3);
    assert.equal(summary.fullTimeMatches, 1);
    assert.equal(summary.inGameForfeitMatches, 1);
    assert.equal(summary.rageQuitMatches, 1);
    // Stat averages skip the DC match (60 & 50 -> 55; 10 & 8 -> 9)
    assert.equal(summary.avgPossessionPct, 55);
    assert.equal(summary.avgShots, 9);
    // Shot conversion only uses the 2 matches with shot data: (2 + 3) / (10 + 8) = 27.8%
    assert.equal(summary.shotConversionPct, 27.8);

    // Switching back to full_time clears endedAtMinute cleanly
    const revertRes = await app.inject({
      method: 'PATCH',
      url: `/api/blocks/${blockId}/matches/${m2.id}`,
      payload: {
        opponent: 'DC Opp',
        opponentFormation: '4-2-2-2',
        opponentApproach: 'Long Ball Counter',
        result: 'W',
        goalsFor: 2,
        goalsAgainst: 0,
        matchEndType: 'full_time',
      },
    });
    assert.equal(revertRes.statusCode, 200);
    assert.equal(revertRes.json().match.matchEndType, 'full_time');
    assert.equal(revertRes.json().match.endedAtMinute, undefined);
    assert.ok(revertRes.json().match.completenessScore < 100);

    await app.inject({ method: 'DELETE', url: `/api/blocks/${blockId}` });
  });
});
