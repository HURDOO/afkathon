import "server-only";

// Supabase(Postgres) 저장. SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY가 있을 때만 쓴다.
// 없으면 브라우저 작업공간(localStorage)만으로 플로우가 동작한다. 키는 서버에만 있다.

const url = () => process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
export const dbConfigured = () => !!(url() && key());

function headers(extra: Record<string, string> = {}) {
  return { apikey: key()!, Authorization: `Bearer ${key()}`, "Content-Type": "application/json", ...extra };
}

/** 실패해도 플로우를 막지 않는다 (경고만 남김) */
export async function dbUpsert(table: string, row: Record<string, unknown>) {
  if (!dbConfigured()) return false;
  try {
    const res = await fetch(`${url()}/rest/v1/${table}`, {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify(row),
    });
    if (!res.ok) console.warn(`[db] ${table} 저장 실패 ${res.status}: ${await res.text()}`);
    return res.ok;
  } catch (err) {
    console.warn(`[db] ${table} 저장 실패:`, (err as Error).message);
    return false;
  }
}

/** 같은 수신자·같은 추천 결과로 이미 발송된 기록이 있는지 */
export async function dbWasSent(to: string, digest: string): Promise<boolean> {
  if (!dbConfigured()) return false;
  try {
    const q = new URLSearchParams({ select: "id", to_address: `eq.${to}`, digest: `eq.${digest}`, status: "eq.sent", limit: "1" });
    const res = await fetch(`${url()}/rest/v1/mail_log?${q}`, { headers: headers() });
    return res.ok && ((await res.json()) as unknown[]).length > 0;
  } catch {
    return false;
  }
}

export async function dbDelete(table: string, column: string, value: string) {
  if (!dbConfigured()) return false;
  try {
    const res = await fetch(`${url()}/rest/v1/${table}?${column}=eq.${encodeURIComponent(value)}`, { method: "DELETE", headers: headers() });
    return res.ok;
  } catch {
    return false;
  }
}
