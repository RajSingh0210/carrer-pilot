import type { EmailVerification } from "@careerpilot/shared-types";
import type { Metadata } from "next";
import { FormSection } from "@/components/form-section";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import { DeleteAccountForm } from "@/components/settings/delete-account-form";
import { SignOutOthers } from "@/components/settings/sign-out-others";
import { VerificationNotice } from "@/components/settings/verification-notice";
import { requireUser } from "@/lib/current-user";

export const metadata: Metadata = { title: "Settings" };

const EMAIL_TEXT: Record<Exclude<EmailVerification, "PENDING">, string> = {
  DONE: "Verified. You can use it to reset a forgotten password.",
  UNAVAILABLE: "This site can't send email yet, so a forgotten password can't be reset. Keep yours somewhere safe.",
};

const SettingsPage = async () => {
  const { email, emailVerification } = await requireUser();
  return (
    <div className="stagger grid gap-6">
      <PageHeader title="Settings" />
      <FormSection title="Email">
        <p className="font-medium break-words">{email}</p>
        {emailVerification === "PENDING" ? <VerificationNotice email={email} /> : <p className="text-muted-foreground">{EMAIL_TEXT[emailVerification]}</p>}
      </FormSection>
      <FormSection title="Password" description="Changing it signs out your other devices.">
        <ChangePasswordForm />
      </FormSection>
      <FormSection title="Devices" description="Use this if you left yourself signed in on another computer or phone.">
        <SignOutOthers />
      </FormSection>
      <FormSection title="Delete account">
        <p className="max-w-prose text-muted-foreground">
          This deletes your profile, resume text, assessments, roadmaps, study history and mentor conversations. It can&apos;t be undone.
        </p>
        <DeleteAccountForm />
      </FormSection>
    </div>
  );
};

export default SettingsPage;
