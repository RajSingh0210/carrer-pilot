import { quoteFor } from "@/lib/daily-quote";

export const DailyQuote = ({ today }: { today: string }) => {
  const quote = quoteFor(today);
  return (
    quote && (
      <figure className="max-w-md border-l pl-5 sm:pl-8">
        <blockquote className="text-pretty">{quote.text}</blockquote>
        <figcaption className="mt-0.5 text-sm text-muted-foreground">{quote.author}</figcaption>
      </figure>
    )
  );
};
