import { connection } from "next/server";
import { loadPlayers } from "@/lib/scout/data";
import { computeMetrics } from "@/lib/scout/metrics";

export async function GET() {
  await connection();
  const { players } = await loadPlayers();
  return Response.json({ players: players.map((p) => ({ ...p, metrics: computeMetrics(p) })) });
}
