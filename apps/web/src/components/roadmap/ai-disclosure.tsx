export const AiDisclosure = ({ isAiConfigured }: { isAiConfigured: boolean }) => (
  <p className="max-w-prose text-muted-foreground">
    {isAiConfigured
      ? "AI (Groq) writes the daily tasks, one week at a time. It receives your target job, current role, experience, skill levels and notes, but not your name, email, resume or salary. Expect about a minute for each week."
      : "Writing the daily tasks needs a Groq key. Add GROQ_API_KEY to the .env file and restart the API. The time plan on this page works without it."}
  </p>
);
