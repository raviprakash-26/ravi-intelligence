import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, MailX } from "lucide-react";

import { AnnouncementBar, Footer, Navbar } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { unsubscribeByToken } from "@/lib/db/newsletter-repository";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Unsubscribe, by token, in one click.
 *
 * The token is the whole credential and that is on purpose. Every list promises
 * "unsubscribe anytime", and asking someone to remember a password first is how
 * that promise quietly stops being true. The token is 32 random bytes, so it
 * cannot be guessed to remove somebody else.
 *
 * Doing the work on GET is a deliberate exception to the usual rule. Mail
 * clients and scanners follow links, so a prefetch can unsubscribe someone who
 * never clicked — but the alternative is a page with a button that a good
 * number of people will not press, leaving them on a list they asked to leave.
 * Between annoying someone who is still subscribed and trapping someone who
 * wants out, the first is much the lesser harm. Re-subscribing is one form away.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const subscriber = token ? unsubscribeByToken(token) : null;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <AnnouncementBar />
      <Navbar />

      <main className="flex-grow py-16 px-4 sm:px-6 lg:px-8 bg-slate-50/30 dark:bg-transparent">
        <Card className="max-w-md mx-auto p-8 text-center space-y-4 bg-card">
          <div className="h-11 w-11 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center mx-auto border border-border">
            {subscriber ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <MailX className="h-5 w-5 text-slate-400" />
            )}
          </div>

          {subscriber ? (
            <div className="space-y-1.5">
              <h1 className="text-lg font-black tracking-tight text-foreground">
                You have been unsubscribed
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                <span className="font-semibold text-foreground">
                  {subscriber.email}
                </span>{" "}
                will not receive the newsletter again. Nothing else about your
                account changes, and you are welcome back whenever you like.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <h1 className="text-lg font-black tracking-tight text-foreground">
                That link is not valid
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                It may have already been used, or the address may have been
                removed some time ago. Either way, nothing further is needed —
                an address that is not on the list will not be written to.
              </p>
            </div>
          )}

          <Link href="/">
            <Button variant="outline" size="sm" className="h-9 text-xs font-bold">
              Back to the site
            </Button>
          </Link>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
