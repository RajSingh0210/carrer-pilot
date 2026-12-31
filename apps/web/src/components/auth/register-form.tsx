"use client";

import { PASSWORD_MIN_LENGTH, registerSchema, type RegisterInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { submitCredentials } from "./submit-credentials";

export const RegisterForm = () => {
  const router = useRouter();
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const isBusy = isSubmitting || isSubmitSuccessful;

  const onSubmit = form.handleSubmit(async (values) => {
    if (await submitCredentials("/auth/register", values, form)) router.replace("/onboarding");
  });

  return (
    // method="post" keeps the password out of the URL if submitted before JavaScript loads.
    <form method="post" onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError message={errors.root?.message} />
      <FormField
        id="fullName"
        label="Full name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...form.register("fullName")}
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters`}
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button type="submit" disabled={isBusy} className="h-11">
        {isBusy ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
};
