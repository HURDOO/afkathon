import type { ParsedRecord, ResultType, Runners } from "@/lib/types";

// Gemini를 못 쓸 때(키 없음·오류) 쓰는 규칙 기반 파서. 데모 문장 형식은 확실히 처리한다.
export function parseRecordByRule(text: string): ParsedRecord {
  const t = text.replace(/\s+/g, " ");

  const inningMatch = t.match(/(\d{1,2})\s*회\s*(초|말)?/);
  const inning = inningMatch ? Number(inningMatch[1]) : 1;
  const half = (inningMatch?.[2] as "초" | "말" | undefined) ?? "초";

  let outs: 0 | 1 | 2 = 0;
  if (/2\s*(아웃|사)|투아웃/.test(t)) outs = 2;
  else if (/1\s*(아웃|사)|원아웃/.test(t)) outs = 1;

  const runners = parseRunners(t);
  const { result, detail } = parseResult(t);

  const batterMatch = t.match(/(\d번\s*[가-힣]{2,4}|[가-힣]{2,4})\s*(타자)?\s*(?=[,·]?\s*(헛스윙|루킹|삼진|볼넷|사구|밀어내기|안타|2루타|3루타|홈런|땅볼|뜬공|플라이|병살))/);
  const candidate = batterMatch?.[1]?.trim() ?? "";
  // 타구 방향·결과 수식어는 타자 이름이 아니다
  const batter = /^(좌중간|우중간|좌전|우전|중전|좌익선상|우익선상|투수|포수|유격수|좌익수|중견수|우익수|1루수|2루수|3루수|타자)$/.test(candidate) ? "" : candidate;

  return { inning, half, outs, runners, batter, result, detail };
}

function parseRunners(t: string): Runners {
  if (/만루/.test(t)) return "만루";
  if (/주자\s*없|무주자/.test(t)) return "없음";
  const m = t.match(/주자\s*([123](?:\s*[·,]\s*[123])*)\s*루/);
  if (!m) return "없음";
  const bases = [...new Set(m[1].match(/[123]/g))].sort().join("·");
  const map: Record<string, Runners> = { "1": "1루", "2": "2루", "3": "3루", "1·2": "1·2루", "1·3": "1·3루", "2·3": "2·3루", "1·2·3": "만루" };
  return map[bases] ?? "없음";
}

function parseResult(t: string): { result: ResultType; detail: string } {
  if (/헛스윙\s*삼진/.test(t)) return { result: "K", detail: "헛스윙 삼진" };
  if (/루킹\s*삼진/.test(t)) return { result: "K", detail: "루킹 삼진" };
  if (/삼진/.test(t)) return { result: "K", detail: "삼진" };
  if (/밀어내기/.test(t)) return { result: "BB", detail: "밀어내기 볼넷" };
  if (/볼넷|사구/.test(t)) return { result: "BB", detail: "볼넷" };
  const hit = t.match(/(좌전|중전|우전)?\s*(안타|2루타|3루타|홈런)/);
  if (hit) return { result: "HIT", detail: [hit[1], hit[2]].filter(Boolean).join(" ") };
  const out = t.match(/(투수|포수|1루수|2루수|3루수|유격수|좌익수|중견수|우익수)?\s*(땅볼|뜬공|플라이|라인드라이브|병살타?)/);
  if (out) return { result: "OUT", detail: [out[1], out[2]].filter(Boolean).join(" ") };
  return { result: "OUT", detail: "범타" };
}
