import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

import * as readers from "@/lib/db/reader-repository";

export const READER_COOKIE = "ri_reader";

/** Reader sessions last a month; the cookie and the row expire together. */
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Every signature here is computed over `reader:<id>` rather than the bare id.
 *
 * The books product signs its own session cookies with the same key. Without
 * something to tell the two apart, a valid books cookie value would verify
 * perfectly well when presented as a reader cookie — the signature would check
 * out because it is the same HMAC over the same shape of string. The prefix
 * makes the two signature spaces disjoint, so a cookie minted for one side of
 * the site is meaningless on the other.
 */
const DOMAIN = "reader";

let developmentSecret: string | null = null;

function signingKey(): string {
  const configured =
    process.env.READER_SESSION_SECRET ?? process.env.BOOKS_SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "READER_SESSION_SECRET (or BOOKS_SESSION_SECRET) must be set to a random string of at least 32 characters in production."
    );
  }

  if (!developmentSecret) {
    developmentSecret = randomBytes(32).toString("hex");
    console.warn(
      "[reader] No session secret set. Using a temporary key — sessions will not survive a restart."
    );
  }
  return developmentSecret;
}

function signatureFor(sessionId: string): string {
  return createHmac("sha256", signingKey())
    .update(`${DOMAIN}:${sessionId}`)
    .digest("base64url");
}

function sign(sessionId: string): string {
  return `${sessionId}.${signatureFor(sessionId)}`;
}

function unsign(value: string): string | null {
  const separator = value.lastIndexOf(".");
  if (separator <= 0) return null;

  const sessionId = value.slice(0, separator);
  const provided = Buffer.from(value.slice(separator + 1));
  const expected = Buffer.from(signatureFor(sessionId));

  if (provided.length !== expected.length) return null;
  if (!timingSafeEqual(provided, expected)) return null;

  return sessionId;
}

export async function startReaderSession(input: {
  readerId: string;
  userAgent?: string;
}): Promise<void> {
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const session = readers.createReaderSession({
    readerId: input.readerId,
    expiresAt: expiresAt.toISOString(),
    userAgent: input.userAgent,
  });

  const cookieStore = await cookies();
  cookieStore.set(READER_COOKIE, sign(session.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
}

/**
 * The current reader session, verified twice: the cookie signature must check
 * out, and the row must still be live in the database.
 */
export async function readReaderSession(): Promise<readers.ReaderSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(READER_COOKIE)?.value;
  if (!raw) return null;

  const sessionId = unsign(raw);
  if (!sessionId) return null;

  return readers.getLiveReaderSession(sessionId);
}

export async function endReaderSession(): Promise<void> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(READER_COOKIE)?.value;

  if (raw) {
    const sessionId = unsign(raw);
    if (sessionId) readers.deleteReaderSession(sessionId);
  }

  cookieStore.delete(READER_COOKIE);
}
