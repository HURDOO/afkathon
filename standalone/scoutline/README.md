# Scoutline

AFKATHON 기획안의 고교 투수 스카우팅 MVP입니다. 앱은 Next 앱의 `public/scoutline/`에 있고 `/scoutline` 주소로 엽니다. 패키지 설치나 모델 API 키 없이 브라우저에서 동작합니다.

```bash
pnpm dev   # http://localhost:3000/scoutline
```

## 구조

| 파일 | 역할 |
| --- | --- |
| `public/scoutline/index.html`, `app.js`, `*.css` | 화면 |
| `public/scoutline/local-api.mjs` | 서버판 API(`/api/state`, `/api/search`, `/api/demands`, `/api/watchlist`, `/api/analysis`, `/api/analysis/review`)를 브라우저 안에서 처리. 상태는 localStorage(`scoutline.demo.state.v1`) |
| `public/scoutline/lib/scouting.mjs` | 조건 해석과 추천 점수 (규칙 기반) |
| `public/scoutline/data/players.mjs` | 가상 선수 32명 |
| `public/scoutline/video-analysis.mjs`, `media/` | MoveNet 포즈 추정과 시연 영상 |

Vercel 서버리스에서는 서버 메모리 세션, 별도 포트의 SMTP, 디스크 저장을 쓸 수 없어서 이전의 Node 서버(`server.mjs`)와 테스트 SMTP를 브라우저 안 시연 API로 옮겼습니다. 파일 업로드와 수신 설정은 공개 시연 범위에서 제외합니다.

## 시연 순서

1. **예시 데이터로 체험하기 → 검색**으로 예시 문장을 실행합니다. 학년, 투구 손, 기록 기준과 선호 가중치를 수정할 수 있습니다.
2. **조건 저장**을 누르면 대시보드에 수요와 추천 선수 목록이 표시되고 첫 추천 리포트가 생성됩니다.
3. **영상 분석 → 영상 분석**을 선택합니다. 로컬 MoveNet 모델이 실제 영상에서 포즈를 추정하고, 동작 후보와 타임스탬프를 저장합니다. 타임스탬프를 선택하면 그 구간을 재생합니다.
4. 구간을 **검수**하면 원본을 보존하고 보정 근거를 추천과 새 리포트에 반영합니다.
5. **추천 메일**에서 리포트가 **시연 수신함 도착**으로 바뀌는 것을 확인합니다. 실제 메일은 보내지 않으며, 본문 SHA-256 확인값을 함께 표시합니다.

문장에 `3명` 또는 `세 명`을 입력하면 해당 인원까지 검색 결과와 메일에 표시합니다. 인원이 비어 있으면 검색은 전체 조건 충족 선수, 메일은 기본 상위 5명을 표시합니다.

## 검증

- `pnpm test:e2e`의 `e2e/scoutline.spec.ts`가 위 흐름 전체를 데스크톱·모바일로 확인합니다.
- `node --test standalone/scoutline/test/scouting-count.test.mjs`는 추천 인원 규칙을 확인합니다.
- `node standalone/scoutline/scripts/verify-review.mjs <앱 주소>`는 Chrome으로 흐름을 재현합니다(`CHROME_PATH` 지정). [동일 과제 비교 측정과 원자료](심사%20비교%20실측.md)

## 데이터와 분석 범위

- 제공된 선수 및 학교, 기록 32건은 가상 데이터입니다. 시즌 기록 기반 추천과 조건 해석은 규칙을 사용합니다. 적합도는 측정값이 있는 선호 조건으로 계산하며 근거 비율을 함께 표시합니다.
- Tim Peterson의 공개 투구 영상은 가상 프로필에서 영상 분석 흐름을 시연하는 데 사용합니다. 단일 투구 영상의 동작 일관성, 구속, 회전수는 미측정으로 표시합니다.
