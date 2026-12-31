"use client";

import { loginSchema, type LoginInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { submitCredentials } from "./submit-credentials";

export const LoginForm = () => {
  const router = useRouter();
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const isBusy = isSubmitting || isSubmitSuccessful;

  const onSubmit = form.handleSubmit(async (values) => {
    if (await submitCredentials("/auth/login", values, form)) router.replace("/dashboard");
  });

  return (
    // method="post" keeps the password out of the URL if submitted before JavaScript loads.
    <form method="post" onSubmit={onSubmit} noValidate className="grid gap-5">
      <FormError message={errors.root?.message} />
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
        autoComplete="current-password"
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Link href="/forgot-password" className="-mt-2 justify-self-start text-sm underline">
        Forgot your password?
      </Link>
      <Button type="submit" disabled={isBusy} className="h-11">
        {isBusy ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
};
