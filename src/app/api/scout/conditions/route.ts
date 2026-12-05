import { validateCriteria } from "@/lib/scout/criteria";
import { dbUpsert } from "@/lib/scout/db";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: string; text?: string; criteria?: unknown };
  if (!body.id || !body.text) return Response.json({ error: "id, text 필요" }, { status: 400 });
  try {
    const criteria = validateCriteria(body.criteria);
    const stored = await dbUpsert("saved_conditions", { id: body.id, text: body.text, criteria });
    return Response.json({ ok: true, stored });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
