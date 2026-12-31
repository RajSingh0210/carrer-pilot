import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth/auth-shell";

/** Pages opened from an email. They work signed in or out, so nothing redirects here. */
const EmailLinkLayout = ({ children }: { children: ReactNode }) => <AuthShell>{children}</AuthShell>;

export default EmailLinkLayout;
