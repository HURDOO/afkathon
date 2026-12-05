import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

async function temporaryServer(testContext) {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));

  const temporaryRoot = await realpath(tmpdir());
  const scratch = await mkdtemp(path.join(temporaryRoot, 'scoutline-analysis-review-'));
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env, PORT: String(port), HOST: '127.0.0.1', SCOUTLINE_DATA_DIR: scratch, AI_DISABLED: '1',
      SCOUTLINE_PUBLIC_DEMO: '0', SMTP_HOST: '',
    },
  });
  const exited = once(child, 'close');
  testContext.after(async () => {
    child.kill();
    await exited;
    const resolved = await realpath(scratch);
    assert.equal(path.dirname(resolved), temporaryRoot);
    assert.ok(path.basename(resolved).startsWith('scoutline-analysis-review-'));
    await rm(resolved, { recursive: true, force: true });
  });

  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline && child.exitCode === null) {
    try {
      if ((await fetch(`${origin}/api/state`, { signal: AbortSignal.timeout(250) })).ok) return origin;
    } catch {}
    await delay(50);
  }
  throw Error('The isolated review test server did not start.');
}

test('review preserves original evidence, replaces stale drafts and invalidates a score after correction', async (context) => {
  const origin = await temporaryServer(context);
  const getState = async () => (await fetch(origin + '/api/state')).json();
  const send = (route, body, method = 'PUT') => fetch(origin + route, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const review = (body) => send('/api/analysis/review', { playerId: 'p01', ...body });

  const demand = await send('/api/demands', {
    query: '고교 2학년 이하 우완 투수 중 제구력이 좋고 투구폼이 일정한 3명을 추천해줘',
  }, 'POST');
  assert.equal(demand.status, 200);
  const analysis = await send('/api/analysis', {
    playerId: 'p01', video: { url: '/media/pitching-demo.webm' },
    result: {
      duration: 7, mechanicsScore: 88, summary: 'Fixture with two detections',
      clips: [
        { start: 0.8, end: 1.6, observation: 'Original first clip' },
        { start: 3, end: 4, observation: 'Original second clip' },
      ],
    },
  });
  assert.equal(analysis.status, 200);
  const original = (await getState()).analyses.p01;
  const clips = original.clips.map(({ start, end }) => ({ active: true, start, end }));
  const accepted = { analysisRevision: original.revision, reviewRevision: null, clips, note: '원본 확인' };
  const invalid = await review({ ...accepted, clips: [{ active: true, start: 1, end: 9 }, clips[1]] });
  assert.equal(invalid.status, 422);

  assert.equal((await review(accepted)).status, 200);
  assert.equal((await review(accepted)).status, 200);
  const acceptedState = await getState();
  assert.equal(acceptedState.players.find(({ id }) => id === 'p01').analysis.mechanicsScore, 88);
  assert.equal(acceptedState.reports.filter(({ trigger }) => trigger === 'review').length, 1);
  assert.equal(acceptedState.reports.find(({ trigger }) => trigger === 'analysis').status, 'superseded');

  const corrected = {
    analysisRevision: original.revision, reviewRevision: acceptedState.analysisReviews.p01.revision,
    clips: [{ active: true, start: 0.9, end: 1.5 }, { active: false }], note: '첫 구간의 양 끝을 보정',
  };
  assert.equal((await review(corrected)).status, 200);
  const correctedState = await getState();
  const projected = correctedState.players.find(({ id }) => id === 'p01').analysis;
  assert.deepEqual(correctedState.analyses.p01, original);
  assert.equal(projected.mechanicsScore, null);
  assert.equal(projected.review.excludedCount, 1);
  assert.deepEqual(projected.clips.map(({ start, end }) => [start, end]), [[0.9, 1.5]]);
  assert.equal(correctedState.reports[0].trigger, 'review');
  assert.equal(correctedState.reports[0].playerCount, 3);
  assert.match(correctedState.reports[0].body, /#t=0\.9,1\.5/);
  assert.match(correctedState.reports[0].body, /첫 구간의 양 끝을 보정/);
  assert.doesNotMatch(correctedState.reports[0].body, /Original first clip|Original second clip/);
  assert.equal(correctedState.reports[1].status, 'superseded');
  assert.equal((await review({ ...accepted, note: '오래된 화면의 새 메모' })).status, 409);
});
