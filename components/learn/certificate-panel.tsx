"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { AlertCircle, Award } from "lucide-react";

import { Button } from "@/components/ui/button";
import { claimCertificate, type ReaderFormState } from "@/lib/reader/actions";

const EMPTY: ReaderFormState = {};

function ClaimButton() {
  const status = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={status.pending}
      className="h-9 text-xs font-bold"
    >
      {status.pending ? "Issuing…" : "Claim your certificate"}
    </Button>
  );
}

/**
 * The certificate block on a learning path.
 *
 * Four states, because the honest answer differs in each: a guest has nothing
 * the server can certify, a signed-in reader mid-path has something to finish,
 * one who has finished can claim, and one who has claimed should be sent to the
 * certificate itself.
 */
export function CertificatePanel({
  pathSlug,
  signedIn,
  completedCount,
  totalLessons,
  certificateId,
}: {
  pathSlug: string;
  signedIn: boolean;
  completedCount: number;
  totalLessons: number;
  certificateId: string | null;
}) {
  const [state, action] = useActionState(claimCertificate, EMPTY);
  const remaining = Math.max(0, totalLessons - completedCount);

  return (
    <div className="p-6 rounded-2xl border border-dashed border-border bg-slate-50/50 dark:bg-slate-900/5 text-center space-y-3.5 max-w-xl mx-auto">
      <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-900 text-slate-400 flex items-center justify-center mx-auto border border-border">
        <Award className="h-5 w-5" />
      </div>

      <div className="space-y-1 select-none">
        <h4 className="font-extrabold text-sm text-foreground">
          Course completion certificate
        </h4>

        {certificateId ? (
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            Issued. Certificate number{" "}
            <span className="font-mono text-foreground">{certificateId}</span>.
          </p>
        ) : !signedIn ? (
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            Certificates are recorded against an account, so they can be checked
            by anyone you show them to. Your progress so far is saved in this
            browser and will carry over when you sign in.
          </p>
        ) : remaining > 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            {remaining} of {totalLessons} lesson{remaining === 1 ? "" : "s"} still
            to finish. The certificate is issued once the path is complete.
          </p>
        ) : (
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
            Every lesson in this path is done. Claim the certificate and it gets
            a number anyone can verify.
          </p>
        )}
      </div>

      {state.error && (
        <p
          role="alert"
          className="flex items-center justify-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-center gap-2.5 pt-0.5">
        {certificateId ? (
          <Link href={`/learn/certificate/${certificateId}`}>
            <Button variant="outline" size="sm" className="h-9 text-xs font-bold">
              View certificate
            </Button>
          </Link>
        ) : !signedIn ? (
          <Link href="/account">
            <Button size="sm" className="h-9 text-xs font-bold">
              Sign in to earn it
            </Button>
          </Link>
        ) : remaining === 0 ? (
          <form action={action}>
            <input type="hidden" name="pathSlug" value={pathSlug} />
            <ClaimButton />
          </form>
        ) : null}
      </div>
    </div>
  );
}
