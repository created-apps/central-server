import { websiteHref, type CompetitionOverview } from "@/lib/comps";

const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="text-sm font-semibold">{children}</h3>;

/** A competition's Details as COSMIC publishes them: facts, stages, rules, roadmap and links. */
export function OverviewContent({ overview }: { overview: CompetitionOverview }) {
  const facts = [
    ["Focus", overview.focus],
    ["Participation", overview.participation],
    ["Eligibility", overview.eligibility],
  ].filter(([, value]) => value);
  // Only real http(s) links are shown.
  const links = [overview.officialWebsite, ...(overview.links ?? [])].flatMap((link) => {
    const href = link?.url && websiteHref(link.url);
    return link && href ? [{ label: link.label, href }] : [];
  });
  const roadmap = [overview.roadmap?.now, overview.roadmap?.afterReview, overview.roadmap?.then].filter((item) => item?.title || item?.text);

  return (
    <div className="space-y-5 break-words text-sm">
      {overview.tagline && <p>{overview.tagline}</p>}
      {facts.length > 0 && (
        <dl className="grid gap-2 sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="rounded-2xl bg-soft px-3.5 py-3">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-0.5">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {Boolean(overview.stages?.length) && (
        <section className="space-y-2">
          <Heading>Stages</Heading>
          {overview.stages?.map((stage) => (
            <article key={stage.key} className="space-y-2 rounded-2xl border border-line p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-medium">{stage.name}</h4>
                {stage.deadline?.date && (
                  <time className="text-xs text-muted" dateTime={stage.deadline.date}>
                    {stage.deadline.date}
                  </time>
                )}
              </div>
              {stage.description && <p className="text-muted">{stage.description}</p>}
              {Boolean(stage.deliverables?.length) && (
                <ul className="list-disc space-y-1.5 pl-5">
                  {stage.deliverables?.map((d, i) => (
                    <li key={`${d.title}-${i}`}>
                      <span className="font-medium">{d.title}</span>
                      {d.requirement && <p>{d.requirement}</p>}
                      {d.note && <p className="text-muted">{d.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}
      {Boolean(overview.rules?.length) && (
        <section className="space-y-2">
          <Heading>Rules</Heading>
          <ul className="list-disc space-y-1.5 pl-5">
            {overview.rules?.map((rule, i) => (
              <li key={`${rule.label}-${i}`}>
                <span className="font-medium">{rule.label}</span>
                {rule.text && <p>{rule.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {roadmap.length > 0 && (
        <section className="space-y-2">
          <Heading>Submission roadmap</Heading>
          <ol className="list-decimal space-y-1.5 pl-5">
            {roadmap.map((item, i) => (
              <li key={i}>
                {item?.title && <span className="font-medium">{item.title}</span>}
                {item?.text && <p>{item.text}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {links.length > 0 && (
        <section className="space-y-2">
          <Heading>Links</Heading>
          <ul className="space-y-1">
            {links.map(({ href, label }, i) => (
              <li key={`${href}-${i}`}>
                <a href={href} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                  {label || href}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
