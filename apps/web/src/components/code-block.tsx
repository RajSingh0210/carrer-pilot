"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const COPY_LABELS = { idle: "Copy", copied: "Copied", failed: "Couldn't copy" } as const;
const RESET_MS = 2_000;

type CodeBlockProps = { children: ReactNode; language?: string };

/** Code with a button that copies it. The children may hold coloured parts. */
export const CodeBlock = ({ children, language }: CodeBlockProps) => {
  const code = useRef<HTMLElement>(null);
  const [state, setState] = useState<keyof typeof COPY_LABELS>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), RESET_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      // Missing on pages without https, which rejects like a refusal does.
      await navigator.clipboard.writeText((code.current?.textContent ?? "").trimEnd());
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="min-w-0 overflow-hidden rounded-md border bg-[#0c0d0f]">
      <div className="flex items-center justify-between gap-4 border-b py-1 pr-1.5 pl-4">
        <span className="text-xs text-muted-foreground">{language ?? "Code"}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          {state === "copied" ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          <span aria-live="polite">{COPY_LABELS[state]}</span>
        </button>
      </div>
      {/* Focusable, so that long lines can be scrolled with the keyboard. */}
      <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-sm leading-relaxed outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:ring-inset">
        <code ref={code}>{children}</code>
      </pre>
    </div>
  );
};
