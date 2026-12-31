"use client";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

const ErrorPage = () => (
  <div className="flex min-h-dvh flex-col">
    <div className="px-6 py-5">
      <Logo />
    </div>
    <main className="grid flex-1 place-items-center p-6">
      <div className="glass grid max-w-md justify-items-start gap-4 rounded-xl p-8">
        <h1 className="text-[2.125rem] leading-tight font-light">CareerPilot isn&apos;t responding</h1>
        <p className="text-muted-foreground">
          This page couldn&apos;t load its data. Your saved work isn&apos;t affected. Wait a moment, then reload.
        </p>
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    </main>
  </div>
);

export default ErrorPage;
