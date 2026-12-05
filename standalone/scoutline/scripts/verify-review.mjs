import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

// 사용법: node verify-review.mjs <Next 앱 주소> (예: https://afkathon.vercel.app). Scoutline은 /scoutline 에서 연다.
const origin = new URL(process.argv[2] || 'http://127.0.0.1:3000').origin;
const STATE_KEY = 'scoutline.demo.state.v1';
const mobileRun = process.argv.includes('--mobile');
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(join(tmpdir(), 'scoutline-review-'));
const captureDir = process.env.SCOUTLINE_CAPTURE_DIR;
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=0', '--disable-background-networking',
  '--no-first-run', '--user-data-dir=' + profile, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
const deadline = AbortSignal.timeout(180_000);
let browser;

async function until(probe, description) {
  const limit = performance.now() + 65_000;
  while (performance.now() < limit) {
    deadline.throwIfAborted();
    const result = await probe();
    if (result) return result;
    await wait(100);
  }
  throw new Error('확인 시간 초과 · ' + description);
}

try {
  const debug = await new Promise((resolve, reject) => {
    chrome.on('error', reject);
    chrome.once('exit', (code) => reject(new Error('Chrome 종료 · ' + code)));
    chrome.stderr.on('data', (chunk) => {
      const url = chunk.toString().match(/DevTools listening on (ws:\/\/[^/]+)\/devtools/);
      if (url) resolve(url[1].replace('ws:', 'http:'));
    });
    deadline.addEventListener('abort', () => reject(deadline.reason), { once: true });
  });
  const [tab] = await fetch(debug + '/json/list', { signal: deadline }).then((response) => response.json());
  browser = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });

  let counter = 0;
  const pending = new Map();
  const exceptions = [];
  const consoleErrors = [];
  const loadErrors = [];
  browser.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(message.params.args.map(({ value, description }) => value ?? description).join(' '));
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      consoleErrors.push(message.params.entry.text);
    }
    if (message.method === 'Network.responseReceived') {
      const { response } = message.params;
      if (response.url.startsWith(origin + '/') && response.status >= 400) {
        loadErrors.push(response.status + ' ' + response.url);
      }
    }
    const task = pending.get(message.id);
    if (!task) return;
    pending.delete(message.id);
    if (message.error) task.reject(new Error(message.error.message));
    else task.resolve(message.result);
  };
  deadline.addEventListener('abort', () => {
    for (const { reject } of pending.values()) reject(deadline.reason);
  }, { once: true });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    deadline.throwIfAborted();
    const id = ++counter;
    pending.set(id, { resolve, reject });
    browser.send(JSON.stringify({ id, method, params }));
  });
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    return response.result.value;
  }

  let actions = 0;
  const findControl = (selector) => '(' + ((selector) => {
    const element = document.querySelector(selector);
    if (!element || element.disabled) return null;
    const controls = [...document.querySelectorAll('a,button,input,textarea,select,[role=button]')];
    if (!controls.slice(0, 60).includes(element)) throw new Error('처음 60개 조작 요소에 없음');
    const bounds = element.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > innerHeight) element.scrollIntoView({ block: 'center' });
    const { x, y, width, height } = element.getBoundingClientRect();
    return width && height ? { x: x + width / 2, y: y + height / 2 } : null;
  }).toString() + ')(' + JSON.stringify(selector) + ')';

  async function click(selector) {
    const point = await until(() => evaluate(findControl(selector)), selector);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    actions += 1;
  }
  async function fill(selector, text) {
    await click(selector);
    const selectAll = { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...selectAll });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...selectAll });
    await send('Input.insertText', { text });
  }
  async function capture(filename) {
    if (!captureDir) return;
    await mkdir(captureDir, { recursive: true });
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(captureDir, filename), Buffer.from(data, 'base64'));
  }

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: mobileRun ? 390 : 1360, height: mobileRun ? 844 : 900, deviceScaleFactor: 1, mobile: mobileRun,
  });
  const started = performance.now();
  await send('Page.navigate', { url: origin + '/scoutline' });
  await click('.hero a[href="#search"]');
  const exampleQuery = await until(() => evaluate("document.querySelector('#query-form textarea')?.value"), '예시 검색 문장');
  await click('#query-form button[type=submit]');
  await until(() => evaluate("document.querySelectorAll('.data-table tbody tr').length === 3"), '3명 검색 결과');
  await until(() => evaluate("document.activeElement.id === 'search-results-heading'"), '검색 결과 제목으로 포커스 이동');
  const candidates = await evaluate("[...document.querySelectorAll('.data-table .player-name')].map(el => el.dataset.playerId)");
  const searchViewport = await evaluate("(" + (() => {
    const firstRow = document.querySelector('.data-table tbody tr');
    const position = (element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left: Math.round(left), right: Math.round(right), top: Math.round(top), bottom: Math.round(bottom) };
    };
    return {
      viewport: [innerWidth, innerHeight],
      candidate: position(firstRow.querySelector('.player-name')),
      score: position(firstRow.querySelector('.score')),
      watch: position(firstRow.querySelector('[data-watch]')),
      scroll: Math.round(scrollY),
    };
  }).toString() + ")()");
  for (const { left, right, top, bottom } of [searchViewport.candidate, searchViewport.score, searchViewport.watch]) {
    assert(left >= 0 && right <= searchViewport.viewport[0] && top >= 0 && bottom <= searchViewport.viewport[1]);
  }
  await capture(mobileRun ? 'mobile-search.png' : 'desktop-search.png');
  await click('#criteria-form [value=save]');
  await until(() => evaluate("location.hash === '#dashboard'"), '추천 수요 저장');
  const first = performance.now();
  const firstActions = actions;

  await click('[data-next-analysis]');
  await click('[data-demo-analysis]');
  const clip = await until(() => evaluate("(" + (() => {
    const control = document.querySelector('[data-clip-start]');
    return control ? { start: Number(control.dataset.clipStart), end: Number(control.dataset.clipEnd) } : null;
  }).toString() + ")()"), '투구 근거 타임스탬프');
  await click('[data-clip-start]');
  const startedAt = await until(() => evaluate("document.querySelector('#evidence-video:not([hidden])')?.paused === false && { time: document.querySelector('#evidence-video').currentTime }"), '근거 구간 재생');
  const stoppedAt = await until(() => evaluate("(" + ((end) => {
    const video = document.querySelector('#evidence-video');
    return video?.paused && video.currentTime >= end ? { time: video.currentTime } : null;
  }).toString() + ")(" + clip.end + ")"), '근거 구간 자동 정지');
  assert(Math.abs(startedAt.time - clip.start) < 0.6);
  assert(Math.abs(stoppedAt.time - clip.end) < 0.6);

  await click('[data-review-toggle]');
  await fill('#video-review-form [name="clip-start"]', '2.70');
  await fill('#video-review-form [name="clip-end"]', '4.15');
  await click('#video-review-form button[type=submit]');
  await until(() => evaluate("document.querySelector('.review')?.innerText.includes('검수 완료')"), '검수 결과 표시');
  await until(() => evaluate("document.activeElement.id === 'review-complete'"), '검수 완료 상태로 포커스 이동');
  await capture(mobileRun ? 'mobile-review.png' : 'desktop-review.png');
  const second = performance.now();
  const secondActions = actions - firstActions;

  await click('#review-complete [data-next-report]');
  const correctedReport = await until(() => evaluate('(' + (async () => {
    const row = document.querySelector('.report-list li')?.innerText;
    if (!row?.includes('영상 검수 후 추천 갱신') || !row.includes('시연 수신함 도착')) return null;
    const state = JSON.parse(localStorage.getItem('scoutline.demo.state.v1'));
    const report = state.reports[0];
    return {
      originalClip: state.analyses.p01.clips[0], mechanics: state.analyses.p01.mechanicsScore,
      count: report.playerCount, body: report.body, receipt: report.testReceipt,
      visible: document.querySelector('.report-body')?.innerText || '',
    };
  }).toString() + ')()'), '검수 반영 메일 수신');
  const third = performance.now();
  const thirdActions = actions - firstActions - secondActions;
  assert([firstActions, secondActions, thirdActions].every((count) => count + 1 < 10));
  assert.equal(correctedReport.count, 3);
  assert.equal(correctedReport.mechanics, null);
  assert.deepEqual({ start: correctedReport.originalClip.start, end: correctedReport.originalClip.end }, clip);
  const links = [...correctedReport.visible.matchAll(/https?:\/\/\S+\/#player\/(p\d+)/g)];
  assert.deepEqual(links.map((match) => match[1]), candidates);
  for (const [link] of links) assert.equal(new URL(link).origin, origin);
  assert(correctedReport.visible.includes(origin + '/scoutline/media/pitching-demo.webm#t=2.7,4.15'));
  assert.equal(correctedReport.receipt, createHash('sha256').update(correctedReport.body).digest('hex'));
  assert.equal(await evaluate(`document.querySelectorAll('a[href^="#player/"][href*="from=mail"]').length`), 3);
  assert(await evaluate(`Boolean(document.querySelector('a[href^="/media/"][href*="#t=2.7,4.15"]'))`));
  await capture(mobileRun ? 'mobile-reviewed-mail.png' : 'desktop-reviewed-mail.png');

  await click('a[href^="#player/p01"][href*="from=mail"]');
  await until(() => evaluate("document.querySelector('.profile-basis')?.innerText.includes('메일 리포트 기준')"), '리포트 기준의 선수 상세');
  await click('nav [data-view=search]');
  await fill('#query-form textarea', '고교 우완 투수 중 투구 동작 일관성을 우선해서 32명 추천해 주세요.');
  await click('#query-form button[type=submit]');
  await until(() => evaluate("document.querySelector('.data-table tbody tr') && [...document.querySelectorAll('.data-table tbody tr')].find(row => row.querySelector('[data-player-id=p01]'))?.querySelector('.score')?.innerText.includes('미측정')"), '일회성 검색 결과 미측정');
  await click('nav [data-view=dashboard]');
  await until(() => evaluate("document.querySelector('.hero') !== null"), '저장 조건 대시보드');
  const savedScore = await evaluate("[...document.querySelectorAll('.data-table tbody tr')].find(row => row.querySelector('[data-player-id=p01]'))?.querySelector('.score')?.innerText");
  assert.match(savedScore, /\d+점/);
  await click('.data-table a[data-player-id="p01"]');
  await until(() => evaluate("document.querySelector('.profile-basis')?.innerText.includes('저장한 추천 조건 기준')"), '저장 조건 기준의 선수 상세');
  assert.equal(await evaluate("document.querySelector('#view section .score')?.innerText.replace(/\\s/g, '')"), savedScore.replace(/\s/g, ''));

  await click('nav [data-view=dashboard]');
  await click('.data-table [data-watch="p01"]');
  await click('nav [data-view=watchlist]');
  await until(() => evaluate("document.querySelector('.page-heading')?.textContent === '관심 선수' && Boolean(document.querySelector('.data-table a[data-player-id=p01]'))"), '관심 선수 저장');
  await click('.data-table a[data-player-id="p01"]');
  await until(() => evaluate("document.querySelector('#view')?.innerText.includes('시즌 경기 기록')"), '선수 상세');
  await click('nav [data-view=search]');
  await fill('#query-form textarea', exampleQuery);
  await click('#query-form button[type=submit]');
  await until(() => evaluate("document.querySelectorAll('.data-table tbody tr').length === 3"), '예시 조건 재실행');
  await click('[data-share-search]');
  const shareUrl = await until(() => evaluate("document.querySelector('#shared-link input')?.value"), '조건 공유 링크');
  await send('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage' });
  await send('Page.navigate', { url: 'about:blank' });
  await send('Page.navigate', { url: shareUrl });
  await until(() => evaluate("document.querySelectorAll('.data-table tbody tr').length === 3 && document.querySelector('#query-form textarea')?.value === '공유된 고교 투수 검색 조건'"), '별도 세션에서 공유 조건 재실행');
  assert(await evaluate(`(() => { const s = JSON.parse(localStorage.getItem('${STATE_KEY}') ?? 'null'); return !s || (s.reports.length === 0 && s.watchlist.length === 0); })()`));

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await click('nav [data-view=dashboard]');
  await until(() => evaluate("document.querySelector('.hero') !== null"), '모바일 대시보드');
  const mobile = await evaluate('({ viewport: innerWidth, width: document.documentElement.scrollWidth })');
  assert.deepEqual(mobile, { viewport: 390, width: 390 });
  assert.deepEqual(exceptions, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(loadErrors, []);
  await capture('mobile-dashboard.png');
  console.log(JSON.stringify({
    origin, stepsMs: [first - started, second - first, third - second].map(Math.round),
    totalMs: Math.round(third - started), actions: [firstActions, secondActions, thirdActions],
    candidates, clip, playbackStart: startedAt.time, playbackEnd: stoppedAt.time,
    correctedReceipt: correctedReport.receipt,
    correctedClip: [2.7, 4.15], sharedSearch: true, watchlistAndProfile: true,
    savedScoreRetained: true, clickableEvidence: true, searchViewport, mobile, exceptions, consoleErrors, loadErrors,
  }, null, 2));
} finally {
  browser?.close();
  if (chrome.pid && chrome.exitCode === null) {
    chrome.kill();
    await wait(500);
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
}
