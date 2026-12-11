import { NextResponse } from "next/server";
import { automations } from "@/lib/server/automations";
import { backendFailure, requireAdmin } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recent manual student additions and their progress. Admin-only. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await automations("/manual-students"));
  } catch (err) {
    return backendFailure(err);
  }
}

/**
 * Adds one student by hand: the backend checks identities and connections,
 * then starts their flow (or saves them to the roster pool). Admin-only; the
 * actor is the session user, never the body. `?preview=1` only runs the checks.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const actor = auth.user.email || auth.user.name;
  const preview = new URL(req.url).searchParams.get("preview") === "1";
  try {
    const result = await automations(preview ? "/manual-students/preview" : "/manual-students", {
      method: "POST",
      body: { ...body, actor },
    });
    return NextResponse.json(result, { status: preview ? 200 : 201 });
  } catch (err) {
    return backendFailure(err);
  }
}
