"use client";

import { useState } from "react";
import { Button, Dialog, Field, inputClass } from "@/components/ui";
import {
  SECTION_TYPES,
  competitionAction,
  templateNeedsSections,
  type CompetitionOverview,
  type CompetitionTarget,
  type GuideSection,
  type ListingDraft,
} from "@/lib/comps";
import { OverviewContent } from "./OverviewContent";

const FORM_ID = "competition-form";
const MAX_PDF = 4 * 1024 * 1024;

const EXTRA_FIELDS = {
  description: "Description",
  deadline_text: "Submission deadline as published",
  additional_round_text: "Additional rounds and deadlines",
  eligibility_raw: "Age and grade eligibility",
  geographic_eligibility_raw: "Geographic eligibility",
  application_restrictions: "Application restrictions",
  team_raw: "Team size and entry mode",
  minimum_project_stage: "Minimum project stage",
  registration_status: "Cycle status as published",
  registration_opens_text: "Registration opens",
  registration_deadline_text: "Registration deadline",
  submission_type: "Submission type",
  submission_details: "Required deliverables",
  verification_confidence: "Verification confidence",
} as const;

const RATING_FIELDS = {
  prestige: "Prestige",
  selectivity: "Selectivity",
  complexity: "Complexity",
  time_investment: "Time investment",
} as const;

function blankSection(): GuideSection {
  return {
    req_key: `section_${crypto.randomUUID().replaceAll("-", "")}`,
    title: "",
    submission_type: "rich_text",
    parent_key: null,
    instructions: null,
    help_text: null,
    required: true,
    min_words: null,
    max_words: null,
    file_max_mb: null,
    options: null,
  };
}

/** Makes every extracted key valid and unique, keeping parents pointed at the right group. */
function editableSections(sections: GuideSection[]): GuideSection[] {
  const keys = new Map<string, string>();
  return sections.map((s) => {
    const parent = s.parent_key ? (keys.get(s.parent_key) ?? null) : null;
    const usable = /^[a-z0-9][a-z0-9_-]{0,79}$/.test(s.req_key) && !keys.has(s.req_key);
    const key = usable ? s.req_key : blankSection().req_key;
    if (!keys.has(s.req_key)) keys.set(s.req_key, key);
    return { ...s, req_key: key, parent_key: parent };
  });
}

function SectionEditor({ section, groups, onChange }: { section: GuideSection; groups: GuideSection[]; onChange: (patch: Partial<GuideSection>) => void }) {
  const type = section.submission_type;
  const limit = (field: "min_words" | "max_words" | "file_max_mb", label: string) => (
    <Field label={label}>
      <input
        type="number"
        min={1}
        max={100000}
        value={section[field] ?? ""}
        onChange={(e) => onChange({ [field]: e.target.valueAsNumber || null })}
        className={inputClass}
      />
    </Field>
  );
  return (
    <div className="grid gap-3 border-t border-line p-4">
      <Field label="Section title">
        <input required maxLength={200} value={section.title} onChange={(e) => onChange({ title: e.target.value })} className={inputClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Field type">
          <select value={type} onChange={(e) => onChange({ submission_type: e.target.value as GuideSection["submission_type"] })} className={inputClass}>
            {Object.entries(SECTION_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Parent group">
          <select value={section.parent_key ?? ""} onChange={(e) => onChange({ parent_key: e.target.value || null })} className={inputClass}>
            <option value="">Top level</option>
            {groups.map((g) => (
              <option key={g.req_key} value={g.req_key}>
                {g.title || "Untitled group"}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Instructions">
        <textarea rows={3} maxLength={3500} value={section.instructions ?? ""} onChange={(e) => onChange({ instructions: e.target.value || null })} className={inputClass} />
      </Field>
      <Field label="Guidance">
        <textarea rows={3} maxLength={3500} value={section.help_text ?? ""} onChange={(e) => onChange({ help_text: e.target.value || null })} className={inputClass} />
      </Field>
      {type !== "group" && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={section.required} onChange={(e) => onChange({ required: e.target.checked })} />
          Required
        </label>
      )}
      {type === "rich_text" && (
        <div className="grid grid-cols-2 gap-3">
          {limit("min_words", "Minimum words")}
          {limit("max_words", "Maximum words")}
        </div>
      )}
      {(type === "file" || type === "file_or_link") && limit("file_max_mb", "Maximum file size (MB)")}
      {(type === "select" || type === "multi_select") && (
        <Field label="Options, one per line">
          <textarea rows={4} value={section.options?.join("\n") ?? ""} onChange={(e) => onChange({ options: e.target.value.split("\n") })} className={inputClass} />
        </Field>
      )}
    </div>
  );
}

/**
 * Adds a COSMIC listing, LMS sections, or both. When sections are needed it
 * takes the student guide as a PDF, has COSMIC draft the sections and the
 * competition's Details from it, and shows both before anything is saved.
 */
export function CompetitionDialog({ target, onClose, onSaved }: { target: CompetitionTarget; onClose: () => void; onSaved: (message: string, indexPending: boolean) => void }) {
  // A template tied to a region fixes the listing's region.
  const templateRegion = target.template?.comp_ai_slug?.match(/--(in|us|ww)$/)?.[1]?.toUpperCase();
  const [listing, setListing] = useState<ListingDraft>({ name: "", official_url: "", ...target.source, region_code: templateRegion ?? "" });
  const [file, setFile] = useState<File | null>(null);
  const [sections, setSections] = useState<GuideSection[] | null>(null);
  const [overview, setOverview] = useState<CompetitionOverview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Reused across retries, so a save that timed out isn't carried out twice.
  const [requestId, setRequestId] = useState<string | null>(null);

  const guideRequired = !target.createListing || !target.template || templateNeedsSections(target.template);
  const extracting = guideRequired && sections === null;
  const name = target.createListing ? listing.name : (target.template?.name ?? target.listing?.name ?? "");
  const title = target.createListing
    ? target.template
      ? "Add COSMIC listing"
      : "Add competition"
    : target.template
      ? "Update LMS sections"
      : "Add LMS template";

  const change = <K extends keyof ListingDraft>(field: K, value: ListingDraft[K]) => setListing((l) => ({ ...l, [field]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      if (guideRequired) {
        if (!file || !file.name.toLowerCase().endsWith(".pdf") || file.size === 0 || file.size > MAX_PDF) {
          throw new Error("Choose a PDF submission guide of 4 MB or less.");
        }
        body.set("file", file);
      }
      if (extracting) {
        body.set("name", name.trim());
        const draft = await competitionAction<{ sections: GuideSection[]; overview?: CompetitionOverview | null }>("extract", body);
        setSections(editableSections(draft.sections));
        setOverview(draft.overview ?? null);
        // Both are published together, so say why approval is unavailable.
        if (!draft.overview) setError("COSMIC did not return Details for this guide, so it can't be published yet. Go back and extract it again.");
        return;
      }
      const id = requestId ?? crypto.randomUUID();
      setRequestId(id);
      const cleanListing = Object.fromEntries(Object.entries(listing).map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]));
      body.set(
        "payload",
        JSON.stringify({
          request_id: id,
          listing: target.createListing ? cleanListing : null,
          listing_id: target.listing?.id ?? null,
          template_id: target.template?.id ?? null,
          sections,
          overview,
        }),
      );
      const result = await competitionAction<{ index_status: "indexed" | "pending" | null }>("save", body);
      const saved = target.createListing ? "Competition saved in COSMIC." : "LMS sections and guide saved in COSMIC.";
      onSaved(overview ? `${saved} Details published.` : saved, result.index_status === "pending");
    } catch (err) {
      setError((err as Error).message || "The competition could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, offset: number) =>
    setSections((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      const [s] = next.splice(index, 1);
      next.splice(index + offset, 0, s);
      return next;
    });

  // Children of a removed group move up to that group's own parent.
  const remove = (section: GuideSection) =>
    setSections((prev) =>
      (prev ?? []).filter((s) => s !== section).map((s) => (s.parent_key === section.req_key ? { ...s, parent_key: section.parent_key } : s)),
    );

  return (
    <Dialog
      open
      xl
      persistent
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      description={sections ? "Review the draft sections and Details. Approval publishes both in COSMIC and replaces any existing Details." : target.createListing ? "New listings start as non-current." : name}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          {sections !== null && (
            <Button
              disabled={busy}
              onClick={() => {
                setSections(null);
                setOverview(null);
                // The next extract is a new submission, not a retry of this one.
                setRequestId(null);
                setError("");
              }}
            >
              Back to guide
            </Button>
          )}
          <Button variant="primary" type="submit" form={FORM_ID} disabled={busy || (sections !== null && (!overview || sections.length === 0 || sections.some((s) => !s.title.trim())))}>
            {busy ? (extracting ? "Reading guide…" : "Saving…") : extracting ? "Extract guide" : sections !== null ? "Approve and publish" : "Save listing"}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={submit}>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          {target.createListing && sections === null && (
            <>
              <Field label="Competition name">
                <input required maxLength={300} value={listing.name} onChange={(e) => change("name", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Official website">
                <input required type="url" maxLength={300} value={listing.official_url} onChange={(e) => change("official_url", e.target.value)} className={inputClass} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Region">
                  <select required disabled={Boolean(templateRegion)} value={listing.region_code ?? ""} onChange={(e) => change("region_code", e.target.value)} className={inputClass}>
                    <option value="">Select region</option>
                    <option value="WW">Worldwide</option>
                    <option value="US">USA</option>
                    <option value="IN">India</option>
                  </select>
                </Field>
                <Field label="Edition">
                  <input value={listing.cycle ?? ""} onChange={(e) => change("cycle", e.target.value)} className={inputClass} />
                </Field>
                <Field label="Exact submission date">
                  <input type="date" value={listing.deadline_date ?? ""} onChange={(e) => change("deadline_date", e.target.value)} className={inputClass} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Primary domain">
                  <input value={listing.primary_domain ?? ""} onChange={(e) => change("primary_domain", e.target.value)} className={inputClass} />
                </Field>
                <Field label="Secondary domains">
                  <input value={listing.secondary_domains_raw ?? ""} onChange={(e) => change("secondary_domains_raw", e.target.value)} className={inputClass} />
                </Field>
              </div>
              <details className="rounded-2xl border border-line">
                <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Listing details</summary>
                <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2">
                  {(Object.keys(EXTRA_FIELDS) as (keyof typeof EXTRA_FIELDS)[]).map((key) => (
                    <Field key={key} label={EXTRA_FIELDS[key]}>
                      <textarea rows={2} maxLength={3500} value={listing[key] ?? ""} onChange={(e) => change(key, e.target.value)} className={inputClass} />
                    </Field>
                  ))}
                  {(Object.keys(RATING_FIELDS) as (keyof typeof RATING_FIELDS)[]).map((key) => (
                    <Field key={key} label={`${RATING_FIELDS[key]} (1–5)`}>
                      <input type="number" min={1} max={5} value={listing[key] ?? ""} onChange={(e) => change(key, e.target.valueAsNumber || null)} className={inputClass} />
                    </Field>
                  ))}
                  <Field label="Difficulty">
                    <select value={listing.difficulty ?? ""} onChange={(e) => change("difficulty", (e.target.value || null) as ListingDraft["difficulty"])} className={inputClass}>
                      <option value="">Unspecified</option>
                      <option value="EASY">Easy</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HARD">Hard</option>
                    </select>
                  </Field>
                </div>
              </details>
            </>
          )}

          {extracting && (
            <Field label="Student submission guide (PDF, up to 4 MB)" hint={file?.name}>
              <input type="file" accept=".pdf,application/pdf" required={!file} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={inputClass} />
            </Field>
          )}

          {sections !== null && (
            <>
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-4 py-3 text-sm">
                <span className="min-w-0 truncate">{file?.name}</span>
                <span className="shrink-0 text-muted">{sections.length} sections</span>
              </div>
              {overview && (
                <details className="rounded-2xl border border-line">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Preview published Details</summary>
                  <div className="border-t border-line p-4">
                    <OverviewContent overview={overview} />
                  </div>
                </details>
              )}
              {sections.map((section, i) => (
                <details key={section.req_key} className="rounded-2xl border border-line">
                  <summary className="cursor-pointer px-4 py-3 text-sm">
                    <span className="font-medium">{section.title || "Untitled section"}</span>
                    <span className="ml-2 text-xs text-muted">{SECTION_TYPES[section.submission_type]}</span>
                  </summary>
                  <SectionEditor
                    section={section}
                    groups={sections.slice(0, i).filter((s) => s.submission_type === "group")}
                    onChange={(patch) => setSections(sections.map((s) => (s === section ? { ...s, ...patch } : s)))}
                  />
                  <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
                    <Button size="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                      Move up
                    </Button>
                    <Button size="sm" disabled={i === sections.length - 1} onClick={() => move(i, 1)}>
                      Move down
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(section)}>
                      Remove
                    </Button>
                  </div>
                </details>
              ))}
              <Button size="sm" disabled={sections.length >= 60} onClick={() => setSections([...sections, blankSection()])}>
                Add section
              </Button>
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
