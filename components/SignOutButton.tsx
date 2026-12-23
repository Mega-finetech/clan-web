"use client";

import { LogOut, Loader2 } from "lucide-react";
import { useTransition } from "react";
import { signOutAction } from "@/app/actions";

export function SignOutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        startTransition(async () => {
          const result = await signOutAction();
          if (result.success) {
            window.location.href = "/login";
          }
        });
      }}
      className="inline-flex h-10 w-10 items-center justify-center rounded-clan border border-border bg-card text-primary transition hover:border-accent focus:outline-none focus:ring-2 focus:ring-ring/60"
      aria-label="Sign out"
      title="Sign out"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogOut className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
