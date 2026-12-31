import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type FormActionsProps = { label: string; isBusy: boolean; isSaved: boolean };

export const FormActions = ({ label, isBusy, isSaved }: FormActionsProps) => (
  <div className="flex items-center gap-4">
    <Button type="submit" disabled={isBusy}>
      {isBusy ? "Saving…" : label}
    </Button>
    <p role="status" className="flex items-center gap-1.5 text-sm text-muted-foreground">
      {isSaved && !isBusy && (
        <>
          <Check className="size-4 text-progress" aria-hidden /> Saved
        </>
      )}
    </p>
  </div>
);
