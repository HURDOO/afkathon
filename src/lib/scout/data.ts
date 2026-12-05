import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { importPlayersCsv } from "./csv";
import type { Player } from "./types";

export interface DemoVideo {
  id: string;
  title: string;
  /** data/players.csv의 name과 같아야 선수 프로필에 연결된다 */
  player: string;
  school: string;
  /** 같은 사이트 경로(/videos/a.mp4) 또는 https 주소 */
  src: string;
  credit: string;
  sourceUrl: string;
}

/**
 * 테스트(e2e)에서만 fixtures/를 쓴다. Vercel 배포에서는 환경변수가 있어도 무시해서
 * '테스트투수01' 같은 픽스처가 배포 화면에 절대 나오지 않게 한다.
 */
export const fixturesEnabled = () => process.env.SCOUT_FIXTURES === "1" && !process.env.VERCEL;
const file = (name: "players.csv" | "videos.json") =>
  fixturesEnabled() ? path.join(process.cwd(), "fixtures", name) : path.join(process.cwd(), "data", name);

export async function loadPlayers(): Promise<{ players: Player[]; errors: string[] }> {
  const text = await readFile(file("players.csv"), "utf8").catch(() => "");
  if (!text.trim()) return { players: [], errors: [] };
  const result = importPlayersCsv(text);
  if (result.errors.length) console.warn("[players.csv] 건너뛴 행:", result.errors);
  return result;
}

export async function loadVideos(): Promise<DemoVideo[]> {
  const text = await readFile(file("videos.json"), "utf8").catch(() => "[]");
  try {
    return JSON.parse(text) as DemoVideo[];
  } catch {
    console.warn("[videos.json] JSON 형식 오류");
    return [];
  }
}
