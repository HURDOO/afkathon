# AFKathon

DevFest AFKathon 2026 팀 프로젝트. 심사 기준과 기술 결정은 [docs/RUBRIC.md](docs/RUBRIC.md), 에이전트용 작업 규칙은 [AGENTS.md](AGENTS.md)에 있습니다.

## 시작하기

Node 24 이상과 pnpm이 필요합니다.

```bash
pnpm install
cp .env.example .env.local   # GEMINI_API_KEY 채우기 (키는 팀 채널에서 받기, 커밋 금지)
pnpm dev                     # http://localhost:3000
```

## 명령어

| 명령 | 설명 |
| --- | --- |
| `pnpm dev` | 개발 서버 |
| `pnpm lint` / `pnpm typecheck` | 정적 검사 |
| `pnpm build` | 프로덕션 빌드 |
| `pnpm test:e2e` | Playwright로 데스크톱·모바일 확인 (처음엔 `pnpm exec playwright install chromium`) |

배포된 URL을 테스트하려면 `E2E_BASE_URL=https://... pnpm test:e2e`를 쓰세요.

## 협업 규칙

- `main`에 직접 push하지 않습니다. `feat/<내용>` 브랜치를 만들고 PR을 올립니다.
- CI(lint, typecheck, build, e2e)가 통과해야 머지합니다.

## 구조

```
src/app/        페이지와 Route Handler
src/lib/gemini.ts  서버 전용 Gemini 클라이언트
e2e/            심사 로봇을 흉내 낸 Playwright 테스트
docs/RUBRIC.md  채점 루브릭과 기술 결정
```
