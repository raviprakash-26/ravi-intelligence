import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/admin/session";
import { listSubscribers } from "@/lib/db/newsletter-repository";

/**
 * The subscribed addresses, as CSV.
 *
 * A mailing list that cannot be taken elsewhere is not really yours, so this
 * exists so the list can be moved to a provider or kept as a backup without
 * touching the database by hand.
 */
export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  const subscribers = listSubscribers({ status: "SUBSCRIBED", limit: 100000 });

  // A field opening with =, +, - or @ is treated as a formula by spreadsheet
  // software, which is how a CSV export turns into code execution on someone
  // else's machine. Quote everything and prefix the dangerous openers.
  const escape = (value: string): string => {
    const neutralised = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${neutralised.replace(/"/g, '""')}"`;
  };

  const rows = [
    ["email", "source", "subscribed_at"].join(","),
    ...subscribers.map((subscriber) =>
      [
        escape(subscriber.email),
        escape(subscriber.source ?? ""),
        escape(subscriber.createdAt),
      ].join(",")
    ),
  ];

  const today = new Date().toISOString().slice(0, 10);

  return new NextResponse(rows.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="subscribers-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
