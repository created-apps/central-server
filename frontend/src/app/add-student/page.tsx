"use client";

import { useCallback, useEffect, useState } from "react";
import { useIsAdmin } from "@/components/AuthProvider";
import { Badge, Button, Field, PageHeader, Panel, inputClass, toast } from "@/components/ui";
import {
  ENC_PROGRAMMES,
  PROGRAM_CODES,
  ops,
  useCurriculumSubjects,
  useMentors,
  usePocOwners,
  type ManualStudentInput,
  type ManualStudentPreview,
  type ManualStudentRequestStatus,
  type ProgramCode,
} from "@/lib/ops";

const INITIAL: ManualStudentInput = {
  student_name: "",
  student_email: "",
  student_phone: "",
  parent_name: "",
  parent_email: "",
  parent_phone: "",
  program_code: "PPP",
  program_label: "PPP",
  project_name: "",
  project_title: "",
  project_description: "",
  curriculum_subject: "",
  poc_owner_id: "",
  mentor_name: "",
  research_mentor_name: "",
  group_exists: false,
  whatsapp_jid: "",
  is_primary: true,
};

/** Requests in these states need no retry. */
const SETTLED = ["DONE", "ROSTER_PENDING", "BLOCKED"];

function TextField({ label, value, onChange, type = "text", placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <Field label={label}>
      <input required type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputClass} />
    </Field>
  );
}

function Pick({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <Field label={label}>
      <select required value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {children}
      </select>
    </Field>
  );
}

/**
 * Adds one student by hand. The details are checked first (identities,
 * conflicts, connections to WhatsApp, SYNC and COSMIC); only then can the
 * flow be started, or the student saved to the roster pool when there is no
 * group yet. Admin-only.
 */
export default function AddStudentPage() {
  const isAdmin = useIsAdmin();
  const { data: mentors } = useMentors();
  const { data: pocs } = usePocOwners();
  const { data: subjects } = useCurriculumSubjects();
  const [form, setForm] = useState<ManualStudentInput>(INITIAL);
  const [groupChoice, setGroupChoice] = useState<"" | "yes" | "no">("");
  const [preview, setPreview] = useState<ManualStudentPreview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [pending, setPending] = useState(false);
  const [requests, setRequests] = useState<ManualStudentRequestStatus[] | null>(null);

  const set = <K extends keyof ManualStudentInput>(key: K, value: ManualStudentInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const reload = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setRequests(await ops.listManualStudents());
    } catch {
      setRequests((r) => r ?? []); // The form still works without the list.
    }
  }, [isAdmin]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const chooseProgram = (code: ProgramCode) =>
    setForm((f) => ({
      ...f,
      program_code: code,
      program_label: code === "ENC" ? ENC_PROGRAMMES[0] : code,
      // CMP has no regular mentor; only RBP has a research mentor.
      mentor_name: code === "CMP" ? "" : f.mentor_name,
      research_mentor_name: code === "RBP" ? f.research_mentor_name : "",
    }));

  const complete = Boolean(
    groupChoice &&
      form.student_name &&
      form.student_email &&
      form.student_phone &&
      form.parent_name &&
      form.parent_email &&
      form.parent_phone &&
      form.project_name &&
      form.project_title &&
      form.project_description &&
      form.curriculum_subject &&
      form.poc_owner_id &&
      (groupChoice === "no" || form.whatsapp_jid) &&
      (form.program_code === "CMP" || form.mentor_name) &&
      (form.program_code !== "RBP" || form.research_mentor_name),
  );

  const body = () => ({ ...form, group_exists: groupChoice === "yes" });

  const review = async () => {
    if (!complete) return;
    setPending(true);
    try {
      setPreview(await ops.previewManualStudent(body()));
      setReviewing(true);
    } catch (err) {
      toast.error((err as Error).message || "The connection checks failed.");
    } finally {
      setPending(false);
    }
  };

  const submit = async () => {
    if (!preview || preview.blocked) return;
    setPending(true);
    try {
      const created = await ops.createManualStudent(body());
      toast.success(created.status === "ROSTER_PENDING" ? "Student saved in the roster pool" : "Student flow started");
      setReviewing(false);
      setPreview(null);
      setForm(INITIAL);
      setGroupChoice("");
      await reload();
    } catch (err) {
      toast.error("Not finished", { description: `${(err as Error).message || "Something went wrong"}. The request was saved and can be retried below.` });
      await reload();
    } finally {
      setPending(false);
    }
  };

  const retry = async (id: string) => {
    setPending(true);
    try {
      await ops.retryManualStudent(id);
      toast.success("Retry completed");
    } catch (err) {
      toast.error((err as Error).message || "The retry failed.");
    } finally {
      await reload();
      setPending(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <PageHeader title="Add a student" />
        <Panel>
          <p className="text-sm text-muted">Adding a student by hand needs admin access. Ask an admin to do this.</p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Add a student"
        subtitle="Check identities and connections, then add the student to the roster pool or to an existing WhatsApp project group."
      />

      {!reviewing ? (
        <Panel title="Student and project details">
          <div className="space-y-6">
            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Student and parent</p>
              <div className="grid gap-4 md:grid-cols-3">
                <TextField label="Student name" value={form.student_name} onChange={(v) => set("student_name", v)} />
                <TextField label="Student email" type="email" value={form.student_email} onChange={(v) => set("student_email", v)} />
                <TextField label="Student phone (with country code)" value={form.student_phone} onChange={(v) => set("student_phone", v)} placeholder="919876543210" />
                <TextField label="Parent name" value={form.parent_name} onChange={(v) => set("parent_name", v)} />
                <TextField label="Parent email" type="email" value={form.parent_email} onChange={(v) => set("parent_email", v)} />
                <TextField label="Parent phone (with country code)" value={form.parent_phone} onChange={(v) => set("parent_phone", v)} placeholder="919876543210" />
              </div>
            </section>

            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Programme and project</p>
              <div className="grid gap-4 md:grid-cols-3">
                <Pick label="Programme" value={form.program_code} onChange={(v) => chooseProgram(v as ProgramCode)}>
                  {PROGRAM_CODES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Pick>
                {form.program_code === "ENC" && (
                  <Pick label="ENC programme" value={form.program_label} onChange={(v) => set("program_label", v)}>
                    {ENC_PROGRAMMES.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </Pick>
                )}
                <TextField label="Project name" value={form.project_name} onChange={(v) => set("project_name", v)} />
                <TextField label="Project title" value={form.project_title} onChange={(v) => set("project_title", v)} />
                <Pick label="Curriculum" value={form.curriculum_subject} onChange={(v) => set("curriculum_subject", v)}>
                  <option value="">Select</option>
                  {(subjects ?? []).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Pick>
                <Pick label="POC owner" value={form.poc_owner_id} onChange={(v) => set("poc_owner_id", v)}>
                  <option value="">Select</option>
                  {(pocs ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Pick>
                {form.program_code !== "CMP" && (
                  <Pick label="Regular mentor" value={form.mentor_name ?? ""} onChange={(v) => set("mentor_name", v)}>
                    <option value="">Select</option>
                    {(mentors ?? []).map((m) => (
                      <option key={m.name}>{m.name}</option>
                    ))}
                  </Pick>
                )}
                {form.program_code === "RBP" && (
                  <Pick label="Research mentor" value={form.research_mentor_name ?? ""} onChange={(v) => set("research_mentor_name", v)}>
                    <option value="">Select</option>
                    {(mentors ?? []).map((m) => (
                      <option key={m.name}>{m.name}</option>
                    ))}
                  </Pick>
                )}
                <div className="md:col-span-3">
                  <Field label="Project description">
                    <textarea required rows={4} value={form.project_description} onChange={(e) => set("project_description", e.target.value)} className={inputClass} />
                  </Field>
                </div>
              </div>
            </section>

            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">WhatsApp group</p>
              <div className="grid gap-4 md:grid-cols-3">
                <fieldset>
                  <legend className="text-xs font-medium text-muted">
                    Group already created? <span className="text-red-600 dark:text-red-400">*</span>
                  </legend>
                  <div className="mt-2 flex gap-2">
                    {(["yes", "no"] as const).map((v) => (
                      <label
                        key={v}
                        className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm ${groupChoice === v ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-soft"}`}
                      >
                        <input
                          type="radio"
                          name="group-exists"
                          className="sr-only"
                          checked={groupChoice === v}
                          onChange={() => {
                            setGroupChoice(v);
                            set("group_exists", v === "yes");
                          }}
                        />
                        {v === "yes" ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {groupChoice === "yes" && (
                  <TextField label="WhatsApp group JID" value={form.whatsapp_jid ?? ""} onChange={(v) => set("whatsapp_jid", v)} placeholder="120363…@g.us" />
                )}
                <label className="flex items-end gap-2 pb-2.5 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={form.is_primary} onChange={(e) => set("is_primary", e.target.checked)} />
                  Primary student for a new group
                </label>
              </div>
              {groupChoice === "no" && <p className="mt-2 text-xs text-muted">With no group yet, the student is saved to the roster pool and can be grouped from Intake.</p>}
            </section>

            <div className="flex justify-end">
              <Button variant="primary" disabled={!complete || pending} onClick={review}>
                {pending ? "Checking…" : "Review & check connections"}
              </Button>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title="Final review">
          <dl className="grid gap-3 text-sm md:grid-cols-2">
            {[
              ["Student", `${form.student_name} · ${form.student_email} · ${form.student_phone}`],
              ["Parent", `${form.parent_name} · ${form.parent_email} · ${form.parent_phone}`],
              ["Programme and project", `${form.program_label} · ${form.project_title}`],
              ["Group", groupChoice === "yes" ? form.whatsapp_jid : "No group yet: save to the roster pool"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-soft px-4 py-3">
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <div className={`mt-4 rounded-2xl border p-4 ${preview?.blocked ? "border-red-500/40 bg-red-500/5" : "border-done/40 bg-done/5"}`}>
            <p className="text-sm font-semibold">{preview?.blocked ? "Blocked: fix these before continuing" : "Identity and connection checks passed"}</p>
            {preview?.conflicts.map((c) => (
              <p key={c} className="mt-1 text-sm text-red-600 dark:text-red-400">
                {c}
              </p>
            ))}
            {preview?.integration_errors?.map((e) => (
              <p key={e} className="mt-1 text-sm text-amber-700 dark:text-amber-400">
                Unavailable right now, so the request will be saved for retry: {e}
              </p>
            ))}
            {preview?.checks && Object.keys(preview.checks).length > 0 && (
              <details className="mt-2 text-xs text-muted">
                <summary className="cursor-pointer select-none">Check details</summary>
                <pre className="mt-2 overflow-auto whitespace-pre-wrap">{JSON.stringify(preview.checks, null, 2)}</pre>
              </details>
            )}
          </div>
          <div className="mt-4 flex justify-between">
            <Button onClick={() => setReviewing(false)} disabled={pending}>
              Back
            </Button>
            <Button variant="primary" disabled={pending || preview?.blocked} onClick={submit}>
              {pending ? "Creating…" : "Create student flow"}
            </Button>
          </div>
        </Panel>
      )}

      <Panel title="Recent manual additions">
        {requests === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : requests.length === 0 ? (
          <p className="text-sm text-muted">No manual additions yet.</p>
        ) : (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-line p-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{r.payload.student_name}</span>
                    <Badge
                      className={
                        r.status === "DONE"
                          ? "bg-done/15 text-done"
                          : r.status === "BLOCKED"
                            ? "bg-red-500/10 text-red-600 dark:text-red-400"
                            : r.status === "ROSTER_PENDING"
                              ? "bg-soft text-muted"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted">
                    Assessment {r.assessment} · WhatsApp {r.whatsapp} · SYNC {r.sync} · COSMIC {r.cosmic}
                    {r.attempts > 1 ? ` · ${r.attempts} attempts` : ""}
                  </p>
                  {r.lastError && <p className="text-xs text-red-600 dark:text-red-400">{r.lastError}</p>}
                </div>
                {!SETTLED.includes(r.status) && (
                  <Button size="sm" disabled={pending} onClick={() => retry(r.id)}>
                    Retry now
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
