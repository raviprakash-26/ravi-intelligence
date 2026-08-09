import type { Metadata } from "next";
import Link from "next/link";
import { Award, BookOpen, LogOut } from "lucide-react";

import { AnnouncementBar, Footer, Navbar } from "@/components/layout";
import { ReaderAuthPanels } from "@/components/reader/auth-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import * as readers from "@/lib/db/reader-repository";
import { getAllPaths } from "@/lib/learn";
import { signOutReader } from "@/lib/reader/actions";
import { getCurrentReader } from "@/lib/reader/dal";

export const metadata: Metadata = {
  title: "Your account",
  description:
    "Track your progress through learning paths, claim certificates, and manage your account.",
};

// Reads a session cookie, so it must not be prerendered at build time.
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const reader = await getCurrentReader();

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AnnouncementBar />
      <Navbar />

      <main className="flex-grow py-12 px-4 sm:px-6 lg:px-8 bg-slate-50/30 dark:bg-transparent">
        <div className="max-w-4xl mx-auto space-y-8">
          {reader ? (
            <SignedIn reader={reader} />
          ) : (
            <div className="max-w-sm mx-auto space-y-6">
              <div className="text-center space-y-2 select-none">
                <h1 className="text-2xl font-black tracking-tight text-foreground">
                  Your account
                </h1>
                <p className="text-xs text-slate-500 leading-relaxed">
                  An account keeps your learning progress across devices, earns
                  you certificates, and lets you comment on articles. Reading
                  the site never requires one.
                </p>
              </div>

              <Card className="p-6 bg-card">
                <ReaderAuthPanels />
              </Card>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

async function SignedIn({ reader }: { reader: readers.Reader }) {
  const [paths, certificates] = await Promise.all([
    getAllPaths(),
    Promise.resolve(readers.listCertificates(reader.id)),
  ]);

  const summary = readers.listProgressSummary(reader.id);
  const byPath = new Map(summary.map((row) => [row.pathSlug, row.completed]));

  const started = paths
    .map((path) => ({
      path,
      completed: byPath.get(path.slug) ?? 0,
      total: path.lessonsCount,
    }))
    .filter((row) => row.completed > 0);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 select-none">
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            {reader.name}
          </h1>
          <p className="text-xs text-slate-500">{reader.email}</p>
        </div>
        <form action={signOutReader}>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="h-9 text-xs font-bold gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </form>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          Learning in progress
        </h2>

        {started.length === 0 ? (
          <Card className="p-6 text-center space-y-3 bg-card">
            <p className="text-xs text-slate-500">
              You have not finished a lesson yet.
            </p>
            <Link href="/learn">
              <Button size="sm" className="h-9 text-xs font-bold">
                Browse learning paths
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {started.map(({ path, completed, total }) => {
              const percent =
                total > 0 ? Math.round((completed / total) * 100) : 0;
              return (
                <Card key={path.slug} className="p-4 bg-card">
                  <Link
                    href={`/learn/${path.slug}`}
                    className="flex items-center justify-between gap-4 group"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-xs font-extrabold text-foreground group-hover:text-primary transition-colors truncate">
                        {path.title}
                      </h3>
                      <div className="h-1.5 w-full max-w-xs bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-emerald-500"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-slate-500 shrink-0 tabular-nums">
                      {completed}/{total}
                    </span>
                  </Link>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold text-foreground flex items-center gap-2">
          <Award className="h-4 w-4 text-primary" />
          Certificates
        </h2>

        {certificates.length === 0 ? (
          <Card className="p-6 text-center bg-card">
            <p className="text-xs text-slate-500">
              Finish every lesson in a path to earn its certificate.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {certificates.map((certificate) => (
              <Card key={certificate.id} className="p-4 bg-card">
                <Link
                  href={`/learn/certificate/${certificate.id}`}
                  className="flex items-center justify-between gap-4 group"
                >
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-xs font-extrabold text-foreground group-hover:text-primary transition-colors truncate">
                      {certificate.pathTitle}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {certificate.id}
                    </p>
                  </div>
                  <Badge variant="primary" className="shrink-0 text-[9px]">
                    View
                  </Badge>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
