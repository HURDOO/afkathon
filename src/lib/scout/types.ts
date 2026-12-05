// 스카우팅 도메인 타입. 선수·기록은 data/players.csv에서만 온다 (가짜 데이터 금지).

export type Throws = "R" | "L";

export interface Player {
  id: string;
  name: string;
  school: string;
  grade: number; // 1~3
  throws: Throws;
  games: number;
  /** 아웃 수로 저장한다 (12.1이닝 = 37아웃). 표시할 때만 이닝으로 바꾼다 */
  outs: number;
  so: number;
  bb: number;
  h: number;
  er: number;
  sourceUrl: string;
}

export interface Metrics {
  innings: number; // 소수 이닝 (12.1이닝 → 12.333…)
  inningsLabel: string; // 야구 표기 "12.1"
  k9: number | null;
  bb9: number | null;
  kbb: number | null; // 볼넷 0이면 null
  whip: number | null;
  era: number | null;
}
