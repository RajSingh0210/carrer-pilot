import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

const NotFoundPage = () => (
  <div className="flex min-h-dvh flex-col">
    <div className="px-6 py-5">
      <Logo />
    </div>
    <main className="grid flex-1 place-items-center p-6">
      <div className="glass grid max-w-md justify-items-start gap-4 rounded-xl p-8">
        <h1 className="text-[2.125rem] leading-tight font-light">Page not found</h1>
        <p className="text-muted-foreground">The address may be mistyped, or the page may have moved.</p>
        <Button asChild>
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
      </div>
    </main>
  </div>
);

export default NotFoundPage;
