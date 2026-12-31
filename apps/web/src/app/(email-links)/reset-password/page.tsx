import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "Choose a new password" };

const ResetPasswordPage = () => (
  <>
    <h1 className="mb-8 text-[2.125rem] leading-tight font-light">Choose a new password</h1>
    <ResetPasswordForm />
  </>
);

export default ResetPasswordPage;
