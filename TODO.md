# TODO — AI 스카우팅 자동화 (feat/scout-ai-v2)

매번 가장 위의 미완료 항목 하나만 구현 → 직접 실행해 확인 → 체크 → 커밋.

## 개발

- [x] 데이터 스키마와 CSV 임포트 (`data/players.csv`, 이닝 표기 변환, 픽스처 분리)
- [x] 지표 계산(K/9, BB/9, K/BB, WHIP, ERA)과 단위 테스트
- [x] STEP 1: 조건 문장 → 조건 JSON(Gemini, 스키마 검증·1회 재시도) → 필터·점수·순위(코드) → 추천 사유(Gemini) → 조건 저장
- [x] STEP 2: 데모 영상 목록 → Gemini 영상 분석 → 구간 재생 → 선수 프로필에 저장 — ⚠ 실제 Gemini 영상 호출은 무료 할당량 소진으로 아직 미확인 (테스트 모드 경로만 확인)
- [x] STEP 3: 저장된 조건 자동 재평가 → 변경 강조 → Resend 메일 발송 → 발송 기록·중복 방지 — ⚠ 실제 Resend 발송은 키가 없어 미확인
- [ ] 나머지 화면: 대시보드, 선수 탐색, 선수 상세, 관심 선수, 메일링
- [ ] 배포
- [ ] 배포 URL에서 3단계 통과 점검
- [ ] (위가 모두 끝난 뒤) 확장: /record 말로 쓰는 경기 기록

## 사람 할 일

- [ ] `data/players.csv`에 실제 고교 투수 기록 채우기 (30명 이상 목표, 컬럼: name, school, grade, throws, games, innings, so, bb, h, er, source_url)
- [ ] 이용 허락된 실제 투구 영상(짧은 클립, 20MB 이하)을 `public/videos/`에 넣고 `data/videos.json`에 등록 (어느 선수 영상인지 `player` 칸에 CSV의 name과 같게)
- [ ] Supabase 프로젝트 만들고 `supabase/schema.sql` 실행, `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY`를 Vercel 환경변수에 추가
- [ ] Resend 가입·도메인(또는 onboarding@resend.dev) 설정 후 `RESEND_API_KEY`·`MAIL_FROM`·`MAIL_TO_DEFAULT`를 Vercel 환경변수에 추가
- [ ] Gemini 할당량 확인: 무료 등급은 429(quota exceeded)가 자주 난다. 심사 당일엔 유료 키를 `GEMINI_API_KEY`에. (텍스트 작업은 Claude로 넘어가지만 영상 분석은 Gemini만 가능)
