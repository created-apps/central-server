import { NextResponse } from "next/server";
import { automations, enc } from "@/lib/server/automations";
import { backendFailure, requireAdmin } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Retries a manual student request that stopped partway. Admin-only. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await automations(`/manual-students/${enc((await params).id)}/retry`, { method: "POST" }));
  } catch (err) {
    return backendFailure(err);
  }
}
