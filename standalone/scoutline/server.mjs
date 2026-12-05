import './lib/env.mjs';
import http from 'node:http';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { seedPlayers } from './data/players.mjs';
import { interpretCriteria, searchPlayers } from './lib/scouting.mjs';
import { mailConfigured, sendReport, validEmail } from './lib/mailer.mjs';
import { aiStatus } from './lib/ai.mjs';
import { interpretQuery, scoutingBrief } from './lib/scouting-ai.mjs';
import { DEMO_VIDEO } from './public/video-analysis.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
const storage = path.resolve(process.env.SCOUTLINE_DATA_DIR || path.join(root, '.scoutline'));
const uploads = path.join(storage, 'uploads');
const statePath = path.join(storage, 'state.json');
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const baseUrl = (process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${port}`).replace(/\/+$/, '');
const maxUpload = 35 * 1024 * 1024;
const publicDemo = process.env.SCOUTLINE_PUBLIC_DEMO === '1';
const demoRecipient = 'review@scoutline.test';
const demoMail = publicDemo && mailConfigured && process.env.SMTP_HOST === '127.0.0.1';
const demoContext = new AsyncLocalStorage();
const demoSessions = new Map();
const demoSessionAge = 2 * 60 * 60 * 1000;
const compressedAssets = new Map();
const compressAsset = promisify(gzip);
const compressibleExtensions = new Set(['.html', '.js', '.mjs', '.css', '.json', '.wasm', '.bin']);
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.ogg': 'video/ogg', '.wasm': 'application/wasm', '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const digest = (value) => createHash('sha256').update(value).digest('hex');
const now = () => new Date().toISOString();
const text = (value, limit = 240) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

const initialState = {
  demands: [], activeDemandId: null, analyses: {}, analysisReviews: {}, watchlist: [], reports: [],
  settings: { email: demoMail ? demoRecipient : '', enabled: demoMail },
};
let state = initialState;
if (!publicDemo) {
  await mkdir(uploads, { recursive: true });
  try {
    state = JSON.parse(await readFile(statePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
for (const report of state.reports) {
  if (report.status === 'sending') report.status = 'uncertain';
}

let transactions = Promise.resolve();
function requestState() {
  return demoContext.getStore()?.state ?? state;
}

function demoBaseUrl(request) {
  const hostname = request.headers.host;
  if (/^[a-z\d-]+\.(?:app\.lhr\.life|trycloudflare\.com|tunnelmole\.net|tmole\.io)$/i.test(hostname)) {
    return `https://${hostname}`;
  }
  return baseUrl;
}

function demoSession(request, response) {
  const cookie = request.headers.cookie?.match(/(?:^|;\s*)scoutline_demo=([a-f\d-]{36})(?=;|$)/)?.[1];
  const current = demoSessions.get(cookie);
  const time = Date.now();
  if (current && time - current.lastSeen < demoSessionAge) {
    current.lastSeen = time;
    current.baseUrl = demoBaseUrl(request);
    return current;
  }
  // The first page fetches the sample search and state concurrently. Only state creates a session.
  if (request.url === '/api/search') return undefined;
  for (const [id, session] of demoSessions) {
    if (time - session.lastSeen >= demoSessionAge) demoSessions.delete(id);
  }
  if (demoSessions.size >= 160) throw new RequestError(503, '시연 브라우저 세션이 가득 찼습니다. 잠시 뒤 다시 접속해 주세요.');
  const id = randomUUID();
  const session = { id, lastSeen: time, baseUrl: demoBaseUrl(request), state: structuredClone(initialState), transactions: Promise.resolve() };
  demoSessions.set(id, session);
  response.setHeader('Set-Cookie', `scoutline_demo=${id}; Path=/api; Max-Age=7200; HttpOnly; Secure; SameSite=Lax`);
  return session;
}

function updateState(operation) {
  const session = demoContext.getStore();
  const transaction = (session?.transactions ?? transactions).then(async () => {
    const nextState = structuredClone(session?.state ?? state);
    const result = operation(nextState);
    if (session) {
      if (nextState.demands.length > 20) throw new RequestError(429, '시연에서는 브라우저마다 수요를 최대 20건 저장할 수 있습니다.');
      session.state = nextState;
    } else {
      await writeFile(`${statePath}.tmp`, JSON.stringify(nextState, null, 2), 'utf8');
      await rename(`${statePath}.tmp`, statePath);
      state = nextState;
    }
    return result;
  });
  if (session) session.transactions = transaction.catch(() => {});
  else transactions = transaction.catch(() => {});
  return transaction;
}

function availablePlayers(current = requestState()) {
  return seedPlayers.map((player) => ({
    ...player,
    analysis: reviewedAnalysis(
      current.analyses[player.id] ?? player.analysis ?? null,
      current.analysisReviews?.[player.id],
    ),
  }));
}

function findPlayer(id) {
  const player = seedPlayers.find((item) => item.id === id);
  if (!player) throw new RequestError(404, '선수를 찾을 수 없습니다.');
  return player;
}

function snapshot() {
  const state = requestState();
  const players = availablePlayers();
  const demand = state.demands.find((item) => item.id === state.activeDemandId);
  const recommended = demand ? searchPlayers(players, demand.criteria) : { results: [], eligibleCount: 0 };
  return {
    ...state,
    players,
    recommendations: recommended.results,
    recommendationEligibleCount: recommended.eligibleCount,
    mailConfigured: publicDemo ? demoMail : mailConfigured,
    publicDemo,
    ai: aiStatus(),
    maxUpload,
  };
}

function engineLabel({ engine, model, fallback }) {
  if (engine === 'gemini') return `Gemini (${model})`;
  return `Claude (${model})${fallback ? ' · 폴백' : ''}`;
}

function buildReport(current, demand, trigger, { updatedPlayerId, previousPlayers, previewOnly = false, brief = null } = {}) {
  const reportBaseUrl = demoContext.getStore()?.baseUrl || baseUrl;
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
  const briefs = new Map((brief?.players ?? []).map((item) => [item.id, item]));
  if (brief) {
    lines.push(
      `AI 스카우팅 브리핑 · ${engineLabel(brief)}`,
      ...(brief.notice ? [`안내: ${brief.notice}`] : []),
      brief.overview, `다음 단계: ${brief.nextStep}`,
      'AI 브리핑은 아래 기록과 근거만으로 작성한 초안이며 최종 판단은 스카우터가 합니다.', '',
    );
  }
  selected.forEach(({ player, score, reasons, missing }) => {
    const note = briefs.get(player.id);
    lines.push(
      `${player.name} · ${player.school} · ${player.grade}학년 · ${player.hand === 'right' ? '우완' : '좌완'}`,
      ...(note ? [`AI 요약: ${note.headline}`, ...note.strengths.map((item) => `AI 강점: ${item}`), ...note.checkpoints.map((item) => `AI 확인할 점: ${item}`)] : []),
      `조건 적합도 ${score === null ? '미측정' : `${score}점`}, 평균자책점 ${player.records.era}, 탈삼진 ${player.records.strikeouts}, 볼넷 ${player.records.walks}`,
      ...reasons,
      ...(missing.length ? [`미측정: ${missing.join(', ')}`] : []),
      `선수 상세: ${reportBaseUrl}/#player/${encodeURIComponent(player.id)}`,
    );
    if (player.analysis?.review) {
      lines.push(`스카우트 영상 검수 · 채택 ${player.analysis.clips.length}구간 · 제외 ${player.analysis.review.excludedCount}구간`);
      if (player.analysis.review.note) lines.push(`검수 메모: ${player.analysis.review.note}`);
    }
    const clip = player.analysis?.clips[0];
    if (clip) {
      if (player.analysis.video.demo) lines.push('시연 영상의 투수와 샘플 프로필의 선수는 별개입니다.');
      lines.push(`영상 근거: ${reportBaseUrl}${player.analysis.video.url}#t=${clip.start},${clip.end}`);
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
    status: !previewOnly && current.settings.enabled && (publicDemo ? demoMail : mailConfigured) ? 'queued' : 'preview',
    playerCount: selected.length, eligibleCount, requestedCount, deliveryMode: 'automatic',
  });
}

for (const demand of state.demands) {
  if (demand.criteria.maxResults !== undefined) continue;
  const criteria = interpretCriteria(demand.query, demand.criteria);
  if (criteria.maxResults === undefined) continue;
  demand.criteria = criteria;
  const oversizedDrafts = state.reports.filter((report) => report.demandId === demand.id &&
    ['preview', 'queued', 'failed'].includes(report.status) && report.playerCount > criteria.maxResults);
  if (!oversizedDrafts.length) continue;
  const hasQueuedReport = oversizedDrafts.some(({ status, recipient }) => status === 'queued' && recipient === state.settings.email);
  oversizedDrafts.forEach((report) => { report.status = 'superseded'; });
  buildReport(state, demand, 'demand', { previewOnly: !hasQueuedReport });
}

let deliveries = Promise.resolve();
const scheduledDeliveries = new Set();
function deliver(id) {
  const key = `${demoContext.getStore()?.id || 'local'}:${id}`;
  if (scheduledDeliveries.has(key)) return;
  scheduledDeliveries.add(key);
  const delivery = deliveries.then(async () => {
    const deliveryTarget = await updateState((current) => {
      const report = current.reports.find((item) => item.id === id);
      if (!report || report.status !== 'queued') return;
      report.status = 'sending';
      report.attempts += 1;
      return report;
    });
    if (!deliveryTarget) return;

    let failure;
    let testReceipt;
    try {
      const acknowledgement = await sendReport(deliveryTarget, deliveryTarget.recipient);
      if (publicDemo) {
        const checksum = acknowledgement?.match(/^250 Verified test receipt SHA256 ([a-f0-9]{64})$/)?.[1];
        if (checksum !== digest(deliveryTarget.body)) throw new Error('테스트 수신함에서 본문 일치 여부를 확인하지 못했습니다.');
        testReceipt = checksum;
      }
    } catch (error) {
      failure = error;
    }
    await updateState((current) => {
      const report = current.reports.find((item) => item.id === id);
      report.status = failure ? (failure.deliveryUncertain ? 'uncertain' : 'failed') : 'sent';
      report.error = failure ? text(failure.message, 120) : null;
      report.sentAt = failure ? null : now();
      if (testReceipt) report.testReceipt = testReceipt;
    });
  });
  deliveries = delivery.catch((error) => console.error('메일 처리 실패', error)).finally(() => scheduledDeliveries.delete(key));
}

function deliverQueued() {
  requestState().reports.filter(({ status }) => status === 'queued').reverse().forEach(({ id }) => deliver(id));
}

async function readBody(request, maxBytes) {
  const announced = Number(request.headers['content-length']);
  if (announced > maxBytes) throw new RequestError(413, '파일 또는 요청이 허용 크기를 초과했습니다.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new RequestError(413, '파일 또는 요청이 허용 크기를 초과했습니다.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function jsonBody(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'JSON 요청 형식을 사용해 주세요.');
  }
  const content = await readBody(request, 128 * 1024);
  try {
    const data = JSON.parse(content.toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // All malformed JSON requests receive the same message.
  }
  throw new RequestError(400, '요청 형식이 올바르지 않습니다.');
}

function json(response, payload, status = 200) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': contentTypes['.json'], 'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
}

function uploadExtension(buffer) {
  if (buffer.length < 16) return null;
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return '.mp4';
  if (buffer.readUInt32BE(0) === 0x1a45dfa3) return '.webm';
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') return '.ogg';
  return null;
}

function videoFilename(value) {
  return /^\/uploads\/[a-f0-9]{64}\.(mp4|webm|ogg)$/.test(value) ? value.slice('/uploads/'.length) : null;
}

function roundTime(value) {
  return Math.round(value * 100) / 100;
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
  const note = text(input.note, 600);
  return { clips, note, baseRevision: analysis.revision };
}

function reviewedAnalysis(analysis, review) {
  if (!analysis || !review || review.baseRevision !== analysis.revision) return analysis;

  const originalClips = analysis.clips;
  const clips = [];
  let changed = false;
  let excludedCount = 0;
  for (const [index, candidate] of review.clips.entries()) {
    const original = originalClips[index];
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

function compressedFile(filename, statInfo) {
  const cached = compressedAssets.get(filename);
  if (cached?.mtimeMs === statInfo.mtimeMs) return cached.content;
  const content = readFile(filename).then((body) => compressAsset(body)).catch((error) => {
    compressedAssets.delete(filename);
    throw error;
  });
  compressedAssets.set(filename, { mtimeMs: statInfo.mtimeMs, content });
  return content;
}

async function serveFile(request, response, filename) {
  let info;
  try {
    info = await stat(filename);
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
  const extension = path.extname(filename).toLowerCase();
  const type = contentTypes[extension];
  if (!type || !info?.isFile()) throw new RequestError(404, '파일을 찾을 수 없습니다.');

  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  if (publicDemo && filename.startsWith(path.join(publicDir, 'media') + path.sep)) {
    headers['Cache-Control'] = 'public, max-age=86400';
  }
  let start = 0;
  let end = info.size - 1;
  let status = 200;
  const range = request.headers.range;
  if (publicDemo && compressibleExtensions.has(extension)) {
    headers.Vary = 'Accept-Encoding';
    const encodings = (request.headers['accept-encoding'] || '').split(',').map((value) => value.trim());
    if (!range && encodings.includes('gzip')) {
      const compressed = await compressedFile(filename, info);
      response.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': compressed.length });
      response.end(request.method === 'HEAD' ? undefined : compressed);
      return;
    }
  }
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      start = match[1] ? Number(match[1]) : Math.max(0, info.size - Number(match[2]));
      end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
    }
    if (!match || !(match[1] || match[2]) || !Number.isSafeInteger(start) || start > end || start >= info.size) {
      response.writeHead(416, { ...headers, 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
  }
  response.writeHead(status, { ...headers, 'Content-Length': Math.max(0, end - start + 1) });
  if (request.method === 'HEAD' || info.size === 0) {
    response.end();
    return;
  }
  const stream = createReadStream(filename, { start, end });
  response.on('close', () => stream.destroy());
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}

async function handle(request, response) {
  const url = new URL(request.url, 'http://localhost');
  const route = url.pathname;
  const method = request.method;
  if (route.startsWith('/api/') && !['GET', 'HEAD'].includes(method) && request.headers['sec-fetch-site'] === 'cross-site') {
    throw new RequestError(403, '워크스페이스 화면에서 요청해 주세요.');
  }
  if (publicDemo && (['/api/uploads', '/api/settings', '/api/reports/send'].includes(route) || route.startsWith('/uploads/'))) {
    throw new RequestError(403, '공개 시연에서는 등록된 영상과 테스트 메일함을 사용합니다.');
  }

  if (route === '/api/state' && method === 'GET') {
    json(response, snapshot());
    return;
  }
  if (route === '/api/search' && method === 'POST') {
    const input = await jsonBody(request);
    const query = text(input.query, 500);
    if (!query && !input.criteria) throw new RequestError(400, '찾고 싶은 선수의 조건을 입력해 주세요.');
    if (input.criteria) {
      const criteria = interpretCriteria(query, input.criteria);
      json(response, { criteria, ...searchPlayers(availablePlayers(), criteria) });
      return;
    }
    const { criteria, interpretation } = await interpretQuery(query, { useAi: input.ai !== false });
    json(response, { criteria, interpretation, ...searchPlayers(availablePlayers(), criteria) });
    return;
  }
  if (route === '/api/brief' && method === 'POST') {
    const input = await jsonBody(request);
    const query = text(input.query, 500);
    if (!query || !input.criteria) throw new RequestError(400, '브리핑할 검색 조건이 필요합니다.');
    const criteria = interpretCriteria(query, input.criteria);
    const { results } = searchPlayers(availablePlayers(), criteria);
    json(response, { brief: await scoutingBrief(query, criteria, results) });
    return;
  }
  if (route === '/api/demands' && method === 'POST') {
    const input = await jsonBody(request);
    let brief = null;
    if (!input.activateId && text(input.query, 500)) {
      const query = text(input.query, 500);
      const criteria = interpretCriteria(query, input.criteria);
      const { results } = searchPlayers(availablePlayers(), criteria);
      const reportLimit = criteria.maxResults ?? 5;
      brief = await scoutingBrief(query, criteria, results.slice(0, reportLimit));
    }
    const active = await updateState((current) => {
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
        buildReport(current, demand, 'demand', { brief });
      }
      current.activeDemandId = demand.id;
      return demand;
    });
    json(response, { demand: active, state: snapshot() });
    deliverQueued();
    return;
  }
  if (route === '/api/watchlist' && method === 'PUT') {
    const input = await jsonBody(request);
    const player = findPlayer(input.playerId);
    await updateState((current) => {
      const ids = new Set(current.watchlist);
      if (input.saved === true) ids.add(player.id);
      else ids.delete(player.id);
      current.watchlist = [...ids];
    });
    json(response, { watchlist: requestState().watchlist });
    return;
  }
  if (route === '/api/uploads' && method === 'POST') {
    const buffer = await readBody(request, maxUpload);
    const extension = uploadExtension(buffer);
    if (!extension) throw new RequestError(415, 'MP4, WebM 또는 Ogg 영상 파일을 선택해 주세요.');
    const filename = digest(buffer) + extension;
    await writeFile(path.join(uploads, filename), buffer, { flag: 'wx' }).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
    json(response, { url: `/uploads/${filename}` }, 201);
    return;
  }
  if (route === '/api/analysis' && method === 'PUT') {
    const input = await jsonBody(request);
    const player = findPlayer(input.playerId);
    const video = input.video || {};
    const videoUrl = text(video.url, 300);
    if (publicDemo && (player.id !== seedPlayers[0].id || videoUrl !== DEMO_VIDEO.url)) {
      throw new RequestError(400, '공개 시연에서는 등록된 시연 영상을 선택해 주세요.');
    }
    const file = videoFilename(videoUrl);
    const isDemo = /^\/media\/[a-zA-Z0-9_.-]+\.(mp4|webm|ogg)$/.test(videoUrl);
    if (!file && !isDemo) throw new RequestError(400, '저장된 영상 또는 데모 영상을 선택해 주세요.');
    const videoPath = file ? path.join(uploads, file) : path.join(publicDir, 'media', path.basename(videoUrl));
    if (!(await stat(videoPath).catch(() => null))?.isFile()) throw new RequestError(404, '영상 파일을 찾을 수 없습니다.');
    const sourceUrl = text(video.sourceUrl, 400);
    const result = analysisResult(input.result || {}, publicDemo ? { ...DEMO_VIDEO, demo: true } : {
      url: videoUrl, title: text(video.title, 160) || '투구 영상', demo: isDemo,
      credit: isDemo ? text(video.credit, 240) : '', license: isDemo ? text(video.license, 160) : '',
      sourceUrl: isDemo && /^https:\/\//.test(sourceUrl) ? sourceUrl : '',
    });
    await updateState((current) => {
      if (current.analyses[player.id]?.revision === result.revision) return;
      const previousPlayers = availablePlayers(current);
      current.analyses[player.id] = result;
      delete current.analysisReviews?.[player.id];
      for (const demand of current.demands) buildReport(current, demand, 'analysis', { updatedPlayerId: player.id, previousPlayers });
    });
    json(response, snapshot());
    deliverQueued();
    return;
  }
  if (route === '/api/analysis/review' && method === 'PUT') {
    const input = await jsonBody(request);
    const player = findPlayer(input.playerId);
    await updateState((current) => {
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
    json(response, snapshot());
    deliverQueued();
    return;
  }
  if (route === '/api/settings' && method === 'PUT') {
    const input = await jsonBody(request);
    const email = text(input.email, 254);
    if ((email || input.enabled) && !validEmail(email)) throw new RequestError(400, '올바른 이메일 주소를 입력해 주세요.');
    await updateState((current) => {
      current.settings = { email, enabled: input.enabled === true };
      if (!current.settings.enabled) {
        current.reports.filter((report) => report.status === 'queued' && report.deliveryMode !== 'manual')
          .forEach((report) => { report.status = 'preview'; });
      }
    });
    json(response, { settings: requestState().settings, mailConfigured });
    return;
  }
  if (route === '/api/reports/send' && method === 'POST') {
    const input = await jsonBody(request);
    if (!mailConfigured) throw new RequestError(409, '서버에 SMTP 발송 설정이 필요합니다.');
    await updateState((current) => {
      const report = current.reports.find(({ id }) => id === input.id);
      if (!report) throw new RequestError(404, '리포트를 찾을 수 없습니다.');
      if (!['preview', 'failed'].includes(report.status)) throw new RequestError(409, '이 리포트는 이미 처리 중이거나 SMTP에 전달되었습니다.');
      if (!validEmail(current.settings.email)) throw new RequestError(400, '수신 이메일 주소를 먼저 저장해 주세요.');
      report.recipient = current.settings.email;
      report.status = 'queued';
      report.deliveryMode = 'manual';
    });
    json(response, snapshot());
    deliverQueued();
    return;
  }
  if (route.startsWith('/api/')) throw new RequestError(404, '요청한 기능을 찾을 수 없습니다.');
  if (!['GET', 'HEAD'].includes(method)) throw new RequestError(405, '지원하지 않는 요청 방식입니다.');
  if (route.startsWith('/uploads/')) {
    const file = videoFilename(route);
    if (!file) throw new RequestError(404, '영상 파일을 찾을 수 없습니다.');
    await serveFile(request, response, path.join(uploads, file));
    return;
  }

  if (!/^\/[a-zA-Z0-9._/-]*$/.test(route) || route.split('/').some((part) => part.startsWith('.'))) {
    throw new RequestError(404, '파일을 찾을 수 없습니다.');
  }
  await serveFile(request, response, path.join(publicDir, route === '/' ? 'index.html' : route.slice(1)));
}

async function handleWithDemoSession(request, response) {
  if (publicDemo && request.url.startsWith('/api/')) {
    return demoContext.run(demoSession(request, response), () => handle(request, response));
  }
  return handle(request, response);
}

http.createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'same-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  handleWithDemoSession(request, response).catch((error) => {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    if (!error.status) console.error(error);
    json(response, { error: error.status ? error.message : '요청 처리 중 오류가 발생했습니다.' }, error.status || 500);
  });
}).listen(port, host, () => {
  console.log(`Scoutline 실행 중 · http://${host}:${port}`);
  deliverQueued();
});
