import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in" };

const LoginPage = () => (
  <>
    <h1 className="mb-8 text-[2.125rem] leading-tight font-light">Log in</h1>
    <LoginForm />
    <p className="mt-6 text-sm text-muted-foreground">
      New here?{" "}
      <Link href="/register" className="font-medium text-foreground underline">
        Create an account
      </Link>
    </p>
  </>
);

export default LoginPage;
