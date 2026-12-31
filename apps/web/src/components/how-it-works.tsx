import { cn } from "@/lib/utils";

const STEPS = ["Choose the job you want.", "Find out what you can already do.", "Study from a plan made for your days.", "Arrive prepared."];

/** The whole idea in four lines. */
export const HowItWorks = ({ className }: { className?: string }) => (
  <ol aria-label="How CareerPilot works" className={cn("grid gap-1 text-[clamp(1.5rem,2.2vw,2rem)] leading-snug font-light", className)}>
    {STEPS.map((step) => (
      <li key={step}>{step}</li>
    ))}
  </ol>
);
