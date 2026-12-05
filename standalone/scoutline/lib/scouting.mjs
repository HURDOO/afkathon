export const DEFAULT_QUERY = '고교 2학년 이하의 우완 투수 중 제구력과 탈삼진 능력이 우수하고 안정적인 투구폼을 가진 선수를 찾고 있습니다.';

const preferences = {
  control: { term: /제구(?:력)?|볼넷|사사구|WHIP|컨트롤/i, weight: 40 },
  strikeouts: { term: /탈\s*삼진(?:\s*능력)?|삼진\s*능력|K\s*\/\s*9|구위/i, weight: 40 },
  mechanics: { term: /투구\s*(?:폼|동작|자세)|(?:폼|동작)\s*(?:안정성|일관성)|착지|메커니즘/i, weight: 20 },
};

const limits = {
  minStrikeouts: [0, 300],
  minStrikeoutRate: [0, 100],
  maxWalkRate: [0, 100],
  maxEra: [0, 99],
  minInnings: [0, 300],
};

const koreanCounts = {
  영: 0, 한: 1, 하나: 1, 일: 1, 두: 2, 둘: 2, 이: 2, 세: 3, 셋: 3, 삼: 3,
  네: 4, 넷: 4, 사: 4, 다섯: 5, 오: 5, 여섯: 6, 육: 6, 일곱: 7, 칠: 7,
  여덟: 8, 팔: 8, 아홉: 9, 구: 9, 열: 10, 십: 10,
};

function resultLimit(text) {
  const matches = text.matchAll(/(?<![\d.,+-])(\d{1,3}(?:,\d{3})+|\d+)\s*명|(?<![\p{L}\p{N}])([가-힣]{1,6})\s*명/gu);
  let count;
  for (const match of matches) {
    const remaining = text.slice(match.index + match[0].length);
    // Count requests can take a particle, but a pool size such as “32명 중” is not a limit.
    if (!/^(?:$|[^\p{L}\p{N}_]|(?:을|를|만|은|는|도|으로|에|까지|이|가)(?=$|[^\p{L}\p{N}_]))/u.test(remaining)) continue;
    if (/^\s*(?:중(?:에서|에)?|가운데|이상|이하|미만|초과)(?:$|[^\p{L}\p{N}_])/u.test(remaining)) continue;
    const requested = match[1] ? Number(match[1].replaceAll(',', '')) : koreanCounts[match[2]];
    if (Number.isSafeInteger(requested)) count = requested;
  }
  return count;
}

function clamp(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function numeric(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return isNumber(value) ? value : undefined;
}

function normalizedWeights(input) {
  return Object.fromEntries(Object.keys(preferences).map(key => [key, clamp(numeric(input[key]) ?? 0)]));
}

export function normalizeCriteria(input = {}) {
  input ??= {};
  const first = clamp(Math.round(numeric(input.gradeMin) ?? 1), 1, 3);
  const last = clamp(Math.round(numeric(input.gradeMax) ?? 3), 1, 3);
  const criteria = {
    gradeMin: Math.min(first, last),
    gradeMax: Math.max(first, last),
    hand: ['right', 'left'].includes(input.hand) ? input.hand : 'any',
    weights: normalizedWeights(input.weights ?? { control: 50, strikeouts: 50, mechanics: 0 }),
  };

  for (const [key, [min, max]] of Object.entries(limits)) {
    const value = numeric(input[key]);
    if (value !== undefined) criteria[key] = clamp(value, min, max);
  }
  const maxResults = numeric(input.maxResults);
  if (input.maxResults === null || (Number.isSafeInteger(maxResults) && maxResults >= 0)) {
    criteria.maxResults = input.maxResults === null ? null : maxResults;
  }

  if (input.unsupportedPosition === true) criteria.unsupportedPosition = true;
  if (input.unsupportedLevel === true) criteria.unsupportedLevel = true;
  if (Array.isArray(input.unavailableMetrics)) {
    const unavailable = input.unavailableMetrics.filter(value => ['구속', '회전수'].includes(value));
    if (unavailable.length > 0) criteria.unavailableMetrics = [...new Set(unavailable)];
  }
  return criteria;
}

function grades(text) {
  text = text.replace(/([일이삼])\s*학년/g, (_, grade) => `${' 일이삼'.indexOf(grade)}학년`);
  const range = text.match(/(?<!\d)(고\s*)?([1-3])\s*(학년\s*)?(?:[~～–—−-]|부터|에서|과|와|또는|및|,|·)\s*(고\s*)?([1-3])(?!\d)(\s*학년)?/);
  if (range && (range[1] || range[3] || range[4] || range[6] || /고교|고등/.test(text))) {
    return { gradeMin: Number(range[2]), gradeMax: Number(range[5]) };
  }

  const grade = text.match(/(?:고\s*([1-3])\b|([1-3])\s*학년)\s*(이하|이상|미만|초과)?/);
  if (!grade) return {};
  const year = Number(grade[1] ?? grade[2]);
  switch (grade[3]) {
    case '이하': return { gradeMin: 1, gradeMax: year };
    case '이상': return { gradeMin: year, gradeMax: 3 };
    case '미만': return { gradeMin: 1, gradeMax: year - 1, unsupportedLevel: year === 1 };
    case '초과': return { gradeMin: year + 1, gradeMax: 3, unsupportedLevel: year === 3 };
    default: return { gradeMin: year, gradeMax: year };
  }
}

function weightsFromText(text) {
  const weights = {};
  for (const [key, { term, weight }] of Object.entries(preferences)) {
    const statedWeight = text.match(new RegExp(`(?:${term.source})\\s*(?:(?:가중치|중요도|비중)\\s*[:=]?\\s*)?(\\d{1,3})\\s*%(?!\\s*(?:이상|이하|미만|초과|넘|보다))`, 'i'));
    const prioritized = new RegExp(`(?:${term.source})[^,.;·]{0,12}(?:최우선|가장\\s*중요|위주|우선)`, 'i').test(text);
    const metric = term.test(text) || (key === 'control' && /평균\s*자책|\bERA\b/i.test(text));
    weights[key] = statedWeight ? Number(statedWeight[1]) : metric ? weight * (prioritized ? 2 : 1) : 0;
  }

  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  if (!total) return { control: 50, strikeouts: 50, mechanics: 0 };

  const result = {};
  let remaining = 100;
  const keys = Object.keys(weights).filter(key => weights[key] > 0);
  for (const key of Object.keys(weights)) {
    const value = key === keys.at(-1) ? remaining : Math.round(weights[key] * 100 / total);
    result[key] = value;
    remaining -= value;
  }
  return result;
}

function adjacentMeasurement(raw, precision, direction) {
  const steps = raw / precision;
  const next = direction === 'min' ? Math.floor(steps + 1e-8) + 1 : Math.ceil(steps - 1e-8) - 1;
  return Number((next * precision).toFixed(10));
}

function threshold(text, metric, unit, direction, precision = 1) {
  const amount = '(\\d+(?:\\.\\d+)?)';
  const operator = direction === 'min' ? '(이상|초과|넘(?:는|어)?)' : '(이하|미만|아래)';
  const suffix = text.match(new RegExp(`(?:${metric})\\s*(?:[:=]|은|이|는)?\\s*${amount}\\s*(?:${unit})?\\s*${operator}`, 'i'));
  if (suffix) {
    const number = Number(suffix[1]);
    if (/초과|넘|미만/.test(suffix[2])) return adjacentMeasurement(number, precision, direction);
    return number;
  }

  const symbol = direction === 'min' ? '>' : '<';
  const comparison = text.match(new RegExp(`(?:${metric})\\s*${symbol}(=?)\\s*${amount}`, 'i'));
  if (comparison) {
    const number = Number(comparison[2]);
    return comparison[1] ? number : adjacentMeasurement(number, precision, direction);
  }
  const qualifier = direction === 'min' ? '최소' : '최대';
  const qualified = text.match(new RegExp(`(?:${metric})\\s*${qualifier}\\s*${amount}\\s*(?:${unit})?`, 'i'));
  if (qualified) return Number(qualified[1]);
  return undefined;
}

export function parseQuery(query = '') {
  const text = String(query).normalize('NFKC').trim();
  const right = /우완|우투|오른손|right[ -]?hand/i.test(text);
  const left = /좌완|좌투|왼손|사우스포|left[ -]?hand/i.test(text);
  const excludeRight = /(?:우완|우투|오른손)(?:은|는|을)?\s*(?:제외|빼고|이외)/.test(text);
  const excludeLeft = /(?:좌완|좌투|왼손)(?:은|는|을)?\s*(?:제외|빼고|이외)/.test(text);
  const gradeRange = grades(text);
  const innings = text.match(/(\d+(?:\.\d+)?)\s*이닝(?:을|은|이)?\s*(이상|초과|넘(?:는|어)?)/);
  const minimumInnings = text.match(/최소\s*(\d+(?:\.\d+)?)\s*이닝/);
  const speed = /구속\s*(?:은|이|[:=])?\s*(?:[<>]=?\s*)?\d|\d\s*(?:km\s*\/\s*h|kmh|킬로)/i.test(text);
  const spin = /회전\s*수\s*(?:는|가|[:=])?\s*(?:[<>]=?\s*)?\d|\d\s*rpm/i.test(text);
  let hand = 'any';
  if (right !== left) hand = right ? 'right' : 'left';
  if (excludeRight !== excludeLeft) hand = excludeRight ? 'left' : 'right';

  let minInnings = threshold(text, '이닝|\\bIP\\b', '이닝', 'min', 1 / 3);
  if (minimumInnings) minInnings = Number(minimumInnings[1]);
  if (innings) {
    const amount = Number(innings[1]);
    minInnings = innings[2] === '이상' ? amount : adjacentMeasurement(amount, 1 / 3, 'min');
  }

  return normalizeCriteria({
    ...gradeRange,
    hand,
    weights: weightsFromText(text),
    minStrikeouts: threshold(text, '탈\\s*삼진(?:\\s*수)?|\\bSO\\b', '개|회', 'min'),
    minStrikeoutRate: threshold(text, '탈\\s*삼진\\s*(?:율|률|비율)|K%', '%|퍼센트', 'min', 0.1),
    maxWalkRate: threshold(text, '볼넷\\s*(?:율|률|비율)|BB%', '%|퍼센트', 'max', 0.1),
    maxEra: threshold(text, '평균\\s*자책(?:점)?|\\bERA\\b', '점', 'max', 0.01),
    minInnings,
    maxResults: resultLimit(text),
    unsupportedPosition: /포수|유격수|(?:[123일이삼]루|외야|내야)수|야수|타자|지명\s*타자/.test(text) && !/투수|투구|우완|좌완/.test(text),
    unsupportedLevel: gradeRange.unsupportedLevel || (/대학생|대학\s*(?:[1-4]\s*학년|야구|선수|투수)|프로\s*(?:야구|선수|투수)|초등|중학/.test(text) && !/고교|고등|고[1-3]/.test(text)),
    unavailableMetrics: [speed && '구속', spin && '회전수'].filter(Boolean),
  });
}

export function interpretCriteria(query, input) {
  if (!input) return parseQuery(query);
  const criteria = normalizeCriteria(input);
  if (criteria.maxResults !== undefined) return criteria;
  const requested = resultLimit(String(query).normalize('NFKC'));
  return requested === undefined ? criteria : normalizeCriteria({ ...criteria, maxResults: requested });
}

const recordLimits = {
  minStrikeouts: { record: 'strikeouts', matches: (actual, limit) => actual >= limit, label: '탈삼진', unit: '개' },
  minStrikeoutRate: { record: 'strikeoutRate', matches: (actual, limit) => actual >= limit, label: '탈삼진율', unit: '%' },
  maxWalkRate: { record: 'walkRate', matches: (actual, limit) => actual <= limit, label: '볼넷 비율', unit: '%' },
  maxEra: { record: 'era', matches: (actual, limit) => actual <= limit, label: 'ERA', unit: '' },
  minInnings: { record: 'innings', matches: (actual, limit) => actual + 1e-8 >= limit, label: '투구 이닝', unit: '이닝' },
};

function matchesRequired(player, criteria) {
  if (criteria.unsupportedPosition || criteria.unsupportedLevel || criteria.unavailableMetrics?.length) return false;
  if (player.grade < criteria.gradeMin || player.grade > criteria.gradeMax) return false;
  if (criteria.hand !== 'any' && criteria.hand !== player.hand) return false;

  return Object.entries(recordLimits).every(([key, { record, matches }]) => {
    if (criteria[key] === undefined) return true;
    const actual = player.records?.[record];
    return isNumber(actual) && matches(actual, criteria[key]);
  });
}

function measuredPreferences(player) {
  const { walkRate, strikeoutRate, k9, whip } = player.records ?? {};
  const mechanicsScore = player.analysis?.mechanicsScore;
  return {
    control: isNumber(walkRate) ? {
      score: clamp((17 - walkRate) / 14 * 100),
      reason: `시즌 기록 · 볼넷 비율 ${walkRate.toFixed(1)}%${isNumber(whip) ? ` · WHIP ${whip.toFixed(2)}` : ''}`,
    } : { missing: '제구력 · 볼넷 비율 미측정' },
    strikeouts: isNumber(strikeoutRate) ? {
      score: clamp((strikeoutRate - 10) / 25 * 100),
      reason: `시즌 기록 · 탈삼진율 ${strikeoutRate.toFixed(1)}%${isNumber(k9) ? ` · K/9 ${k9.toFixed(1)}` : ''}`,
    } : { missing: '탈삼진 능력 · 탈삼진율 미측정' },
    mechanics: isNumber(mechanicsScore) ? {
      score: clamp(mechanicsScore),
      reason: `영상 분석 · 투구 동작 일관성 ${Math.round(clamp(mechanicsScore))}/100`,
    } : { missing: '투구 동작 일관성 · 분석 가능한 영상 데이터 부족' },
  };
}

function evaluate(player, criteria) {
  const evidence = measuredPreferences(player);
  const reasons = [];
  const missing = [];
  let totalWeight = 0;
  let observedWeight = 0;
  let weightedScore = 0;

  for (const [key, weight] of Object.entries(criteria.weights)) {
    if (!weight) continue;
    totalWeight += weight;
    const metric = evidence[key];
    if (metric.missing) {
      missing.push(metric.missing);
      continue;
    }
    observedWeight += weight;
    weightedScore += metric.score * weight;
    reasons.push(metric.reason);
  }

  if (criteria.gradeMin !== 1 || criteria.gradeMax !== 3 || criteria.hand !== 'any') {
    reasons.unshift(`필수 조건 충족 · 고교 ${player.grade}학년 · ${player.hand === 'left' ? '좌완' : '우완'}`);
  }
  for (const [key, { record, label, unit }] of Object.entries(recordLimits)) {
    if (criteria[key] !== undefined) {
      const actual = Number(player.records[record].toFixed(2));
      reasons.push(`필수 조건 충족 · ${label} ${actual}${unit}`);
    }
  }
  if (player.analysis?.clips?.length) {
    const source = player.analysis.video?.demo ? '시연 영상' : '경기 영상';
    const observation = player.analysis.observations?.[0] || player.analysis.summary;
    if (observation) reasons.push(`${source} · ${observation}`);
  }

  return {
    player,
    score: observedWeight ? Math.round(weightedScore / observedWeight) : null,
    coverage: totalWeight ? Math.round(100 * observedWeight / totalWeight) : null,
    reasons,
    missing,
  };
}

export function searchPlayers(players, input) {
  const criteria = normalizeCriteria(input);
  const ranked = players
    .filter(player => matchesRequired(player, criteria))
    .map(player => evaluate(player, criteria))
    .sort((first, second) => (second.score ?? -1) - (first.score ?? -1)
      || (second.coverage ?? -1) - (first.coverage ?? -1)
      || (second.player.records?.innings ?? 0) - (first.player.records?.innings ?? 0)
      || first.player.id.localeCompare(second.player.id));
  return { results: ranked.slice(0, criteria.maxResults ?? undefined), eligibleCount: ranked.length };
}

export function rankPlayers(players, input) {
  return searchPlayers(players, input).results;
}
