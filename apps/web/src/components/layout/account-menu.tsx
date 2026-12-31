"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { LogoutButton } from "./logout-button";
import { ACCOUNT_ITEMS } from "./nav-items";

export type NavUser = { fullName: string; email: string };

/** Everything about the account, behind the user's name. */
export const AccountMenu = ({ user: { fullName, email } }: { user: NavUser }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger
        className="group flex min-h-11 max-w-56 items-center gap-3 rounded-md border bg-[#0b0c0e] p-1.5 pr-3.5 text-sm outline-none transition-colors hover:border-input focus-visible:ring-[3px] focus-visible:ring-ring/60"
      >
        <Avatar name={fullName} className="size-8 text-[0.8125rem]" />
        <span className="truncate max-lg:sr-only">{fullName}</span>
        <span className="sr-only">, account</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} aria-label="Account" className="z-30 w-64 rounded-lg border bg-popover p-2 shadow-2xl outline-none data-[state=open]:animate-page">
          <p className="truncate border-b px-3 pt-1.5 pb-3 text-sm text-muted-foreground">{email}</p>
          <ul className="py-1.5">
            {ACCOUNT_ITEMS.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} onClick={() => setIsOpen(false)} className="block rounded-md px-3 py-2.5 text-sm transition-colors hover:bg-accent">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <LogoutButton />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
