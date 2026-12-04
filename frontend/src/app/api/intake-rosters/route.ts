import { NextResponse } from "next/server";
import { z } from "zod";
import { automations } from "@/lib/server/automations";
import { backendFailure, parseBody, requireAdmin } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    intake_row_ids: z.array(z.string().uuid()).min(1),
    primary_intake_row_id: z.string().uuid(),
    program_code: z.enum(["PPP", "RBP", "CMP", "ENC"]),
    project_name: z.string().trim().max(300).optional(),
  })
  .refine((b) => b.intake_row_ids.includes(b.primary_intake_row_id), {
    message: "The primary student must be one of the selected students.",
    path: ["primary_intake_row_id"],
  });

/**
 * Creates one shared WhatsApp group (and project flow) for the selected
 * intake students. It creates a real group, so it is admin-only.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const body = await parseBody(req, schema, "Choose the students, a primary student and a programme.");
  if (!body.ok) return body.response;
  try {
    return NextResponse.json(await automations("/intake-rosters", { method: "POST", body: body.data }), { status: 201 });
  } catch (err) {
    return backendFailure(err);
  }
}
