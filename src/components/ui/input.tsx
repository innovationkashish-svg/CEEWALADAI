import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-base text-zinc-900 transition-[border-color,box-shadow] duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-zinc-400 hover:border-zinc-300 focus-visible:outline-none focus-visible:border-zinc-900 focus-visible:ring-[3px] focus-visible:ring-zinc-900/10 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:opacity-60 md:text-sm",
          // Mobile-specific fixes for text cutting
          "min-w-0 max-w-full overflow-hidden text-ellipsis whitespace-nowrap",
          className,
        )}
        style={{
          fontSize: '16px', // Prevents iOS Safari from zooming
          WebkitAppearance: 'none', // Remove iOS Safari styling
          ...props.style
        }}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };


