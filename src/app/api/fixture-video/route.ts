import { readFile } from "node:fs/promises";
import path from "node:path";
import { fixturesEnabled } from "@/lib/scout/data";

// e2e 전용 테스트 패턴 영상. 배포(Vercel)에서는 404.
export async function GET() {
  if (!fixturesEnabled()) return new Response("Not found", { status: 404 });
  const bytes = await readFile(path.join(process.cwd(), "fixtures/videos/fixture-clip.mp4"));
  return new Response(bytes, { headers: { "Content-Type": "video/mp4", "Cache-Control": "no-store" } });
}
