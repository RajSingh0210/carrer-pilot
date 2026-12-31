import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

const ForgotPasswordPage = () => (
  <>
    <h1 className="mb-8 text-[2.125rem] leading-tight font-light">Forgot your password?</h1>
    <ForgotPasswordForm />
  </>
);

export default ForgotPasswordPage;
