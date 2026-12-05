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
 * 데이터 묶음: data(실데이터, 배포) · fixtures(e2e 테스트) · samples(로컬 데모용 가상 기록).
 * Vercel 배포에서는 환경변수가 있어도 무시하고 항상 data/를 써서
 * 테스트·샘플 데이터가 배포 화면에 절대 나오지 않게 한다.
 */
export type Dataset = "data" | "fixtures" | "samples";
export function dataset(): Dataset {
  if (process.env.VERCEL) return "data";
  if (process.env.SCOUT_FIXTURES === "1") return "fixtures";
  if (process.env.SCOUT_DATASET === "samples") return "samples";
  return "data";
}
export const fixturesEnabled = () => dataset() === "fixtures";

/** 화면·메일에 쓰는 기록 출처 이름 */
export const SOURCE_LABEL: Record<Dataset, string> = { data: "공식 기록", fixtures: "테스트 픽스처", samples: "샘플(가상 기록)" };

const file = (name: "players.csv" | "videos.json") => {
  const d = dataset();
  if (d === "fixtures") return path.join(process.cwd(), "fixtures", name);
  if (d === "samples") return path.join(process.cwd(), "samples", name);
  return path.join(process.cwd(), "data", name);
};

/** 로컬 묶음(fixtures·samples)의 영상 폴더 */
export const localVideoDir = () => {
  const d = dataset();
  return d === "fixtures" ? path.join(process.cwd(), "fixtures", "videos") : d === "samples" ? path.join(process.cwd(), "samples", "videos") : null;
};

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
    const videos = JSON.parse(text) as DemoVideo[];
    // 로컬 묶음 영상은 public/에 복사하지 않고 /api/local-video로 보낸다
    if (dataset() === "data") return videos;
    return videos.map((v) => (v.src.startsWith("/videos/") ? { ...v, src: `/api/local-video/${path.basename(v.src)}` } : v));
  } catch {
    console.warn("[videos.json] JSON 형식 오류");
    return [];
  }
}
