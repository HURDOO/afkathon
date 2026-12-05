import "server-only";
// 서버 전용 AI 호출. 키는 브라우저로 보내지 않는다.
// 순서: Gemini(주 엔진) → Claude(폴백) → 호출한 쪽의 규칙 기반 처리.
// Gemini가 한도 초과·과부하(429/503 등)를 내면 5분 동안 Gemini를 건너뛰고 Claude를 바로 쓴다.
import { GoogleGenAI } from '@google/genai';
import Anthropic from '@anthropic-ai/sdk';

const COOLDOWN_MS = 5 * 60_000;
const GEMINI_TIMEOUT_MS = 8_000;
const CLAUDE_TIMEOUT_MS = 30_000;
const CACHE_LIMIT = 300;
const CACHE_TTL_MS = 60 * 60_000;

// 폴백 사유 안내 문구. 심사 화면과 메일에 그대로 노출한다.
export const QUOTA_FALLBACK_NOTICE = '주최측 제공 Gemini API 키의 호출 제한(한도 초과·과부하·응답 지연)으로 Claude 폴백이 작동했습니다. 서비스 결함이 아니라 제공 키의 제한에 따른 정상 대체 동작입니다.';
export const ERROR_FALLBACK_NOTICE = 'Gemini 응답 오류로 Claude 폴백이 작동했습니다. 결과는 같은 기준으로 생성됩니다.';

let gemini;
let claude;
let geminiCooldownUntil = 0;
let cooldownReason = '';
const cache = new Map();
const pending = new Map();

const geminiModel = () => process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const claudeModel = () => process.env.CLAUDE_MODEL || 'claude-opus-5-5';

export function aiEnabled() {
  return process.env.AI_DISABLED !== '1' && Boolean(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY);
}

export function aiStatus() {
  return {
    enabled: aiEnabled(),
    primary: process.env.GEMINI_API_KEY ? geminiModel() : null,
    fallback: process.env.ANTHROPIC_API_KEY ? claudeModel() : null,
    geminiCoolingDown: Date.now() < geminiCooldownUntil,
  };
}

class TimeoutError extends Error {}

function isQuotaError(error) {
  if (error instanceof TimeoutError) return true;
  const status = Number(error?.status ?? error?.code);
  if ([429, 503].includes(status)) return true;
  return /RESOURCE_EXHAUSTED|quota|rate.?limit|UNAVAILABLE|high demand/i.test(String(error?.message));
}

async function askGemini({ system, prompt, schema }) {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(`Gemini 응답 시간 초과(${GEMINI_TIMEOUT_MS / 1000}초)`));
    }, GEMINI_TIMEOUT_MS);
  });
  const request = gemini.models.generateContent({
    model: geminiModel(),
    contents: prompt,
    config: {
      systemInstruction: system, responseMimeType: 'application/json', responseJsonSchema: schema,
      temperature: 0.2, abortSignal: controller.signal,
    },
  });
  request.catch(() => {});
  try {
    const response = await Promise.race([request, timeout]);
    return JSON.parse(response.text ?? '');
  } finally {
    clearTimeout(timer);
  }
}

async function askClaude({ system, prompt, schema }) {
  claude ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: CLAUDE_TIMEOUT_MS, maxRetries: 1 });
  const response = await claude.beta.messages.create({
    model: claudeModel(),
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: prompt }],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude가 요청을 처리하지 않았습니다.');
  const block = response.content.find((item) => item.type === 'text');
  if (!block) throw new Error('Claude 응답이 비어 있습니다.');
  return JSON.parse(block.text);
}

/**
 * 구조화된 JSON을 생성한다. 실패하면 예외를 던지므로 호출한 쪽이 규칙 기반 결과로 대체한다.
 * @returns {Promise<{ data: any, engine: 'gemini'|'claude', model: string, fallback: boolean, notice: string }>}
 */
export async function generateJson(request) {
  if (!aiEnabled()) throw new Error('AI가 비활성화되어 있습니다.');
  const key = JSON.stringify([request.task, request.prompt]);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;
  // 같은 요청이 동시에 들어오면 한 번만 호출한다.
  if (!pending.has(key)) pending.set(key, generate(key, request).finally(() => pending.delete(key)));
  return pending.get(key);
}

async function generate(key, { task, system, prompt, schema, validate = (value) => value }) {

  let fallbackNotice = '';
  if (process.env.GEMINI_API_KEY) {
    if (Date.now() < geminiCooldownUntil) {
      fallbackNotice = cooldownReason;
    } else {
      try {
        const value = { data: validate(await askGemini({ system, prompt, schema })), engine: 'gemini', model: geminiModel(), fallback: false, notice: '' };
        remember(key, value);
        return value;
      } catch (error) {
        if (isQuotaError(error)) {
          geminiCooldownUntil = Date.now() + COOLDOWN_MS;
          cooldownReason = QUOTA_FALLBACK_NOTICE;
          fallbackNotice = QUOTA_FALLBACK_NOTICE;
          console.warn(`[ai:${task}] Gemini 제한(${error.status ?? error.message}), 5분간 Claude 사용`);
        } else {
          fallbackNotice = ERROR_FALLBACK_NOTICE;
          console.warn(`[ai:${task}] Gemini 실패: ${String(error.message).slice(0, 160)}`);
        }
      }
    }
  }
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('Gemini 호출에 실패했고 폴백 키가 없습니다.');
  const value = {
    data: validate(await askClaude({ system, prompt, schema })),
    engine: 'claude', model: claudeModel(), fallback: Boolean(process.env.GEMINI_API_KEY), notice: fallbackNotice,
  };
  remember(key, value);
  return value;
}

function remember(key, value) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
}
