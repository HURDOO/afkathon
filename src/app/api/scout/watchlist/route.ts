import { dbDelete, dbUpsert } from "@/lib/scout/db";

export async function POST(req: Request) {
  const { playerId, on } = (await req.json().catch(() => ({}))) as { playerId?: string; on?: boolean };
  if (!playerId) return Response.json({ error: "playerId 필요" }, { status: 400 });
  const stored = on ? await dbUpsert("watchlist", { player_id: playerId }) : await dbDelete("watchlist", "player_id", playerId);
  return Response.json({ ok: true, stored });
}
