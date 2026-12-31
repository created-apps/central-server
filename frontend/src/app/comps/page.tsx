"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { useIsAdmin } from "@/components/AuthProvider";
import { CompetitionDialog } from "@/components/comps/CompetitionDialog";
import { RecordDialog } from "@/components/comps/RecordDialog";
import { TemplateDialog, TemplateList } from "@/components/comps/Templates";
import { Badge, Button, PageHeader, Panel, StatCard, Tabs, toast } from "@/components/ui";
import {
  changeTemplate,
  competitionAction,
  fetchMasterlist,
  isLinked,
  templateNeedsSections,
  templateStatus,
  websiteHref,
  type CompetitionListing,
  type CompetitionTarget,
  type CompetitionTemplate,
  type MasterlistRow,
} from "@/lib/comps";

const FILTERS = {
  all: "All competitions",
  added: "Listing added",
  missing: "Missing listing",
  sections: "Needs sections",
  pending: "Index pending",
} as const;
type Filter = keyof typeof FILTERS;

const PAGE_SIZE = 30;
const AMBER = "bg-amber-500/15 text-amber-700 dark:text-amber-400";
const needsSections = (row: MasterlistRow) => row.templates.length === 0 || row.templates.some(templateNeedsSections);
const indexPending = (row: MasterlistRow) => row.listings.some((l) => l.masterlist_index_status === "pending");

function ListingStatus({ listings }: { listings: CompetitionListing[] }) {
  if (!listings.length) return <Badge className="bg-soft text-muted">Missing</Badge>;
  const current = listings.filter((l) => l.current).length;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge className="bg-done/15 text-done">Added</Badge>
      <span className="text-xs text-muted">{listings.length === 1 ? (current ? "Current listing" : "Non-current listing") : `${current} of ${listings.length} current`}</span>
      {listings.some((l) => l.masterlist_index_status === "pending") && <Badge className={AMBER}>Index pending</Badge>}
    </div>
  );
}

function TemplateStatus({ row }: { row: MasterlistRow }) {
  if (!row.templates.length) return <Badge className="bg-soft text-muted">No template</Badge>;
  const labels = [...new Set(row.templates.map(templateStatus))];
  const active = row.templates.filter((t) => t.active).length;
  const unlinked = row.listings.length > 0 && !row.templates.some((t) => row.listings.some((l) => isLinked(t, l)));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {labels.map((label) => (
        <Badge key={label} className={label === "Custom sections" ? "bg-done/15 text-done" : label === "No sections" ? "bg-soft text-muted" : AMBER}>
          {label}
        </Badge>
      ))}
      <span className="text-xs text-muted">{row.templates.length === 1 ? (active ? "Active" : "Inactive") : `${active} of ${row.templates.length} active`}</span>
      {unlinked && <span className="text-xs text-muted">Unlinked</span>}
    </div>
  );
}

/** The COSMIC listings and LMS templates matched to one competition, with their actions. */
function LinkedRecords({
  row,
  canManage,
  busy,
  onSelect,
  onViewTemplate,
  onRetryIndex,
  onToggleTemplate,
}: {
  row: MasterlistRow;
  canManage: boolean;
  busy: boolean;
  onSelect: (target: CompetitionTarget) => void;
  onViewTemplate: (template: CompetitionTemplate) => void;
  onRetryIndex: (listing: CompetitionListing) => void;
  onToggleTemplate: (template: CompetitionTemplate) => void;
}) {
  const website = websiteHref(row.source.official_url);
  const card = "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3";
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">COSMIC listings</h3>
        {!row.listings.length && <p className="text-sm text-muted">No listing matches this entry.</p>}
        {row.listings.map((l) => (
          <div key={l.id} className={card}>
            <div className="min-w-0">
              <p className="text-sm font-medium">{l.name}</p>
              <p className="text-xs text-muted">
                {[l.region, l.cycle, l.current ? "Current listing" : "Non-current listing", ["Cosmic listing", "Created here"].includes(l.matched_by) ? "COSMIC listing" : `Matched by ${l.matched_by.toLowerCase()}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                {l.masterlist_index_status === "pending" && (
                  <Button size="sm" disabled={busy} onClick={() => onRetryIndex(l)}>
                    Retry Pinecone
                  </Button>
                )}
                {!row.templates.some((t) => isLinked(t, l)) && (
                  <Button size="sm" onClick={() => onSelect({ listing: l })}>
                    Add linked LMS template
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
        {canManage && !row.listings.length && !row.templates.length && (
          <Button size="sm" variant="primary" onClick={() => onSelect({ createListing: true, source: row.source })}>
            Add competition
          </Button>
        )}
        {website && (
          <p>
            <a href={website} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline">
              Official website ↗
            </a>
          </p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">COSMIC LMS templates</h3>
        {!row.templates.length && <p className="text-sm text-muted">No matching LMS template.</p>}
        {row.templates.map((t) => {
          const linked = row.listings.find((l) => isLinked(t, l));
          return (
            <div key={t.id} className={card}>
              <div className="min-w-0">
                <p className="text-sm font-medium">{t.name}</p>
                <p className="text-xs text-muted">
                  {templateStatus(t)} · {t.section_count} sections · {t.active ? "Active" : "Inactive"}
                  {linked ? ` · Linked to ${linked.region}` : " · Matched by name"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => onViewTemplate(t)}>
                  View template
                </Button>
                {canManage && (
                  <Button size="sm" disabled={busy} onClick={() => onToggleTemplate(t)}>
                    {t.active ? "Deactivate" : "Activate"}
                  </Button>
                )}
                {canManage && !row.listings.length && (
                  <Button size="sm" onClick={() => onSelect({ createListing: true, source: row.source, template: t })}>
                    Add listing
                  </Button>
                )}
                {canManage && templateNeedsSections(t) && (
                  <Button size="sm" onClick={() => onSelect({ template: t })}>
                    {t.section_count ? "Update default sections" : "Add sections"}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The 2026 competition masterlist, checked against COSMIC's listings and LMS templates. */
export default function CompsPage() {
  const { data, error, isLoading, mutate } = useSWR("competition-masterlist", fetchMasterlist);
  const { mutate: mutateCache } = useSWRConfig();
  const canManage = useIsAdmin();
  const [tab, setTab] = useState<"masterlist" | "templates">("masterlist");
  const [template, setTemplate] = useState<CompetitionTemplate | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const [details, setDetails] = useState<{ row: MasterlistRow; startEditing: boolean } | null>(null);
  const [target, setTarget] = useState<CompetitionTarget | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = data ?? [];
  // The open window keeps its competition; its linked records stay current.
  const linked = details && (rows.find((r) => r.key === details.row.key) ?? details.row);
  const search = query.trim().toLowerCase();
  const visible = rows.filter((row) => {
    if (search) {
      const text = [row.source.name, row.source.cycle, row.source.official_url, ...row.listings.map((l) => l.name), ...row.templates.map((t) => t.name)]
        .join(" ")
        .toLowerCase();
      if (!text.includes(search)) return false;
    }
    if (filter === "added") return row.listings.length > 0;
    if (filter === "missing") return row.listings.length === 0;
    if (filter === "sections") return needsSections(row);
    if (filter === "pending") return indexPending(row);
    return true;
  });
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1));
  const start = currentPage * PAGE_SIZE;
  const missing = rows.filter((r) => !r.listings.length).length;

  const pick = (f: Filter) => {
    setFilter(f);
    setPage(0);
  };

  /** Both tabs show template state, so both lists are re-read. */
  const refreshAll = async () => {
    await Promise.all([mutate(), mutateCache("competition-templates")]);
  };

  const retryIndex = async (listing: CompetitionListing) => {
    setBusy(true);
    try {
      const result = await competitionAction<{ index_status: string }>("index", { listing_id: listing.id });
      if (result.index_status === "pending") toast.error("Pinecone sync is still pending.");
      else toast.success("Competition indexed in Pinecone.");
      await Promise.all([mutate(), mutateCache(["competition-listing", listing.id])]);
    } catch (err) {
      toast.error((err as Error).message || "The listing could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  const toggleTemplate = async (t: CompetitionTemplate) => {
    setBusy(true);
    try {
      const updated = await changeTemplate(t.id, { active: !t.active });
      toast.success(updated.active ? "Template activated." : "Template deactivated.");
      await Promise.all([refreshAll(), mutateCache(["competition-template", t.id])]);
    } catch (err) {
      toast.error((err as Error).message || "The template could not be updated.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Comps"
        subtitle="The 2026 masterlist, and competitions created here."
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setTarget({ createListing: true })}>
              Add competition
            </Button>
          )
        }
      />

      <Tabs label="Comps view" tabs={{ masterlist: "Masterlist", templates: "Templates" }} value={tab} onChange={setTab} />

      {tab === "templates" && <TemplateList onView={setTemplate} onToggle={(t) => void toggleTemplate(t)} canManage={canManage} busy={busy} />}

      {tab === "masterlist" && data && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCard hero label="COSMIC listing added" value={rows.length - missing} note={`of ${rows.length} competitions`} active={filter === "added"} onClick={() => pick(filter === "added" ? "all" : "added")} />
          <StatCard label="Missing COSMIC listing" value={missing} note="Not in COSMIC yet" active={filter === "missing"} onClick={() => pick(filter === "missing" ? "all" : "missing")} />
          <StatCard label="Needs LMS sections" value={rows.filter(needsSections).length} note="No template, or default sections only" active={filter === "sections"} onClick={() => pick(filter === "sections" ? "all" : "sections")} />
        </div>
      )}

      {tab === "masterlist" && <Panel>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            aria-label="Search competitions"
            value={query}
            placeholder="Search competitions"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            className="flex-1 rounded-full border border-line bg-soft px-4 py-2 text-sm outline-none focus:border-accent focus:bg-card"
          />
          <select
            aria-label="Filter competitions"
            value={filter}
            onChange={(e) => pick(e.target.value as Filter)}
            className="rounded-full border border-line bg-card px-3.5 py-2 text-sm outline-none focus:border-accent"
          >
            {Object.entries(FILTERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <span>{error.message}</span>
            <Button size="sm" onClick={() => mutate()}>
              Retry
            </Button>
          </div>
        )}
        {isLoading && (
          <p role="status" className="py-6 text-sm text-muted">
            Loading COSMIC competitions…
          </p>
        )}
        {data && !visible.length && <p className="py-6 text-sm text-muted">No competitions match this filter.</p>}
        {visible.length > 0 && (
          <>
            <ul className="divide-y divide-line">
              {visible.slice(start, start + PAGE_SIZE).map((row) => (
                <li key={row.key} className="flex flex-col gap-1 pb-3 md:flex-row md:items-center md:pb-0">
                  <button
                    type="button"
                    onClick={() => setDetails({ row, startEditing: false })}
                    className="-mx-2 grid min-w-0 flex-1 gap-2 rounded-2xl px-2 py-3 text-left hover:bg-soft md:grid-cols-[minmax(0,1fr)_13rem_15rem_5.5rem] md:items-center"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{row.source.name}</span>
                      {row.source.cycle && <span className="block text-xs text-muted">{row.source.cycle}</span>}
                    </span>
                    <div>
                      <ListingStatus listings={row.listings} />
                    </div>
                    <div>
                      <TemplateStatus row={row} />
                    </div>
                    <span className="text-xs font-medium text-accent md:text-right">View details</span>
                  </button>
                  {/* Kept as an empty column without a listing, so the rows line up. */}
                  {canManage && (
                    <div className="empty:hidden md:w-28 md:shrink-0 md:text-right md:empty:block">
                      {row.listings.length > 0 && (
                        <Button
                          size="sm"
                          disabled={busy}
                          aria-label={`Edit ${row.listings.length === 1 ? "listing" : "listings"} for ${row.source.name}`}
                          onClick={() => setDetails({ row, startEditing: true })}
                        >
                          {row.listings.length === 1 ? "Edit listing" : "Edit listings"}
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-xs text-muted">
                {start + 1}–{Math.min(start + PAGE_SIZE, visible.length)} of {visible.length}
              </span>
              <div className="flex gap-2">
                <Button size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                  Previous
                </Button>
                <Button size="sm" disabled={start + PAGE_SIZE >= visible.length} onClick={() => setPage(currentPage + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Panel>}

      {details && linked && (
        <RecordDialog
          row={details.row}
          startEditing={details.startEditing}
          busy={busy}
          onRetryIndex={(l) => void retryIndex(l)}
          canManage={canManage}
          onClose={() => setDetails(null)}
          onSaved={() => void refreshAll()}
          linkedRecords={
            <LinkedRecords
              row={linked}
              canManage={canManage}
              busy={busy}
              onSelect={(t) => {
                setDetails(null);
                setTarget(t);
              }}
              onViewTemplate={(t) => {
                setDetails(null);
                setTemplate(t);
              }}
              onRetryIndex={(l) => void retryIndex(l)}
              onToggleTemplate={(t) => void toggleTemplate(t)}
            />
          }
        />
      )}
      {template && <TemplateDialog template={template} canManage={canManage} onClose={() => setTemplate(null)} onSaved={refreshAll} />}
      {target && (
        <CompetitionDialog
          target={target}
          onClose={() => setTarget(null)}
          onSaved={(message, pending) => {
            setTarget(null);
            if (pending) toast.info(message, { description: "Pinecone sync is pending. Retry it from the listing's details." });
            else toast.success(message);
            void refreshAll();
          }}
        />
      )}
    </div>
  );
}
