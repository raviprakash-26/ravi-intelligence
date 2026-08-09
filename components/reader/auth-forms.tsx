"use client";

import * as React from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  joinAsReader,
  signInAsReader,
  type ReaderFormState,
} from "@/lib/reader/actions";

const EMPTY: ReaderFormState = {};

function Feedback({ state }: { state: ReaderFormState }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 text-xs text-rose-600 dark:text-rose-400"
      >
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {state.error}
      </p>
    );
  }
  if (state.ok) {
    return (
      <p
        role="status"
        className="flex items-start gap-2 text-xs text-emerald-600 dark:text-emerald-400"
      >
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {state.message}
      </p>
    );
  }
  return null;
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  errors,
  hint,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  errors?: string[];
  hint?: string;
  autoComplete?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="block text-xs font-bold text-foreground"
      >
        {label}
      </label>
      <Input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        aria-invalid={errors && errors.length > 0}
        aria-describedby={errors && errors.length > 0 ? `${name}-error` : undefined}
      />
      {hint && !errors?.length && (
        <p className="text-[11px] text-slate-500">{hint}</p>
      )}
      {errors?.map((error) => (
        <p
          key={error}
          id={`${name}-error`}
          className="text-[11px] text-rose-600 dark:text-rose-400"
        >
          {error}
        </p>
      ))}
    </div>
  );
}

function Submit({ children, pending }: { children: string; pending: string }) {
  const status = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={status.pending}
      className="w-full h-10 text-xs font-bold"
    >
      {status.pending ? pending : children}
    </Button>
  );
}

export function ReaderSignInForm() {
  const [state, action] = useActionState(signInAsReader, EMPTY);

  return (
    <form action={action} className="space-y-4">
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state.fieldErrors?.password}
      />
      <Feedback state={state} />
      <Submit pending="Signing in…">Sign in</Submit>
    </form>
  );
}

export function ReaderJoinForm() {
  const [state, action] = useActionState(joinAsReader, EMPTY);

  return (
    <form action={action} className="space-y-4">
      <Field
        label="Your name"
        name="name"
        autoComplete="name"
        defaultValue={state.values?.name}
        errors={state.fieldErrors?.name}
        hint="Shown beside your comments and printed on your certificates."
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={state.fieldErrors?.password}
        hint="At least 10 characters, with a letter and a number."
      />
      <Feedback state={state} />
      <Submit pending="Creating account…">Create account</Submit>
    </form>
  );
}

/** Sign-in and join side by side, since a visitor may want either. */
export function ReaderAuthPanels() {
  const [tab, setTab] = React.useState<"signin" | "join">("signin");

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Account"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900/50 border border-border"
      >
        {(["signin", "join"] as const).map((value) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              tab === value
                ? "bg-card text-foreground shadow-sm border border-border"
                : "text-slate-500 hover:text-foreground"
            }`}
          >
            {value === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      {tab === "signin" ? <ReaderSignInForm /> : <ReaderJoinForm />}
    </div>
  );
}
