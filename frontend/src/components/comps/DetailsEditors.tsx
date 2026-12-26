"use client";

import { Button, Field, inputClass } from "@/components/ui";
import type { CompetitionOverview, TemplateDetailsFields } from "@/lib/comps";

function TextField({
  label,
  value,
  onChange,
  type = "text",
  multiline,
  required,
}: {
  label: string;
  value?: string | null;
  onChange: (value: string) => void;
  type?: "text" | "date" | "url";
  multiline?: boolean;
  required?: boolean;
}) {
  return (
    <Field label={label}>
      {multiline ? (
        <textarea rows={3} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      ) : (
        <input type={type} required={required} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      )}
    </Field>
  );
}

/** The template's own settings, as staff see them. */
export function TemplateDetailsEditor({ value, onChange }: { value: TemplateDetailsFields; onChange: (value: TemplateDetailsFields) => void }) {
  return (
    <div className="space-y-4">
      <TextField label="Name" required value={value.name} onChange={(name) => onChange({ ...value, name })} />
      <TextField label="Description" multiline value={value.description} onChange={(description) => onChange({ ...value, description })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Final deadline" type="date" value={value.final_deadline} onChange={(final_deadline) => onChange({ ...value, final_deadline })} />
        <TextField label="Matcher listing slug" value={value.comp_ai_slug} onChange={(comp_ai_slug) => onChange({ ...value, comp_ai_slug })} />
      </div>
      <TextField label="Compliance warning" multiline value={value.compliance_warning} onChange={(compliance_warning) => onChange({ ...value, compliance_warning })} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--accent)]"
          checked={value.downloads_enabled}
          onChange={(e) => onChange({ ...value, downloads_enabled: e.target.checked })}
        />
        Offer generated .docx downloads
      </label>
    </div>
  );
}

const FACTS = { name: "Name", tagline: "Tagline", focus: "Focus", participation: "Participation", eligibility: "Eligibility" } as const;
const ROADMAP = { now: "Now", afterReview: "After mentor review", then: "Later" } as const;

function ItemHeading({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-medium">{title}</span>
      <Button size="sm" variant="ghost" aria-label={`Remove ${title}`} onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

const itemClass = "space-y-3 rounded-2xl border border-line p-4";

/** `list` with `item` changed, matched by identity since rules and links have no id. */
const patched = <T,>(list: T[], item: T, fields: Partial<T>) => list.map((x) => (x === item ? { ...x, ...fields } : x));

/** The Details students see: facts, stages with deliverables, rules, links and the roadmap. */
export function PublishedDetailsEditor({ value, onChange }: { value: CompetitionOverview; onChange: (value: CompetitionOverview) => void }) {
  const stages = value.stages ?? [];
  const rules = value.rules ?? [];
  const links = value.links ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(FACTS) as (keyof typeof FACTS)[]).map((key) => (
          <TextField key={key} label={FACTS[key]} value={value[key]} onChange={(text) => onChange({ ...value, [key]: text })} />
        ))}
        <TextField
          label="Official website"
          type="url"
          value={value.officialWebsite?.url}
          onChange={(url) => onChange({ ...value, officialWebsite: { label: "Official website", url } })}
        />
      </div>

      <Section title="Stages">
        {stages.map((stage, i) => {
          const change = (fields: Partial<typeof stage>) => onChange({ ...value, stages: patched(stages, stage, fields) });
          const deliverables = stage.deliverables ?? [];
          return (
            <div key={stage.key} className={itemClass}>
              <ItemHeading title={`Stage ${i + 1}`} onRemove={() => onChange({ ...value, stages: stages.filter((s) => s !== stage) })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Stage name" value={stage.name} onChange={(name) => change({ name })} />
                <TextField label="Deadline" type="date" value={stage.deadline?.date} onChange={(date) => change({ deadline: { date } })} />
              </div>
              <TextField label="Stage description" multiline value={stage.description} onChange={(description) => change({ description })} />
              <TextField label="Includes (comma separated)" value={stage.includes?.join(",")} onChange={(text) => change({ includes: text.split(",") })} />
              {deliverables.map((d, n) => (
                <div key={n} className="space-y-3 rounded-2xl bg-soft p-3.5">
                  <ItemHeading title={`Deliverable ${n + 1}`} onRemove={() => change({ deliverables: deliverables.filter((x) => x !== d) })} />
                  <TextField label="Title" value={d.title} onChange={(title) => change({ deliverables: patched(deliverables, d, { title }) })} />
                  <TextField label="Requirement" value={d.requirement} onChange={(requirement) => change({ deliverables: patched(deliverables, d, { requirement }) })} />
                  <TextField label="Note" value={d.note} onChange={(note) => change({ deliverables: patched(deliverables, d, { note }) })} />
                </div>
              ))}
              <Button size="sm" onClick={() => change({ deliverables: [...deliverables, { title: "", requirement: "", note: "" }] })}>
                Add deliverable
              </Button>
            </div>
          );
        })}
        <Button size="sm" onClick={() => onChange({ ...value, stages: [...stages, { key: crypto.randomUUID(), name: "" }] })}>
          Add stage
        </Button>
      </Section>

      <Section title="Rules">
        {rules.map((rule, i) => (
          <div key={i} className={itemClass}>
            <ItemHeading title={`Rule ${i + 1}`} onRemove={() => onChange({ ...value, rules: rules.filter((r) => r !== rule) })} />
            <TextField label="Rule name" value={rule.label} onChange={(label) => onChange({ ...value, rules: patched(rules, rule, { label }) })} />
            <TextField label="Rule text" multiline value={rule.text} onChange={(text) => onChange({ ...value, rules: patched(rules, rule, { text }) })} />
          </div>
        ))}
        <Button size="sm" onClick={() => onChange({ ...value, rules: [...rules, { label: "", text: "" }] })}>
          Add rule
        </Button>
      </Section>

      <Section title="Links">
        {links.map((link, i) => (
          <div key={i} className={itemClass}>
            <ItemHeading title={`Link ${i + 1}`} onRemove={() => onChange({ ...value, links: links.filter((l) => l !== link) })} />
            <TextField label="Link label" value={link.label} onChange={(label) => onChange({ ...value, links: patched(links, link, { label }) })} />
            <TextField label="URL" type="url" value={link.url} onChange={(url) => onChange({ ...value, links: patched(links, link, { url }) })} />
          </div>
        ))}
        <Button size="sm" onClick={() => onChange({ ...value, links: [...links, { label: "", url: "" }] })}>
          Add link
        </Button>
      </Section>

      <Section title="Submission roadmap">
        {(Object.keys(ROADMAP) as (keyof typeof ROADMAP)[]).map((key) => {
          const item = value.roadmap?.[key];
          const change = (fields: { title?: string; text?: string }) =>
            onChange({ ...value, roadmap: { ...value.roadmap, [key]: { title: item?.title ?? null, text: item?.text ?? null, ...fields } } });
          return (
            <fieldset key={key} className={itemClass}>
              <legend className="px-1 text-sm font-medium">{ROADMAP[key]}</legend>
              <TextField label="Title" value={item?.title} onChange={(title) => change({ title })} />
              <TextField label="Instructions" multiline value={item?.text} onChange={(text) => change({ text })} />
            </fieldset>
          );
        })}
      </Section>
    </div>
  );
}
