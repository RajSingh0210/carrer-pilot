type LevelBarProps = { name: string; level: number | null; target: number | null };

/** A measured level against the role's target, both out of 100. */
export const LevelBar = ({ name, level, target }: LevelBarProps) => {
  const description = [level === null ? "not assessed" : `level ${level} out of 100`, target === null ? null : `target ${target}`].filter(Boolean).join(", ");
  return (
    <div role="img" aria-label={`${name}: ${description}`} className="relative my-1.5 h-1 w-full rounded-full bg-secondary">
      {level !== null && <div className="h-full origin-left animate-fill rounded-full bg-progress" style={{ width: `${level}%` }} />}
      {target !== null && <div className="absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-lamp" style={{ left: `${target}%` }} />}
    </div>
  );
};
