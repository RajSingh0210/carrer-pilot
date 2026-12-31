import type { ReactNode } from "react";
import { HowItWorks } from "@/components/how-it-works";
import { Landscape } from "@/components/landscape";
import { Logo } from "@/components/logo";

/** The frame of every page outside the app itself. */
export const AuthShell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.15fr_1fr] lg:p-5">
    <aside className="relative flex flex-col justify-between overflow-hidden px-5 pt-6 lg:rounded-xl lg:p-10 xl:p-12">
      <Landscape className="max-lg:hidden" />
      <div className="relative">
        <Logo />
      </div>
      <HowItWorks className="relative text-[#fffaf0] max-lg:hidden" />
    </aside>
    <main className="grid flex-1 content-start px-5 py-12 sm:place-items-center sm:content-center sm:px-12">
      <div className="w-full max-w-sm">{children}</div>
    </main>
  </div>
);
