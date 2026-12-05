import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { seedPlayers } from '../data/players.mjs';

const trialCount = Number(process.argv[2] || 10);
assert(Number.isInteger(trialCount) && trialCount >= 2 && trialCount <= 40);
const waitMs = 25;
const query = '고교 우완 투수 중 탈삼진 능력이 우수하고 볼넷 비율이 낮은 3명을 추천해줘';
const recipient = 'review@scoutline.test';
const receipts = [];
const toScore = (rate) => Math.min(100, Math.max(0, rate * 100));
const rows = seedPlayers.map(({ id, name, school, grade, hand, records }) => ({
  id, name, school, grade, hand, records,
  score: Math.round((toScore((17 - records.walkRate) / 14) + toScore((records.strikeoutRate - 10) / 25)) / 2),
}));
const expectedIds = ['p13', 'p06', 'p01'];
const manualHtml = await readFile(new URL('./benchmark-manual.html', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));
const chromeBin = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
await access(chromeBin);

async function waitFor(ready, description, timeoutMs = 15_000) {
  const stop = performance.now() + timeoutMs;
  while (performance.now() < stop) {
    const result = await ready();
    if (result) return result;
    await sleep(waitMs);
  }
  throw new Error('대기 시간 초과 · ' + description);
}

const sink = net.createServer((socket) => {
  let pending = '';
  let message;
  socket.setEncoding('ascii');
  socket.setTimeout(8000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  socket.write('220 Benchmark SMTP\r\n');
  socket.on('data', (chunk) => {
    pending += chunk;
    if (pending.length > 256_000) {
      socket.destroy();
      return;
    }
    for (let split; (split = pending.indexOf('\r\n')) >= 0;) {
      const line = pending.slice(0, split);
      pending = pending.slice(split + 2);
      if (message) {
        if (line !== '.') {
          message.push(line);
          continue;
        }
        const boundary = message.indexOf('');
        const body = Buffer.from(message.slice(boundary + 1).join(''), 'base64').toString('utf8');
        receipts.push({ timestamp: performance.now(), body });
        message = undefined;
        socket.write('250 Verified test receipt SHA256 ' + createHash('sha256').update(body).digest('hex') + '\r\n');
        continue;
      }
      if (line.startsWith('EHLO ')) socket.write('250 Benchmark SMTP\r\n');
      else if (line === `MAIL FROM:<${recipient}>` || line === `RCPT TO:<${recipient}>`) socket.write('250 accepted\r\n');
      else if (line === 'DATA') {
        message = [];
        socket.write('354 submit body\r\n');
      } else if (line === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('550 test recipient only\r\n');
    }
  });
});
sink.listen(0, '127.0.0.1');
await once(sink, 'listening');
const env = {
  SMTP_HOST: '127.0.0.1', SMTP_PORT: String(sink.address().port), SMTP_SECURITY: 'plain',
  SMTP_FROM: recipient, SMTP_USER: '', SMTP_PASS: '',
};
Object.assign(process.env, env);
const { sendReport } = await import('../lib/mailer.mjs');

const manualServer = http.createServer(async (request, response) => {
  try {
    if (request.url === '/records') {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify(rows));
    } else if (request.url === '/send' && request.method === 'POST') {
      const parts = [];
      for await (const part of request) parts.push(part);
      const { subject, body } = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (typeof body !== 'string' || !body || body.length > 10_000) throw new Error('메일 본문 오입력');
      await sendReport({ id: randomUUID(), subject: String(subject).slice(0, 120), body }, recipient);
      response.writeHead(204).end();
    } else if (request.url === '/') {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(manualHtml);
    } else {
      response.writeHead(404).end();
    }
  } catch {
    response.writeHead(400).end();
  }
});
manualServer.listen(0, '127.0.0.1');
await once(manualServer, 'listening');
const manualUrl = 'http://127.0.0.1:' + manualServer.address().port;

const reserve = http.createServer();
reserve.listen(0, '127.0.0.1');
await once(reserve, 'listening');
const appUrl = 'http://127.0.0.1:' + reserve.address().port;
await new Promise((resolve) => reserve.close(resolve));
const app = spawn(process.execPath, ['server.mjs'], {
  cwd: root,
  env: { ...process.env, ...env, PORT: new URL(appUrl).port, HOST: '127.0.0.1', SCOUTLINE_PUBLIC_DEMO: '1', PUBLIC_BASE_URL: appUrl },
  stdio: ['ignore', 'ignore', 'inherit'],
});

let devtools;
let chrome;
let profile;
try {
  await waitFor(() => fetch(appUrl + '/api/state').then((response) => response.ok).catch(() => false), 'Scoutline 준비');
  profile = await mkdtemp(path.join(tmpdir(), 'scoutline-benchmark-'));
  chrome = spawn(chromeBin, [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const debugging = await new Promise((resolve, reject) => {
    chrome.once('exit', (code) => reject(new Error('Chrome 종료 코드 ' + code)));
    chrome.stderr.on('data', (chunk) => {
      const match = /DevTools listening on ws:\/\/(.*?)\//.exec(String(chunk));
      if (match) resolve('http://' + match[1]);
    });
  });
  const pages = await fetch(debugging + '/json/list').then((response) => response.json());
  devtools = new WebSocket(pages.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await once(devtools, 'open');

  let lastId = 0;
  const pendingCalls = new Map();
  devtools.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (pendingCalls.has(msg.id)) {
      pendingCalls.get(msg.id)(msg);
      pendingCalls.delete(msg.id);
    }
  };
  function send(method, params = {}) {
    const id = ++lastId;
    return new Promise((resolve, reject) => {
      pendingCalls.set(id, (msg) => msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result));
      devtools.send(JSON.stringify({ method, params, id }));
    });
  }
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails?.exception?.description || expression);
    return response.result.value;
  }
  const dom = (selector) => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const present = (selector) => waitFor(() => evaluate('Boolean(' + dom(selector) + ')'), selector);
  const content = (selector) => evaluate(dom(selector) + '?.textContent?.trim() ?? ""');
  let actions = 0;
  async function click(selector) {
    await present(selector);
    const { x, y } = await evaluate(`(() => {const element=${dom(selector)}; element.scrollIntoView({block:'center'}); const rect=element.getBoundingClientRect(); return {x:rect.x+rect.width/2,y:rect.y+rect.height/2}})()`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, x, y });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x, y });
    actions += 1;
  }
  async function input(selector, text) {
    await present(selector);
    await evaluate(`(() => {const element=${dom(selector)}; element.focus(); element.select()})()`);
    await send('Input.insertText', { text });
    actions += 1;
  }
  async function mailAfter(index) {
    return waitFor(() => receipts[index], '시험 SMTP 메일');
  }
  function inspect(body) {
    const chunks = body.split(/\n\n+/);
    const members = chunks.flatMap((chunk) => rows.filter(({ name, school }) => chunk.includes(name + ' · ' + school)).map(({ id }) => id));
    let fieldErrors = 0;
    for (const id of members) {
      const { name, school, grade, hand, records } = rows.find((row) => row.id === id);
      const segment = chunks.find((chunk) => chunk.includes(name + ' · ' + school));
      const fields = [
        `${grade}학년 · 우완`, `평균자책점 ${records.era}`, `탈삼진 ${records.strikeouts}`,
        `볼넷 ${records.walks}`, `탈삼진율 ${records.strikeoutRate.toFixed(1)}%`,
        `볼넷 비율 ${records.walkRate.toFixed(1)}%`,
      ];
      fieldErrors += Number(hand !== 'right') + fields.filter((field) => !segment.includes(field)).length;
    }
    const selectionErrors = expectedIds.reduce((sum, id, index) => sum + Number(members[index] !== id), 0)
      + Math.max(0, members.length - expectedIds.length);
    return { members, selectionErrors, fieldErrors };
  }

  async function manualTrial({ videoEvidence = '' } = {}) {
    await send('Page.navigate', { url: manualUrl });
    await present('#manual-rows tr');
    actions = 0;
    const started = performance.now();
    const inboxAt = receipts.length;
    await click('#right');
    await click('#sort');
    for (let index = 1; index <= 3; index += 1) await click(`#manual-rows tr:nth-child(${index}) input`);
    await click('#export');
    const selected = await evaluate('document.querySelector("#exported").value');
    await input('input[name=subject]', '맞춤 선수 추천');
    await input('textarea[name=body]', videoEvidence ? selected + '\n\n신규 분석 근거\n' + videoEvidence : selected);
    await click('#manual-mail button');
    const message = await mailAfter(inboxAt);
    await waitFor(async () => (await content('#manual-result')) === '테스트 SMTP 수신 완료', '수동 메일 상태');
    return { ms: message.timestamp - started, actions, ...inspect(message.body), ...(videoEvidence && { videoEvidenceIncluded: message.body.includes(videoEvidence) }) };
  }
  async function appTrial() {
    await send('Network.clearBrowserCookies');
    await send('Page.navigate', { url: appUrl });
    await present('.hero-actions a[href="#search"]');
    actions = 0;
    const started = performance.now();
    const inboxAt = receipts.length;
    await click('.hero-actions a[href="#search"]');
    await input('#query-form textarea', query);
    await click('#query-form button[type=submit]');
    await waitFor(async () => (await content('.result-count')) === '3명', '검색 결과 3명');
    await click('#criteria-form button[value=save]');
    const message = await mailAfter(inboxAt);
    await click('a[href="#mailing"]');
    await waitFor(async () => (await content('.report-list')).includes('테스트 SMTP 수신 완료'), 'Scoutline SMTP 수신');
    return { ms: message.timestamp - started, actions: actions - 1, confirmActions: 1, ...inspect(message.body) };
  }

  // Warm both browser paths and the SMTP dependency once. Warm-ups are excluded.
  await manualTrial();
  await appTrial();
  const comparisons = [];
  for (let trial = 0; trial < trialCount; trial += 1) {
    if (trial % 2 === 0) {
      const manual = await manualTrial();
      const scoutline = await appTrial();
      comparisons.push({ order: 'manual/scoutline', manual, scoutline });
    } else {
      const scoutline = await appTrial();
      const manual = await manualTrial();
      comparisons.push({ order: 'scoutline/manual', manual, scoutline });
    }
  }

  // A clean initial demand is stored before timing the separate real-video event.
  await appTrial();
  await click('a[href="#analysis"]');
  await present('button[data-demo-analysis]');
  actions = 0;
  const inboxAt = receipts.length;
  const eventStart = performance.now();
  await click('button[data-demo-analysis]');
  const update = await waitFor(() => receipts[inboxAt], '신규 분석 추천 리포트', 45_000);
  const evidence = update.body.match(/^영상 근거: (.+#t=[\d.,]+)$/m)?.[1];
  assert(evidence, '동작 구간이 담긴 추천 메일이 필요합니다.');
  const eventTest = { ms: update.timestamp - eventStart, searchActions: 0, analysisActions: actions, ...inspect(update.body), videoEvidence: evidence };
  const manualUpdate = await manualTrial({ videoEvidence: evidence });
  const summarize = (key) => {
    const values = comparisons.map((comparison) => comparison[key].ms).sort((a, b) => a - b);
    return {
      medianMs: (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2,
      minimumMs: values[0], maximumMs: values.at(-1),
      actions: comparisons[0][key].actions,
      selectionErrors: comparisons.reduce((sum, value) => sum + value[key].selectionErrors, 0),
      fieldErrors: comparisons.reduce((sum, value) => sum + value[key].fieldErrors, 0),
    };
  };
  console.log(JSON.stringify({
    chrome: await send('Browser.getVersion'), trialCount, expectedIds,
    summaries: { manual: summarize('manual'), scoutline: summarize('scoutline') },
    eventTest, manualUpdate, comparisons,
  }, null, 2));
} finally {
  devtools?.close();
  if (chrome && chrome.exitCode === null && chrome.signalCode === null) {
    const exited = once(chrome, 'exit').catch(() => {});
    chrome.kill();
    await Promise.race([exited, sleep(2000)]);
  }
  app.kill();
  manualServer.closeAllConnections();
  manualServer.close();
  sink.close();
  if (profile && path.dirname(path.resolve(profile)) === path.resolve(tmpdir()) &&
      path.basename(profile).startsWith('scoutline-benchmark-')) {
    await rm(profile, { recursive: true, force: true, maxRetries: 2 }).catch(() => {});
  }
}
