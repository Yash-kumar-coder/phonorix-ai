import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-[10px] text-sm font-medium px-4 h-10 transition hover:opacity-75 active:scale-95 disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-[#2B5CFF] text-white hover:bg-[#1E47D6] hover:opacity-100",
        outline: "bg-white border border-neutral-200",
        ghost: "bg-transparent",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof variants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={twMerge(variants({ variant }), className)}
      {...props}
    />
  );
}
