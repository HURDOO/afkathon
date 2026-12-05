import { aiDisabled } from "@/lib/scout/ai";
import { dataset, SOURCE_LABEL } from "@/lib/scout/data";
import { dbUpsert, dbWasSent } from "@/lib/scout/db";
import { mailConfigured, renderMail, sendMail, type MailReport } from "@/lib/scout/mail";
import { hash } from "@/lib/scout/recommend";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { to?: string; reports?: MailReport[]; sentDigests?: string[]; trigger?: string };
  const to = body.to?.trim() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return Response.json({ error: "받는 사람 이메일 주소를 확인해 주세요." }, { status: 400 });
  const reports = (body.reports ?? []).filter((r) => r.items?.length);
  if (!reports.length) return Response.json({ error: "보낼 추천 결과가 없습니다." }, { status: 400 });

  // 같은 수신자에게 같은 추천 결과(순위·점수·사유)는 다시 보내지 않는다
  const digest = hash(to.toLowerCase() + JSON.stringify(reports.map((r) => [r.conditionText, r.items.map((i) => [i.name, i.school, i.rank, i.score, i.reason])])));
  const players = [...new Set(reports.flatMap((r) => r.items.map((i) => i.name)))];
  const entry = { id: crypto.randomUUID(), at: new Date().toISOString(), to, digest, players };

  if (body.sentDigests?.includes(digest) || (await dbWasSent(to, digest))) {
    return Response.json({ ...entry, status: "skipped_duplicate", detail: "같은 추천 결과를 이미 보내서 다시 보내지 않았습니다." });
  }

  const origin = new URL(req.url).origin;
  const html = renderMail(reports, origin, body.trigger ?? "새 데이터로 저장된 조건을 다시 평가한 결과입니다.", SOURCE_LABEL[dataset()]);
  const subject = `[AI 스카우팅] 추천 리포트 · ${players.slice(0, 3).join(", ")}${players.length > 3 ? ` 외 ${players.length - 3}명` : ""}`;

  let status: "sent" | "failed" | "test_mode";
  let detail: string;
  if (aiDisabled() && !mailConfigured()) {
    status = "test_mode";
    detail = "테스트 모드라 실제로 보내지 않았습니다.";
  } else if (!mailConfigured()) {
    status = "failed";
    detail = "메일 발송 설정(RESEND_API_KEY, MAIL_FROM)이 서버에 없습니다.";
  } else {
    const r = await sendMail(to, subject, html);
    status = r.ok ? "sent" : "failed";
    detail = r.ok ? `Resend 접수 id ${r.id}` : `발송 실패: ${r.error}`;
  }
  await dbUpsert("mail_log", { id: entry.id, to_address: to, status, digest, player_names: players, detail });
  return Response.json({ ...entry, status, detail, subject });
}
