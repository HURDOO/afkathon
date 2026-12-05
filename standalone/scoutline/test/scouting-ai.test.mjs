import assert from 'node:assert/strict';
import test from 'node:test';

process.env.AI_DISABLED = '1';
const { cleanCriteria, interpretQuery, scoutingBrief } = await import('../lib/scouting-ai.mjs');
const { parseQuery } = await import('../lib/scouting.mjs');

test('AI 비활성 시 규칙 해석으로 대체하고 엔진을 표시한다', async () => {
  const query = '1학년 좌완 투수 두 명';
  const { criteria, interpretation } = await interpretQuery(query);
  assert.deepEqual(criteria, parseQuery(query));
  assert.equal(interpretation.engine, 'rule');
  assert.equal(interpretation.fallback, false);
  assert.equal(await scoutingBrief(query, criteria, [{ player: { id: 'p01' } }]), null);
});

test('AI 응답의 null 기준은 제거하고 범위를 정규화한다', () => {
  const criteria = cleanCriteria({
    gradeMin: 2, gradeMax: 1, hand: 'left', weights: { control: 0, strikeouts: 0, mechanics: 0 },
    minStrikeouts: null, minStrikeoutRate: null, maxWalkRate: 9.9, maxEra: 150, minInnings: null,
    maxResults: null, unsupportedPosition: false, unsupportedLevel: false, unavailableMetrics: [], summary: 's',
  });
  assert.deepEqual(criteria, {
    gradeMin: 1, gradeMax: 2, hand: 'left', weights: { control: 50, strikeouts: 50, mechanics: 0 }, maxWalkRate: 9.9, maxEra: 99,
  });
});
