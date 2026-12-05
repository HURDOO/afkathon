import { connection } from "next/server";
import { dbConfigured } from "@/lib/scout/db";
import { loadPlayers, loadVideos, fixturesEnabled } from "@/lib/scout/data";
import { mailConfigured } from "@/lib/scout/mail";

export async function GET() {
  await connection();
  const [{ players, errors }, videos] = await Promise.all([loadPlayers(), loadVideos()]);
  return Response.json({
    playerCount: players.length,
    csvErrors: errors.length,
    videoCount: videos.length,
    mailTo: process.env.MAIL_TO_DEFAULT ?? "",
    mailConfigured: mailConfigured(),
    dbConfigured: dbConfigured(),
    fixtures: fixturesEnabled(),
  });
}
