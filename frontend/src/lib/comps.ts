/** The competition masterlist: types, status rules and calls to /api/comps. */

/** What a listing says about a competition; the masterlist uses the same fields. */
export interface ListingFields {
  name: string;
  description?: string | null;
  primary_domain?: string | null;
  secondary_domains_raw?: string | null;
  cycle?: string | null;
  deadline_date?: string | null;
  deadline_text?: string | null;
  additional_round_text?: string | null;
  eligibility_raw?: string | null;
  geographic_eligibility_raw?: string | null;
  application_restrictions?: string | null;
  team_raw?: string | null;
  minimum_project_stage?: string | null;
  registration_status?: string | null;
  registration_text?: string | null;
  registration_opens_text?: string | null;
  registration_opens_date?: string | null;
  registration_deadline_text?: string | null;
  registration_deadline_date?: string | null;
  submission_type?: string | null;
  submission_details?: string | null;
  verification_confidence?: string | null;
  prestige?: number | null;
  selectivity?: number | null;
  complexity?: number | null;
  time_investment?: number | null;
  difficulty?: "EASY" | "MEDIUM" | "HARD" | null;
}

export interface ListingDraft extends ListingFields {
  official_url: string;
  region_code?: string | null;
}

export interface CompetitionListing {
  id: string;
  slug: string;
  name: string;
  region: string;
  region_code: string;
  cycle: string | null;
  current: boolean;
  matched_by: string;
  masterlist_index_status: "pending" | "indexed" | null;
}

export interface ListingDetail extends ListingFields, Omit<CompetitionListing, "matched_by" | "cycle"> {
  official_urls: string[];
  /** Sent back with an edit, so COSMIC can refuse one based on old values. */
  updated_at: string;
}

export interface CompetitionTemplate {
  id: string;
  slug: string;
  comp_ai_slug: string | null;
  name: string;
  active: boolean;
  section_count: number;
  default_count: number;
}

export interface MasterlistRow {
  key: string;
  source_row: number | null;
  source: ListingDraft;
  listings: CompetitionListing[];
  templates: CompetitionTemplate[];
}

/** What the dialog is adding: a listing, sections for a template, or both. */
export interface CompetitionTarget {
  createListing?: boolean;
  source?: ListingDraft;
  listing?: CompetitionListing;
  template?: CompetitionTemplate;
}

export const SECTION_TYPES = {
  group: "Group",
  rich_text: "Text",
  file: "File",
  link: "Link",
  file_or_link: "File or link",
  select: "Single choice",
  multi_select: "Multiple choice",
} as const;

export interface GuideSection {
  req_key: string;
  title: string;
  parent_key: string | null;
  submission_type: keyof typeof SECTION_TYPES;
  instructions: string | null;
  help_text: string | null;
  required: boolean;
  min_words: number | null;
  max_words: number | null;
  file_max_mb: number | null;
  options: string[] | null;
}

/** A saved section of a template, with the sections nested under it. */
export interface TemplateRequirement extends Omit<GuideSection, "parent_key"> {
  id: string;
  is_default: boolean;
  example_response?: string | null;
  children: TemplateRequirement[];
}

interface OverviewText {
  title: string | null;
  text: string | null;
}

/** The "Details" students see for a competition, drafted from the PDF guide. */
export interface CompetitionOverview {
  name?: string | null;
  tagline?: string | null;
  focus?: string | null;
  participation?: string | null;
  eligibility?: string | null;
  officialWebsite?: { label: string; url: string } | null;
  stages?: {
    key: string;
    name: string;
    deadline?: { date: string | null };
    description?: string | null;
    includes?: string[];
    deliverables?: { title: string; requirement: string | null; note: string | null }[];
  }[];
  rules?: { label: string; text: string | null }[];
  links?: { label: string; url: string }[];
  roadmap?: { now?: OverviewText | null; afterReview?: OverviewText | null; then?: OverviewText | null } | null;
}

export interface CompetitionTemplateDetail {
  id: string;
  name: string;
  description: string | null;
  final_deadline: string | null;
  compliance_warning: string | null;
  active: boolean;
  comp_ai_slug: string | null;
  downloads_enabled: boolean;
  requirements: TemplateRequirement[];
  overview: CompetitionOverview | null;
  overview_source_filename: string | null;
  /** True when the Details come from the competition's root stage. */
  overview_inherited: boolean;
}

/** The template settings an admin can edit. Empty text clears a field. */
export type TemplateDetailsFields = {
  name: string;
  description: string;
  final_deadline: string;
  compliance_warning: string;
  comp_ai_slug: string;
  downloads_enabled: boolean;
};

/** True when a template has no sections of its own, only the defaults (or none). */
export const templateNeedsSections = (t: CompetitionTemplate) => t.section_count === t.default_count;

export function templateStatus(t: CompetitionTemplate): string {
  if (t.section_count === 0) return "No sections";
  if (templateNeedsSections(t)) return "Default sections";
  return t.default_count ? "Custom and default sections" : "Custom sections";
}

export const isLinked = (t: CompetitionTemplate, l: CompetitionListing) => (t.comp_ai_slug || t.slug) === l.slug;

/** An http(s) link, or undefined for an empty or invalid address. */
export function websiteHref(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    /* not a link */
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new Error(data?.error ?? `Request failed (${res.status}).`);
  }
  return data as T;
}

export const fetchMasterlist = () => request<MasterlistRow[]>("/api/comps");
export const fetchTemplates = () => request<CompetitionTemplate[]>("/api/comps?view=templates");
export const fetchTemplate = (id: string) => request<CompetitionTemplateDetail>(`/api/comps?template_id=${encodeURIComponent(id)}`);

export const fetchListing = (id: string) => request<ListingDetail>(`/api/comps?listing_id=${encodeURIComponent(id)}`);

export const saveListing = (id: string, updatedAt: string, fields: Partial<ListingFields> & { official_urls?: string[] }) =>
  request<ListingDetail>(`/api/comps?listing_id=${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, updated_at: updatedAt }),
  });

const templateWrite = <T>(id: string, method: "PATCH" | "PUT", body: unknown) =>
  request<T>(`/api/comps?template_id=${encodeURIComponent(id)}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const changeTemplate = (id: string, fields: Partial<TemplateDetailsFields> & { active?: boolean }) =>
  templateWrite<{ id: string; active: boolean }>(id, "PATCH", fields);
export const publishDetails = (id: string, overview: CompetitionOverview) => templateWrite<unknown>(id, "PUT", { overview });

export function competitionAction<T>(
  action: "extract" | "save" | "index",
  body: FormData | { listing_id: string },
): Promise<T> {
  const form = body instanceof FormData;
  return request(`/api/comps?action=${action}`, {
    method: "POST",
    headers: form ? undefined : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
  });
}
