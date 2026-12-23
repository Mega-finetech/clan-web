"use client";

import { Mail, UserPlus } from "lucide-react";
import { useFormState } from "react-dom";
import { useState } from "react";
import { signInAction, signUpAction } from "@/app/actions";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { ActionState } from "@/lib/types";

const initialState: ActionState = { success: false };

export function AuthForm() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const isLogin = mode === "login";

  const [state, formAction] = useFormState(isLogin ? signInAction : signUpAction, initialState);

  function switchMode() {
    setMode(isLogin ? "register" : "login");
  }

  return (
    <form action={formAction} className="grid gap-4">
      <label className="grid gap-2 text-sm text-primary" htmlFor="email">
        Email
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="min-h-12 rounded-clan border border-border bg-input px-4 text-base text-foreground outline-none focus:border-accent"
          placeholder="you@example.com"
        />
      </label>

      <label className="grid gap-2 text-sm text-primary" htmlFor="password">
        Password
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? undefined : 6}
          className="min-h-12 rounded-clan border border-border bg-input px-4 text-base text-foreground outline-none focus:border-accent"
          placeholder={isLogin ? "Your password" : "At least 6 characters"}
        />
      </label>

      {!isLogin ? (
        <label className="grid gap-2 text-sm text-primary" htmlFor="confirmPassword">
          Confirm password
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            className="min-h-12 rounded-clan border border-border bg-input px-4 text-base text-foreground outline-none focus:border-accent"
            placeholder="Re-enter your password"
          />
        </label>
      ) : null}

      <SubmitButton icon={isLogin ? <Mail className="h-4 w-4" aria-hidden="true" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}>
        {isLogin ? "Log in" : "Create account"}
      </SubmitButton>

      {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      {state.success ? (
        <p className="text-sm text-accent">
          {isLogin ? "Signed in successfully." : "Account created. You can now log in."}
        </p>
      ) : null}

      <button
        type="button"
        onClick={switchMode}
        className="text-sm text-primary underline-offset-2 hover:underline"
      >
        {isLogin ? "Need an account? Register" : "Already have an account? Log in"}
      </button>
    </form>
  );
}
