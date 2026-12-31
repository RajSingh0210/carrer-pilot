"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { isCurrent, STUDY_ITEMS } from "./nav-items";

/** The pages along the top of a wide screen. */
export const TopNav = () => {
  const pathname = usePathname();
  return (
    <nav aria-label="Main">
      <ul className="flex gap-x-5 lg:gap-x-8">
        {STUDY_ITEMS.map(({ href, label }) => {
          const isActive = isCurrent(href, pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn("relative block py-3 text-sm transition-colors", isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {label}
                {/* One line that slides to the page you open. */}
                {isActive && <motion.span layoutId="current-page" aria-hidden className="absolute inset-x-0 bottom-1 h-px bg-foreground" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
