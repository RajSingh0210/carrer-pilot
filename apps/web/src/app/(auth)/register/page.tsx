import type { Metadata } from "next";
import Link from "next/link";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Create an account" };

const RegisterPage = () => (
  <>
    <h1 className="mb-8 text-[2.125rem] leading-tight font-light">Create an account</h1>
    <RegisterForm />
    <p className="mt-6 text-sm text-muted-foreground">
      Already have an account?{" "}
      <Link href="/login" className="font-medium text-foreground underline">
        Log in
      </Link>
    </p>
  </>
);

export default RegisterPage;
