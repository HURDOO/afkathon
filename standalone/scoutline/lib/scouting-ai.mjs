import { aiEnabled, generateJson } from './ai.mjs';
import { normalizeCriteria, parseQuery } from './scouting.mjs';

const nullableNumber = { type: ['number', 'null'] };

const CRITERIA_SCHEMA = {
  type: 'object',
  properties: {
    gradeMin: { type: 'integer', enum: [1, 2, 3] },
    gradeMax: { type: 'integer', enum: [1, 2, 3] },
    hand: { type: 'string', enum: ['any', 'right', 'left'] },
    weights: {
      type: 'object',
      properties: { control: { type: 'integer' }, strikeouts: { type: 'integer' }, mechanics: { type: 'integer' } },
      required: ['control', 'strikeouts', 'mechanics'],
      additionalProperties: false,
    },
    minStrikeouts: nullableNumber,
    minStrikeoutRate: nullableNumber,
    maxWalkRate: nullableNumber,
    maxEra: nullableNumber,
    minInnings: nullableNumber,
    maxResults: { type: ['integer', 'null'] },
    unsupportedPosition: { type: 'boolean' },
    unsupportedLevel: { type: 'boolean' },
    unavailableMetrics: { type: 'array', items: { type: 'string', enum: ['구속', '회전수'] } },
    summary: { type: 'string' },
  },
  required: ['gradeMin', 'gradeMax', 'hand', 'weights', 'minStrikeouts', 'minStrikeoutRate', 'maxWalkRate', 'maxEra',
    'minInnings', 'maxResults', 'unsupportedPosition', 'unsupportedLevel', 'unavailableMetrics', 'summary'],
  additionalProperties: false,
};

const CRITERIA_SYSTEM = `너는 KBO 구단 스카우터의 요청 문장을 고교 투수 검색 조건으로 바꾸는 보조자다.
데이터베이스에는 고교 1~3학년 투수의 시즌 기록(탈삼진 수, 탈삼진율 %, 볼넷 비율 %, ERA, 투구 이닝)과 영상 기반 투구 동작 일관성 점수만 있다.
- gradeMin/gradeMax: 학년 범위. 언급이 없으면 1~3. "2학년 이하"는 1~2, "1학년"은 1~1.
- hand: 우완·우투·오른손은 right, 좌완·좌투·왼손·사우스포는 left, 언급 없거나 둘 다면 any. "좌완 제외"는 right.
- weights: control(제구력·볼넷·WHIP·ERA 안정성), strikeouts(탈삼진·구위·K/9), mechanics(투구폼·동작 안정성·일관성)의 선호 가중치. 합계 100인 정수. 강조한 항목에 더 높게, 언급 없는 항목은 0. 아무 선호도 없으면 control 50, strikeouts 50, mechanics 0.
- minStrikeouts·minStrikeoutRate·maxWalkRate·maxEra·minInnings: 숫자로 명시한 필수 기준만 채운다. "초과"·"미만"은 경계값 그대로 두지 말고 해당 방향으로 가장 가까운 측정 단위(탈삼진 1개, 비율 0.1, ERA 0.01, 이닝 1/3) 만큼 옮긴다. 명시하지 않았으면 null. "제구가 좋다" 같은 정성 표현은 필수 기준이 아니라 가중치로만 반영한다.
- maxResults: "3명", "세 명 추천"처럼 추천 인원을 말했을 때만 정수, 아니면 null. "32명 중"처럼 모집단 크기는 인원이 아니다.
- unsupportedPosition: 투수가 아닌 포지션(포수, 내야수, 외야수, 타자 등)만 찾는 요청이면 true.
- unsupportedLevel: 고교가 아닌 대학·프로·중학 선수를 찾거나 존재하지 않는 학년(1학년 미만, 3학년 초과)이면 true.
- unavailableMetrics: 구속·회전수 수치 조건을 요구하면 해당 항목. 데이터에 없으므로 그대로 표시만 한다.
- summary: 해석 결과를 스카우터가 확인할 수 있게 한국어 한 문장(60자 이내)으로 요약. 데이터에 없어 반영하지 못한 조건이 있으면 짧게 덧붙인다.
문장에 없는 조건을 지어내지 않는다.`;

export function cleanCriteria(raw) {
  const input = { ...raw };
  for (const [key, value] of Object.entries(input)) if (value === null) delete input[key];
  delete input.summary;
  if (!input.unavailableMetrics?.length) delete input.unavailableMetrics;
  const criteria = normalizeCriteria(input);
  if (raw.maxResults === null) delete criteria.maxResults;
  const total = Object.values(criteria.weights).reduce((sum, value) => sum + value, 0);
  if (!total) criteria.weights = { control: 50, strikeouts: 50, mechanics: 0 };
  return criteria;
}

function ruleInterpretation(query, reason) {
  return {
    criteria: parseQuery(query),
    interpretation: { engine: 'rule', model: null, fallback: false, notice: reason, summary: '' },
  };
}

/** 자연어 요청을 검색 조건으로 바꾼다. AI가 실패하면 규칙 해석으로 대체한다. */
export async function interpretQuery(query, { useAi = true } = {}) {
  if (!useAi || !aiEnabled()) return ruleInterpretation(query, useAi ? 'AI 키가 연결되지 않아 규칙 기반으로 조건을 해석했습니다.' : '');
  try {
    const result = await generateJson({
      task: 'criteria', system: CRITERIA_SYSTEM, schema: CRITERIA_SCHEMA,
      prompt: `스카우터 요청: ${query}`,
      validate: (raw) => ({ criteria: cleanCriteria(raw), summary: String(raw.summary || '').slice(0, 160) }),
    });
    return {
      criteria: result.data.criteria,
      interpretation: { engine: result.engine, model: result.model, fallback: result.fallback, notice: result.notice, summary: result.data.summary },
    };
  } catch (error) {
    console.warn('[ai:criteria] 규칙 해석으로 대체:', String(error.message).slice(0, 160));
    return ruleInterpretation(query, 'AI 응답을 받지 못해 규칙 기반으로 조건을 해석했습니다.');
  }
}

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    overview: { type: 'string' },
    players: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          headline: { type: 'string' },
          strengths: { type: 'array', items: { type: 'string' } },
          checkpoints: { type: 'array', items: { type: 'string' } },
        },
        required: ['id', 'headline', 'strengths', 'checkpoints'],
        additionalProperties: false,
      },
    },
    nextStep: { type: 'string' },
  },
  required: ['overview', 'players', 'nextStep'],
  additionalProperties: false,
};

const BRIEF_SYSTEM = `너는 고교 투수 스카우팅 리포트 초안을 쓰는 보조자다. 스카우터가 현장 방문 전에 읽을 짧은 브리핑을 한국어로 쓴다.
- 제공된 JSON의 수치와 근거만 사용한다. 구속, 회전수, 체격, 인성 등 데이터에 없는 사실을 만들지 않는다.
- overview: 후보군 전체를 요청 조건과 연결해 2문장 이내로 정리.
- players: 입력의 각 선수마다 하나씩, id는 입력 그대로. headline은 25자 이내 한 줄 특징. strengths는 수치를 인용한 강점 1~2개. checkpoints는 미측정 항목이나 표본(이닝) 한계 등 현장에서 확인할 점 1~2개.
- nextStep: 스카우터가 다음에 할 일 한 문장(예: 어떤 선수의 영상 검수, 현장 관찰 우선순위).
- 선발 여부나 선수 가치를 단정하지 않는다. 최종 판단은 스카우터 몫이다.
- 후보마다 source가 있다. 'KBSA 공식 기록'은 실제 선수, '가상'은 시연용 가상 선수다. 가상 선수를 실존 인물처럼 쓰지 않는다.`;

function briefInput(query, criteria, results) {
  return {
    request: query,
    criteria,
    candidates: results.map(({ player, score, coverage, reasons, missing }) => ({
      id: player.id, name: player.name, source: player.fictional === false ? 'KBSA 공식 기록' : '가상', school: player.school, grade: player.grade, hand: player.hand === 'left' ? '좌완' : '우완',
      records: player.records, fitScore: score, evidenceCoverage: coverage, reasons, missing,
    })),
  };
}

/** 검색 결과 상위 후보에 대한 AI 스카우팅 브리핑. AI가 없거나 실패하면 null. */
export async function scoutingBrief(query, criteria, results) {
  const top = results.slice(0, 5);
  if (!top.length || !aiEnabled()) return null;
  const ids = new Set(top.map(({ player }) => player.id));
  const names = new Map(top.map(({ player }) => [player.id, player.name]));
  try {
    const result = await generateJson({
      task: 'brief', system: BRIEF_SYSTEM, schema: BRIEF_SCHEMA,
      prompt: JSON.stringify(briefInput(query, criteria, top)),
      validate: (raw) => {
        const players = raw.players.filter(({ id }) => ids.has(id)).map((item) => ({
          id: item.id, name: names.get(item.id), headline: String(item.headline).slice(0, 60),
          strengths: item.strengths.slice(0, 2).map((text) => String(text).slice(0, 140)),
          checkpoints: item.checkpoints.slice(0, 2).map((text) => String(text).slice(0, 140)),
        }));
        if (!players.length) throw new Error('브리핑에 선수 항목이 없습니다.');
        return { overview: String(raw.overview).slice(0, 400), players, nextStep: String(raw.nextStep).slice(0, 200) };
      },
    });
    return { ...result.data, engine: result.engine, model: result.model, fallback: result.fallback, notice: result.notice };
  } catch (error) {
    console.warn('[ai:brief] 브리핑 생략:', String(error.message).slice(0, 160));
    return null;
  }
}
