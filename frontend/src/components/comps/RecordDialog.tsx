"use client";

import { useEffect, useId, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Badge, Button, Dialog, Field, Tabs, inputClass, toast } from "@/components/ui";
import { fetchListing, saveListing, websiteHref, type CompetitionListing, type ListingDetail, type ListingFields, type MasterlistRow } from "@/lib/comps";

type FieldDef = { key: keyof ListingFields; label: string; kind?: "long" | "date" | "rating" | "difficulty" };

const GROUPS: { title: string; fields: FieldDef[] }[] = [
  {
    title: "Overview",
    fields: [
      { key: "name", label: "Competition name" },
      { key: "cycle", label: "Edition" },
      { key: "description", label: "Description", kind: "long" },
      { key: "primary_domain", label: "Primary domain" },
      { key: "secondary_domains_raw", label: "Secondary domains" },
    ],
  },
  {
    title: "Registration and deadlines",
    fields: [
      { key: "registration_status", label: "Registration status" },
      { key: "registration_opens_date", label: "Registration opens", kind: "date" },
      { key: "registration_opens_text", label: "Opening date as published" },
      { key: "registration_deadline_date", label: "Registration deadline", kind: "date" },
      { key: "registration_deadline_text", label: "Registration deadline as published" },
      { key: "registration_text", label: "Registration details", kind: "long" },
      { key: "deadline_date", label: "Submission deadline", kind: "date" },
      { key: "deadline_text", label: "Submission deadline as published" },
      { key: "additional_round_text", label: "Additional rounds and deadlines", kind: "long" },
    ],
  },
  {
    title: "Eligibility and submission",
    fields: [
      { key: "eligibility_raw", label: "Age and grade eligibility", kind: "long" },
      { key: "geographic_eligibility_raw", label: "Geographic eligibility", kind: "long" },
      { key: "application_restrictions", label: "Application restrictions", kind: "long" },
      { key: "team_raw", label: "Team size and entry mode", kind: "long" },
      { key: "minimum_project_stage", label: "Minimum project stage", kind: "long" },
      { key: "submission_type", label: "Submission type", kind: "long" },
      { key: "submission_details", label: "Required deliverables", kind: "long" },
    ],
  },
  {
    title: "Ratings and verification",
    fields: [
      { key: "prestige", label: "Prestige", kind: "rating" },
      { key: "selectivity", label: "Selectivity", kind: "rating" },
      { key: "complexity", label: "Complexity", kind: "rating" },
      { key: "time_investment", label: "Time investment", kind: "rating" },
      { key: "difficulty", label: "Difficulty", kind: "difficulty" },
      { key: "verification_confidence", label: "Verification confidence" },
    ],
  },
];
const FIELDS = GROUPS.flatMap((g) => g.fields);
const DIFFICULTY: Record<string, string> = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
const AMBER = "bg-amber-500/15 text-amber-700 dark:text-amber-400";

/** Separate addresses; some records hold several in one value, split by semicolons. */
const websites = (urls: string[]) =>
  urls
    .flatMap((u) => u.split(/;\s*(?=https?:\/\/)/i))
    .map((u) => u.trim())
    .filter(Boolean);

/** Everything known about a competition, skipping empty fields. */
function Facts({ record, urls }: { record: ListingFields; urls: string[] }) {
  const show = ({ key, kind }: FieldDef) => (kind === "rating" ? `${record[key]} / 5` : kind === "difficulty" ? (DIFFICULTY[String(record[key])] ?? record[key]) : record[key]);
  return (
    <div className="space-y-3">
      {GROUPS.map(({ title, fields }) => {
        const visible = fields.filter(({ key }) => record[key] != null && record[key] !== "");
        const links = title === "Overview" ? [...new Set(websites(urls))] : [];
        if (!visible.length && !links.length) return null;
        return (
          <section key={title} className="space-y-3 rounded-2xl border border-line p-4 text-sm">
            <h3 className="font-semibold">{title}</h3>
            <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
              {visible.map((f) => (
                <div key={f.key} className={f.kind === "long" ? "sm:col-span-2" : undefined}>
                  <dt className="text-xs text-muted">{f.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap break-words">{show(f)}</dd>
                </div>
              ))}
              {links.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted">Official websites</dt>
                  <dd className="mt-0.5 space-y-1">
                    {links.map((link) => {
                      const href = websiteHref(link);
                      return (
                        <p key={link} className="break-all">
                          {href ? (
                            <a href={href} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                              {link} ↗
                            </a>
                          ) : (
                            link
                          )}
                        </p>
                      );
                    })}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

function ListingForm({
  id,
  listing,
  saving,
  onSaving,
  onSaved,
  onUnchanged,
}: {
  id: string;
  listing: ListingDetail;
  saving: boolean;
  onSaving: (saving: boolean) => void;
  onSaved: (listing: ListingDetail) => void;
  onUnchanged: () => void;
}) {
  const original = (key: keyof ListingFields) => String(listing[key] ?? "");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map(({ key }) => [key, original(key)])));
  const [initialUrls] = useState(() => websites(listing.official_urls).join("\n"));
  const [urls, setUrls] = useState(initialUrls);
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    // Only changed fields are sent; an emptied one is cleared.
    const patch: Partial<ListingFields> & { official_urls?: string[] } = Object.fromEntries(
      FIELDS.filter(({ key }) => values[key] !== original(key)).map(({ key, kind }) => {
        const value = values[key].trim();
        return [key, value ? (kind === "rating" ? Number(value) : value) : null];
      }),
    );
    if (patch.name === null) return setError("Enter the competition name.");
    if (urls !== initialUrls) {
      const items = urls
        .split(/\r?\n/)
        .map((u) => u.trim())
        .filter(Boolean);
      if (items.some((u) => !websiteHref(u))) return setError("Enter one HTTP or HTTPS website per line.");
      patch.official_urls = items;
    }
    if (!Object.keys(patch).length) return onUnchanged();
    onSaving(true);
    setError("");
    try {
      onSaved(await saveListing(listing.id, listing.updated_at, patch));
    } catch (err) {
      setError((err as Error).message || "Could not save the listing.");
    } finally {
      onSaving(false);
    }
  };

  const input = ({ key, kind }: FieldDef) => {
    const value = values[key];
    const change = (text: string) => setValues((v) => ({ ...v, [key]: text }));
    if (kind === "long") return <textarea rows={3} value={value} onChange={(e) => change(e.target.value)} className={inputClass} />;
    if (kind === "difficulty") {
      return (
        <select value={value} onChange={(e) => change(e.target.value)} className={inputClass}>
          <option value="">Unspecified</option>
          {value && !(value in DIFFICULTY) && <option value={value}>{value}</option>}
          {Object.entries(DIFFICULTY).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        type={kind === "rating" ? "number" : (kind ?? "text")}
        required={key === "name"}
        min={kind === "rating" ? 1 : undefined}
        max={kind === "rating" ? 5 : undefined}
        value={value}
        onChange={(e) => change(e.target.value)}
        className={inputClass}
      />
    );
  };

  return (
    <form id={id} onSubmit={save} className="space-y-4">
      <p className="text-sm text-muted">Changes are saved in COSMIC and synced to Pinecone.</p>
      {GROUPS.map(({ title, fields }) => (
        <fieldset key={title} disabled={saving} className="grid min-w-0 gap-3 rounded-2xl border border-line px-4 pt-2 pb-4 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold">{title}</legend>
          {fields.map((f) => (
            <div key={f.key} className={f.kind === "long" ? "sm:col-span-2" : undefined}>
              <Field label={f.kind === "rating" ? `${f.label} (1–5)` : f.label}>{input(f)}</Field>
            </div>
          ))}
          {title === "Overview" && (
            <div className="sm:col-span-2">
              <Field label="Official websites" hint="One URL per line.">
                <textarea rows={2} value={urls} onChange={(e) => setUrls(e.target.value)} className={inputClass} />
              </Field>
            </div>
          )}
        </fieldset>
      ))}
      {error && (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

const listingKey = (id: string) => ["competition-listing", id];

function ListingView({
  listing,
  canManage,
  busy,
  autoEdit,
  onEdit,
  onRetryIndex,
}: {
  listing: CompetitionListing;
  canManage: boolean;
  busy: boolean;
  /** Go straight to the editor once the latest values have loaded. */
  autoEdit: boolean;
  onEdit: (listing: ListingDetail) => void;
  onRetryIndex: (listing: CompetitionListing) => void;
}) {
  const { data, error, isLoading, isValidating, mutate } = useSWR(listingKey(listing.id), () => fetchListing(listing.id));
  const opening = autoEdit && !error;
  useEffect(() => {
    if (opening && data && !isValidating) onEdit(data);
  }, [opening, data, isValidating, onEdit]);
  return (
    <div className="space-y-4">
      {(isLoading || opening) && (
        <p role="status" className="text-sm text-muted">
          Loading COSMIC listing…
        </p>
      )}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <span>{error.message}</span>
          <Button size="sm" onClick={() => mutate()}>
            Retry
          </Button>
        </div>
      )}
      {data && !opening && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-soft">{data.region}</Badge>
              <Badge className={data.current ? "bg-done/15 text-done" : "bg-soft text-muted"}>{data.current ? "Current listing" : "Non-current listing"}</Badge>
              {data.masterlist_index_status === "pending" && <Badge className={AMBER}>Pinecone sync pending</Badge>}
              {data.masterlist_index_status === "indexed" && <Badge className="bg-done/15 text-done">Synced to Pinecone</Badge>}
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                {data.masterlist_index_status === "pending" && (
                  <Button size="sm" disabled={busy} onClick={() => onRetryIndex(listing)}>
                    Retry Pinecone sync
                  </Button>
                )}
                <Button size="sm" disabled={busy || isValidating} onClick={() => onEdit(data)}>
                  Edit listing
                </Button>
              </div>
            )}
          </div>
          <Facts record={data} urls={data.official_urls} />
        </>
      )}
    </div>
  );
}

/**
 * One competition in full: its COSMIC listing (editable by admins), its entry
 * on the masterlist, and the listings and templates linked to it.
 */
export function RecordDialog({
  row,
  canManage,
  startEditing,
  busy,
  linkedRecords,
  onClose,
  onSaved,
  onRetryIndex,
}: {
  row: MasterlistRow;
  canManage: boolean;
  /** Open on the editor. With several listings, the admin picks one first. */
  startEditing: boolean;
  busy: boolean;
  linkedRecords: React.ReactNode;
  onClose: () => void;
  onSaved: () => void;
  onRetryIndex: (listing: CompetitionListing) => void;
}) {
  const { mutate } = useSWRConfig();
  const formId = useId();
  const onMasterlist = row.source_row !== null;
  const [listingId, setListingId] = useState(row.listings[0]?.id);
  const [tab, setTab] = useState<"listing" | "masterlist" | "linked">(row.listings.length ? "listing" : onMasterlist ? "masterlist" : "linked");
  // The values and revision being edited, kept as they were when editing began.
  const [editing, setEditing] = useState<ListingDetail | null>(null);
  const [autoEdit, setAutoEdit] = useState(canManage && startEditing && row.listings.length === 1);
  const [saving, setSaving] = useState(false);
  const listing = row.listings.find((l) => l.id === listingId);

  // Re-read on the way out, so another try after a conflict starts from the latest values.
  const stopEditing = () => {
    if (editing) void mutate(listingKey(editing.id));
    setEditing(null);
  };

  return (
    <Dialog
      open
      xl
      persistent={editing !== null}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={row.source.name}
      description={[row.source.cycle, row.source.primary_domain].filter(Boolean).join(" · ") || "Competition details"}
      footer={
        editing ? (
          <>
            <Button disabled={saving} onClick={stopEditing}>
              Discard changes
            </Button>
            <Button variant="primary" type="submit" form={formId} disabled={saving}>
              {saving ? "Saving…" : "Save and sync"}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Close</Button>
        )
      }
    >
      <Tabs
        label="Competition view"
        disabled={editing !== null}
        tabs={{ ...(row.listings.length ? { listing: "COSMIC listing" } : {}), ...(onMasterlist ? { masterlist: "Masterlist entry" } : {}), linked: "Linked records" }}
        value={tab}
        onChange={(next) => {
          setAutoEdit(false);
          setTab(next);
        }}
      />
      {tab === "listing" && listing && (
        <>
          {row.listings.length > 1 && (
            <Field label="COSMIC listing">
              <select value={listing.id} disabled={editing !== null} onChange={(e) => setListingId(e.target.value)} className={inputClass}>
                {row.listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {[l.region, l.name, l.cycle, l.slug].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {editing ? (
            <ListingForm
              id={formId}
              listing={editing}
              saving={saving}
              onSaving={setSaving}
              onUnchanged={stopEditing}
              onSaved={(updated) => {
                void mutate(listingKey(updated.id), updated, { revalidate: false });
                setEditing(null);
                onSaved();
                if (updated.masterlist_index_status === "indexed") toast.success("Listing saved in COSMIC and synced to Pinecone.");
                else if (updated.masterlist_index_status === "pending") toast.info("Listing saved in COSMIC.", { description: "Pinecone sync is pending." });
                else toast.info("Listing saved in COSMIC.", { description: "Pinecone sync status is unavailable." });
              }}
            />
          ) : (
            <ListingView
              key={listing.id}
              listing={listing}
              canManage={canManage}
              busy={busy}
              autoEdit={autoEdit}
              onEdit={(latest) => {
                setAutoEdit(false);
                setEditing(latest);
              }}
              onRetryIndex={onRetryIndex}
            />
          )}
        </>
      )}
      {tab === "masterlist" && <Facts record={row.source} urls={[row.source.official_url]} />}
      {tab === "linked" && linkedRecords}
    </Dialog>
  );
}
