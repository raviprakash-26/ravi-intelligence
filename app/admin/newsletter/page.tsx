import { Mail } from "lucide-react";
import { redirect } from "next/navigation";

import { CmsLayout } from "@/components/admin/cms-layout";
import { Card } from "@/components/ui/card";
import { isAdmin } from "@/lib/admin/session";
import {
  countSubscribers,
  listSubscribers,
} from "@/lib/db/newsletter-repository";

export const dynamic = "force-dynamic";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function AdminNewsletterPage() {
  if (!(await isAdmin())) redirect("/admin/login");

  const subscribers = listSubscribers();
  const counts = countSubscribers();

  return (
    <CmsLayout>
      <div className="space-y-8">
        <header className="border-b border-zinc-800 pb-4">
          <h1 className="text-xl font-black tracking-wider uppercase text-zinc-100 flex items-center gap-2.5">
            <Mail className="h-5 w-5 text-blue-500" />
            Newsletter
          </h1>
          <p className="text-[11px] text-zinc-500 mt-1.5">
            The list lives here, in this site&apos;s own database, whether or not
            a mailing provider is configured.
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <Card className="p-4 bg-zinc-900 border-zinc-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Subscribed
            </p>
            <p className="text-2xl font-black text-emerald-400 tabular-nums">
              {counts.subscribed}
            </p>
          </Card>
          <Card className="p-4 bg-zinc-900 border-zinc-800">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
              Unsubscribed
            </p>
            <p className="text-2xl font-black text-zinc-400 tabular-nums">
              {counts.unsubscribed}
            </p>
          </Card>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/api/admin/newsletter-export"
            className="text-[11px] font-bold uppercase tracking-wider text-blue-400 hover:text-blue-300 transition-colors"
          >
            Download as CSV
          </a>
          <span className="text-[10px] text-zinc-600">
            Subscribed addresses only
          </span>
        </div>

        {subscribers.length === 0 ? (
          <Card className="p-8 bg-zinc-900 border-zinc-800 text-center">
            <p className="text-xs text-zinc-500">No subscribers yet.</p>
          </Card>
        ) : (
          <Card className="bg-zinc-900 border-zinc-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-zinc-800">
                    {["Email", "Status", "Source", "Joined"].map((heading) => (
                      <th
                        key={heading}
                        className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {subscribers.map((subscriber) => (
                    <tr
                      key={subscriber.id}
                      className="border-b border-zinc-800/50 last:border-0"
                    >
                      <td className="px-4 py-2.5 text-xs text-zinc-200 font-mono break-all">
                        {subscriber.email}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={
                            subscriber.status === "SUBSCRIBED"
                              ? "text-[10px] font-bold uppercase tracking-wider text-emerald-400"
                              : "text-[10px] font-bold uppercase tracking-wider text-zinc-500"
                          }
                        >
                          {subscriber.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-zinc-400 break-all">
                        {subscriber.source ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-zinc-400 whitespace-nowrap">
                        {formatDate(subscriber.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </CmsLayout>
  );
}
