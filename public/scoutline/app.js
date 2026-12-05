import { localApi } from '/scoutline/local-api.mjs';

const DEMO_PLAYER = 'p01';
const EXAMPLE = '제구력·탈삼진·투구폼이 좋은 고교 2학년 이하 우완 투수 3명';
const ALTERNATIVES = ['1학년 좌완 투수 중 탈삼진율이 높은 선수', '볼넷 비율 7% 이하, 탈삼진 50개 이상인 우완 투수'];
const TITLES = { dashboard: '대시보드', search: '선수 탐색', player: '선수 상세', analysis: '영상 분석', watchlist: '관심 선수', mailing: '추천 메일' };
const MAIL_STATUS = { preview: '미리보기', queued: '전송 대기', sending: '전송 중', sent: 'SMTP 전달 완료', failed: '발송 실패', uncertain: '전송 결과 확인 필요', superseded: '새 리포트로 교체됨' };
const view = document.querySelector('#view');
const toast = document.querySelector('#toast-region');

let model;
let exampleResults = [];
let query = '';
let interpretedQuery = '';
let criteria = null;
let results = [];
let eligibleCount = 0;
let busy = '';
let errorMessage = '';
let toastTimer;
let mailTimer;
let analysisInfo = null;
const reviewFeedback = new Map();
let analysisModule;
let demoPlaybackUrl;
let uploadPlayer = DEMO_PLAYER;
let reviewDraft;
let shareLink = '';
let focusAfterNavigation;
let interpretation = null;
let brief = null;
let briefStatus = '';
let briefToken = 0;

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const handLabel = (hand) => ({ right: '우완', left: '좌완' })[hand] || '전체';
function playerLink(id, source, ref) {
  const path = `#player/${encodeURIComponent(id)}`;
  if (!source) return path;
  const parameters = new URLSearchParams({ from: source });
  if (ref) parameters.set('ref', ref);
  return `${path}?${parameters}`;
}
const date = (value) => value ? new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(value)) : '';
const number = (value, digits = 0) => typeof value === 'number' ? value.toFixed(digits) : '–';
const timestamp = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${(value % 60).toFixed(2).padStart(5, '0')}`;
const mailStatus = (report) => model.publicDemo && report.status === 'sent'
  ? '시연 수신함 도착' : MAIL_STATUS[report.status];
const reportTitle = (report) => ({
  demand: '최초 맞춤 추천', analysis: '영상 분석 후 추천 갱신', review: '영상 검수 후 추천 갱신',
})[report.trigger];

function route() {
  const [pathname, search] = location.hash.slice(1).split('?');
  const [page, id] = pathname.split('/');
  return [Object.hasOwn(TITLES, page) ? page : 'dashboard', id, new URLSearchParams(search)];
}

async function api(url, options = {}) {
  const { payload, ...request } = options;
  if (payload !== undefined) {
    request.body = JSON.stringify(payload);
    request.headers = { 'Content-Type': 'application/json', ...request.headers };
  }
  // 서버 대신 브라우저 안의 시연 API가 처리한다 (local-api.mjs).
  return localApi(url, { method: request.method, payload });
}

function announce(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 3200);
}

function updateModel(next) {
  model = next;
  clearTimeout(mailTimer);
  if (model.reports.some(({ status }) => ['queued', 'sending'].includes(status))) {
    mailTimer = setTimeout(async () => {
      try {
        const previousReports = model.reports;
        updateModel(await api('/api/state'));
        if (route()[0] === 'mailing' && !busy) {
          const focusedInSettings = view.querySelector('#mail-settings')?.contains(document.activeElement);
          if (!focusedInSettings) render();
          else if (previousReports.some((report, index) => model.reports[index]?.status !== report.status)) {
            announce('메일 상태가 바뀌었습니다.');
          }
        }
      } catch (error) {
        announce(error.message);
      }
    }, 1000);
  }
}

function button(label, attrs = '', style = 'primary') {
  return `<button class="btn btn-${style}" ${attrs}>${label}</button>`;
}

function link(label, href, style = 'secondary') {
  return `<a class="btn btn-${style}" href="${href}">${label}</a>`;
}

function pageIntro(title, description = '', action = '') {
  return `<header class="page-intro"><div><h1 class="page-heading">${title}</h1>${description ? `<p class="page-description">${description}</p>` : ''}</div>${action}</header>`;
}

function section(title, description = '', action = '') {
  return `<header class="section-head"><div><h2 class="section-title">${title}</h2>${description ? `<p class="section-caption">${description}</p>` : ''}</div>${action}</header>`;
}

function empty(title, description = '', action = '') {
  return `<div class="empty-state"><strong>${title}</strong>${description ? `<p>${description}</p>` : ''}${action}</div>`;
}

function errors() {
  return errorMessage ? `<p class="error" role="alert" tabindex="-1">${escape(errorMessage)}</p>` : '';
}

function watchButton(player) {
  const saved = model.watchlist.includes(player.id);
  const label = saved ? '저장됨' : '저장';
  return button(label, `type="button" data-watch="${escape(player.id)}" aria-pressed="${saved}" aria-label="${escape(player.name)} 관심 선수 ${saved ? '해제' : '저장'}"`, saved ? 'secondary' : 'ghost');
}

function avatar(player) {
  return `<span class="player-avatar avatar-${(player.number || 0) % 4}" aria-hidden="true">${escape(String(player.number ?? '–').padStart(2, '0'))}</span>`;
}

function listedPlayerLink(id) {
  const [page] = route();
  if (page === 'dashboard') {
    const demand = activeDemand();
    return demand ? playerLink(id, 'demand', demand.id) : playerLink(id, 'example');
  }
  return playerLink(id, page);
}

function playerTable(rows, scored = true) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr>
    <th scope="col">선수</th><th scope="col">유형</th><th scope="col">ERA</th><th scope="col">탈삼진율</th><th scope="col">볼넷 비율</th>
    ${scored ? '<th scope="col">조건 적합도</th>' : '<th scope="col">영상 분석</th>'}<th scope="col"><span class="visually-hidden">관심 선수</span></th>
    </tr></thead><tbody>${rows.map(({ player, score, coverage }) => `<tr>
    <td><div class="player-cell">${avatar(player)}<div><a class="player-name" data-player-id="${escape(player.id)}" href="${listedPlayerLink(player.id)}">${escape(player.name)}</a><small>${escape(player.school)} · ${player.grade}학년</small></div></div></td>
    <td><span class="badge badge-muted">${handLabel(player.hand)} 투수</span></td>
    <td>${number(player.records.era, 2)}</td><td>${number(player.records.strikeoutRate, 1)}%</td><td>${number(player.records.walkRate, 1)}%</td>
    <td>${scored ? `<span class="score">${score === null ? '미측정' : `${score}<small>점</small>`}</span>${coverage === null ? '' : `<small class="table-note">근거 ${coverage}%</small>`}` : player.analysis ? '<span class="badge badge-green">분석 완료</span>' : '<span class="muted">영상 없음</span>'}</td>
    <td class="table-actions">${watchButton(player)}</td></tr>`).join('')}</tbody></table></div>`;
}

function statCard(label, value, suffix, icon, flavor) {
  return `<article class="stat-card"><span class="stat-icon ${flavor}" aria-hidden="true">${icon}</span><p class="stat-label">${label}</p><p class="stat-value">${value}<small>${suffix}</small></p></article>`;
}

function activeDemand() {
  return model.demands.find(({ id }) => id === model.activeDemandId);
}

function newReports(before, trigger) {
  const created = model.reports.filter((report) => report.trigger === trigger && !before.has(report.id));
  const primary = created.find(({ demandId }) => demandId === model.activeDemandId) || created[0];
  return { count: created.length, reportId: primary?.id };
}

function flowNotice(id, title, description, action = '') {
  return `<div id="${id}" class="notice flow-notice" tabindex="-1">
    <div><strong>${title}</strong><p>${description}</p></div>${action}
  </div>`;
}

function saveDemandLink() {
  return link('선수 탐색', '#search');
}

function selectionCount(requested, eligible) {
  return requested == null ? '' : `요청 ${requested}명 · 조건 충족 ${eligible}명`;
}

function emptySelection(requested) {
  return requested === 0 ? '요청 인원이 0명입니다.' : '조건을 충족하는 선수가 없습니다.';
}

function dashboard() {
  const demand = activeDemand();
  const shortlist = demand ? model.recommendations : exampleResults;
  const requested = demand?.criteria.maxResults ?? undefined;
  const displayedPlayers = requested === undefined ? shortlist.slice(0, 5) : shortlist;
  const recommendationSummary = selectionCount(requested, model.recommendationEligibleCount);
  const analyses = model.players.filter((player) => player.analysis);
  return `
    <section class="hero">
      <div class="hero-content">
        <h1 class="hero-title">고교 투수 스카우팅</h1>
        ${demand ? '<p id="saved-demand-status" class="hero-flow-status" tabindex="-1">추천 조건 저장됨</p>' : '<p class="hero-copy">경기 기록과 투구 영상으로 후보를 찾으세요.</p>'}
        <div class="hero-actions">${demand
          ? `<a class="btn btn-primary" href="#analysis" data-next-analysis>시연 영상 분석</a>${link('선수 탐색', '#search', 'secondary')}`
          : `${link('예시 데이터로 체험하기', '#search', 'primary')}${link('시연 영상 분석', '#analysis', 'secondary')}`}</div>
      </div>
      <div class="field-art" aria-hidden="true"><span class="field-grid"></span><span class="field-diamond"></span><span class="field-base field-base-1"></span><span class="field-base field-base-2"></span><span class="field-base field-base-3"></span><span class="field-mound"></span><span class="field-trajectory"></span><span class="field-point field-point-1"></span><span class="field-point field-point-2"></span></div>
    </section>
    <section class="stats-grid" aria-label="스카우팅 현황">
      ${statCard('가상 투수', model.players.length, '명', '◎', 'stat-green')}
      ${statCard('추천 조건', model.demands.length, '건', '◫', 'stat-blue')}
      ${statCard('영상 분석 완료', analyses.length, '건', '▷', 'stat-purple')}
      ${statCard('관심 선수', model.watchlist.length, '명', '☆', 'stat-gold')}
    </section>
    ${section(demand ? '맞춤 추천' : '추천 예시', demand ? [escape(demand.query), recommendationSummary].filter(Boolean).join(' · ') : '고교 1~2학년 · 우완 · 3명', link('선수 탐색', '#search', 'ghost'))}
    <section class="panel panel-table">${displayedPlayers.length ? playerTable(displayedPlayers) : empty(emptySelection(requested), '', link('조건 수정', '#search'))}</section>
    <div class="panels-grid">
      <section class="panel stack">
        ${section('저장한 추천 조건', '', link('조건 추가', '#search', 'ghost'))}
        ${model.demands.length ? `<ul class="activity-list">${model.demands.map((item) => `<li class="activity-item"><span>${escape(item.query)}</span>${item.id === demand?.id ? '<span class="badge badge-green">적용 중</span>' : button('적용', `type="button" data-demand="${item.id}"`, 'ghost')}</li>`).join('')}</ul>` : empty('저장한 조건이 없습니다.')}
      </section>
      <section class="panel stack">
        ${section('최근 추천 리포트', '', link('메일 기록', '#mailing', 'ghost'))}
        ${model.reports.length ? `<ul class="activity-list">${model.reports.slice(0, 4).map((report) => `<li class="activity-item"><a href="#mailing/${report.id}">${reportTitle(report)}<small>${date(report.createdAt)}</small></a><span class="badge badge-muted">${mailStatus(report)}</span></li>`).join('')}</ul>` : empty('추천 리포트가 없습니다.')}
      </section>
    </div>`;
}

const ratingFields = [['control', '제구력'], ['strikeouts', '탈삼진 능력'], ['mechanics', '투구 동작 일관성']];
const filterFields = [['minStrikeouts', '최소 탈삼진 (개)', 300], ['minStrikeoutRate', '최소 탈삼진율 (%)', 100], ['maxWalkRate', '최대 볼넷 비율 (%)', 100], ['maxEra', '최대 ERA', 99], ['minInnings', '최소 투구 이닝', 300]];

function numericField(name, label, value, max = 100) {
  return `<label class="field"><span class="field-label">${label}</span><input type="number" name="${name}" min="0" max="${max}" step="any" value="${escape(value)}" placeholder="${value === undefined ? '제한 없음' : '값 입력'}"></label>`;
}

function choiceField(name, label, selected, choices) {
  return `<fieldset class="choice-field">
    <legend class="field-label">${label}</legend>
    <div class="choice-buttons">${choices.map(([value, caption]) => button(
      caption, `type="button" name="${name}" value="${value}" data-choice aria-pressed="${value === selected}"`, 'sm',
    )).join('')}</div>
  </fieldset>`;
}

function formData(form) {
  const values = new FormData(form);
  form.querySelectorAll('button[data-choice][aria-pressed="true"], button[data-form-toggle][aria-pressed="true"]')
    .forEach((control) => values.set(control.name, control.value));
  return values;
}

function engineName({ engine, model: modelId, fallback }) {
  if (engine === 'gemini') return `Gemini · ${modelId}`;
  if (engine === 'claude') return `Claude · ${modelId}${fallback ? ' (폴백)' : ''}`;
  return '규칙 기반';
}

function fallbackNotice(info) {
  if (!info?.notice) return '';
  return `<p class="ai-notice ${info.fallback ? 'ai-notice-fallback' : ''}" data-ai-notice>${escape(info.notice)}</p>`;
}

function interpretationNote() {
  if (!interpretation) return '';
  const ai = interpretation.engine !== 'rule';
  return `<div class="ai-note" data-interpretation="${escape(interpretation.engine)}">
    <span class="badge ${!ai ? 'badge-muted' : interpretation.fallback ? 'badge-amber' : 'badge-green'}">${ai ? 'AI 조건 해석' : '조건 해석'} · ${escape(engineName(interpretation))}</span>
    ${interpretation.summary ? `<p>${escape(interpretation.summary)}</p>` : ''}
    ${fallbackNotice(interpretation)}
    ${ai ? '<p class="muted">AI가 해석한 조건입니다. 아래에서 값을 직접 고친 뒤 조건 적용을 누르세요.</p>' : ''}
  </div>`;
}

function briefPanel() {
  if (!briefStatus) return '<div id="ai-brief" hidden></div>';
  if (briefStatus === 'loading') {
    return `<section id="ai-brief" class="panel stack ai-brief" aria-busy="true">${section('AI 스카우팅 브리핑', '상위 후보의 기록과 근거로 브리핑을 작성하고 있습니다.')}<p class="muted" role="status">AI 브리핑 생성 중…</p></section>`;
  }
  if (!brief) {
    return `<section id="ai-brief" class="panel stack ai-brief">${section('AI 스카우팅 브리핑')}<p class="muted">지금은 AI 브리핑을 받을 수 없습니다. 검색 결과와 추천 근거는 그대로 사용할 수 있습니다.</p></section>`;
  }
  return `<section id="ai-brief" class="panel stack ai-brief" data-ai-engine="${escape(brief.engine)}">
    ${section('AI 스카우팅 브리핑', '기록과 추천 근거만으로 작성한 초안입니다. 최종 판단은 스카우터가 합니다.', `<span class="badge ${brief.fallback ? 'badge-amber' : 'badge-green'}">${escape(engineName(brief))}</span>`)}
    ${fallbackNotice(brief)}
    <p class="ai-overview">${escape(brief.overview)}</p>
    <ul class="ai-players">${brief.players.map((item) => `<li>
      <a class="player-name" href="${playerLink(item.id)}">${escape(item.name)}</a> <strong>${escape(item.headline)}</strong>
      <ul class="reason-list">${item.strengths.map((text) => `<li>강점 · ${escape(text)}</li>`).join('')}${item.checkpoints.map((text) => `<li>확인할 점 · ${escape(text)}</li>`).join('')}</ul>
    </li>`).join('')}</ul>
    <p class="notice"><strong>다음 단계</strong> · ${escape(brief.nextStep)}</p>
  </section>`;
}

function criteriaEditor(conditions) {
  const unsupported = [
    conditions.unsupportedPosition ? '투수 외 포지션' : '',
    conditions.unsupportedLevel ? '고교 외 학령·학년' : '',
    ...(conditions.unavailableMetrics || []),
  ].filter(Boolean);
  return `<details class="panel search-criteria" ${unsupported.length ? 'open' : ''}>
    <summary>상세 조건</summary>
    <div class="search-criteria-fields stack">
      ${unsupported.length ? `<div class="inline-actions notice"><span>${escape(unsupported.join(', '))} 조건은 지원하지 않습니다.</span>${button('지원 조건 제외', 'type="button" name="clearUnsupported" value="true" data-form-toggle aria-pressed="false"', 'secondary')}</div>` : ''}
      <div class="form-grid">
        ${choiceField('gradeMin', '최소 학년', conditions.gradeMin, [1, 2, 3].map((grade) => [grade, `${grade}학년`]))}
        ${choiceField('gradeMax', '최대 학년', conditions.gradeMax, [1, 2, 3].map((grade) => [grade, `${grade}학년`]))}
        ${choiceField('hand', '투구 손', conditions.hand, ['any', 'right', 'left'].map((hand) => [hand, handLabel(hand)]))}
      </div>
      <label class="field"><span class="field-label">추천 인원</span><input type="number" name="maxResults" min="0" step="1" placeholder="제한 없음" value="${escape(conditions.maxResults)}"></label>
      <fieldset class="form-grid">
        <legend>선호 조건 가중치</legend>
        ${ratingFields.map(([key, label]) => numericField(key, label, conditions.weights[key])).join('')}
      </fieldset>
      <fieldset class="form-grid">
        <legend>경기 기록 조건</legend>
        ${filterFields.map(([key, label, max]) => numericField(key, label, conditions[key], max)).join('')}
      </fieldset>
      <p class="muted">근거 비율은 기록·영상으로 확인된 항목의 가중치 비중입니다.</p>
      <div class="inline-actions">${button('조건 적용', 'type="submit" name="intent" value="apply"', 'secondary')}</div>
    </div>
  </details>`;
}

function searchPage() {
  const grade = criteria && (criteria.gradeMin === criteria.gradeMax
    ? `${criteria.gradeMin}학년` : `${criteria.gradeMin}~${criteria.gradeMax}학년`);
  return `
    ${pageIntro('선수 탐색')}
    <form id="query-form" class="panel stack search-query">
      <label class="field"><span class="field-label">검색 조건</span><textarea name="query" rows="2" maxlength="500" required placeholder="예: 고교 2학년 이하 우완 투수 3명">${escape(query)}</textarea></label>
      <div class="inline-actions">${button(busy === 'query' ? '검색 중…' : '검색', 'type="submit"')}</div>
      <details class="search-examples"><summary>검색 예시</summary><div class="inline-actions examples">${button('기본 예시', 'type="button" data-example="default"', 'ghost')}${ALTERNATIVES.map((example, index) => button(escape(example), `type="button" data-example="${index}"`, 'ghost')).join('')}</div></details>
    </form>
    ${errors()}
    ${criteria ? `<form id="criteria-form" class="stack search-results" aria-labelledby="search-results-heading">
      <header class="search-results-head">
        <div>
          <h2 class="section-title" id="search-results-heading" tabindex="-1">검색 결과 <span class="result-count">${results.length}명</span></h2>
          <p class="section-caption">고교 ${grade} · ${criteria.hand === 'any' ? '투구 손 전체' : handLabel(criteria.hand)}${criteria.maxResults == null ? '' : ` · ${selectionCount(criteria.maxResults, eligibleCount)}`}</p>
        </div>
        <div class="inline-actions search-results-actions">
          ${button('조건 저장', 'type="submit" name="intent" value="save"')}
          ${button('조건 공유', 'type="button" data-share-search', 'ghost')}
        </div>
      </header>
      ${interpretationNote()}
      <label class="field" id="shared-link" hidden><span class="field-label">검색 조건 링크</span><input readonly placeholder="조건 링크"></label>
      <div class="panel panel-table">${results.length ? playerTable(results) : empty(emptySelection(criteria.maxResults), '상세 조건을 수정해 보세요.')}</div>
      ${criteriaEditor(criteria)}
    </form>
    ${briefPanel()}` : ''}`;
}

view.addEventListener('invalid', ({ target }) => {
  const details = target.closest('#criteria-form .search-criteria');
  if (details) details.open = true;
}, true);

view.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing || !event.target.matches('#criteria-form input')) return;
  event.preventDefault();
  if (event.target.readOnly) return;
  const form = event.target.form;
  form.requestSubmit(form.querySelector('[value="apply"]'));
});

function metric(label, value, unit = '') {
  return `<div class="metric"><dt>${label}</dt><dd>${value}<small>${unit}</small></dd></div>`;
}

function reviewForm(player, analysis) {
  const original = model.analyses[player.id];
  if (!original) return '';
  const draft = reviewDraft?.playerId === player.id && reviewDraft.analysisRevision === original.revision ? reviewDraft : null;
  const review = analysis.review;
  const feedback = reviewFeedback.get(player.id);
  const reportId = feedback?.revision === review?.revision ? feedback?.reportId : undefined;
  const edits = draft || review;
  const label = review ? '검수 수정' : '검수하기';
  return `<div class="stack review">
    <div class="inline-actions">
      <span class="badge ${review ? 'badge-green' : 'badge-amber'}">${review ? '검수 완료' : '검수 대기'}</span>
      ${button(label, `type="button" data-review-toggle aria-controls="video-review" aria-expanded="${Boolean(draft)}"`, 'secondary')}
    </div>
    ${review ? flowNotice('review-complete', '검수 결과',
      reportId
        ? '리포트를 갱신했습니다.'
        : activeDemand()
          ? '선수 프로필에 반영했습니다.'
          : '리포트를 받으려면 추천 조건을 저장하세요.',
      reportId ? `<a class="btn btn-primary" href="#mailing/${encodeURIComponent(reportId)}" data-next-report>리포트 보기</a>`
        : activeDemand() ? '' : saveDemandLink()) : ''}
    ${review ? `<p class="muted">${date(review.reviewedAt)} · 채택 ${analysis.clips.length}구간 · 제외 ${review.excludedCount}구간</p>` : ''}
    ${review?.note ? `<p class="notice"><strong>검수 메모</strong> · ${escape(review.note)}</p>` : ''}
    <section id="video-review" class="stack" ${draft ? '' : 'hidden'}>
      <form id="video-review-form" class="stack" data-player-id="${escape(player.id)}" data-analysis-revision="${escape(original.revision)}" data-review-revision="${escape(review?.revision)}">
        <p class="muted">원본을 확인하고 구간을 수정하거나 제외하세요.</p>
        ${original.clips.map((clip, index) => {
          const candidate = edits?.clips[index] ?? { ...clip, active: true };
          return `<fieldset class="stack" data-review-clip>
            <legend>투구 구간 ${index + 1}</legend>
            <div class="inline-actions">
              <span class="muted">AI 원본 ${timestamp(clip.start)} – ${timestamp(clip.end)}</span>
              ${button('원본 재생', `type="button" data-clip-start="${clip.start}" data-clip-end="${clip.end}"`, 'ghost')}
            </div>
            <div class="form-grid">
              <label class="field"><span class="field-label">시작(초)</span><input name="clip-start" type="number" step="0.01" min="0" max="${original.duration}" value="${candidate.start}" placeholder="시작 초" required ${candidate.active ? '' : 'disabled'}></label>
              <label class="field"><span class="field-label">종료(초)</span><input name="clip-end" type="number" step="0.01" min="0.01" max="${original.duration}" value="${candidate.end}" placeholder="종료 초" required ${candidate.active ? '' : 'disabled'}></label>
            </div>
            ${button(candidate.active ? '근거에서 제외' : '제외 해제', `type="button" data-clip-toggle aria-pressed="${!candidate.active}"`, 'ghost')}
          </fieldset>`;
        }).join('')}
        ${original.clips.length ? '' : '<p class="muted">AI가 찾은 구간이 없습니다. 확인 내용을 메모에 남길 수 있습니다.</p>'}
        <label class="field"><span class="field-label">검수 메모</span><textarea name="note" maxlength="600" rows="2" placeholder="검수 메모">${escape(edits?.note)}</textarea></label>
        <div class="inline-actions">${button('검수 저장', 'type="submit"')}</div>
      </form>
    </section>
  </div>`;
}

function evidence(player, analysis) {
  if (!analysis) return empty('분석 영상이 없습니다.', '분석 후 원본에서 투구 구간을 재생할 수 있습니다.', link('영상 분석', `#analysis/${player.id}`));
  const video = analysis.video;
  return `<div class="stack" data-video-evidence>
    ${video.demo ? '<p class="notice">공개 영상 속 실제 투수와 가상 프로필은 별개입니다.</p>' : ''}
    <div class="grid-2 evidence-grid">
      <div class="stack">
        <video class="video-player" id="evidence-video" controls playsinline preload="metadata" src="${escape(video.demo && demoPlaybackUrl ? demoPlaybackUrl : video.url)}"></video>
        <div><strong>${escape(video.title)}</strong>${video.credit ? `<p class="muted">${escape(video.credit)} · ${escape(video.license)} ${video.sourceUrl ? `· <a href="${escape(video.sourceUrl)}">원본 출처</a>` : ''}</p>` : ''}</div>
      </div>
      <div class="stack">
        <div><span class="badge badge-green">${escape(analysis.method)}</span><p>${escape(analysis.summary)}</p></div>
        ${analysis.clips.length ? `<ul class="clip-list">${analysis.clips.map((clip) => `<li><button class="clip-button" type="button" data-clip-start="${clip.start}" data-clip-end="${clip.end}"><span><strong>${escape(clip.label)}</strong><small>${escape(clip.observation)}</small></span><time>${timestamp(clip.start)} – ${timestamp(clip.end)}</time></button></li>`).join('')}</ul>` : '<p class="muted">추천에 반영할 투구 근거가 없습니다.</p>'}
        ${analysis.observations.length ? `<ul class="reason-list">${analysis.observations.map((observation) => `<li>${escape(observation)}</li>`).join('')}</ul>` : ''}
        <dl class="metric-grid">${metric('동작 일관성', analysis.mechanicsScore === null ? '미측정' : analysis.mechanicsScore, analysis.mechanicsScore === null ? '' : '/100')}</dl>
      </div>
    </div>
    ${reviewForm(player, analysis)}
    ${analysis.limitations.length ? `<div class="notice"><strong>분석 한계</strong><ul class="reason-list">${analysis.limitations.map((limitation) => `<li>${escape(limitation)}</li>`).join('')}</ul></div>` : ''}
  </div>`;
}

function playerBrief(id) {
  const item = brief?.players.find((entry) => entry.id === id);
  if (!item) return '';
  return `<section class="panel stack ai-brief">
    ${section('AI 스카우팅 메모', escape(item.headline), `<span class="badge ${brief.fallback ? 'badge-amber' : 'badge-green'}">${escape(engineName(brief))}</span>`)}
    ${fallbackNotice(brief)}
    <ul class="reason-list">${item.strengths.map((text) => `<li>강점 · ${escape(text)}</li>`).join('')}${item.checkpoints.map((text) => `<li>확인할 점 · ${escape(text)}</li>`).join('')}</ul>
  </section>`;
}

function profileBasis(id, parameters) {
  const source = parameters.get('from');
  const ref = parameters.get('ref');
  const demand = activeDemand();
  const matchPlayer = (rows) => rows.find((item) => item.player.id === id);
  const saved = {
    label: '저장한 추천 조건 기준', query: demand?.query, match: matchPlayer(model.recommendations),
    back: '맞춤 추천으로', href: '#dashboard',
  };
  const searched = {
    label: '이번 검색 기준', query: interpretedQuery, match: matchPlayer(results),
    back: '검색 결과로', href: '#search',
  };
  const sample = {
    label: '예시 추천 기준', query: EXAMPLE, match: matchPlayer(exampleResults),
    back: '추천 예시로', href: '#dashboard',
  };

  if (source === 'search') return searched;
  if (source === 'example') return sample;
  if (source === 'demand') {
    if (!ref || ref === demand?.id) return saved;
    return { ...saved, match: undefined, query: model.demands.find((item) => item.id === ref)?.query };
  }
  if (source === 'mail') {
    const report = model.reports.find((item) => item.id === ref);
    const reportDemand = model.demands.find((item) => item.id === report?.demandId);
    return {
      label: '메일 리포트 기준', query: reportDemand?.query,
      match: report ? readReportEntries(report).find((entry) => entry.playerId === id) : undefined,
      back: '리포트로', href: report ? `#mailing/${encodeURIComponent(report.id)}` : '#mailing',
    };
  }

  const fallback = [saved, searched, sample].find((basis) => basis.match);
  if (source === 'watchlist') {
    return { ...fallback, back: '관심 선수로', href: '#watchlist' };
  }
  if (source === 'analysis') {
    return { ...fallback, back: '영상 분석으로', href: `#analysis/${encodeURIComponent(id)}` };
  }
  return fallback || { back: '선수 탐색으로', href: '#search' };
}

function playerPage(id, parameters) {
  const player = model.players.find((candidate) => candidate.id === id);
  if (!player) return empty('선수를 찾을 수 없습니다.', '', link('선수 탐색', '#search'));
  const basis = profileBasis(id, parameters);
  const { match } = basis;
  const { records } = player;
  const remainder = records.inningsOuts % 3;
  const innings = `${Math.floor(records.inningsOuts / 3)}${remainder ? ` ${remainder}/3` : ''}`;
  return `
    ${pageIntro(player.name, `${escape(player.school)} · ${player.grade}학년 · ${escape(player.region)} · ${handLabel(player.hand)} 투수`, `<div class="inline-actions">${link(`← ${basis.back}`, basis.href, 'ghost')}${watchButton(player)}</div>`)}
    ${errors()}
    ${basis.label ? `<div class="notice profile-basis"><strong>${basis.label}</strong>${basis.query ? `<p>${escape(basis.query)}</p>` : ''}</div>` : ''}
    <section class="panel stack">
      ${section('시즌 경기 기록', escape(player.source))}
      <dl class="metric-grid">${metric('평균자책점', number(records.era, 2))}${metric('WHIP', number(records.whip, 2))}${metric('투구 이닝', innings)}${metric('탈삼진', number(records.strikeouts), '개')}${metric('탈삼진율', number(records.strikeoutRate, 1), '%')}${metric('볼넷 비율', number(records.walkRate, 1), '%')}</dl>
    </section>
    ${playerBrief(id)}
    ${match ? `<section class="panel stack">
      ${section('추천 근거', '', `<span class="score">${match.score == null ? '미측정' : `${match.score}점`}</span>`)}
      <ul class="reason-list">${[...(match.reasons || []), ...(match.missing || [])].map((reason) => `<li>${escape(reason)}</li>`).join('')}</ul>
    </section>` : ''}
    <section class="panel stack">
      ${section('투구 분석')}
      ${evidence(player, player.analysis)}
    </section>`;
}

function analysisPage(id) {
  const demoAnalysis = model.analyses[DEMO_PLAYER];
  const demoPlayer = model.players.find((player) => player.id === DEMO_PLAYER);
  const demand = activeDemand();
  const requested = model.players.find((player) => player.id === id);
  const playerId = requested?.id || uploadPlayer;
  const latestPlayer = model.publicDemo ? demoPlayer : model.players.find((player) => player.id === (id || analysisInfo?.playerId || playerId));
  const feedback = analysisInfo?.playerId === latestPlayer?.id && !latestPlayer?.analysis?.review ? analysisInfo : null;
  const analysisAction = !demand
    ? saveDemandLink()
    : feedback?.reportId ? link('리포트 보기', `#mailing/${encodeURIComponent(feedback.reportId)}`) : '';
  return `
    ${pageIntro('영상 분석')}
    <div class="panels-grid">
      <section class="panel stack">
        ${section('시연 영상')}
        <p class="demo-target"><strong>결과 저장 · ${escape(demoPlayer?.name || '서준혁')} (가상 선수)</strong><span>공개 영상 속 실제 투수와 가상 프로필은 별개입니다.</span></p>
        <video class="video-player" aria-label="시연 투구 영상" controls playsinline preload="${model.publicDemo ? 'none' : 'metadata'}" src="${escape(demoPlaybackUrl || '/scoutline/media/pitching-demo.webm')}"></video>
        <div class="inline-actions">${button(busy === 'analysis' ? '분석 중…' : demoAnalysis?.video.demo ? '다시 분석' : '영상 분석', 'type="button" data-demo-analysis')}${demoAnalysis?.video.demo ? link('선수 프로필', playerLink(DEMO_PLAYER), 'ghost') : ''}</div>
      </section>
      ${model.publicDemo ? `<section class="panel stack">
        ${section('추천 조건', demand ? escape(demand.query) : '추천 조건을 저장하면 분석 결과를 리포트로 받을 수 있습니다.')}
        ${demand ? '' : saveDemandLink()}
      </section>` : `<form class="panel stack" id="upload-form">
        ${section('영상 업로드', '투수 한 명이 보이는 영상이 적합합니다.')}
        <label class="field"><span class="field-label">선수 프로필</span><select name="playerId">${model.players.map((player) => `<option value="${player.id}" ${player.id === playerId ? 'selected' : ''}>${escape(player.name)} · ${escape(player.school)}</option>`).join('')}</select></label>
        <label class="field"><span class="field-label">영상 파일</span><input type="file" name="video" accept="video/mp4,video/webm,video/ogg,.mp4,.webm,.ogv" required><small class="muted">MP4, WebM, Ogg · 최대 ${Math.round(model.maxUpload / (1024 * 1024))}MB · 45초 이하</small></label>
        ${button('업로드하고 분석', 'type="submit"', 'secondary')}
      </form>`}
    </div>
    ${errors()}
    <div id="analysis-progress" class="notice" role="status" ${busy === 'analysis' ? '' : 'hidden'}>분석 준비 중…</div>
    ${latestPlayer?.analysis ? `<section class="panel stack">
      ${section(`${escape(latestPlayer.name)} · 투구 분석`, `${date(latestPlayer.analysis.analyzedAt)} 저장`, link('선수 프로필', playerLink(latestPlayer.id, 'analysis'), 'ghost'))}
      ${feedback ? flowNotice('analysis-complete', '영상 분석 완료', escape(feedback.message), analysisAction) : ''}
      ${evidence(latestPlayer, latestPlayer.analysis)}
    </section>` : ''}`;
}

function watchlistPage() {
  const saved = model.watchlist.map((id) => model.players.find((item) => item.id === id)).filter(Boolean);
  return `
    ${pageIntro('관심 선수', saved.length ? `저장 ${saved.length}명` : '', saved.length ? link('선수 탐색', '#search') : '')}
    ${errors()}
    <div class="panel panel-table">${saved.length ? playerTable(saved.map((player) => ({ player })), false) : empty('저장한 선수가 없습니다.', '', link('선수 탐색', '#search', 'primary'))}</div>`;
}

function reportUrl(value) {
  try {
    const url = new URL(value, location.origin);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search) return url;
  } catch {
    return null;
  }
  return null;
}

function reportVideoHref(line) {
  const url = line && reportUrl(line.slice('영상 근거: '.length));
  if (!url || !/^\/scoutline\/media\/[a-z\d_.-]+\.(?:webm|mp4|ogg)$/i.test(url.pathname)) return null;
  const range = /^#t=(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/.exec(url.hash);
  if (!range || Number(range[2]) <= Number(range[1])) return null;
  return url.pathname + url.hash;
}

function readReportEntries(report) {
  if (!report?.body || report.playerCount === 0) return [];
  const lines = report.body.split(/\r?\n/);
  const header = lines.findIndex((line, index) => line === '선수 및 경기 기록은 샘플 데이터입니다.' &&
    lines[index - 2]?.startsWith(`추천 ${report.playerCount}명 (`));
  const candidates = lines.slice(header + 1);
  const entries = [];
  for (let index = 0; index < candidates.length; index += 1) {
    const name = /^(.+?) · (.+ · [1-3]학년 · (?:우완|좌완))$/.exec(candidates[index]);
    const summary = /^조건 적합도 (?:(\d+)점|미측정), (.+)$/.exec(candidates[index + 1]);
    if (!name || !summary) continue;
    let end = index + 2;
    while (end < candidates.length && !/^.+ · .+ · [1-3]학년 · (?:우완|좌완)$/.test(candidates[end])) end += 1;
    const details = candidates.slice(index + 2, end);
    const profileIndex = details.findIndex((line) => line.startsWith('선수 상세: '));
    const profile = profileIndex >= 0 ? reportUrl(details[profileIndex].slice('선수 상세: '.length)) : null;
    const playerId = profile?.pathname === '/scoutline/' && /^#player\/([a-z\d_-]+)$/i.exec(profile.hash)?.[1];
    if (playerId && !entries.some((entry) => entry.playerId === playerId)) {
      const evidence = details.slice(0, profileIndex).filter(Boolean);
      entries.push({
        playerId, name: name[1], subtitle: name[2], score: summary[1] === undefined ? null : Number(summary[1]),
        records: summary[2], reasons: evidence.filter((line) => !line.startsWith('미측정: ')),
        missing: evidence.filter((line) => line.startsWith('미측정: ')).map((line) => line.slice('미측정: '.length)),
        videoHref: reportVideoHref(details.slice(profileIndex + 1).reverse().find((line) => line.startsWith('영상 근거: '))),
      });
    }
    if (entries.length >= report.playerCount) break;
    index = end - 1;
  }
  return entries;
}

function mailPlayerList(report) {
  const entries = readReportEntries(report);
  if (!entries.length) return '';
  return `<ul class="mail-players" aria-label="추천 선수">${entries.map((entry) => `<li class="mail-player">
    <div>
      <div class="mail-player-title"><strong>${escape(entry.name)}</strong><span class="badge badge-muted">${entry.score === null ? '적합도 미측정' : `적합도 ${entry.score}점`}</span></div>
      <p class="muted">${escape(entry.subtitle)}</p>
    </div>
    <div class="mail-player-actions">
      <a class="btn btn-secondary btn-sm" href="${playerLink(entry.playerId, 'mail', report.id)}" aria-label="${escape(entry.name)} 선수 상세">선수 상세</a>
      ${entry.videoHref ? `<a class="btn btn-secondary btn-sm" href="${escape(entry.videoHref)}" aria-label="${escape(entry.name)} 근거 영상 재생">영상 재생</a>` : ''}
    </div>
  </li>`).join('')}</ul>`;
}

function mailingPage(id) {
  const activeReport = model.reports.find((item) => item.id === id) || model.reports[0];
  const settings = model.settings;
  const current = activeReport && `<section class="panel stack" id="mail-report-summary" tabindex="-1">
    ${section(
      `${reportTitle(activeReport) || '추천 리포트'} <span class="mail-report-count">${activeReport.playerCount}명</span>`,
      [date(activeReport.sentAt || activeReport.createdAt), activeReport.sentAt && escape(activeReport.recipient)].filter(Boolean).join(' · '),
      `<div class="inline-actions"><span class="badge ${activeReport.status === 'sent' ? 'badge-green' : 'badge-muted'}">${mailStatus(activeReport)}</span>
        ${!model.publicDemo && model.mailConfigured && ['preview', 'failed'].includes(activeReport.status) ? button(activeReport.status === 'failed' ? '다시 발송' : '발송', `type="button" data-send="${activeReport.id}"`) : ''}</div>`,
    )}
    ${activeReport.error ? `<p class="error">${escape(activeReport.error)}</p>` : ''}
    ${activeReport.testReceipt ? `<p class="muted" data-test-receipt>시연 수신함 본문 일치 · 확인값 ${escape(activeReport.testReceipt.slice(0, 12))}</p>` : ''}
    ${mailPlayerList(activeReport)}
  </section>`;
  return `
    ${pageIntro('추천 메일')}
    ${errors()}
    <div class="mail-layout">
      ${current || ''}
      <div class="stack">
        <section class="panel stack">
          ${section('리포트 기록', model.reports.length ? `${model.reports.length}건` : '')}
          ${model.reports.length ? `<ul class="activity-list report-list">${model.reports.map((report) => `<li class="activity-item"><a href="#mailing/${report.id}" ${report.id === activeReport?.id ? 'aria-current="true"' : ''}>${reportTitle(report)}<small>${date(report.createdAt)} · ${report.playerCount}명</small></a><span class="badge ${report.status === 'sent' ? 'badge-green' : 'badge-muted'}">${mailStatus(report)}</span></li>`).join('')}</ul>` : empty('리포트가 없습니다.', '추천 조건을 저장하면 리포트가 생성됩니다.', link('추천 조건 찾기', '#search', 'primary'))}
        </section>
        ${model.publicDemo ? `<section class="panel stack">${section('시연 수신함', '시연 메일은 이 브라우저의 시연 수신함에 저장됩니다. 실제 메일은 보내지 않습니다.')}</section>` : `<form class="panel stack" id="mail-settings">
          ${section('수신 설정', '', `<span class="badge ${model.mailConfigured ? 'badge-green' : 'badge-muted'}">${model.mailConfigured ? 'SMTP 연결됨' : 'SMTP 설정 필요'}</span>`)}
          <label class="field"><span class="field-label">수신 이메일</span><input type="email" name="email" maxlength="254" value="${escape(settings.email)}" placeholder="scout@example.com" autocomplete="email"></label>
          <label class="checkline"><input type="checkbox" name="enabled" ${settings.enabled ? 'checked' : ''}><span>새 리포트 자동 수신</span></label>
          ${button('설정 저장', 'type="submit"')}
        </form>`}
      </div>
      ${activeReport ? `<details class="panel mail-raw" open><summary>메일 원문</summary><pre class="report-body">${escape(activeReport.body)}</pre></details>` : ''}
    </div>`;
}

const pages = { dashboard, search: searchPage, player: playerPage, analysis: analysisPage, watchlist: watchlistPage, mailing: mailingPage };

function render() {
  if (!model) return;
  const [page, id, parameters] = route();
  document.title = `${TITLES[page]} · Scoutline`;
  const source = parameters.get('from');
  const parentView = source === 'demand' || source === 'example' ? 'dashboard' : source === 'mail' ? 'mailing' :
    ['search', 'watchlist', 'analysis'].includes(source) ? source : 'search';
  document.querySelector('#page-title').textContent = TITLES[page];
  document.querySelectorAll('nav [data-view]').forEach((item) => {
    if (item.dataset.view === (page === 'player' ? parentView : page)) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  view.innerHTML = pages[page](id, parameters);
  if (page === 'search' && shareLink) showShareLink();
  if (page === 'analysis' && model.publicDemo && !demoPlaybackUrl) {
    void loadAnalysis().then(({ prepareDemoAnalysis }) => prepareDemoAnalysis()).then((playbackUrl) => {
      demoPlaybackUrl = playbackUrl;
    }).catch(() => {});
  }
  if (busy) {
    view.setAttribute('aria-busy', 'true');
    view.querySelectorAll('button, input, select, textarea').forEach((control) => { control.disabled = true; });
  } else {
    view.removeAttribute('aria-busy');
  }
}

async function runAction(kind, action) {
  if (busy) return;
  const initialRoute = location.hash;
  const watchId = document.activeElement?.dataset?.watch;
  errorMessage = '';
  busy = kind;
  if (kind === 'analysis') render();
  else {
    const selector = kind === 'review' ? 'button, #video-review-form input, #video-review-form textarea' : 'button';
    view.querySelectorAll(selector).forEach((control) => { control.disabled = true; });
  }
  try {
    await action();
  } catch (error) {
    errorMessage = error.message;
    announce(error.message);
  } finally {
    busy = '';
    render();
    if (location.hash === initialRoute) {
      let focus;
      if (errorMessage) focus = view.querySelector('.error[role="alert"]');
      else if (kind === 'query' || kind === 'criteria') focus = view.querySelector('#search-results-heading');
      else if (kind === 'review') focus = view.querySelector('#review-complete');
      else if (kind === 'analysis') focus = view.querySelector('#analysis-complete');
      else if (kind === 'watch' && watchId) {
        focus = view.querySelector(`[data-watch="${CSS.escape(watchId)}"]`);
      }
      focus?.focus();
    }
  }
}

async function search(nextQuery, nextCriteria) {
  shareLink = '';
  query = nextQuery;
  const response = await api('/api/search', { method: 'POST', payload: { query, criteria: nextCriteria } });
  if (query !== interpretedQuery || !nextCriteria) interpretation = response.interpretation ?? null;
  interpretedQuery = query;
  ({ criteria, results, eligibleCount } = response);
  void loadBrief();
}

async function loadBrief() {
  const token = ++briefToken;
  brief = null;
  briefStatus = model.ai?.enabled && results.length ? 'loading' : '';
  if (!briefStatus) return;
  try {
    const response = await api('/api/brief', { method: 'POST', payload: { query: interpretedQuery, criteria } });
    if (token !== briefToken) return;
    brief = response.brief;
  } catch {
    if (token !== briefToken) return;
    brief = null;
  }
  briefStatus = 'done';
  const panel = view.querySelector('#ai-brief');
  if (panel && !busy) panel.outerHTML = briefPanel();
}

function sharedSearch() {
  const [page, mode, token] = location.hash.slice(1).split('/');
  if (page !== 'search' || mode !== 'share' || !token || token.length > 6000) return undefined;
  try {
    const conditions = JSON.parse(decodeURIComponent(token));
    if (conditions && typeof conditions === 'object' && !Array.isArray(conditions)) return conditions;
  } catch {
    return undefined;
  }
  return undefined;
}

async function openSharedSearch(conditions) {
  await search('공유된 고교 투수 검색 조건', conditions);
}

function showShareLink() {
  const field = view.querySelector('#shared-link');
  if (!field) return;
  field.hidden = false;
  field.querySelector('input').value = shareLink;
}

async function copySearch(form) {
  if (!form.reportValidity()) return;
  const url = new URL(location.href);
  url.hash = `search/share/${encodeURIComponent(JSON.stringify(readCriteria(form)))}`;
  shareLink = url.href;
  showShareLink();
  try {
    await navigator.clipboard.writeText(shareLink);
    announce('조건 링크를 복사했습니다.');
  } catch {
    const field = view.querySelector('#shared-link input');
    field?.focus();
    field?.select();
  }
}

function readCriteria(form) {
  const data = formData(form);
  const next = {
    ...criteria, gradeMin: Number(data.get('gradeMin')), gradeMax: Number(data.get('gradeMax')), hand: data.get('hand'),
    weights: Object.fromEntries(ratingFields.map(([key]) => [key, Number(data.get(key))])),
  };
  const count = data.get('maxResults');
  if (count !== '') next.maxResults = Number(count);
  else if (criteria.maxResults !== undefined) next.maxResults = null;
  for (const [key] of filterFields) {
    if (data.get(key) === '') delete next[key];
    else next[key] = Number(data.get(key));
  }
  if (data.get('clearUnsupported')) {
    delete next.unsupportedPosition;
    delete next.unsupportedLevel;
    delete next.unavailableMetrics;
  }
  return next;
}

function loadAnalysis() {
  analysisModule ??= import('/scoutline/video-analysis.mjs').catch((error) => {
    analysisModule = undefined;
    throw error;
  });
  return analysisModule;
}

async function refreshSearchResults() {
  const [example, refreshed] = await Promise.all([
    api('/api/search', { method: 'POST', payload: { query: EXAMPLE, ai: false } }),
    criteria && api('/api/search', { method: 'POST', payload: { query: interpretedQuery, criteria } }),
  ]);
  exampleResults = example.results;
  if (refreshed) ({ results, eligibleCount } = refreshed);
}

async function analyze({ file, playerId }) {
  const { analyzeVideo, DEMO_VIDEO, prepareDemoAnalysis } = await loadAnalysis();
  let video = DEMO_VIDEO;
  let objectUrl;
  try {
    if (file) {
      if (file.size > model.maxUpload) throw new Error('35MB 이하 영상을 선택해 주세요.');
      if (!file.size) throw new Error('비어 있는 영상 파일입니다.');
      objectUrl = URL.createObjectURL(file);
      video = { title: file.name };
    }
    const result = await analyzeVideo(objectUrl || video.url, {
      onProgress(value) {
        const progress = document.querySelector('#analysis-progress');
        if (progress) progress.textContent = `분석 중 · ${value}%`;
      },
    });
    if (!file) demoPlaybackUrl = await prepareDemoAnalysis();
    if (file) {
      const uploaded = await api('/api/uploads', { method: 'POST', body: file });
      video = { ...video, ...uploaded };
    }
    const before = new Set(model.reports.map(({ id }) => id));
    updateModel(await api('/api/analysis', { method: 'PUT', payload: { playerId, video, result } }));
    const { count, reportId } = newReports(before, 'analysis');
    analysisInfo = {
      playerId,
      reportId,
      message: count ? `분석 근거를 담은 리포트 ${count}건을 생성했습니다.`
        : activeDemand() ? '선수 프로필에 분석 결과를 저장했습니다.'
          : '리포트를 받으려면 추천 조건을 저장하세요.',
    };
    await refreshSearchResults();
    if (route()[0] === 'analysis' && route()[1] && route()[1] !== playerId) {
      focusAfterNavigation = '#analysis-complete';
      location.hash = `analysis/${playerId}`;
    }
    announce(analysisInfo.message);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function readReview(form) {
  const { playerId, analysisRevision, reviewRevision } = form.dataset;
  const clips = Array.from(form.querySelectorAll('[data-review-clip]'), (row) => ({
    active: row.querySelector('[data-clip-toggle]').getAttribute('aria-pressed') !== 'true',
    start: Number(row.querySelector('[name="clip-start"]').value),
    end: Number(row.querySelector('[name="clip-end"]').value),
  }));
  return { playerId, analysisRevision, reviewRevision: reviewRevision || null, clips, note: form.elements.note.value };
}

view.addEventListener('input', (event) => {
  if (event.target.matches('#query-form textarea')) query = event.target.value;
  if (event.target.matches('#upload-form select')) uploadPlayer = event.target.value;
  const reviewForm = event.target.closest('#video-review-form');
  if (reviewForm) {
    reviewDraft = readReview(reviewForm);
  }
});

view.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  if (form.id === 'query-form') {
    void runAction('query', () => search(data.get('query').trim()));
  } else if (form.id === 'criteria-form') {
    const intent = event.submitter?.value;
    const next = readCriteria(form);
    void runAction('criteria', async () => {
      if (query.trim() !== interpretedQuery) throw new Error('바뀐 조건으로 다시 검색해 주세요.');
      await search(query, next);
      if (intent === 'save') {
        const saved = await api('/api/demands', { method: 'POST', payload: { query, criteria } });
        updateModel(saved.state);
        announce('조건을 저장했습니다.');
        focusAfterNavigation = '#saved-demand-status';
        location.hash = 'dashboard';
      }
    });
  } else if (form.id === 'upload-form') {
    void runAction('analysis', () => analyze({ file: data.get('video'), playerId: data.get('playerId') }));
  } else if (form.id === 'video-review-form') {
    reviewDraft = readReview(form);
    void runAction('review', async () => {
      const { playerId } = reviewDraft;
      const before = new Set(model.reports.map(({ id }) => id));
      updateModel(await api('/api/analysis/review', { method: 'PUT', payload: reviewDraft }));
      const { reportId } = newReports(before, 'review');
      const revision = model.analysisReviews?.[playerId]?.revision;
      if (reportId || reviewFeedback.get(playerId)?.revision !== revision) {
        reviewFeedback.set(playerId, { revision, reportId });
      }
      reviewDraft = undefined;
      await refreshSearchResults();
      announce('검수를 저장했습니다.');
    });
  } else if (form.id === 'mail-settings') {
    void runAction('mail', async () => {
      const saved = await api('/api/settings', { method: 'PUT', payload: { email: data.get('email'), enabled: data.has('enabled') } });
      Object.assign(model, saved);
      announce('설정을 저장했습니다.');
    });
  }
});

const clipStops = new WeakMap();
async function playClip(button) {
  const video = button.closest('[data-video-evidence]').querySelector('video');
  const existing = clipStops.get(video);
  if (existing) video.removeEventListener('timeupdate', existing);
  if (video.readyState < 1) {
    await new Promise((resolve, reject) => {
      video.addEventListener('loadedmetadata', resolve, { once: true });
      video.addEventListener('error', reject, { once: true });
      video.load();
    });
  }
  const end = Number(button.dataset.clipEnd);
  const stop = () => {
    if (video.currentTime < end) return;
    video.pause();
    video.removeEventListener('timeupdate', stop);
    clipStops.delete(video);
  };
  video.currentTime = Number(button.dataset.clipStart);
  video.addEventListener('timeupdate', stop);
  clipStops.set(video, stop);
  await video.play();
}

view.addEventListener('click', (event) => {
  const control = event.target.closest('button');
  if (!control || busy) return;
  const data = control.dataset;
  if (data.watch) {
    void runAction('watch', async () => {
      const saved = !model.watchlist.includes(data.watch);
      const response = await api('/api/watchlist', { method: 'PUT', payload: { playerId: data.watch, saved } });
      model.watchlist = response.watchlist;
      announce(saved ? '관심 선수에 저장했습니다.' : '관심 선수를 해제했습니다.');
    });
  } else if (data.choice !== undefined) {
    control.form.querySelectorAll(`button[data-choice][name="${CSS.escape(control.name)}"]`).forEach((choice) => {
      choice.setAttribute('aria-pressed', String(choice === control));
    });
  } else if (data.formToggle !== undefined) {
    control.setAttribute('aria-pressed', String(control.getAttribute('aria-pressed') !== 'true'));
  } else if (data.clipToggle !== undefined) {
    const row = control.closest('[data-review-clip]');
    const excluded = control.getAttribute('aria-pressed') !== 'true';
    control.setAttribute('aria-pressed', String(excluded));
    control.textContent = excluded ? '제외 해제' : '근거에서 제외';
    row.querySelectorAll('input[type="number"]').forEach((input) => { input.disabled = excluded; });
    reviewDraft = readReview(control.form);
  } else if (data.example !== undefined) {
    void runAction('query', () => search(data.example === 'default' ? EXAMPLE : ALTERNATIVES[Number(data.example)]));
  } else if (data.shareSearch !== undefined) {
    void copySearch(control.form);
  } else if (data.demoAnalysis !== undefined) {
    void runAction('analysis', () => analyze({ playerId: DEMO_PLAYER }));
  } else if (data.reviewToggle !== undefined) {
    const panel = control.closest('.review').querySelector('#video-review');
    panel.hidden = !panel.hidden;
    control.setAttribute('aria-expanded', String(!panel.hidden));
  } else if (data.clipStart) {
    playClip(control).catch(() => announce('영상 재생을 시작할 수 없습니다.'));
  } else if (data.demand) {
    void runAction('demand', async () => {
      const saved = await api('/api/demands', { method: 'POST', payload: { activateId: data.demand } });
      updateModel(saved.state);
      announce('추천 조건을 적용했습니다.');
    });
  } else if (data.send) {
    void runAction('mail', async () => {
      updateModel(await api('/api/reports/send', { method: 'POST', payload: { id: data.send } }));
      announce('리포트 발송을 요청했습니다.');
    });
  }
});

document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  view.focus();
});

window.addEventListener('hashchange', () => {
  errorMessage = '';
  reviewDraft = undefined;
  render();
  const shared = sharedSearch();
  if (model && shared) void runAction('query', () => openSharedSearch(shared));
  const target = focusAfterNavigation && view.querySelector(focusAfterNavigation);
  focusAfterNavigation = undefined;
  window.scrollTo(0, 0);
  if (target) target.focus();
  else view.focus({ preventScroll: true });
});

async function boot() {
  try {
    const [state, example] = await Promise.all([api('/api/state'), api('/api/search', { method: 'POST', payload: { query: EXAMPLE, ai: false } })]);
    updateModel(state);
    exampleResults = example.results;
    query = EXAMPLE;
    const shared = sharedSearch();
    if (shared) await openSharedSearch(shared);
    render();
  } catch (error) {
    view.innerHTML = empty('연결할 수 없습니다.', escape(error.message));
  }
}

void boot();
