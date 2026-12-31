"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type MouseEvent } from "react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NavUser } from "./account-menu";
import { LogoutButton } from "./logout-button";
import { ACCOUNT_ITEMS, isCurrent, PHONE_ITEMS, STUDY_ITEMS } from "./nav-items";

const barItem = "flex h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[0.8125rem] transition-colors";

/** The daily pages along the bottom of a phone, and a drawer with the rest. */
export const PhoneNav = ({ user }: { user: NavUser }) => {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();
  // The dialog fills its own box, so a click on the element itself is a click outside.
  const closeOutside = (event: MouseEvent<HTMLDialogElement>) => event.target === event.currentTarget && close();
  const isElsewhere = !PHONE_ITEMS.some(({ href }) => isCurrent(href, pathname));

  return (
    <div className="md:hidden">
      <nav aria-label="Daily pages" className="glass-float fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 grid grid-cols-5 rounded-xl px-1.5">
        {PHONE_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = isCurrent(href, pathname);
          return (
            <Link key={href} href={href} aria-current={isActive ? "page" : undefined} className={cn(barItem, isActive ? "text-lamp" : "text-muted-foreground")}>
              <Icon className="size-5" strokeWidth={1.4} aria-hidden />
              {label}
            </Link>
          );
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
          className={cn(barItem, "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60", isElsewhere ? "text-lamp" : "text-muted-foreground")}
        >
          <Menu className="size-5" strokeWidth={1.4} aria-hidden />
          Menu
        </button>
      </nav>
      <dialog
        ref={drawer}
        aria-label="Menu"
        onClick={closeOutside}
        className="m-0 h-dvh max-h-none w-[min(20rem,86vw)] max-w-none overflow-y-auto border-0 bg-popover p-0 text-foreground transition-[translate,overlay,display] transition-discrete duration-300 ease-out not-open:-translate-x-full backdrop:bg-background/80 starting:open:-translate-x-full"
      >
        <div className="grid min-h-full content-between gap-8 px-6 py-5">
          <div className="grid gap-8">
            <div className="flex items-center justify-between">
              <Logo />
              <Button variant="ghost" size="icon" aria-label="Close" onClick={close} className="-mr-3">
                <X aria-hidden />
              </Button>
            </div>
            <nav aria-label="All pages" className="grid gap-6">
              {[STUDY_ITEMS, ACCOUNT_ITEMS].map((items, group) => (
                <ul key={items[0]?.href} className={cn(group > 0 && "border-t pt-5")}>
                  {items.map(({ href, label }) => {
                    const isActive = isCurrent(href, pathname);
                    return (
                      <li key={href}>
                        <Link href={href} onClick={close} aria-current={isActive ? "page" : undefined} className={cn("block py-2.5", group === 0 && "text-xl font-light", isActive ? "text-lamp" : "text-foreground")}>
                          {label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ))}
            </nav>
          </div>
          <div className="border-t pt-4">
            <p className="truncate">{user.fullName}</p>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            <div className="mt-2 -ml-3">
              <LogoutButton />
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
};
