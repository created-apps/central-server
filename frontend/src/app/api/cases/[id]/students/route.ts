import { NextResponse } from "next/server";
import { automations, enc } from "@/lib/server/automations";
import { backendFailure, requireUser } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every student on a group's roster (a group can hold several). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json(await automations(`/cases/${enc((await params).id)}/students`));
  } catch (err) {
    return backendFailure(err);
  }
}
