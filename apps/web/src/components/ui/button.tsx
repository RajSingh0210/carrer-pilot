import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "steel bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] hover:brightness-110",
        secondary: "border border-input text-foreground hover:border-foreground/70 hover:bg-accent",
        destructive: "border border-destructive/60 text-destructive hover:bg-destructive/10",
        ghost: "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      },
      size: { default: "h-11 px-5", sm: "h-10 px-4", lg: "h-12 px-7", icon: "size-11" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

/** Submits a form only when `type="submit"` says so. The HTML default would submit from any button. */
export const Button = ({ className, variant, size, asChild = false, type = "button", ...props }: ButtonProps) => {
  const Component = asChild ? Slot.Root : "button";
  return <Component data-slot="button" type={asChild ? undefined : type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
};

/** The one main action of a page or card. */
export const PrimaryButton = (props: Omit<ButtonProps, "variant">) => <Button variant="default" {...props} />;
export const SecondaryButton = (props: Omit<ButtonProps, "variant">) => <Button variant="secondary" {...props} />;
