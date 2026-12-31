import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { getCurrentUser } from "@/lib/current-user";

const AuthLayout = async ({ children }: { children: ReactNode }) => {
  if (await getCurrentUser()) redirect("/dashboard");
  return <AuthShell>{children}</AuthShell>;
};

export default AuthLayout;
