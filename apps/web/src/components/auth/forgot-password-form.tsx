"use client";

import { forgotPasswordSchema, type ForgotPasswordInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { submitCredentials } from "./submit-credentials";

export const ForgotPasswordForm = () => {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    if (await submitCredentials("/account/password/forgot", values, form)) setSentTo(values.email);
  });

  return (
    <div className="grid gap-6">
      {sentTo ? (
        <p role="status">
          If {sentTo} has an account, a link is on its way. It works for 1 hour. Check your spam folder if you don&apos;t see it.
        </p>
      ) : (
        <form method="post" onSubmit={onSubmit} noValidate className="grid gap-5">
          <p className="text-muted-foreground">Enter your email, and we&apos;ll send you a link to choose a new one.</p>
          <FormError message={errors.root?.message} />
          <FormField id="email" label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register("email")} />
          <Button type="submit" disabled={isSubmitting} className="h-11">
            {isSubmitting ? "Sending link…" : "Send link"}
          </Button>
        </form>
      )}
      <Link href="/login" className="justify-self-start text-sm font-medium underline">
        Back to log in
      </Link>
    </div>
  );
};
