"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useIsAdmin } from "@/components/AuthProvider";
import { Avatar, Badge, Button, Field, PageHeader, Panel, inputClass, toast } from "@/components/ui";
import { PROGRAM_CODES, formatPhone, ops, programName, useIntakeStudents, type IntakeStudent, type ProgramCode } from "@/lib/ops";

/**
 * Intake: pick one or more students from the intake pool and create their
 * single shared WhatsApp group and project flow. One of them is the primary
 * student. Creating a group is admin-only.
 */
export default function IntakePage() {
  const isAdmin = useIsAdmin();
  const { data, error, isLoading, mutate } = useIntakeStudents();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [primary, setPrimary] = useState<string | null>(null);
  const [program, setProgram] = useState<ProgramCode | "">("");
  const [projectName, setProjectName] = useState("");
  const [pending, setPending] = useState(false);

  const students = data ?? [];
  const selectedRows = students.filter((s) => selected.includes(s.id));
  // Students already tagged with a programme on the sheet must agree.
  const fixedPrograms = useMemo(() => [...new Set(selectedRows.map((s) => s.program_code).filter(Boolean))] as ProgramCode[], [selectedRows]);
  const programConflict = fixedPrograms.length > 1;
  // ENC (enclave) groups need two or more students from the same specific programme.
  const encLabels = new Set(selectedRows.filter((s) => s.program_code === "ENC").map((s) => s.program_label).filter(Boolean));
  const encLabelConflict = program === "ENC" && encLabels.size > 1;
  const encTooFew = program === "ENC" && selected.length < 2;

  useEffect(() => {
    if (fixedPrograms.length === 1) setProgram(fixedPrograms[0]);
  }, [fixedPrograms.join("|")]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.student_name, s.student_email, s.student_phone, s.parent_name, s.project_name].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [students, query]);

  const toggle = (s: IntakeStudent) => {
    if (selected.includes(s.id)) {
      const next = selected.filter((id) => id !== s.id);
      setSelected(next);
      if (primary === s.id) setPrimary(next[0] ?? null);
      return;
    }
    setSelected([...selected, s.id]);
    if (!primary) setPrimary(s.id);
    if (!projectName && s.project_name) setProjectName(s.project_name);
    if (!program && s.program_code) setProgram(s.program_code);
  };

  const reset = () => {
    setSelected([]);
    setPrimary(null);
    setProgram("");
    setProjectName("");
  };

  const canCreate =
    isAdmin && !pending && Boolean(primary) && Boolean(program) && selected.length > 0 && !programConflict && !encLabelConflict && !encTooFew;

  const create = async () => {
    if (!canCreate || !primary || !program) return;
    setPending(true);
    try {
      const result = await ops.createIntakeRoster({
        intake_row_ids: selected,
        primary_intake_row_id: primary,
        program_code: program,
        ...(projectName.trim() ? { project_name: projectName.trim() } : {}),
      });
      toast.success(`Created ${result.group_name}`, {
        description: `${selected.length} student${selected.length === 1 ? "" : "s"}. The welcome goes out once every student and parent has joined.`,
      });
      if (result.warning) toast.info("Created, with a warning", { description: result.warning });
      reset();
      await mutate();
    } catch (err) {
      toast.error((err as Error).message || "Could not create the project group.");
      await mutate();
    } finally {
      setPending(false);
    }
  };

  if (error) return <Panel>{error.message || "Could not load the intake students."}</Panel>;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Intake"
        subtitle="Select one or more students, then create their single shared WhatsApp group and project flow."
        actions={
          <Link href="/groups" className="inline-flex items-center rounded-full border border-accent/70 bg-card px-4 py-2 text-sm font-medium text-accent hover:bg-accent-soft">
            View groups
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Available students" action={<Badge className="bg-soft text-muted">{isLoading ? "…" : `${students.length} available`}</Badge>}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, phone, parent or project"
            className="mb-3 w-full rounded-full border border-line bg-soft px-4 py-2 text-sm outline-none focus:border-accent focus:bg-card"
          />
          {isLoading ? (
            <p className="py-8 text-sm text-muted">Loading intake students…</p>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">{students.length ? "No students match this search." : "No intake students are waiting for a group."}</p>
          ) : (
            <ul className="space-y-2">
              {visible.map((s) => {
                const checked = selected.includes(s.id);
                return (
                  <li key={s.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors ${
                        checked ? "border-accent bg-accent-soft/60" : "border-line hover:bg-soft"
                      } ${!isAdmin ? "cursor-default" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-2.5 h-4 w-4 accent-[var(--accent)]"
                        checked={checked}
                        disabled={!isAdmin || pending}
                        onChange={() => toggle(s)}
                      />
                      <Avatar name={s.student_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold">{s.student_name}</span>
                          {s.program_code && <Badge className="border border-line">{programName(s)}</Badge>}
                          <span className="text-xs text-muted">row {s.row_number}</span>
                        </div>
                        <p className="truncate text-xs text-muted">
                          {s.student_email ?? "No email"} · {formatPhone(s.student_phone)}
                        </p>
                        <p className="truncate text-xs text-muted">
                          Parent: {s.parent_name ?? "Unknown"} · {s.parent_phone ? formatPhone(s.parent_phone) : "No phone"}
                          {s.project_name ? ` · ${s.project_name}` : ""}
                        </p>
                      </div>
                      {checked && (
                        <span className="flex shrink-0 items-center gap-1.5 self-center text-xs text-muted">
                          <input
                            type="radio"
                            name="primary-student"
                            className="h-4 w-4 accent-[var(--accent)]"
                            aria-label={`Make ${s.student_name} the primary student`}
                            checked={primary === s.id}
                            onChange={() => setPrimary(s.id)}
                          />
                          Primary
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <div className="lg:sticky lg:top-4 lg:self-start">
          <Panel title="Project roster">
            <p className="text-sm text-muted">
              {selected.length === 0
                ? "Select students from the intake pool."
                : `${selected.length} student${selected.length === 1 ? "" : "s"} selected. Every student and parent must join before the welcome is sent.`}
            </p>
            {selectedRows.length > 0 && (
              <ul className="mt-3 space-y-2">
                {selectedRows.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-soft px-3 py-2 text-sm">
                    <span className="truncate">{s.student_name}</span>
                    {primary === s.id && <Badge className="bg-accent text-on-accent">Primary</Badge>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 space-y-4">
              <Field
                label="Programme"
                error={
                  programConflict
                    ? "The selected students have different programme codes on the sheet."
                    : encLabelConflict
                      ? "ENC students must all belong to the same specific programme."
                      : encTooFew && selected.length > 0
                        ? "An ENC project group needs at least two students."
                        : null
                }
              >
                <select value={program} onChange={(e) => setProgram(e.target.value as ProgramCode)} disabled={!isAdmin} className={inputClass}>
                  <option value="">Select programme</option>
                  {PROGRAM_CODES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Project name">
                <input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Custom Project" disabled={!isAdmin} className={inputClass} />
              </Field>
              <Button variant="primary" className="w-full" onClick={create} disabled={!canCreate}>
                {pending ? "Creating…" : "Create shared group"}
              </Button>
              {selected.length > 0 && !pending && (
                <button onClick={reset} className="w-full text-center text-xs text-muted hover:text-fg">
                  Clear selection
                </button>
              )}
              {!isAdmin && <p className="text-xs text-muted">Admin access is needed to create a roster.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
