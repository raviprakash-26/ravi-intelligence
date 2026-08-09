import "server-only";

import { randomBytes } from "node:crypto";

import { getDatabase, newId, nowIso } from "./client";

/**
 * Newsletter subscribers.
 *
 * Deliberately its own table and its own identity. Giving someone an email
 * address to write to occasionally is a far smaller thing than making an
 * account, and requiring the account first would cost subscriptions for no
 * benefit.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

export type SubscriberStatus = "SUBSCRIBED" | "UNSUBSCRIBED";

export interface Subscriber {
  id: string;
  email: string;
  status: SubscriberStatus;
  unsubscribeToken: string;
  source: string | null;
  createdAt: string;
  unsubscribedAt: string | null;
}

function toSubscriber(row: any): Subscriber {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    unsubscribeToken: row.unsubscribe_token,
    source: row.source,
    createdAt: row.created_at,
    unsubscribedAt: row.unsubscribed_at,
  };
}

export type SubscribeOutcome = "SUBSCRIBED" | "ALREADY_SUBSCRIBED" | "RESUBSCRIBED";

/**
 * Adds an address to the list, or brings back one that had left.
 *
 * Returns which of those happened so the caller can say something truthful.
 * Telling someone who is already on the list that they have been added is a
 * small lie that costs nothing to avoid.
 */
export function subscribe(input: {
  email: string;
  source?: string;
}): { subscriber: Subscriber; outcome: SubscribeOutcome } {
  const email = input.email.trim().toLowerCase();
  const existing = findByEmail(email);

  if (existing) {
    if (existing.status === "SUBSCRIBED") {
      return { subscriber: existing, outcome: "ALREADY_SUBSCRIBED" };
    }

    getDatabase()
      .prepare(
        `UPDATE newsletter_subscribers
            SET status = 'SUBSCRIBED', unsubscribed_at = NULL
          WHERE id = ?`
      )
      .run(existing.id);

    return {
      subscriber: { ...existing, status: "SUBSCRIBED", unsubscribedAt: null },
      outcome: "RESUBSCRIBED",
    };
  }

  const subscriber: Subscriber = {
    id: newId("sub"),
    email,
    status: "SUBSCRIBED",
    // 32 bytes of randomness. This is the whole credential for unsubscribing,
    // so it has to be unguessable — anything shorter invites someone walking
    // the space and removing other people from the list.
    unsubscribeToken: randomBytes(32).toString("base64url"),
    source: input.source ?? null,
    createdAt: nowIso(),
    unsubscribedAt: null,
  };

  getDatabase()
    .prepare(
      `INSERT INTO newsletter_subscribers
         (id, email, status, unsubscribe_token, source, created_at)
       VALUES (?, ?, 'SUBSCRIBED', ?, ?, ?)`
    )
    .run(
      subscriber.id,
      subscriber.email,
      subscriber.unsubscribeToken,
      subscriber.source,
      subscriber.createdAt
    );

  return { subscriber, outcome: "SUBSCRIBED" };
}

export function findByEmail(email: string): Subscriber | null {
  const row: any = getDatabase()
    .prepare(`SELECT * FROM newsletter_subscribers WHERE email = ?`)
    .get(email.trim().toLowerCase());
  return row ? toSubscriber(row) : null;
}

export function findByToken(token: string): Subscriber | null {
  const row: any = getDatabase()
    .prepare(`SELECT * FROM newsletter_subscribers WHERE unsubscribe_token = ?`)
    .get(token);
  return row ? toSubscriber(row) : null;
}

/**
 * Removes an address from the list by its token.
 *
 * Idempotent: unsubscribing twice is not an error. Mail clients prefetch links,
 * and someone clicking again because they were not sure it worked should see
 * the same reassuring answer, not a failure.
 */
export function unsubscribeByToken(token: string): Subscriber | null {
  const existing = findByToken(token);
  if (!existing) return null;

  if (existing.status === "UNSUBSCRIBED") return existing;

  const unsubscribedAt = nowIso();
  getDatabase()
    .prepare(
      `UPDATE newsletter_subscribers
          SET status = 'UNSUBSCRIBED', unsubscribed_at = ?
        WHERE id = ?`
    )
    .run(unsubscribedAt, existing.id);

  return { ...existing, status: "UNSUBSCRIBED", unsubscribedAt };
}

export function listSubscribers(
  options: { status?: SubscriberStatus; limit?: number } = {}
): Subscriber[] {
  const { status, limit = 500 } = options;

  const rows: any[] = status
    ? getDatabase()
        .prepare(
          `SELECT * FROM newsletter_subscribers
            WHERE status = ? ORDER BY created_at DESC LIMIT ?`
        )
        .all(status, limit)
    : getDatabase()
        .prepare(
          `SELECT * FROM newsletter_subscribers
            ORDER BY created_at DESC LIMIT ?`
        )
        .all(limit);

  return rows.map(toSubscriber);
}

export function countSubscribers(): { subscribed: number; unsubscribed: number } {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT status, COUNT(*) AS total
         FROM newsletter_subscribers GROUP BY status`
    )
    .all();

  const counts = { subscribed: 0, unsubscribed: 0 };
  for (const row of rows) {
    if (row.status === "SUBSCRIBED") counts.subscribed = Number(row.total);
    if (row.status === "UNSUBSCRIBED") counts.unsubscribed = Number(row.total);
  }
  return counts;
}
