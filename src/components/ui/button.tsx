import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold cursor-pointer select-none transition-all duration-200 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[0_1px_2px_rgba(0,0,0,0.08),0_4px_12px_rgba(15, 86, 107,0.28)] hover:-translate-y-px hover:shadow-[0_2px_4px_rgba(0,0,0,0.08),0_8px_20px_rgba(15, 86, 107,0.35)]",
        destructive:
          "bg-red-500 text-white shadow-[0_4px_12px_rgba(239,68,68,0.25)] hover:-translate-y-px hover:bg-red-600",
        outline:
          "border border-zinc-200 bg-white text-zinc-800 shadow-sm hover:-translate-y-px hover:border-brand-300 hover:text-brand-700 hover:shadow-md",
        secondary: "bg-brand-50 text-brand-700 hover:bg-brand-100",
        ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
        link: "rounded-none text-brand-600 underline-offset-4 hover:underline",
        success:
          "bg-emerald-500 text-white shadow-[0_4px_12px_rgba(16,185,129,0.25)] hover:-translate-y-px hover:bg-emerald-600",
        warning:
          "bg-amber-500 text-white shadow-[0_4px_12px_rgba(245,158,11,0.25)] hover:-translate-y-px hover:bg-amber-600",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-12 px-7 text-[15px]",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };


