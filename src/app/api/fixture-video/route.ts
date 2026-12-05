import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { fixturesEnabled } from "@/lib/scout/data";

// e2e·로컬 데모 전용 테스트 패턴 영상. 배포(Vercel)에서는 404.
// 사파리(iOS)는 Range 요청에 206으로 답해야 영상을 재생한다.
export async function GET(req: Request) {
  await connection(); // 빌드 때 404로 굳지 않게 요청 시점에 판단
  if (!fixturesEnabled()) return new Response("Not found", { status: 404 });
  const bytes = await readFile(path.join(process.cwd(), "fixtures", "videos", "fixture-clip.mp4"));
  const size = bytes.length;
  const base = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  const m = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m) return new Response(new Uint8Array(bytes), { headers: { ...base, "Content-Length": String(size) } });

  let start = m[1] ? Number(m[1]) : size - Number(m[2]);
  let end = m[1] && m[2] ? Number(m[2]) : size - 1;
  start = Math.max(0, start);
  end = Math.min(size - 1, end);
  if (start > end) return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
  return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
    status: 206,
    headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}
