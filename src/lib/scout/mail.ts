import "server-only";

export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

export interface MailItem {
  rank: number;
  name: string;
  school: string;
  grade: number;
  throws: "R" | "L";
  innings: string;
  stats: string; // "K/9 12.16 · BB/9 1.78 · ERA 2.08"
  score: number | null;
  coverage: number;
  reason: string;
  change: string; // "신규", "▲2", "사유 갱신", ""
  unmeasured: string[];
  sourceUrl: string;
  profilePath: string;
}

export interface MailReport {
  conditionText: string;
  items: MailItem[];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderMail(reports: MailReport[], origin: string, trigger: string, sourceLabel = "공식 기록") {
  const sections = reports
    .map(
      (r) => `<h2 style="font-size:16px;margin:24px 0 8px">조건: ${esc(r.conditionText)}</h2>
<table style="border-collapse:collapse;width:100%;font-size:13px">${r.items
        .map(
          (i) => `<tr style="border-top:1px solid #e4e4e7"><td style="padding:8px;vertical-align:top;font-weight:700">${i.rank}위${i.change ? `<br><span style="color:#b45309">${esc(i.change)}</span>` : ""}</td>
<td style="padding:8px"><a href="${esc(origin + i.profilePath)}"><b>${esc(i.name)}</b></a> · ${esc(i.school)} ${i.grade}학년 · ${i.throws === "R" ? "우완" : "좌완"}<br>
${esc(i.stats)} (${esc(i.innings)}이닝, 출처: <a href="${esc(i.sourceUrl)}">${esc(sourceLabel)}</a>)<br>
점수 ${i.score ?? "—"} · 측정된 가중치 ${i.coverage}%${i.unmeasured.length ? ` · 미측정: ${esc(i.unmeasured.join(", "))}` : ""}<br>
<span style="color:#3f3f46">${esc(i.reason)}</span></td></tr>`,
        )
        .join("")}</table>`,
    )
    .join("");
  return `<div style="font-family:sans-serif;max-width:640px">
<p style="color:#71717a;font-size:12px">${esc(trigger)}</p>
<h1 style="font-size:18px">AI 스카우팅 추천 리포트</h1>${sourceLabel === "공식 기록" ? "" : `<p style="background:#fef3c7;padding:8px;font-size:12px">이 리포트는 ${esc(sourceLabel)}로 만든 데모입니다. 실제 선수 기록이 아닙니다.</p>`}${sections}
<p style="color:#71717a;font-size:12px;margin-top:24px">점수는 같은 조건 표본 안의 상대 순위(0~100)이며 데이터가 없는 항목은 점수에 넣지 않았습니다. 최종 판단은 스카우터가 합니다.</p></div>`;
}

export async function sendMail(to: string, subject: string, html: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, html }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false, error: data.message ?? `HTTP ${res.status}` };
    return { ok: true, id: data.id ?? "" };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
