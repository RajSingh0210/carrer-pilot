import Link from "next/link";
import { FormError } from "@/components/forms/form-error";
import { Button } from "@/components/ui/button";

export const LinkProblem = ({ message, href, label }: { message: string; href: string; label: string }) => (
  <div className="grid justify-items-start gap-5">
    <FormError message={message} />
    <Button asChild>
      <Link href={href}>{label}</Link>
    </Button>
  </div>
);
