import { Check } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { ONBOARDING_STEPS, type OnboardingStepId } from "./steps";

export const StepNav = ({ current }: { current: OnboardingStepId }) => {
  const currentIndex = ONBOARDING_STEPS.findIndex((step) => step.id === current);
  return (
    <nav aria-label="Setup steps">
      <p className="mb-3 text-sm text-muted-foreground sm:hidden">
        Step {currentIndex + 1} of {ONBOARDING_STEPS.length}
      </p>
      <ol className="flex">
        {ONBOARDING_STEPS.map((step, index) => (
          <li key={step.id} className="relative flex-1 last:flex-none sm:last:flex-1">
            {index < ONBOARDING_STEPS.length - 1 && (
              <span aria-hidden className={cn("absolute inset-x-0 top-[1.0625rem] h-px", index < currentIndex ? "bg-progress" : "bg-secondary")} />
            )}
            <Link
              href={`/onboarding?step=${step.id}`}
              aria-current={step.id === current ? "step" : undefined}
              className={cn("relative inline-grid justify-items-start gap-2 pr-3 text-sm transition-colors", index === currentIndex ? "font-medium" : "text-muted-foreground hover:text-foreground")}
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-9 place-items-center rounded-full border bg-popover text-sm tabular-nums",
                  index < currentIndex && "border-progress text-highlight",
                  index === currentIndex && "border-lamp bg-lamp text-lamp-foreground",
                )}
              >
                {index < currentIndex ? <Check className="size-4" /> : index + 1}
              </span>
              <span className="max-sm:sr-only">{step.label}</span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
};
