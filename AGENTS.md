# AFKathon 팀 프로젝트

DevFest AFKathon 2026 해커톤 결과물. 주제: 생산 활동(공부·업무·연구·운영)의 수고를 줄이는 AI 제품.
심사 기준과 그에 따른 기술 결정은 `docs/RUBRIC.md`를 먼저 읽는다.

## 스택

- Next.js (App Router) + TypeScript + Tailwind CSS, 패키지 매니저는 pnpm
- AI: Gemini (`@google/genai`), 호출은 반드시 서버(`src/lib/gemini.ts`, Route Handler, Server Action)에서
- 배포: Vercel
- 테스트: Playwright (`e2e/`), 심사 로봇처럼 데스크톱 + 모바일로 확인

## 반드시 지킬 UI 규칙 (심사 로봇이 못 다루면 0점)

- 클릭 요소는 `<button>` 또는 `<a>`만 쓴다. div onClick 금지
- 모든 `input`·`textarea`에 placeholder를 넣는다
- `<select>`, 파일 업로드, 새 탭·팝업, contenteditable, canvas UI, 로그인·인증을 쓰지 않는다
- 첫 화면에 "예시 데이터로 체험하기" 버튼을 둔다. 핵심 버튼은 페이지 앞쪽에 둔다
- 사용자에게 API 키나 계정을 요구하지 않는다. 키는 `.env.local`에만 둔다
- 콘솔 에러가 없어야 하고, 모바일 폭에서도 레이아웃이 깨지면 안 된다

## 작업 방식

- `main`에 직접 push하지 않는다. 브랜치를 만들어 PR을 열고 CI 통과 후 머지한다
- 끝나기 전에 `pnpm lint && pnpm typecheck && pnpm build && pnpm test:e2e`를 실행한다
- 핵심 플로우를 바꾸면 `e2e/`의 테스트도 같이 바꾼다

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
