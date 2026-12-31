import Link from "next/link";
import type { ReactNode } from "react";
import type { CurrentStudySessionResponse } from "@careerpilot/shared-types";
import { AccountMenu } from "@/components/layout/account-menu";
import { PhoneNav } from "@/components/layout/phone-nav";
import { TopNav } from "@/components/layout/top-nav";
import { LogoMark } from "@/components/logo";
import { MotionSettings } from "@/components/motion-settings";
import { ActiveTimer } from "@/components/tracking/active-timer";
import { TimeZoneSync } from "@/components/tracking/time-zone-sync";
import { apiGet } from "@/lib/api-server";
import { requireUser } from "@/lib/current-user";

const AppLayout = async ({ children }: { children: ReactNode }) => {
  const { fullName, email, timeZone } = await requireUser();
  const { session } = await apiGet<CurrentStudySessionResponse>("/study-sessions/current");
  const user = { fullName, email };

  return (
    <MotionSettings>
      <div className="min-h-dvh px-4 sm:px-6 lg:px-8">
        <a href="#main" className="steel sr-only z-30 rounded-full px-5 py-2.5 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <header className="flex items-center justify-between gap-6 pt-5 md:justify-start md:pt-7 lg:gap-10">
          <Link href="/dashboard" aria-label="CareerPilot, home">
            <LogoMark />
          </Link>
          <div className="flex-1 max-md:hidden">
            <TopNav />
          </div>
          <AccountMenu user={user} />
        </header>
        <main id="main" tabIndex={-1} className="pt-8 pb-32 outline-none md:pt-10 md:pb-16">
          <TimeZoneSync timeZone={timeZone} />
          {/* The key restarts the clock from the server's measurement after every change. */}
          {session && <ActiveTimer key={`${session.id}-${session.status}-${session.activeSeconds}`} session={session} />}
          {children}
        </main>
        <PhoneNav user={user} />
      </div>
    </MotionSettings>
  );
};

export default AppLayout;
