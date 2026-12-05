import { connection } from "next/server";
import { loadPlayers, loadVideos } from "@/lib/scout/data";
import { playerId } from "@/lib/scout/csv";

export async function GET() {
  await connection();
  const [{ players }, videos] = await Promise.all([loadPlayers(), loadVideos()]);
  const ids = new Set(players.map((p) => p.id));
  return Response.json({
    videos: videos.map((v) => {
      const id = playerId(v.player, v.school);
      return { ...v, playerId: ids.has(id) ? id : null };
    }),
  });
}
