"use client";

import { PASSWORD_MIN_LENGTH, resetPasswordSchema } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";
import { showApiError } from "@/lib/form-errors";
import { LinkProblem } from "./link-problem";
import { useLinkToken } from "./use-link-token";

const passwordOnly = resetPasswordSchema.pick({ password: true });
const EXPIRED = "This link has expired or was already used. Request a new one.";

export const ResetPasswordForm = () => {
  const router = useRouter();
  const token = useLinkToken();
  const [isLinkInvalid, setIsLinkInvalid] = useState(false);
  const form = useForm<{ password: string }>({ resolver: zodResolver(passwordOnly), defaultValues: { password: "" } });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const isBusy = isSubmitting || isSubmitSuccessful;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    try {
      await apiFetch("/account/password/reset", { method: "POST", body: { token, password } });
      router.replace("/dashboard");
    } catch (error) {
      if (error instanceof ApiError && error.code === "LINK_INVALID") setIsLinkInvalid(true);
      showApiError(error, form.setError, (field) => (field === "password" ? field : null));
    }
  });

  if (isLinkInvalid || token === "") return <LinkProblem message={EXPIRED} href="/forgot-password" label="Request a new link" />;
  return (
    <form method="post" onSubmit={onSubmit} noValidate className="grid gap-5">
      <p className="text-muted-foreground">This signs you out on all other devices.</p>
      <FormError message={errors.root?.message} />
      <FormField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isBusy || token === null} className="h-11">
        {isBusy ? "Saving password…" : "Save password"}
      </Button>
    </form>
  );
};
