import assert from 'node:assert/strict';
import test from 'node:test';
import { seedPlayers } from '../../../public/scoutline/data/players.mjs';
import { interpretCriteria, parseQuery, searchPlayers } from '../../../public/scoutline/lib/scouting.mjs';

const query = '고교 우완 투수 중 탈삼진 능력이 우수하고 볼넷 비율이 낮은 3명을 추천해줘';

test('recognizes a Korean request for three players and ranks before limiting', () => {
  for (const text of [query, '고교 우완 투수 세 명', '우완 투수 상위 ３명만', '우완 19명 중 3명을 찾아줘']) {
    assert.equal(parseQuery(text).maxResults, 3);
  }
  const criteria = parseQuery(query);
  const capped = searchPlayers(seedPlayers, criteria);
  const all = searchPlayers(seedPlayers, { ...criteria, maxResults: null });
  assert.equal(capped.eligibleCount, 19);
  assert.deepEqual(capped.results, all.results.slice(0, 3));
});

test('does not turn a pool size, grade, inning or strikeout count into a result limit', () => {
  const text = '고교 2학년 우완 투수 10명 중 40이닝 이상, 탈삼진 50개 이상인 선수를 찾아줘';
  assert.equal(parseQuery(text).maxResults, undefined);
  assert.equal(parseQuery('고교 투수 3.5명').maxResults, undefined);
});

test('honors fewer eligible matches, zero and a manual unlimited override', () => {
  const criteria = parseQuery(query);
  assert.equal(searchPlayers(seedPlayers, criteria).results.length, 3);
  assert.equal(searchPlayers(seedPlayers.slice(0, 1), criteria).results.length, 1);
  assert.equal(searchPlayers([], criteria).results.length, 0);
  assert.equal(searchPlayers(seedPlayers, { ...criteria, maxResults: 0 }).results.length, 0);
  assert.equal(interpretCriteria(query, { hand: 'right' }).maxResults, 3);
  assert.equal(searchPlayers(seedPlayers, interpretCriteria(query, { hand: 'right', maxResults: null })).results.length, 19);
});
