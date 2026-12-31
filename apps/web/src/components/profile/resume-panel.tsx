"use client";

import type { Resume, ResumeAnalysisMethod, ResumeResponse } from "@careerpilot/shared-types";
import { FileText, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { formatDate, plural } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { ResumeReview } from "./resume-review";

const MAX_BYTES = 5 * 1024 * 1024;

type ResumePanelProps = { initialResume: Resume | null; isAiConfigured: boolean; onConfirmed: () => void | Promise<void> };

export const ResumePanel = ({ initialResume, isAiConfigured, onConfirmed }: ResumePanelProps) => {
  const [resume, setResume] = useState(initialResume);
  const [activity, setActivity] = useState<"upload" | "AI" | "KEYWORD" | "delete" | null>(null);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { isBusy, error, run } = useAction();

  const perform = async (name: typeof activity, action: () => Promise<Resume | null>) => {
    setSizeError(null);
    setActivity(name);
    await run(async () => setResume(await action()));
    setActivity(null);
  };

  const upload = async (file: File) => {
    if (file.size > MAX_BYTES) {
      setSizeError("That file is larger than 5 MB. Upload a smaller PDF.");
      return;
    }
    const body = new FormData();
    body.append("resume", file);
    await perform("upload", async () => (await apiFetch<ResumeResponse>("/career-profile/resume", { method: "POST", body })).resume);
  };

  const analyse = (method: ResumeAnalysisMethod) =>
    perform(method, async () => (await apiFetch<ResumeResponse>("/career-profile/analyse", { method: "POST", body: { method } })).resume);

  const remove = () =>
    perform("delete", async () => {
      await apiFetch("/career-profile/resume", { method: "DELETE" });
      return null;
    });

  const confirmed = async () => {
    setResume((current) => current && { ...current, confirmedAt: new Date().toISOString() });
    await onConfirmed();
  };

  return (
    <div className="grid gap-6">
      <FormError message={sizeError ?? error?.message} />
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Resume PDF"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same file again still triggers a change.
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      {resume ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <FileText className="size-5 shrink-0 text-progress" aria-hidden />
          <div className="min-w-0 flex-1 basis-48">
            <p className="truncate font-medium">{resume.fileName}</p>
            <p className="text-sm text-muted-foreground">
              {plural(resume.pageCount, "page")}, uploaded {formatDate(resume.uploadedAt)}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={() => fileInput.current?.click()}>
            {activity === "upload" ? "Reading file…" : "Replace"}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={isBusy} onClick={() => void remove()}>
            {activity === "delete" ? "Deleting…" : "Delete"}
          </Button>
        </div>
      ) : (
        <div className="grid justify-items-start gap-3">
          <Button type="button" variant="secondary" disabled={isBusy} onClick={() => fileInput.current?.click()}>
            <Upload aria-hidden /> {activity === "upload" ? "Reading file…" : "Choose a PDF"}
          </Button>
          <p className="text-sm text-muted-foreground">Up to 5 MB and 15 pages. We keep the text, not the file.</p>
        </div>
      )}

      {resume && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Text we read from the file</summary>
          <pre tabIndex={0} className="mt-3 max-h-72 overflow-auto rounded-md border bg-background/50 p-4 font-sans whitespace-pre-wrap">{resume.text}</pre>
        </details>
      )}

      {resume && !resume.suggestions && (
        <div className="grid justify-items-start gap-3">
          <div className="flex flex-wrap gap-3">
            {isAiConfigured && (
              <Button type="button" disabled={isBusy} onClick={() => void analyse("AI")}>
                {activity === "AI" ? "Analysing, up to a minute…" : "Analyse with AI"}
              </Button>
            )}
            <Button type="button" variant={isAiConfigured ? "secondary" : "default"} disabled={isBusy} onClick={() => void analyse("KEYWORD")}>
              {activity === "KEYWORD" ? "Searching…" : "Find skills by keyword"}
            </Button>
          </div>
          <p className="max-w-prose text-sm text-muted-foreground">
            {isAiConfigured
              ? "AI analysis sends the resume text to Groq, including your name. Email addresses and phone numbers are removed first. Keyword search stays on this server."
              : "AI analysis is off because no Groq key is set. Keyword search finds skill names only. You can add your role and projects in the next steps."}
          </p>
        </div>
      )}

      {resume?.suggestions && !resume.confirmedAt && (
        <ResumeReview key={resume.uploadedAt} suggestions={resume.suggestions} method={resume.analysisMethod} onConfirmed={confirmed} />
      )}
      {resume?.confirmedAt && (
        <p role="status" className="text-sm text-muted-foreground">
          The details you kept were added to your profile on {formatDate(resume.confirmedAt)}.
        </p>
      )}
    </div>
  );
};
