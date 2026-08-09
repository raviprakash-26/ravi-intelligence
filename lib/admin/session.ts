import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Administrator sessions.
 *
 * This replaces a check that ran in the browser: the CMS compared a hardcoded
 * username and password in client code and, on a match, wrote a flag to
 * localStorage. Three things were wrong with that. The credential shipped
 * inside the JavaScript bundle, so it was readable by anyone who opened the
 * page. The flag was the session, so anyone could grant it to themselves from
 * the console. And the check only hid the interface — the admin routes still
 * rendered on the server and still fetched their data, so the content was
 * available whether the flag was set or not.
 *
 * The password now lives in the environment and is compared on the server. The
 * cookie is an HMAC over an expiry, so it cannot be forged or extended, and it
 * carries no secret of its own.
 *
 * There is one administrator, so there is no user table — a single shared
 * password is what the CMS already assumed and is enough for one person
 * publishing their own site. Multiple editors would want real accounts.
 */

export const ADMIN_COOKIE = "ri_admin";

const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

/** Domain-separated, so no other cookie on the site can verify as this one. */
const DOMAIN = "admin";

let developmentSecret: string | null = null;

function signingKey(): string {
  const configured =
    process.env.ADMIN_SESSION_SECRET ?? process.env.BOOKS_SESSION_SECRET;
  if (configured && configured.length >= 32) return configured;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "ADMIN_SESSION_SECRET (or BOOKS_SESSION_SECRET) must be set to a random string of at least 32 characters in production."
    );
  }

  if (!developmentSecret) {
    developmentSecret = randomBytes(32).toString("hex");
  }
  return developmentSecret;
}

/**
 * The configured administrator password, or null when none is set.
 *
 * Null disables administrator sign-in entirely rather than falling back to a
 * default. An admin panel that lets anyone in when its configuration is missing
 * is worse than one nobody can reach.
 */
function adminPassword(): string | null {
  const configured = process.env.ADMIN_PASSWORD;
  return configured && configured.length > 0 ? configured : null;
}

export function isAdminConfigured(): boolean {
  return adminPassword() !== null;
}

function signatureFor(expiresAt: number): string {
  return createHmac("sha256", signingKey())
    .update(`${DOMAIN}:${expiresAt}`)
    .digest("base64url");
}

function verify(value: string): boolean {
  const separator = value.lastIndexOf(".");
  if (separator <= 0) return false;

  const expiresAt = Number(value.slice(0, separator));
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;

  const provided = Buffer.from(value.slice(separator + 1));
  const expected = Buffer.from(signatureFor(expiresAt));

  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

/**
 * Checks a password and starts a session.
 *
 * The comparison is constant time. The set of valid passwords here is one, so
 * a timing side channel is a slim thread to pull, but it costs nothing to close
 * and the same helper is used everywhere else in this codebase.
 */
export async function signInAdmin(password: string): Promise<boolean> {
  const expected = adminPassword();
  if (!expected) return false;

  const given = Buffer.from(password);
  const target = Buffer.from(expected);
  if (given.length !== target.length) return false;
  if (!timingSafeEqual(given, target)) return false;

  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, `${expiresAt}.${signatureFor(expiresAt)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: new Date(expiresAt),
    path: "/",
  });

  return true;
}

export async function signOutAdmin(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
}

/** True when the request carries a valid, unexpired administrator cookie. */
export async function isAdmin(): Promise<boolean> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_COOKIE)?.value;
  return raw ? verify(raw) : false;
}
