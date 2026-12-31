"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { useAction } from "@/lib/use-action";

export const DeleteConversation = ({ id }: { id: string }) => {
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const { isBusy, error, run } = useAction();
  const remove = () =>
    void run(async () => {
      await apiFetch(`/ai/mentor/conversations/${id}`, { method: "DELETE" });
      router.replace("/mentor");
      router.refresh();
    });

  return (
    <div className="grid gap-2">
      <Button variant="ghost" size="sm" disabled={isBusy} onClick={isConfirming ? remove : () => setIsConfirming(true)} onBlur={() => setIsConfirming(false)}>
        {isConfirming ? "Delete for good?" : "Delete conversation"}
      </Button>
      <FormError message={error?.message} />
    </div>
  );
};
