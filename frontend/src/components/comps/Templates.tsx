"use client";

import { useState } from "react";
import useSWR from "swr";
import { Badge, Button, Dialog, Panel, Tabs } from "@/components/ui";
import { SECTION_TYPES, fetchTemplate, fetchTemplates, templateStatus, type CompetitionTemplate, type TemplateRequirement } from "@/lib/comps";
import { OverviewContent } from "./OverviewContent";

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm">
      <span>{message}</span>
      <Button size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

/** Every COSMIC LMS template, whether or not the masterlist matches it. */
export function TemplateList({ onView }: { onView: (template: CompetitionTemplate) => void }) {
  const { data, error, isLoading, mutate } = useSWR("competition-templates", fetchTemplates);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const templates = (data ?? [])
    .filter((t) => `${t.name} ${t.slug}`.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search templates"
          value={query}
          placeholder="Search templates"
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-48 flex-1 rounded-full border border-line bg-soft px-4 py-2 text-sm outline-none focus:border-accent focus:bg-card"
        />
        {data && <span className="text-sm text-muted">{templates.length} templates</span>}
      </div>
      {isLoading && (
        <p role="status" className="py-6 text-sm text-muted">
          Loading COSMIC templates…
        </p>
      )}
      {error && <LoadError message={error.message} onRetry={() => mutate()} />}
      {data && !templates.length && <p className="py-6 text-sm text-muted">No matching templates.</p>}
      <ul className="divide-y divide-line">
        {templates.map((t) => (
          <li key={t.id} className="grid gap-2 py-3 md:grid-cols-[minmax(0,1fr)_15rem_auto] md:items-center">
            <div className="min-w-0">
              <p className="text-sm font-medium">{t.name}</p>
              <p className="truncate text-xs text-muted">{t.slug}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge className="bg-soft">{templateStatus(t)}</Badge>
              <span className="text-xs text-muted">{t.section_count}</span>
            </div>
            <div>
              <Button size="sm" aria-label={`View template for ${t.name}`} onClick={() => onView(t)}>
                View template
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function wordLimit({ min_words: min, max_words: max }: TemplateRequirement): string | null {
  if (min && max) return `${min}–${max} words`;
  if (min) return `At least ${min} words`;
  return max ? `Up to ${max} words` : null;
}

function RequirementList({ sections }: { sections: TemplateRequirement[] }) {
  return (
    <ul className="space-y-2">
      {sections.map((s) => {
        const meta = [s.submission_type === "group" ? null : s.required ? "Required" : "Optional", wordLimit(s), s.file_max_mb ? `Up to ${s.file_max_mb} MB` : null].filter(Boolean);
        return (
          <li key={s.id} className="space-y-2 break-words rounded-2xl border border-line p-3.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{s.title}</span>
              <Badge className="border border-line">{SECTION_TYPES[s.submission_type] ?? s.submission_type}</Badge>
              {s.is_default && <Badge className="bg-soft text-muted">Default</Badge>}
            </div>
            {meta.length > 0 && <p className="text-xs text-muted">{meta.join(" · ")}</p>}
            {s.instructions && <p className="whitespace-pre-wrap">{s.instructions}</p>}
            {s.help_text && <p className="whitespace-pre-wrap text-muted">{s.help_text}</p>}
            {Boolean(s.options?.length) && (
              <ul className="list-disc pl-5">
                {s.options?.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            )}
            {s.example_response && (
              <details>
                <summary className="cursor-pointer text-muted">Example response</summary>
                <p className="mt-1 whitespace-pre-wrap">{s.example_response}</p>
              </details>
            )}
            {s.children.length > 0 && <RequirementList sections={s.children} />}
          </li>
        );
      })}
    </ul>
  );
}

/** One template, read-only: its sections, and the Details published for it. */
export function TemplateDialog({ template, onClose }: { template: CompetitionTemplate; onClose: () => void }) {
  const { data, error, isLoading, mutate } = useSWR(["competition-template", template.id], () => fetchTemplate(template.id));
  const [tab, setTab] = useState<"sections" | "overview">("sections");

  return (
    <Dialog open xl onClose={onClose} title={data?.name ?? template.name} description={`${templateStatus(template)} · ${template.slug}`} footer={<Button onClick={onClose}>Close</Button>}>
      {isLoading && (
        <p role="status" className="text-sm text-muted">
          Loading template…
        </p>
      )}
      {error && <LoadError message={error.message} onRetry={() => mutate()} />}
      {data && (
        <>
          <Tabs label="Template view" tabs={{ sections: "Sections", overview: "Published Details" }} value={tab} onChange={setTab} />
          {tab === "sections" ? (
            <div className="space-y-3 text-sm">
              {data.description && <p className="text-muted">{data.description}</p>}
              {data.final_deadline && (
                <p className="text-muted">
                  Final deadline <time dateTime={data.final_deadline}>{data.final_deadline}</time>
                </p>
              )}
              {data.compliance_warning && <p className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3">{data.compliance_warning}</p>}
              {data.requirements.length > 0 ? <RequirementList sections={data.requirements} /> : <p className="text-muted">No visible sections in this template.</p>}
            </div>
          ) : (
            <div className="space-y-3">
              {data.overview_source_filename && <p className="break-all text-xs text-muted">Source guide: {data.overview_source_filename}</p>}
              {data.overview ? <OverviewContent overview={data.overview} /> : <p className="text-sm text-muted">COSMIC has no published Details for this template.</p>}
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
