// Scoutline 시연 API를 브라우저 안에서 처리한다.
// Vercel 서버리스에서는 서버 메모리 세션과 별도 SMTP 포트를 쓸 수 없으므로,
// 브라우저마다 상태를 localStorage에 두고 메일은 "시연 수신함"에 저장한다(실제 발송 없음).
import { seedPlayers } from './data/players.mjs';
import { interpretCriteria, parseQuery, searchPlayers } from './lib/scouting.mjs';
import { DEMO_VIDEO } from './video-analysis.mjs';

const STORAGE_KEY = 'scoutline.demo.state.v1';
const DEMO_RECIPIENT = 'review@scoutline.test';
const MAX_DEMANDS = 20;
const DELIVERY_DELAY = 700;

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// --- SHA-256 (동기). 리포트 id와 시연 수신함 확인값을 서버판과 같은 방식으로 만든다. ---
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const length = bytes.length;
  const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(length / 0x20000000));
  view.setUint32(padded.length - 4, (length << 3) >>> 0);
  const hash = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    hash[0] += a; hash[1] += b; hash[2] += c; hash[3] += d; hash[4] += e; hash[5] += f; hash[6] += g; hash[7] += h;
  }
  return Array.from(hash, (word) => word.toString(16).padStart(8, '0')).join('');
}

const now = () => new Date().toISOString();
const text = (value, limit = 240) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const roundTime = (value) => Math.round(value * 100) / 100;

const initialState = () => ({
  demands: [], activeDemandId: null, analyses: {}, analysisReviews: {}, watchlist: [], reports: [],
  settings: { email: DEMO_RECIPIENT, enabled: true },
});

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === 'object' && Array.isArray(saved.reports)) return saved;
  } catch {
    // 저장소를 쓸 수 없거나 값이 깨졌으면 새 시연 상태로 시작한다.
  }
  return initialState();
}

let state = load();
// 새로고침 등으로 끊긴 전송은 다시 대기열에 넣는다.
for (const report of state.reports) {
  if (report.status === 'sending') report.status = 'queued';
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 시크릿 모드 등 저장 불가 환경에서는 이 탭 안에서만 유지한다.
  }
}

function updateState(operation) {
  const next = structuredClone(state);
  const result = operation(next);
  if (next.demands.length > MAX_DEMANDS) {
    throw new RequestError(429, `시연에서는 브라우저마다 수요를 최대 ${MAX_DEMANDS}건 저장할 수 있습니다.`);
  }
  state = next;
  persist();
  return result;
}

function reviewedAnalysis(analysis, review) {
  if (!analysis || !review || review.baseRevision !== analysis.revision) return analysis;
  const clips = [];
  let changed = false;
  let excludedCount = 0;
  for (const [index, candidate] of review.clips.entries()) {
    const original = analysis.clips[index];
    if (!candidate.active) {
      changed = true;
      excludedCount += 1;
      continue;
    }
    const corrected = original.start !== candidate.start || original.end !== candidate.end;
    changed ||= corrected;
    const observation = corrected ? '스카우트가 재생 구간을 보정했습니다.' : original.observation;
    clips.push({ ...original, start: candidate.start, end: candidate.end, observation });
  }
  const summary = changed ? `스카우트 검수로 투구 근거 ${clips.length}개 구간을 채택했습니다.` : analysis.summary;
  return {
    ...analysis, clips, summary, revision: review.revision,
    review: { ...review, excludedCount, changed },
    mechanicsScore: changed ? null : analysis.mechanicsScore,
    observations: changed ? clips.map(({ observation }) => observation).filter(Boolean) : analysis.observations,
    limitations: changed && analysis.mechanicsScore !== null
      ? [...analysis.limitations, '검수로 근거 구간이 바뀌어 일관성 점수의 재측정이 필요합니다.']
      : analysis.limitations,
  };
}

function availablePlayers(current = state) {
  return seedPlayers.map((player) => ({
    ...player,
    analysis: reviewedAnalysis(current.analyses[player.id] ?? player.analysis ?? null, current.analysisReviews?.[player.id]),
  }));
}

function findPlayer(id) {
  const player = seedPlayers.find((item) => item.id === id);
  if (!player) throw new RequestError(404, '선수를 찾을 수 없습니다.');
  return player;
}

function snapshot() {
  const players = availablePlayers();
  const demand = state.demands.find((item) => item.id === state.activeDemandId);
  const recommended = demand ? searchPlayers(players, demand.criteria) : { results: [], eligibleCount: 0 };
  return structuredClone({
    ...state,
    players,
    recommendations: recommended.results,
    recommendationEligibleCount: recommended.eligibleCount,
    mailConfigured: true,
    publicDemo: true,
    maxUpload: 0,
    ai: { enabled: true },
  });
}

function baseUrl() {
  return `${location.origin}/scoutline`;
}

function buildReport(current, demand, trigger, { updatedPlayerId, previousPlayers } = {}) {
  const requestedCount = demand.criteria.maxResults ?? undefined;
  const reportLimit = requestedCount ?? 5;
  const { results, eligibleCount } = searchPlayers(availablePlayers(current), demand.criteria);
  const selected = results.slice(0, reportLimit);
  if (updatedPlayerId && !selected.some(({ player }) => player.id === updatedPlayerId)) {
    const previousSelection = searchPlayers(previousPlayers, demand.criteria).results.slice(0, reportLimit);
    if (!previousSelection.some(({ player }) => player.id === updatedPlayerId)) return;
  }
  const signature = selected.map(({ player, score }) => [player.id, score, player.analysis?.revision || null]);
  const id = digest(JSON.stringify([demand.id, trigger, signature])).slice(0, 24);
  if (current.reports.some((report) => report.id === id)) return;

  const subject = {
    analysis: '[Scoutline] 투구 분석 및 추천 갱신',
    review: '[Scoutline] 영상 검수 및 추천 갱신',
    demand: '[Scoutline] 맞춤 선수 추천',
  }[trigger];
  const requested = requestedCount === undefined ? '기본 상위 5명' : `요청 ${requestedCount}명`;
  const lines = [
    subject, '', `스카우팅 수요: ${demand.query}`,
    `추천 ${selected.length}명 (${requested}, 조건 충족 ${eligibleCount}명)`,
    '', '선수 및 경기 기록은 샘플 데이터입니다.', '',
  ];
  selected.forEach(({ player, score, reasons, missing }) => {
    lines.push(
      `${player.name} · ${player.school} · ${player.grade}학년 · ${player.hand === 'right' ? '우완' : '좌완'}`,
      `조건 적합도 ${score === null ? '미측정' : `${score}점`}, 평균자책점 ${player.records.era}, 탈삼진 ${player.records.strikeouts}, 볼넷 ${player.records.walks}`,
      ...reasons,
      ...(missing.length ? [`미측정: ${missing.join(', ')}`] : []),
      `선수 상세: ${baseUrl()}/#player/${encodeURIComponent(player.id)}`,
    );
    if (player.analysis?.review) {
      lines.push(`스카우트 영상 검수 · 채택 ${player.analysis.clips.length}구간 · 제외 ${player.analysis.review.excludedCount}구간`);
      if (player.analysis.review.note) lines.push(`검수 메모: ${player.analysis.review.note}`);
    }
    const clip = player.analysis?.clips[0];
    if (clip) {
      if (player.analysis.video.demo) lines.push('시연 영상의 투수와 샘플 프로필의 선수는 별개입니다.');
      lines.push(`영상 근거: ${location.origin}${player.analysis.video.url}#t=${clip.start},${clip.end}`);
    }
    lines.push('');
  });
  if (!selected.length) lines.push(eligibleCount ? '요청 인원이 0명이어서 표시할 선수가 없습니다.' : '필수 조건을 충족하는 선수가 없습니다.');

  if (trigger === 'review') {
    const oldProfileLink = `/#player/${encodeURIComponent(updatedPlayerId)}\n`;
    for (const report of current.reports) {
      if (report.demandId === demand.id && ['preview', 'queued', 'failed'].includes(report.status) &&
          report.body.includes(oldProfileLink)) report.status = 'superseded';
    }
  }
  current.reports.unshift({
    id, demandId: demand.id, trigger, subject, body: lines.join('\n'),
    createdAt: now(), sentAt: null, attempts: 0, recipient: current.settings.email,
    status: current.settings.enabled ? 'queued' : 'preview',
    playerCount: selected.length, eligibleCount, requestedCount, deliveryMode: 'automatic',
  });
}

// 시연 수신함 전달: 실제 메일 대신 본문 확인값을 남기고 '수신 완료'로 표시한다.
const scheduled = new Set();
function deliverQueued() {
  for (const { id, status } of state.reports) {
    if (status !== 'queued' || scheduled.has(id)) continue;
    scheduled.add(id);
    updateState((current) => {
      const report = current.reports.find((item) => item.id === id);
      report.status = 'sending';
      report.attempts += 1;
    });
    setTimeout(() => {
      scheduled.delete(id);
      updateState((current) => {
        const report = current.reports.find((item) => item.id === id);
        if (!report || report.status !== 'sending') return;
        report.status = 'sent';
        report.error = null;
        report.sentAt = now();
        report.testReceipt = digest(report.body);
      });
    }, DELIVERY_DELAY);
  }
}

function reviewInput(input, analysis) {
  if (!Array.isArray(input.clips) || input.clips.length !== analysis.clips.length) {
    throw new RequestError(422, 'AI 원본의 각 구간을 검수해 주세요.');
  }
  const clips = input.clips.map((clip, index) => {
    if (clip?.active === false) {
      const { start, end } = analysis.clips[index];
      return { active: false, start, end };
    }
    if (clip?.active !== true || !Number.isFinite(clip.start) || !Number.isFinite(clip.end) ||
        clip.start < 0 || clip.end > analysis.duration || roundTime(clip.start) >= roundTime(clip.end)) {
      throw new RequestError(422, `구간 ${index + 1}의 시작과 종료를 영상 범위 안에서 다시 입력해 주세요.`);
    }
    return { active: true, start: roundTime(clip.start), end: roundTime(clip.end) };
  });
  return { clips, note: text(input.note, 600), baseRevision: analysis.revision };
}

function analysisResult(input, video) {
  const duration = input.duration;
  if (!Number.isFinite(duration) || duration <= 0 || duration > 3600 || !Array.isArray(input.clips)) {
    throw new RequestError(422, '영상 분석 결과의 재생 시간을 확인할 수 없습니다.');
  }
  const clips = input.clips.slice(0, 30).map((clip) => {
    if (!clip || !Number.isFinite(clip.start) || !Number.isFinite(clip.end) ||
        clip.start < 0 || clip.end <= clip.start || clip.end > duration + 0.1) {
      throw new RequestError(422, '근거 영상 구간이 원본 영상 범위를 벗어났습니다.');
    }
    const start = roundTime(clip.start);
    const end = roundTime(Math.min(duration, clip.end));
    if (end <= start) throw new RequestError(422, '근거 영상 구간이 너무 짧습니다.');
    return { start, end, label: text(clip.label) || '투구 동작 후보', observation: text(clip.observation, 800) };
  });
  const strings = (values) => Array.isArray(values) ? values.map((value) => text(value, 800)).filter(Boolean).slice(0, 16) : [];
  const score = input.mechanicsScore;
  const result = {
    video,
    duration: roundTime(duration),
    method: text(input.method, 200) || '영상 동작 분석',
    summary: text(input.summary, 1200),
    mechanicsScore: clips.length >= 2 && Number.isFinite(score) && score >= 0 && score <= 100 ? Math.round(score) : null,
    clips,
    observations: strings(input.observations),
    limitations: strings(input.limitations),
  };
  return { ...result, revision: digest(JSON.stringify(result)).slice(0, 16), analyzedAt: now() };
}

function handle(route, method, input) {
  if (route === '/api/state' && method === 'GET') return snapshot();
  if (route === '/api/search' && method === 'POST') {
    const query = text(input.query, 500);
    if (!query && !input.criteria) throw new RequestError(400, '찾고 싶은 선수의 조건을 입력해 주세요.');
    const criteria = interpretCriteria(query, input.criteria);
    return structuredClone({ criteria, ...searchPlayers(availablePlayers(), criteria) });
  }
  if (route === '/api/demands' && method === 'POST') {
    const active = updateState((current) => {
      if (input.activateId) {
        const demand = current.demands.find(({ id }) => id === input.activateId);
        if (!demand) throw new RequestError(404, '등록된 수요를 찾을 수 없습니다.');
        current.activeDemandId = demand.id;
        return demand;
      }
      const query = text(input.query, 500);
      if (!query) throw new RequestError(400, '저장할 선수 조건을 입력해 주세요.');
      const criteria = interpretCriteria(query, input.criteria);
      const id = digest(JSON.stringify([query, criteria])).slice(0, 20);
      let demand = current.demands.find((item) => item.id === id ||
        (item.query === query && JSON.stringify(item.criteria) === JSON.stringify(criteria)));
      if (!demand) {
        demand = { id, query, criteria, createdAt: now() };
        current.demands.unshift(demand);
        buildReport(current, demand, 'demand');
      }
      current.activeDemandId = demand.id;
      return demand;
    });
    deliverQueued();
    return { demand: structuredClone(active), state: snapshot() };
  }
  if (route === '/api/watchlist' && method === 'PUT') {
    const player = findPlayer(input.playerId);
    updateState((current) => {
      const ids = new Set(current.watchlist);
      if (input.saved === true) ids.add(player.id);
      else ids.delete(player.id);
      current.watchlist = [...ids];
    });
    return { watchlist: [...state.watchlist] };
  }
  if (route === '/api/analysis' && method === 'PUT') {
    const player = findPlayer(input.playerId);
    if (player.id !== seedPlayers[0].id || text(input.video?.url, 300) !== DEMO_VIDEO.url) {
      throw new RequestError(400, '공개 시연에서는 등록된 시연 영상을 선택해 주세요.');
    }
    const result = analysisResult(input.result || {}, { ...DEMO_VIDEO, demo: true });
    updateState((current) => {
      if (current.analyses[player.id]?.revision === result.revision) return;
      const previousPlayers = availablePlayers(current);
      current.analyses[player.id] = result;
      delete current.analysisReviews?.[player.id];
      for (const demand of current.demands) buildReport(current, demand, 'analysis', { updatedPlayerId: player.id, previousPlayers });
    });
    deliverQueued();
    return snapshot();
  }
  if (route === '/api/analysis/review' && method === 'PUT') {
    const player = findPlayer(input.playerId);
    updateState((current) => {
      const analysis = current.analyses[player.id];
      if (!analysis || analysis.revision !== input.analysisRevision) {
        throw new RequestError(409, '영상 분석 원본이 바뀌었습니다. 화면을 새로 고친 뒤 다시 검수해 주세요.');
      }
      const entry = reviewInput(input, analysis);
      const signature = digest(JSON.stringify(entry));
      const previous = current.analysisReviews?.[player.id];
      if (previous?.signature === signature) return;
      if ((previous?.revision ?? null) !== input.reviewRevision) {
        throw new RequestError(409, '다른 검수 내용이 저장되었습니다. 화면을 새로 고친 뒤 다시 확인해 주세요.');
      }
      const previousPlayers = availablePlayers(current);
      current.analysisReviews ??= {};
      current.analysisReviews[player.id] = {
        ...entry, signature, reviewedAt: now(),
        revision: digest(`${previous?.revision ?? analysis.revision}:${signature}`).slice(0, 16),
      };
      for (const demand of current.demands) buildReport(current, demand, 'review', { updatedPlayerId: player.id, previousPlayers });
    });
    deliverQueued();
    return snapshot();
  }
  if (['/api/uploads', '/api/settings', '/api/reports/send'].includes(route)) {
    throw new RequestError(403, '공개 시연에서는 등록된 영상과 시연 수신함을 사용합니다.');
  }
  throw new RequestError(404, '요청한 기능을 찾을 수 없습니다.');
}

// AI 호출만 서버 Route Handler로 보낸다 (키는 서버에만 있다). 실패하면 규칙 해석으로 계속한다.
async function postJson(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`AI 요청 실패 (${response.status})`);
  return response.json();
}

async function aiSearch(query) {
  let criteria;
  let interpretation;
  try {
    ({ criteria, interpretation } = await postJson('/api/scoutline/interpret', { query }));
  } catch {
    criteria = parseQuery(query);
    interpretation = { engine: 'rule', model: null, fallback: false, notice: 'AI 응답을 받지 못해 규칙 기반으로 조건을 해석했습니다.', summary: '' };
  }
  criteria = interpretCriteria(query, criteria);
  return structuredClone({ criteria, interpretation, ...searchPlayers(availablePlayers(), criteria) });
}

async function aiBrief(input) {
  const query = text(input.query, 500);
  if (!query || !input.criteria) throw new RequestError(400, '브리핑할 검색 조건이 필요합니다.');
  const criteria = interpretCriteria(query, input.criteria);
  const { results } = searchPlayers(availablePlayers(), criteria);
  try {
    return await postJson('/api/scoutline/brief', { query, criteria, results: results.slice(0, criteria.maxResults ?? 5) });
  } catch {
    return { brief: null };
  }
}

/** fetch 대신 쓰는 시연 API. 서버판과 같은 경로·응답 형식을 유지한다. */
export async function localApi(route, { method = 'GET', payload } = {}) {
  const input = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  if (route === '/api/search' && method === 'POST' && !input.criteria && input.ai !== false && text(input.query, 500)) {
    return aiSearch(text(input.query, 500));
  }
  if (route === '/api/brief' && method === 'POST') return aiBrief(input);
  return handle(route, method, input);
}

/** 시연 기록을 지우고 처음 상태로 돌린다. */
export function resetDemo() {
  state = initialState();
  persist();
}

deliverQueued();
