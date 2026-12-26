import { NextResponse } from "next/server";
import { automations, enc } from "@/lib/server/automations";
import { backendFailure, requireAdmin, requireUser } from "@/lib/server/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Reading a PDF guide into sections can take a while.
export const maxDuration = 60;

const ACTIONS = ["extract", "save", "index"];
const MB = 1024 * 1024;

/**
 * The 2026 masterlist compared with COSMIC's listings and LMS templates. With
 * `?view=templates`, every LMS template; with `?template_id=` or
 * `?listing_id=`, one record in full.
 */
export async function GET(req: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const params = new URL(req.url).searchParams;
    const listingId = params.get("listing_id");
    if (listingId) return NextResponse.json(await automations(`/competition-masterlist/listings/${enc(listingId)}`));
    const templateId = params.get("template_id");
    if (templateId) return NextResponse.json(await automations(`/competition-masterlist/templates/${enc(templateId)}`));
    if (params.get("view") === "templates") return NextResponse.json(await automations("/competition-masterlist/templates"));
    return NextResponse.json(await automations("/competition-masterlist"));
  } catch (err) {
    return backendFailure(err);
  }
}

/**
 * Admin-only. `?action=` is one of: extract (PDF guide to draft sections),
 * save (listing and/or template), index (retry the Pinecone sync). The first
 * two are multipart forms.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const action = new URL(req.url).searchParams.get("action") ?? "";
  if (!ACTIONS.includes(action)) return NextResponse.json({ error: "Unknown competition action." }, { status: 400 });

  const multipart = action === "extract" || action === "save";
  if (multipart && Number(req.headers.get("content-length")) > 5 * MB) {
    return NextResponse.json({ error: "The competition form exceeds 5 MB." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = multipart ? await req.formData() : await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid competition form." }, { status: 400 });
  }
  if (body instanceof FormData) {
    const file = body.get("file");
    if (file instanceof File && file.size > 4 * MB) {
      return NextResponse.json({ error: "Choose a PDF of 4 MB or less." }, { status: 413 });
    }
  }
  try {
    return NextResponse.json(await automations(`/competition-masterlist/${action}`, { method: "POST", body }));
  } catch (err) {
    return backendFailure(err);
  }
}

/** Sends an admin's change to one listing or template to the backend. */
async function writeRecord(req: Request, kind: "listing" | "template", method: "PATCH" | "PUT", suffix = "") {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const id = new URL(req.url).searchParams.get(`${kind}_id`);
  if (!id) return NextResponse.json({ error: "Choose a competition record." }, { status: 400 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid competition details." }, { status: 400 });
  }
  try {
    return NextResponse.json(await automations(`/competition-masterlist/${kind}s/${enc(id)}${suffix}`, { method, body }));
  } catch (err) {
    return backendFailure(err);
  }
}

/** Edits a listing (`?listing_id=`) or a template's own settings (`?template_id=`). Admin-only. */
export const PATCH = (req: Request) => writeRecord(req, new URL(req.url).searchParams.has("listing_id") ? "listing" : "template", "PATCH");

/** Publishes the Details students see for a template. Admin-only. */
export const PUT = (req: Request) => writeRecord(req, "template", "PUT", "/overview");
