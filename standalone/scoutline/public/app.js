const DEMO_PLAYER = 'p01';
const EXAMPLE = '고교 2학년 이하의 우완 투수 중 제구력과 탈삼진 능력이 우수하고 안정적인 투구폼을 가진 투수 3명을 추천해 주세요.';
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
let analysisModule;
let demoPlaybackUrl;
let reviewDraft;
let shareLink = '';
let interpretation = null;
let brief = null;
let briefStatus = '';
let briefToken = 0;

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const handLabel = (hand) => ({ right: '우완', left: '좌완' })[hand] || '전체';
const playerLink = (id) => `#player/${encodeURIComponent(id)}`;
const date = (value) => value ? new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(value)) : '';
const number = (value, digits = 0) => typeof value === 'number' ? value.toFixed(digits) : '–';
const timestamp = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${(value % 60).toFixed(2).padStart(5, '0')}`;
const mailStatus = (report) => model.publicDemo && report.status === 'sent'
  ? '테스트 SMTP 수신 완료' : MAIL_STATUS[report.status];
const reportTitle = (report) => ({
  demand: '최초 맞춤 추천', analysis: '영상 분석 후 추천 갱신', review: '영상 검수 후 추천 갱신',
})[report.trigger];

function route() {
  const [page, id] = location.hash.slice(1).split('/');
  return [page in TITLES ? page : 'dashboard', id];
}

async function api(url, options = {}) {
  const { payload, ...request } = options;
  if (payload !== undefined) {
    request.body = JSON.stringify(payload);
    request.headers = { 'Content-Type': 'application/json', ...request.headers };
  }
  const response = await fetch(url, request);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하는 중 문제가 발생했습니다.');
  return data;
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
            announce('메일 발송 상태가 갱신되었습니다.');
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

function pageIntro(title, description, action = '') {
  return `<header class="page-intro"><div><h1 class="page-heading">${title}</h1><p class="page-description">${description}</p></div>${action}</header>`;
}

function section(title, description = '', action = '') {
  return `<header class="section-head"><div><h2 class="section-title">${title}</h2>${description ? `<p class="section-caption">${description}</p>` : ''}</div>${action}</header>`;
}

function empty(title, description, action = '') {
  return `<div class="empty-state"><strong>${title}</strong><p>${description}</p>${action}</div>`;
}

function errors() {
  return errorMessage ? `<p class="error" role="alert">${escape(errorMessage)}</p>` : '';
}

function watchButton(player) {
  const saved = model.watchlist.includes(player.id);
  const label = saved ? '저장됨' : '저장';
  return button(label, `type="button" data-watch="${escape(player.id)}" aria-pressed="${saved}" aria-label="${escape(player.name)} 관심 선수 ${saved ? '해제' : '저장'}"`, saved ? 'secondary' : 'ghost');
}

function avatar(player) {
  return `<span class="player-avatar avatar-${(player.number || 0) % 4}" aria-hidden="true">${escape(String(player.number ?? '–').padStart(2, '0'))}</span>`;
}

function playerTable(rows, scored = true) {
  return `<div class="table-wrap"><table class="data-table"><thead><tr>
    <th scope="col">선수</th><th scope="col">유형</th><th scope="col">ERA</th><th scope="col">탈삼진율</th><th scope="col">볼넷 비율</th>
    ${scored ? '<th scope="col">조건 적합도</th>' : '<th scope="col">영상 분석</th>'}<th scope="col"><span class="visually-hidden">관심 선수</span></th>
    </tr></thead><tbody>${rows.map(({ player, score, coverage }) => `<tr>
    <td><div class="player-cell">${avatar(player)}<div><a class="player-name" href="${playerLink(player.id)}">${escape(player.name)}</a><small>${escape(player.school)} · ${player.grade}학년${player.fictional ? '' : ' · <span class="badge badge-blue">KBSA 실제</span>'}</small></div></div></td>
    <td><span class="badge badge-muted">${handLabel(player.hand)} 투수</span></td>
    <td>${number(player.records.era, 2)}</td><td>${number(player.records.strikeoutRate, 1)}%</td><td>${number(player.records.walkRate, 1)}%</td>
    <td>${scored ? `<span class="score">${score === null ? '미측정' : `${score}<small>점</small>`}</span>${coverage === null ? '' : `<small class="table-note">근거 ${coverage}%</small>`}` : player.analysis ? '<span class="badge badge-green">분석 완료</span>' : '<span class="muted">영상 없음</span>'}</td>
    <td class="table-actions">${watchButton(player)}</td></tr>`).join('')}</tbody></table></div>`;
}

function statCard(label, value, suffix, meta, icon, flavor) {
  return `<article class="stat-card"><span class="stat-icon ${flavor}" aria-hidden="true">${icon}</span><p class="stat-label">${label}</p><p class="stat-value">${value}<small>${suffix}</small></p><p class="stat-meta">${meta}</p></article>`;
}

function activeDemand() {
  return model.demands.find(({ id }) => id === model.activeDemandId);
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
        <p class="hero-kicker"><span aria-hidden="true"></span>고교 투수 스카우팅</p>
        <h1 class="hero-title">다음 마운드를<br>지킬 선수를 찾으세요.</h1>
        <p class="hero-copy">원하는 투수 유형을 입력하고, 경기 기록과 투구 영상으로 추천 근거를 확인하세요.</p>
        <div class="hero-actions">${link('예시 데이터로 체험하기 <span aria-hidden="true">↗</span>', '#search', 'primary')}${link('데모 영상 분석', '#analysis', 'secondary')}</div>
      </div>
      <div class="field-art" aria-hidden="true"><span class="field-grid"></span><span class="field-diamond"></span><span class="field-base field-base-1"></span><span class="field-base field-base-2"></span><span class="field-base field-base-3"></span><span class="field-mound"></span><span class="field-trajectory"></span><span class="field-point field-point-1"></span><span class="field-point field-point-2"></span></div>
    </section>
    <section class="stats-grid" aria-label="스카우팅 현황">
      ${statCard('선수 데이터', model.players.length, '명', `KBSA 실제 ${model.players.filter((player) => !player.fictional).length}명 · 가상 ${model.players.filter((player) => player.fictional).length}명`, '◎', 'stat-green')}
      ${statCard('등록 수요', model.demands.length, '건', '저장된 추천 조건', '◫', 'stat-blue')}
      ${statCard('영상 분석 완료', analyses.length, '건', '근거 영상이 있는 선수', '▷', 'stat-purple')}
      ${statCard('관심 선수', model.watchlist.length, '명', '저장한 후보', '☆', 'stat-gold')}
    </section>
    ${section(demand ? '맞춤 추천 선수' : '맞춤 추천 미리보기', demand ? [escape(demand.query), recommendationSummary].filter(Boolean).join(' · ') : '고교 2학년 이하 우완 투수 · 제구력과 탈삼진 능력 중심', link('선수 탐색 →', '#search', 'ghost'))}
    <section class="panel panel-table">${displayedPlayers.length ? playerTable(displayedPlayers) : empty(emptySelection(requested), '선수 탐색에서 추천 인원과 필수 조건을 조정할 수 있습니다.', link('조건 조정', '#search'))}</section>
    <div class="panels-grid">
      <section class="panel stack">
        ${section('등록 수요', '', link('수요 등록', '#search', 'ghost'))}
        ${model.demands.length ? `<ul class="activity-list">${model.demands.map((item) => `<li class="activity-item"><span>${escape(item.query)}</span>${item.id === demand?.id ? '<span class="badge badge-green">현재 적용</span>' : button('보기', `type="button" data-demand="${item.id}"`, 'ghost')}</li>`).join('')}</ul>` : empty('저장된 수요가 없습니다.', '검색 결과에서 조건을 저장하면 영상 분석이 끝날 때마다 후보를 다시 평가합니다.')}
      </section>
      <section class="panel stack">
        ${section('최근 추천 활동', '', link('메일 기록', '#mailing', 'ghost'))}
        ${model.reports.length ? `<ul class="activity-list">${model.reports.slice(0, 4).map((report) => `<li class="activity-item"><a href="#mailing/${report.id}">${reportTitle(report)}<small>${date(report.createdAt)}</small></a><span class="badge badge-muted">${mailStatus(report)}</span></li>`).join('')}</ul>` : empty('아직 추천 기록이 없습니다.', '수요를 저장하면 첫 추천 리포트가 생성됩니다.')}
      </section>
    </div>`;
}

const ratingFields = [['control', '제구력'], ['strikeouts', '탈삼진 능력'], ['mechanics', '투구 동작 일관성']];
const filterFields = [['minStrikeouts', '최소 탈삼진 (개)', 300], ['minStrikeoutRate', '최소 탈삼진율 (%)', 100], ['maxWalkRate', '최대 볼넷 비율 (%)', 100], ['maxEra', '최대 ERA', 99], ['minInnings', '최소 투구 이닝', 300]];

function numericField(name, label, value, max = 100) {
  return `<label class="field"><span class="field-label">${label}</span><input type="number" name="${name}" min="0" max="${max}" step="any" value="${escape(value)}" placeholder="${value === undefined ? '제한 없음' : escape(label)}"></label>`;
}

function choiceField(name, label, selected, choices) {
  return `<fieldset class="choice-field">
    <legend class="field-label">${label}</legend>
    <div class="choice-buttons">${choices.map(([value, caption]) => button(
      caption, `type="button" name="${name}" value="${value}" data-choice aria-pressed="${value === selected}"`, 'small',
    )).join('')}</div>
  </fieldset>`;
}

function formToggle(name, label, enabled) {
  return button(label, `type="button" name="${name}" data-form-toggle aria-pressed="${Boolean(enabled)}"`, 'secondary');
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
    conditions.unsupportedLevel ? '고교 이외 학령 또는 지원하지 않는 학년' : '',
    ...(conditions.unavailableMetrics || []),
  ].filter(Boolean);
  const extraFilters = filterFields.some(([key]) => conditions[key] !== undefined);
  const grades = [1, 2, 3].map((grade) => [grade, `${grade}학년`]);
  return `<form class="panel stack" id="criteria-form">
    ${section('검색 조건', `해석한 문장 · ${escape(interpretedQuery)}`)}
    ${interpretationNote()}
    ${unsupported.length ? `<div class="inline-actions notice"><span>${escape(unsupported.join(', '))} 조건은 지원하지 않습니다.</span>${formToggle('clearUnsupported', '지원하지 않는 조건 제외', false)}</div>` : ''}
    <div class="form-grid grid-3">
      ${choiceField('gradeMin', '최소 학년', conditions.gradeMin, grades)}
      ${choiceField('gradeMax', '최대 학년', conditions.gradeMax, grades)}
      ${choiceField('hand', '투구 손', conditions.hand, ['any', 'right', 'left'].map((hand) => [hand, handLabel(hand)]))}
    </div>
    <label class="field"><span class="field-label">추천 인원</span><input type="number" name="maxResults" min="0" step="1" placeholder="제한 없음" value="${escape(conditions.maxResults)}"></label>
    <div class="form-grid grid-3">${ratingFields.map(([key, label]) => numericField(key, `${label} 가중치`, conditions.weights[key])).join('')}</div>
    <div class="stack record-filters">
      ${button('경기 기록 조건', `type="button" data-toggle-filters aria-controls="record-filters" aria-expanded="${extraFilters}"`, 'ghost')}
      <div id="record-filters" class="form-grid grid-3 filters-form" ${extraFilters ? '' : 'hidden'}>${filterFields.map(([key, label, max]) => numericField(key, label, conditions[key], max)).join('')}</div>
    </div>
    <div class="inline-actions">
      ${button('조건 적용', 'type="submit" name="intent" value="apply"', 'secondary')}
      ${button('추천 수요 저장', 'type="submit" name="intent" value="save"')}
      ${button('조건 공유', 'type="button" data-share-search', 'ghost')}
    </div>
    <label class="field" id="shared-link" hidden><span class="field-label">검색 조건 링크</span><input readonly placeholder="공유할 검색 조건 링크"></label>
  </form>`;
}

function searchPage() {
  return `
    ${pageIntro('선수 탐색', '찾고 싶은 투수의 조건을 문장으로 입력하세요. 원하는 조건을 수정한 뒤 추천 수요로 저장할 수 있습니다.')}
    <form id="query-form" class="panel stack">
      <label class="field"><span class="field-label">어떤 투수를 찾고 있나요?</span><textarea name="query" rows="3" maxlength="500" required placeholder="${escape(EXAMPLE)}">${escape(query)}</textarea></label>
      <div class="inline-actions">${button(busy === 'query' ? '조건 해석 중…' : '조건 해석 및 검색', 'type="submit"')} ${button('예시 적용', 'type="button" data-example="default"', 'ghost')}</div>
      <div class="inline-actions examples">${ALTERNATIVES.map((example, index) => button(escape(example), `type="button" data-example="${index}"`, 'ghost')).join('')}</div>
    </form>
    ${errors()}
    ${criteria ? criteriaEditor(criteria) : ''}
    ${criteria ? `<section class="stack">
      ${section(`검색 결과 <span class="result-count">${results.length}명</span>`, [selectionCount(criteria.maxResults, eligibleCount), '조건 적합도는 측정된 근거를 사용합니다. 근거 비율은 선호 가중치 중 측정값이 있는 비율입니다.'].filter(Boolean).join(' · '))}
      <div class="panel panel-table">${results.length ? playerTable(results) : empty(emptySelection(criteria.maxResults), '검색 조건을 수정하고 다시 적용해 주세요.')}</div>
    </section>
    ${briefPanel()}` : ''}`;
}

function metric(label, value, unit = '') {
  return `<div class="metric"><dt>${label}</dt><dd>${value}<small>${unit}</small></dd></div>`;
}

function reviewForm(player, analysis) {
  const original = model.analyses[player.id];
  if (!original) return '';
  const draft = reviewDraft?.playerId === player.id && reviewDraft.analysisRevision === original.revision ? reviewDraft : null;
  const review = analysis.review;
  const edits = draft || review;
  const label = review ? '검수 다시 열기' : '영상 근거 검수';
  return `<div class="stack review">
    <div class="inline-actions">
      <span class="badge ${review ? 'badge-green' : 'badge-amber'}">${review ? '검수 완료' : '검수 대기'}</span>
      ${button(label, `type="button" data-review-toggle aria-controls="video-review" aria-expanded="${Boolean(draft)}"`, 'secondary')}
    </div>
    ${review ? `<p class="muted">${date(review.reviewedAt)} · 채택 ${analysis.clips.length}구간 · 제외 ${review.excludedCount}구간</p>` : ''}
    ${review?.note ? `<p class="notice"><strong>스카우트 검수 메모</strong> · ${escape(review.note)}</p>` : ''}
    <section id="video-review" class="stack" ${draft ? '' : 'hidden'}>
      <form id="video-review-form" class="stack" data-player-id="${escape(player.id)}" data-analysis-revision="${escape(original.revision)}" data-review-revision="${escape(review?.revision)}">
        <p class="muted">AI 원본을 재생한 뒤 구간을 수정하거나 제외하세요. 저장하면 해당 선수의 추천 근거와 리포트에 반영됩니다.</p>
        ${original.clips.map((clip, index) => {
          const candidate = edits?.clips[index] ?? { ...clip, active: true };
          return `<fieldset class="stack" data-review-clip>
            <legend>투구 구간 ${index + 1}</legend>
            <div class="inline-actions">
              <span class="muted">AI 원본 ${timestamp(clip.start)} – ${timestamp(clip.end)}</span>
              ${button('AI 원본 재생', `type="button" data-clip-start="${clip.start}" data-clip-end="${clip.end}"`, 'ghost')}
            </div>
            <div class="form-grid">
              <label class="field"><span class="field-label">시작(초)</span><input name="clip-start" type="number" step="0.01" min="0" max="${original.duration}" value="${candidate.start}" placeholder="시작 초" required ${candidate.active ? '' : 'disabled'}></label>
              <label class="field"><span class="field-label">종료(초)</span><input name="clip-end" type="number" step="0.01" min="0.01" max="${original.duration}" value="${candidate.end}" placeholder="종료 초" required ${candidate.active ? '' : 'disabled'}></label>
            </div>
            ${formToggle('clip-excluded', '추천 근거에서 제외', !candidate.active)}
          </fieldset>`;
        }).join('')}
        ${original.clips.length ? '' : '<p class="muted">AI가 찾은 구간이 없습니다. 영상 확인 결과를 메모로 남길 수 있습니다.</p>'}
        <label class="field"><span class="field-label">스카우트 메모</span><textarea name="note" maxlength="600" rows="2" placeholder="보정하거나 제외한 이유를 입력하세요">${escape(edits?.note)}</textarea></label>
        <div class="inline-actions">${button('검수 확정 및 반영', 'type="submit"')}</div>
      </form>
    </section>
  </div>`;
}

function evidence(player, analysis) {
  if (!analysis) return empty('분석 영상이 없습니다.', '투구 영상을 분석하면 원본 영상에서 근거 장면을 재생할 수 있습니다.', link('영상 분석', `#analysis/${player.id}`));
  const video = analysis.video;
  return `<div class="stack" data-video-evidence>
    ${video.demo ? '<p class="notice">공개 시연 영상입니다. 영상 속 투수와 샘플 프로필의 선수는 별개입니다.</p>' : ''}
    <div class="grid-2 evidence-grid">
      <div class="stack">
        <video class="video-player" id="evidence-video" controls playsinline preload="metadata" src="${escape(video.demo && demoPlaybackUrl ? demoPlaybackUrl : video.url)}"></video>
        <div><strong>${escape(video.title)}</strong>${video.credit ? `<p class="muted">${escape(video.credit)} · ${escape(video.license)} ${video.sourceUrl ? `· <a href="${escape(video.sourceUrl)}" rel="noreferrer">원본 출처</a>` : ''}</p>` : ''}</div>
      </div>
      <div class="stack">
        <div><span class="badge badge-green">${escape(analysis.method)}</span><p>${escape(analysis.summary)}</p></div>
        ${analysis.clips.length ? `<ul class="clip-list">${analysis.clips.map((clip) => `<li><button class="clip-button" type="button" data-clip-start="${clip.start}" data-clip-end="${clip.end}"><span><strong>${escape(clip.label)}</strong><small>${escape(clip.observation)}</small></span><time>${timestamp(clip.start)} – ${timestamp(clip.end)}</time></button></li>`).join('')}</ul>` : '<p class="muted">추천에 반영할 투구 근거가 없습니다.</p>'}
        ${analysis.observations.length ? `<ul class="reason-list">${analysis.observations.map((observation) => `<li>${escape(observation)}</li>`).join('')}</ul>` : ''}
        <dl class="metric-grid">${metric('동작 일관성', analysis.mechanicsScore === null ? '미측정' : analysis.mechanicsScore, analysis.mechanicsScore === null ? '' : '/100')}</dl>
      </div>
    </div>
    ${analysis.limitations.length ? `<div class="notice"><strong>분석 한계</strong><ul class="reason-list">${analysis.limitations.map((limitation) => `<li>${escape(limitation)}</li>`).join('')}</ul></div>` : ''}
    ${reviewForm(player, analysis)}
  </div>`;
}

const broadcastTime = (seconds) => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  .map((part, index) => (index ? String(part).padStart(2, '0') : String(part))).join(':');
const BROADCAST_RESULT = { K: '삼진', BB: '볼넷', HIT: '안타', OUT: '범타', ROE: '실책 출루', SAC: '희생번트' };

function broadcastEvidence(broadcast) {
  return `<section class="panel stack" data-broadcast-evidence>
      ${section('경기 중계 근거', `${escape(broadcast.date)} · ${escape(broadcast.title)} · ${escape(broadcast.credit)}`, '<span class="badge badge-blue">공식 중계</span>')}
      <ul class="clip-list">${broadcast.clips.map((clip) => `<li><a class="clip-button" href="${escape(clip.url)}" rel="noreferrer"><span><strong>${escape(clip.label)}</strong><small>${escape(clip.situation)} · ${BROADCAST_RESULT[clip.result] ?? ''}</small></span><time>${broadcastTime(clip.time)}</time></a></li>`).join('')}</ul>
      <p class="muted">중계 화면의 점수판으로 확인한 타석 시작 시점입니다. 유튜브에서 그 장면부터 재생됩니다.</p>
    </section>`;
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

function playerPage(id) {
  const player = model.players.find((candidate) => candidate.id === id);
  if (!player) return empty('선수를 찾을 수 없습니다.', '검색 결과를 다시 확인해 주세요.', link('선수 탐색', '#search'));
  const match = (route()[0] === 'player' && results.find((item) => item.player.id === id)) ||
    model.recommendations.find((item) => item.player.id === id) || exampleResults.find((item) => item.player.id === id);
  const { records } = player;
  const remainder = records.inningsOuts % 3;
  const innings = `${Math.floor(records.inningsOuts / 3)}${remainder ? ` ${remainder}/3` : ''}`;
  return `
    ${pageIntro(player.name, `${escape(player.school)} · ${player.grade}학년 · ${escape(player.region)} · ${handLabel(player.hand)} 투수${player.kbsa ? ` · ${player.kbsa.height}cm / ${player.kbsa.weight}kg` : ''}`, watchButton(player))}
    ${errors()}
    <section class="panel stack">
      ${section('시즌 경기 기록', escape(player.source), player.fictional ? '<span class="badge badge-muted">샘플 기록</span>' : `<a class="badge badge-blue" href="${escape(player.kbsa.profileUrl)}" rel="noreferrer">KBSA 공식 기록</a>`)}
      <dl class="metric-grid">${metric('평균자책점', number(records.era, 2))}${metric('WHIP', number(records.whip, 2))}${metric('투구 이닝', innings)}${metric('탈삼진', number(records.strikeouts), '개')}${metric('탈삼진율', number(records.strikeoutRate, 1), '%')}${metric('볼넷 비율', number(records.walkRate, 1), '%')}</dl>
    </section>
    ${playerBrief(id)}
    ${match ? `<section class="panel stack">
      ${section('추천 근거', '선수 검색에 적용한 조건과 측정값입니다.', `<span class="score">${match.score === null ? '미측정' : `${match.score}점`}</span>`)}
      <ul class="reason-list">${[...match.reasons, ...match.missing].map((reason) => `<li>${escape(reason)}</li>`).join('')}</ul>
    </section>` : ''}
    ${player.broadcast ? broadcastEvidence(player.broadcast) : ''}
    <section class="panel stack">
      ${section('투구 영상과 분석 결과', '타임스탬프를 선택해 근거 장면을 확인하세요.')}
      ${evidence(player, player.analysis)}
    </section>`;
}

function analysisPage(id) {
  const demoAnalysis = model.analyses[DEMO_PLAYER];
  const latestPlayer = model.players.find((player) => player.id === (id || analysisInfo?.playerId || DEMO_PLAYER));
  return `
    ${pageIntro('영상 분석', '영상에서 투구 동작 구간과 관찰 근거를 추출하고 프로필에 반영합니다.')}
    <div class="panels-grid">
      <section class="panel stack">
        ${section('시연 영상', '등록된 공개 투구 영상으로 영상 분석을 체험하세요.', '<span class="badge badge-green">영상 준비됨</span>')}
        <video class="video-player" aria-label="시연 투구 영상" controls playsinline preload="${model.publicDemo ? 'none' : 'metadata'}" src="${escape(demoPlaybackUrl || '/media/pitching-demo.webm')}"></video>
        <div class="inline-actions">${button(busy === 'analysis' ? '영상 분석 중…' : demoAnalysis?.video.demo ? '시연 영상 다시 분석' : '시연 영상 분석 실행', 'type="button" data-demo-analysis')}${demoAnalysis?.video.demo ? link('선수 프로필', playerLink(DEMO_PLAYER), 'ghost') : ''}</div>
      </section>
      <section class="panel stack">${section('시연 분석 범위', '등록된 공개 투구 영상과 가상 선수 기록을 사용합니다.')}</section>
    </div>
    ${errors()}
    <div id="analysis-progress" class="notice" role="status" ${busy === 'analysis' ? '' : 'hidden'}>영상 분석을 준비하고 있습니다.</div>
    ${latestPlayer?.analysis ? `<section class="panel stack">${section(`${escape(latestPlayer.name)} · 투구 분석`, `${date(latestPlayer.analysis.analyzedAt)} 저장`, link('선수 프로필', playerLink(latestPlayer.id), 'ghost'))}${evidence(latestPlayer, latestPlayer.analysis)}</section>` : ''}
    ${analysisInfo ? `<p class="notice" role="status">${escape(analysisInfo.message)} <a href="#mailing">추천 메일 확인 →</a></p>` : ''}`;
}

function watchlistPage() {
  const saved = model.watchlist.map((id) => model.players.find((item) => item.id === id)).filter(Boolean);
  return `
    ${pageIntro('관심 선수', `검토를 위해 저장한 선수 ${saved.length}명입니다.`, link('선수 탐색', '#search'))}
    ${errors()}
    <div class="panel panel-table">${saved.length ? playerTable(saved.map((player) => ({ player })), false) : empty('저장한 선수가 없습니다.', '선수 탐색에서 관심 있는 투수를 저장할 수 있습니다.', link('선수 탐색', '#search', 'primary'))}</div>`;
}

function mailingPage(id) {
  const activeReport = model.reports.find((item) => item.id === id) || model.reports[0];
  const settings = model.settings;
  return `
    ${pageIntro('추천 메일', '등록 수요와 신규 영상 분석에 따른 추천 리포트를 확인하세요.')}
    ${errors()}
    <div class="panels-grid">
      ${model.publicDemo ? `<section class="panel stack">${section('시연 수신함', '추천 리포트를 서버의 테스트 SMTP 수신함에 자동 전달합니다.', '<span class="badge badge-green">테스트 SMTP</span>')}</section>` : `<form class="panel stack" id="mail-settings">
        ${section('수신 설정', model.mailConfigured ? '새 추천이 생성되면 저장한 주소로 리포트를 보냅니다.' : 'SMTP 설정이 연결되면 리포트를 발송할 수 있습니다.', `<span class="badge ${model.mailConfigured ? 'badge-green' : 'badge-muted'}">${model.mailConfigured ? 'SMTP 연결됨' : 'SMTP 설정 필요'}</span>`)}
        <label class="field"><span class="field-label">수신 이메일</span><input type="email" name="email" maxlength="254" value="${escape(settings.email)}" placeholder="scout@example.com" autocomplete="email"></label>
        ${formToggle('enabled', '신규 추천 리포트 자동 수신', settings.enabled)}
        ${button('수신 설정 저장', 'type="submit"')}
      </form>`}
      <section class="panel stack">
        ${section('리포트 기록', `${model.reports.length}건`)}
        ${model.reports.length ? `<ul class="activity-list report-list">${model.reports.map((report) => `<li class="activity-item"><a href="#mailing/${report.id}" ${report.id === activeReport?.id ? 'aria-current="true"' : ''}>${reportTitle(report)}<small>${date(report.createdAt)} · ${report.playerCount}명</small></a><span class="badge ${report.status === 'sent' ? 'badge-green' : 'badge-muted'}">${mailStatus(report)}</span></li>`).join('')}</ul>` : empty('아직 기록이 없습니다.', '추천 수요를 저장하면 첫 리포트가 생성됩니다.')}
      </section>
    </div>
    ${activeReport ? `<section class="panel stack">
      ${section('메일 미리보기', activeReport.sentAt ? `${date(activeReport.sentAt)} ${mailStatus(activeReport)} · ${escape(activeReport.recipient)}` : escape(activeReport.subject), !model.publicDemo && model.mailConfigured && ['preview', 'failed'].includes(activeReport.status) ? button(activeReport.status === 'failed' ? '다시 발송' : '발송', `type="button" data-send="${activeReport.id}"`) : '')}
      ${activeReport.error ? `<p class="error">${escape(activeReport.error)}</p>` : ''}
      ${activeReport.testReceipt ? `<p class="muted" data-test-receipt>테스트 수신함 본문 일치 · 수신 확인값 ${escape(activeReport.testReceipt.slice(0, 12))}</p>` : ''}
      <pre class="report-body">${escape(activeReport.body)}</pre>
    </section>` : ''}`;
}

const pages = { dashboard, search: searchPage, player: playerPage, analysis: analysisPage, watchlist: watchlistPage, mailing: mailingPage };

function render() {
  if (!model) return;
  const [page, id] = route();
  document.title = `${TITLES[page]} · Scoutline`;
  document.querySelector('#page-title').textContent = TITLES[page];
  document.querySelectorAll('nav [data-view]').forEach((item) => {
    if (item.dataset.view === (page === 'player' ? 'search' : page)) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  view.innerHTML = pages[page](id);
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
    announce('검색 조건 링크를 복사했습니다.');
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
  if (data.has('clearUnsupported')) {
    delete next.unsupportedPosition;
    delete next.unsupportedLevel;
    delete next.unavailableMetrics;
  }
  return next;
}

function loadAnalysis() {
  analysisModule ??= import('/video-analysis.mjs').catch((error) => {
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

async function analyze() {
  const { analyzeVideo, DEMO_VIDEO, prepareDemoAnalysis } = await loadAnalysis();
  const result = await analyzeVideo(DEMO_VIDEO.url, {
    onProgress(value) {
      const progress = document.querySelector('#analysis-progress');
      if (progress) progress.textContent = `투구 동작 분석 중 · ${value}%`;
    },
  });
  demoPlaybackUrl = await prepareDemoAnalysis();
  const previousCount = model.reports.length;
  updateModel(await api('/api/analysis', { method: 'PUT', payload: { playerId: DEMO_PLAYER, video: DEMO_VIDEO, result } }));
  await refreshSearchResults();
  const reports = model.reports.length - previousCount;
  analysisInfo = {
    playerId: DEMO_PLAYER,
    message: reports ? `영상 분석을 저장했고, 추천 리포트 ${reports}건을 생성했습니다.` : '영상 분석을 선수 프로필에 저장했습니다.',
  };
  if (route()[0] === 'analysis' && route()[1] && route()[1] !== DEMO_PLAYER) location.hash = `analysis/${DEMO_PLAYER}`;
  announce(analysisInfo.message);
}

function readReview(form) {
  const { playerId, analysisRevision, reviewRevision } = form.dataset;
  const clips = Array.from(form.querySelectorAll('[data-review-clip]'), (row) => ({
    active: row.querySelector('[name="clip-excluded"]').getAttribute('aria-pressed') !== 'true',
    start: Number(row.querySelector('[name="clip-start"]').value),
    end: Number(row.querySelector('[name="clip-end"]').value),
  }));
  return { playerId, analysisRevision, reviewRevision: reviewRevision || null, clips, note: form.elements.note.value };
}

view.addEventListener('input', (event) => {
  if (event.target.matches('#query-form textarea')) query = event.target.value;
  const reviewForm = event.target.closest('#video-review-form');
  if (reviewForm) reviewDraft = readReview(reviewForm);
});

view.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const data = formData(form);
  if (form.id === 'query-form') {
    void runAction('query', () => search(data.get('query').trim()));
  } else if (form.id === 'criteria-form') {
    const intent = event.submitter?.value;
    const next = readCriteria(form);
    void runAction('criteria', async () => {
      if (query.trim() !== interpretedQuery) throw new Error('입력 문장이 변경되었습니다. 조건 해석 및 검색을 먼저 눌러 주세요.');
      await search(query, next);
      if (intent === 'save') {
        const saved = await api('/api/demands', { method: 'POST', payload: { query, criteria } });
        updateModel(saved.state);
        announce('추천 수요를 저장했습니다.');
        location.hash = 'dashboard';
      }
    });
  } else if (form.id === 'video-review-form') {
    reviewDraft = readReview(form);
    void runAction('review', async () => {
      updateModel(await api('/api/analysis/review', { method: 'PUT', payload: reviewDraft }));
      reviewDraft = undefined;
      await refreshSearchResults();
      announce('영상 검수를 저장하고 추천 근거에 반영했습니다.');
    });
  } else if (form.id === 'mail-settings') {
    void runAction('mail', async () => {
      const saved = await api('/api/settings', { method: 'PUT', payload: { email: data.get('email'), enabled: data.has('enabled') } });
      Object.assign(model, saved);
      announce('수신 설정을 저장했습니다.');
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
  if (data.choice !== undefined) {
    control.closest('.choice-field').querySelectorAll('[data-choice]').forEach((option) => {
      option.setAttribute('aria-pressed', String(option === control));
    });
  } else if (data.formToggle !== undefined) {
    const pressed = control.getAttribute('aria-pressed') !== 'true';
    control.setAttribute('aria-pressed', String(pressed));
    if (control.name === 'clip-excluded') {
      control.closest('[data-review-clip]').querySelectorAll('input[type="number"]').forEach((input) => {
        input.disabled = pressed;
      });
      reviewDraft = readReview(control.form);
    }
  } else if (data.toggleFilters !== undefined) {
    const panel = view.querySelector('#record-filters');
    panel.hidden = !panel.hidden;
    control.setAttribute('aria-expanded', String(!panel.hidden));
  } else if (data.watch) {
    void runAction('watch', async () => {
      const saved = !model.watchlist.includes(data.watch);
      const response = await api('/api/watchlist', { method: 'PUT', payload: { playerId: data.watch, saved } });
      model.watchlist = response.watchlist;
      announce(saved ? '관심 선수에 저장했습니다.' : '관심 선수에서 해제했습니다.');
    });
  } else if (data.example !== undefined) {
    void runAction('query', () => search(data.example === 'default' ? EXAMPLE : ALTERNATIVES[Number(data.example)]));
  } else if (data.shareSearch !== undefined) {
    void copySearch(control.form);
  } else if (data.demoAnalysis !== undefined) {
    void runAction('analysis', analyze);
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
      announce('추천 조건을 전환했습니다.');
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
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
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
    view.innerHTML = empty('워크스페이스에 연결할 수 없습니다.', escape(error.message));
  }
}

void boot();
