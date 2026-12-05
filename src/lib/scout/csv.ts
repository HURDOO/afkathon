import type { Player, Throws } from "./types";

export const CSV_COLUMNS = ["name", "school", "grade", "throws", "games", "innings", "so", "bb", "h", "er", "source_url"] as const;

/** 야구 이닝 표기 → 아웃 수. "12.1" = 12와 1/3이닝 = 37아웃. 소수점 뒤는 0·1·2만 허용 */
export function inningsToOuts(raw: string): number | null {
  const m = raw.trim().match(/^(\d+)(?:\.([012]))?$/);
  if (!m) return null;
  return Number(m[1]) * 3 + Number(m[2] ?? 0);
}

export function outsToLabel(outs: number): string {
  const whole = Math.floor(outs / 3);
  const rest = outs % 3;
  return rest ? `${whole}.${rest}` : String(whole);
}

/** 따옴표를 지원하는 최소 CSV 파서 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

/** 이름+학교로 만드는 안정적인 id (FNV-1a) */
export function playerId(name: string, school: string): string {
  let h = 0x811c9dc5;
  for (const ch of `${school}|${name}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "p" + h.toString(36);
}

export interface ImportResult {
  players: Player[];
  errors: string[]; // "3행: innings 값 12.5가 이닝 표기가 아님"
}

export function importPlayersCsv(text: string): ImportResult {
  const rows = parseCsvRows(text);
  const errors: string[] = [];
  if (rows.length === 0) return { players: [], errors: ["CSV가 비어 있습니다"] };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) return { players: [], errors: [`헤더에 없는 컬럼: ${missing.join(", ")}`] };
  const col = (r: string[], name: (typeof CSV_COLUMNS)[number]) => (r[header.indexOf(name)] ?? "").trim();

  const players: Player[] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const name = col(r, "name");
    const school = col(r, "school");
    const throws = col(r, "throws").toUpperCase();
    const outs = inningsToOuts(col(r, "innings"));
    const ints = (["grade", "games", "so", "bb", "h", "er"] as const).map((k) => {
      const v = col(r, k);
      return /^\d+$/.test(v) ? Number(v) : null;
    });
    const [grade, games, so, bb, h, er] = ints;
    const problems: string[] = [];
    if (!name) problems.push("name 없음");
    if (!school) problems.push("school 없음");
    if (throws !== "R" && throws !== "L") problems.push(`throws는 R 또는 L (${col(r, "throws") || "빈 값"})`);
    if (outs === null) problems.push(`innings 표기 오류 (${col(r, "innings") || "빈 값"})`);
    if (grade === null || grade < 1 || grade > 3) problems.push("grade는 1~3");
    (["games", "so", "bb", "h", "er"] as const).forEach((k, j) => {
      if (ints[j + 1] === null) problems.push(`${k}는 0 이상 정수`);
    });
    const sourceUrl = col(r, "source_url");
    if (!/^https?:\/\//.test(sourceUrl)) problems.push("source_url은 http(s) 주소");
    if (problems.length) {
      errors.push(`${line}행: ${problems.join(", ")}`);
      return;
    }
    const id = playerId(name, school);
    if (seen.has(id)) {
      errors.push(`${line}행: ${school} ${name} 중복`);
      return;
    }
    seen.add(id);
    players.push({
      id, name, school, grade: grade!, throws: throws as Throws, games: games!, outs: outs!,
      so: so!, bb: bb!, h: h!, er: er!, sourceUrl,
    });
  });
  return { players, errors };
}
