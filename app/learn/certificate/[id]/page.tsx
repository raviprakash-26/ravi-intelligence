import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, BadgeCheck } from "lucide-react";

import { AnnouncementBar, Footer, Navbar } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { getCertificate } from "@/lib/db/reader-repository";

/**
 * A certificate, readable by anyone holding its number.
 *
 * Public on purpose. A completion certificate nobody but its owner can look at
 * is not a certificate, it is a screenshot — the whole value is that a third
 * party can check it. The number is the credential, and the page shows only
 * what is on the certificate itself: no email, no account, nothing about the
 * holder beyond the name they chose to have printed on it.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const certificate = getCertificate(id);

  if (!certificate) return { title: "Certificate not found" };

  return {
    title: `${certificate.pathTitle} — certificate ${certificate.id}`,
    description: `Certificate of completion issued to ${certificate.readerName} for the ${certificate.pathTitle} learning path.`,
  };
}

function formatIssued(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default async function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const certificate = getCertificate(id);

  if (!certificate) notFound();

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <div className="print:hidden">
        <AnnouncementBar />
        <Navbar />
      </div>

      <main className="flex-grow py-12 px-4 sm:px-6 lg:px-8 bg-slate-50/30 dark:bg-transparent print:py-0 print:bg-white">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold uppercase tracking-wider print:hidden">
            <BadgeCheck className="h-3.5 w-3.5" />
            Verified certificate
          </div>

          {/* The certificate itself. Deliberately plain so it prints well on
              any printer, including the black-and-white one in a shop. */}
          <div className="relative rounded-2xl border-2 border-border bg-card px-8 py-12 text-center space-y-7 print:border-black print:shadow-none">
            <div className="space-y-2 select-none">
              <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto border border-primary/20 print:border-black">
                <Award className="h-6 w-6" />
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500">
                Certificate of completion
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-slate-500">This certifies that</p>
              <p className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
                {certificate.readerName}
              </p>
              <p className="text-xs text-slate-500">
                has completed all {certificate.lessonCount} lessons of
              </p>
              <p className="text-base sm:text-lg font-extrabold text-foreground">
                {certificate.pathTitle}
              </p>
            </div>

            <div className="pt-6 border-t border-border grid grid-cols-2 gap-4 text-left">
              <div className="space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Issued
                </p>
                <p className="text-xs font-semibold text-foreground">
                  {formatIssued(certificate.issuedAt)}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Certificate number
                </p>
                <p className="text-xs font-mono font-semibold text-foreground break-all">
                  {certificate.id}
                </p>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed max-w-sm mx-auto select-none">
              Ravi Intelligence · Verify this certificate at
              /learn/certificate/{certificate.id}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 print:hidden">
            <Link href={`/learn/${certificate.pathSlug}`}>
              <Button variant="outline" size="sm" className="h-9 text-xs font-bold">
                Back to the path
              </Button>
            </Link>
            <Link href="/account">
              <Button variant="outline" size="sm" className="h-9 text-xs font-bold">
                Your account
              </Button>
            </Link>
          </div>
        </div>
      </main>

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
