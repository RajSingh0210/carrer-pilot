import { cn } from "@/lib/utils";

const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words.at(-1) : ""].map((word) => Array.from(word ?? "")[0] ?? "").join("").toUpperCase();
};

/** The app stores no pictures, so initials stand in for one. */
export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-[0.75rem] bg-linear-to-br from-[#a8641b] to-[#5c3010] text-sm font-medium text-[#fff3dc]", className)}>
    {initialsOf(name)}
  </span>
);
