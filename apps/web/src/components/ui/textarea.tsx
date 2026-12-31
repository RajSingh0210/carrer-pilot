import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./control-styles";

export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea data-slot="textarea" rows={3} className={cn(controlStyles, "py-2.5", className)} {...props} />
);
