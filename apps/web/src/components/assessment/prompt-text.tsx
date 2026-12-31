/** Question text, where `backticks` mark code. Rendered as text, never as HTML. */
export const PromptText = ({ text }: { text: string }) =>
  text.split("`").map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.88em] break-words">
        {part}
      </code>
    ) : (
      part
    ),
  );
