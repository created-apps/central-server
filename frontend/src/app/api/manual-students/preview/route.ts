import { NextResponse } from "next/server";
import { automations } from "@/lib/server/automations";
import { backendFailure, requireAdmin } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Runs the identity and connection checks for a manual student, without creating anything. Admin-only. */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await automations("/manual-students/preview", { method: "POST", body: { ...body, actor: auth.user.email || auth.user.name } }),
    );
  } catch (err) {
    return backendFailure(err);
  }
}
