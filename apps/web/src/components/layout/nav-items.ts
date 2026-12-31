import { Dumbbell, House, ListTodo, MessageCircle, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string };

/** Add a module here only once its page works. */
export const STUDY_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Today" },
  { href: "/tasks", label: "Tasks" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/mentor", label: "Mentor" },
  { href: "/practice", label: "Practice" },
  { href: "/assessment", label: "Assessment" },
  { href: "/analytics", label: "Analytics" },
];

export const ACCOUNT_ITEMS: NavItem[] = [
  { href: "/profile", label: "Career profile" },
  { href: "/settings", label: "Settings" },
];

/** Always in reach on a phone. The rest are in its menu. */
export const PHONE_ITEMS: (NavItem & { icon: LucideIcon })[] = [
  { href: "/dashboard", label: "Today", icon: House },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/mentor", label: "Mentor", icon: MessageCircle },
  { href: "/practice", label: "Practice", icon: Dumbbell },
];

export const isCurrent = (href: string, pathname: string): boolean => pathname === href || pathname.startsWith(`${href}/`);
