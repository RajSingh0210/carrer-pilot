"use client";

import { deleteAccountSchema, type DeleteAccountInput } from "@careerpilot/validation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { submitCredentials } from "@/components/auth/submit-credentials";
import { Form } from "@/components/forms/form";
import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";

export const DeleteAccountForm = () => {
  const [isOpen, setIsOpen] = useState(false);
  const form = useForm<DeleteAccountInput>({ resolver: zodResolver(deleteAccountSchema), defaultValues: { password: "" } });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const isBusy = isSubmitting || (isSubmitSuccessful && !errors.root && !errors.password);

  const onSubmit = form.handleSubmit(async (values) => {
    // A full page load drops every page of the deleted account that the browser still holds.
    if (await submitCredentials("/account/delete", values, form)) window.location.replace("/register");
  });

  const cancel = () => {
    form.reset();
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <Button variant="secondary" className="justify-self-start" onClick={() => setIsOpen(true)}>
        Delete account…
      </Button>
    );
  }
  return (
    <Form method="post" onSubmit={onSubmit} className="grid max-w-sm gap-5">
      <FormError message={errors.root?.message} />
      <FormField id="deletePassword" label="Password" type="password" autoComplete="current-password" autoFocus error={errors.password?.message} {...form.register("password")} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="destructive" disabled={isBusy}>
          {isBusy ? "Deleting…" : "Delete my account for good"}
        </Button>
        <Button variant="ghost" disabled={isBusy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </Form>
  );
};
