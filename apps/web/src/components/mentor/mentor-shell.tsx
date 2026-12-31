import type { AiStatusResponse, MentorConversationsResponse } from "@careerpilot/shared-types";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-server";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type MentorShellProps = {
  title: string;
  subtitle: ReactNode;
  currentId?: string;
  action?: ReactNode;
  children: ReactNode;
};

/** The chat next to the list of earlier ones. */
export const MentorShell = async ({ title, subtitle, currentId, action, children }: MentorShellProps) => {
  const [{ conversations }, ai] = await Promise.all([apiGet<MentorConversationsResponse>("/ai/mentor/conversations"), apiGet<AiStatusResponse>("/ai/status")]);
  return (
    <div className="grid gap-6">
      <PageHeader
        title={title}
        description={subtitle}
        actions={
          currentId && (
            <>
              {action}
              <Button asChild variant="secondary" size="sm">
                <Link href="/mentor">New conversation</Link>
              </Button>
            </>
          )
        }
      />
      {!ai.configured && (
        <p className="max-w-prose rounded-lg border border-warning/30 bg-warning/10 px-5 py-3.5">The mentor needs a Groq key. Add GROQ_API_KEY to the .env file and restart the API.</p>
      )}
      <div className={cn("grid gap-x-16 gap-y-10", conversations.length > 0 && "lg:grid-cols-[15rem_minmax(0,1fr)]")}>
        {/* Without a key, old conversations can still be read. */}
        <fieldset disabled={!ai.configured} className="min-w-0">
          {children}
        </fieldset>
        {conversations.length > 0 && (
          <nav aria-label="Conversations" className="flex min-h-0 min-w-0 flex-col lg:order-first lg:h-[calc(100dvh-15rem)] lg:min-h-[32rem]">
            <h2 className="pb-2 text-sm text-muted-foreground">Earlier conversations</h2>
            <ul className="grid min-h-0 grid-cols-[minmax(0,1fr)] content-start divide-y divide-secondary overflow-y-auto pr-2 [scrollbar-width:thin] max-lg:max-h-80">
              {conversations.map(({ id, title: name, updatedAt }) => (
                <li key={id}>
                  <Link
                    href={`/mentor/${id}`}
                    aria-current={id === currentId ? "page" : undefined}
                    className={cn("block py-2.5 transition-colors hover:text-foreground focus-visible:ring-inset", id === currentId ? "text-foreground" : "text-[#c5c7cb]")}
                  >
                    <span className="block truncate">{name}</span>
                    <span className="block text-[0.8125rem] text-muted-foreground">{formatDate(updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
};
