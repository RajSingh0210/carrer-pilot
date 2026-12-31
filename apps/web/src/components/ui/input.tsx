import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { controlStyles } from "./control-styles";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input data-slot="input" className={cn(controlStyles, "h-11", className)} {...props} />
);
