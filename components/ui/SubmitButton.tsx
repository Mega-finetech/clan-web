"use client";

import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import { clsx } from "clsx";

type SubmitButtonProps = {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
};

export function SubmitButton({ children, className, disabled, icon }: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={clsx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-clan bg-accent px-4 py-2 text-sm font-bold text-background transition hover:bg-primary focus:outline-none focus:ring-2 focus:ring-accent/60",
        className
      )}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  );
}
