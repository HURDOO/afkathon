-- AI 스카우팅 저장소. 선수·공식 기록은 data/players.csv가 원천이라 DB에 넣지 않는다.
-- 서버만 service_role 키로 접근한다 (RLS 켜고 정책 없음 = 브라우저 접근 차단).

create table if not exists saved_conditions (
  id text primary key,
  text text not null,
  criteria jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists video_analyses (
  id text primary key,
  video_id text not null,
  player_id text not null,
  result jsonb not null,
  model text not null,
  created_at timestamptz not null default now()
);

create table if not exists mail_log (
  id text primary key,
  to_address text not null,
  status text not null,          -- sent | failed | skipped_duplicate
  digest text not null,          -- 같은 추천 결과 중복 발송 방지용 해시
  player_names text[] not null,
  detail text,
  created_at timestamptz not null default now()
);
create unique index if not exists mail_log_sent_once on mail_log (to_address, digest) where status = 'sent';

create table if not exists watchlist (
  player_id text primary key,
  created_at timestamptz not null default now()
);

alter table saved_conditions enable row level security;
alter table video_analyses enable row level security;
alter table mail_log enable row level security;
alter table watchlist enable row level security;
