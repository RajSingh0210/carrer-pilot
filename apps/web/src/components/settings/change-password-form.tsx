"use client";

import { changePasswordSchema, PASSWORD_MIN_LENGTH, type ChangePasswordInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { submitCredentials } from "@/components/auth/submit-credentials";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";

export const ChangePasswordForm = () => {
  const [isSaved, setIsSaved] = useState(false);
  const form = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaved(false);
    if (!(await submitCredentials("/account/password/change", values, form))) return;
    form.reset();
    setIsSaved(true);
  });

  return (
    <Form method="post" onSubmit={onSubmit} className="grid max-w-sm gap-5">
      <FormError message={errors.root?.message} />
      <FormField id="currentPassword" label="Current password" type="password" autoComplete="current-password" error={errors.currentPassword?.message} {...form.register("currentPassword")} />
      <FormField
        id="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={errors.newPassword?.message}
        {...form.register("newPassword")}
      />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Changing password…" : "Change password"}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {isSaved && "Password changed. Your other devices were signed out."}
        </p>
      </div>
    </Form>
  );
};
