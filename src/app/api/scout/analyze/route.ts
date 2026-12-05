import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SavedAnalysis } from "@/lib/scout/analysis";
import { analyzeVideo, friendly, videoAiDisabled } from "@/lib/scout/ai";
import { playerId } from "@/lib/scout/csv";
import { loadPlayers, loadVideos, localVideoDir } from "@/lib/scout/data";
import { dbUpsert } from "@/lib/scout/db";

export const maxDuration = 180;

const MIME: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime" };

async function loadVideoBytes(src: string, origin: string) {
  const mimeType = MIME[path.extname(new URL(src, origin).pathname).toLowerCase()] ?? "video/mp4";
  // 로컬 묶음(fixtures·samples) 영상은 디스크에서 바로 읽는다 (자기 자신에게 HTTP 요청하지 않음)
  const local = localVideoDir();
  if (local && src.startsWith("/api/local-video/")) {
    const bytes = await readFile(path.join(local, path.basename(src))).catch(() => null);
    if (bytes) return { bytes, mimeType };
  }
  if (src.startsWith("/") && !src.startsWith("/api/")) {
    const local = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "public", src)).catch(() => null);
    if (local) return { bytes: local, mimeType };
  }
  const res = await fetch(new URL(src, origin));
  if (!res.ok) throw new Error(`영상을 불러오지 못했습니다 (HTTP ${res.status})`);
  return { bytes: Buffer.from(await res.arrayBuffer()), mimeType };
}

export async function POST(req: Request) {
  const { videoId } = (await req.json().catch(() => ({}))) as { videoId?: string };
  const [{ players }, videos] = await Promise.all([loadPlayers(), loadVideos()]);
  const video = videos.find((v) => v.id === videoId);
  if (!video) return Response.json({ error: "등록된 데모 영상이 아닙니다." }, { status: 404 });
  const player = players.find((p) => p.id === playerId(video.player, video.school));
  if (!player) return Response.json({ error: `영상의 선수(${video.school} ${video.player})가 선수 기록에 없습니다.` }, { status: 422 });

  const started = Date.now();
  try {
    const bytes = videoAiDisabled() ? null : await loadVideoBytes(video.src, new URL(req.url).origin);
    const { data, engine } = await analyzeVideo(bytes);
    const saved: SavedAnalysis = {
      id: crypto.randomUUID(),
      videoId: video.id,
      videoSrc: video.src,
      videoTitle: video.title,
      playerId: player.id,
      playerName: player.name,
      createdAt: new Date().toISOString(),
      engine,
      result: data,
    };
    await dbUpsert("video_analyses", { id: saved.id, video_id: video.id, player_id: player.id, result: data, model: engine });
    return Response.json({ analysis: saved, elapsedMs: Date.now() - started });
  } catch (err) {
    console.warn("[analyze] 실패:", (err as Error).message);
    return Response.json({ error: `영상 분석에 실패했습니다. ${friendly((err as Error).message)}` }, { status: 502 });
  }
}
