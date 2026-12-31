import type { Metadata } from "next";
import { VerifyEmail } from "@/components/auth/verify-email";

export const metadata: Metadata = { title: "Verify your email" };

const VerifyEmailPage = () => (
  <>
    <h1 className="mb-8 text-[2.125rem] leading-tight font-light">Verify your email</h1>
    <VerifyEmail />
  </>
);

export default VerifyEmailPage;
