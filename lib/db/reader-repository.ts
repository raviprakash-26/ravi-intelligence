import "server-only";

import { getDatabase, newId, nowIso } from "./client";

/**
 * Data access for the public side of the site: reader accounts, their progress
 * through learning paths, the certificates that progress earns, and comments.
 *
 * Kept apart from `repository.ts`, which serves the books product and scopes
 * every query to a tenant. Nothing here has a tenant, and mixing the two would
 * blur the one rule that keeps one shop's books away from another's.
 */

/* ------------------------------------------------------------------ */
/* Row shapes                                                          */
/* ------------------------------------------------------------------ */

export interface Reader {
  id: string;
  email: string;
  name: string;
  createdAt: string;
  lastLoginAt: string | null;
}

/** A reader together with the secrets needed to verify a password. */
export interface ReaderWithSecret extends Reader {
  passwordHash: string;
  passwordSalt: string;
}

export interface ReaderSession {
  id: string;
  readerId: string;
  expiresAt: string;
  createdAt: string;
}

export interface Certificate {
  id: string;
  readerId: string;
  pathSlug: string;
  readerName: string;
  pathTitle: string;
  lessonCount: number;
  issuedAt: string;
}

export type CommentStatus = "PUBLISHED" | "HIDDEN";

export interface Comment {
  id: string;
  readerId: string;
  readerName: string;
  contentKind: string;
  contentSlug: string;
  body: string;
  status: CommentStatus;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Readers                                                             */
/* ------------------------------------------------------------------ */

/*
 * better-sqlite3 returns rows as untyped objects, so every mapper below takes
 * `any` and narrows it into one of the shapes declared above. The types the
 * rest of the application sees are the ones on the way out, which is where
 * they earn their keep. repository.ts does the same for the books tables.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

function toReader(row: {
  id: string;
  email: string;
  name: string;
  created_at: string;
  last_login_at: string | null;
}): Reader {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function createReader(input: {
  email: string;
  name: string;
  passwordHash: string;
  passwordSalt: string;
}): Reader {
  const id = newId("rdr");
  const createdAt = nowIso();

  getDatabase()
    .prepare(
      `INSERT INTO readers (id, email, password_hash, password_salt, name, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.email.toLowerCase(),
      input.passwordHash,
      input.passwordSalt,
      input.name,
      createdAt
    );

  return {
    id,
    email: input.email.toLowerCase(),
    name: input.name,
    createdAt,
    lastLoginAt: null,
  };
}

export function readerEmailExists(email: string): boolean {
  const row = getDatabase()
    .prepare(`SELECT 1 AS hit FROM readers WHERE email = ?`)
    .get(email.toLowerCase());
  return row !== undefined;
}

export function getReader(id: string): Reader | null {
  const row: any = getDatabase()
    .prepare(`SELECT * FROM readers WHERE id = ?`)
    .get(id);
  return row ? toReader(row) : null;
}

/** Only for the login path, which needs the hash to verify against. */
export function findReaderByEmailWithSecret(
  email: string
): ReaderWithSecret | null {
  const row: any = getDatabase()
    .prepare(`SELECT * FROM readers WHERE email = ?`)
    .get(email.toLowerCase());
  if (!row) return null;

  return {
    ...toReader(row),
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
  };
}

export function recordReaderLogin(id: string): void {
  getDatabase()
    .prepare(`UPDATE readers SET last_login_at = ? WHERE id = ?`)
    .run(nowIso(), id);
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export function createReaderSession(input: {
  readerId: string;
  expiresAt: string;
  userAgent?: string;
}): ReaderSession {
  const id = newId("rses");
  const createdAt = nowIso();

  getDatabase()
    .prepare(
      `INSERT INTO reader_sessions (id, reader_id, expires_at, created_at, user_agent)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, input.readerId, input.expiresAt, createdAt, input.userAgent ?? null);

  return { id, readerId: input.readerId, expiresAt: input.expiresAt, createdAt };
}

/**
 * A session that is still live. Expired rows are deleted and reported absent,
 * so an old cookie cannot be replayed even when its signature still verifies.
 */
export function getLiveReaderSession(id: string): ReaderSession | null {
  const db = getDatabase();
  const row: any = db
    .prepare(`SELECT * FROM reader_sessions WHERE id = ?`)
    .get(id);
  if (!row) return null;

  if (row.expires_at <= nowIso()) {
    db.prepare(`DELETE FROM reader_sessions WHERE id = ?`).run(id);
    return null;
  }

  return {
    id: row.id,
    readerId: row.reader_id,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export function deleteReaderSession(id: string): void {
  getDatabase().prepare(`DELETE FROM reader_sessions WHERE id = ?`).run(id);
}

/* ------------------------------------------------------------------ */
/* Learning progress                                                   */
/* ------------------------------------------------------------------ */

/**
 * Records a lesson as finished. Repeating it is a no-op rather than an error,
 * because the client marks completion optimistically and may retry.
 */
export function markLessonComplete(input: {
  readerId: string;
  pathSlug: string;
  lessonSlug: string;
}): void {
  getDatabase()
    .prepare(
      `INSERT INTO lesson_progress (reader_id, path_slug, lesson_slug, completed_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (reader_id, path_slug, lesson_slug) DO NOTHING`
    )
    .run(input.readerId, input.pathSlug, input.lessonSlug, nowIso());
}

export function unmarkLessonComplete(input: {
  readerId: string;
  pathSlug: string;
  lessonSlug: string;
}): void {
  getDatabase()
    .prepare(
      `DELETE FROM lesson_progress
        WHERE reader_id = ? AND path_slug = ? AND lesson_slug = ?`
    )
    .run(input.readerId, input.pathSlug, input.lessonSlug);
}

/** Lesson slugs the reader has finished in one path. */
export function listCompletedLessons(
  readerId: string,
  pathSlug: string
): string[] {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT lesson_slug FROM lesson_progress
        WHERE reader_id = ? AND path_slug = ?
        ORDER BY completed_at`
    )
    .all(readerId, pathSlug);
  return rows.map((row) => row.lesson_slug);
}

/** Every path the reader has touched, with how many lessons they have done. */
export function listProgressSummary(
  readerId: string
): { pathSlug: string; completed: number }[] {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT path_slug, COUNT(*) AS completed
         FROM lesson_progress
        WHERE reader_id = ?
        GROUP BY path_slug`
    )
    .all(readerId);
  return rows.map((row) => ({
    pathSlug: row.path_slug,
    completed: Number(row.completed),
  }));
}

/* ------------------------------------------------------------------ */
/* Certificates                                                        */
/* ------------------------------------------------------------------ */

function toCertificate(row: any): Certificate {
  return {
    id: row.id,
    readerId: row.reader_id,
    pathSlug: row.path_slug,
    readerName: row.reader_name,
    pathTitle: row.path_title,
    lessonCount: Number(row.lesson_count),
    issuedAt: row.issued_at,
  };
}

/**
 * Issues a certificate, or returns the one already issued.
 *
 * Idempotent by design: the claim button is a form post and a double submit
 * must not mint a second certificate number for the same achievement.
 */
export function issueCertificate(input: {
  readerId: string;
  pathSlug: string;
  readerName: string;
  pathTitle: string;
  lessonCount: number;
}): Certificate {
  const existing = getCertificateFor(input.readerId, input.pathSlug);
  if (existing) return existing;

  // Certificate numbers are shown to third parties and typed by hand, so they
  // are shorter and upper-cased rather than the usual internal id.
  const id = `RI-${newId("").replace(/-/g, "").slice(0, 12).toUpperCase()}`;
  const issuedAt = nowIso();

  getDatabase()
    .prepare(
      `INSERT INTO certificates
         (id, reader_id, path_slug, reader_name, path_title, lesson_count, issued_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.readerId,
      input.pathSlug,
      input.readerName,
      input.pathTitle,
      input.lessonCount,
      issuedAt
    );

  return { id, ...input, issuedAt };
}

export function getCertificate(id: string): Certificate | null {
  const row: any = getDatabase()
    .prepare(`SELECT * FROM certificates WHERE id = ?`)
    .get(id);
  return row ? toCertificate(row) : null;
}

export function getCertificateFor(
  readerId: string,
  pathSlug: string
): Certificate | null {
  const row: any = getDatabase()
    .prepare(
      `SELECT * FROM certificates WHERE reader_id = ? AND path_slug = ?`
    )
    .get(readerId, pathSlug);
  return row ? toCertificate(row) : null;
}

export function listCertificates(readerId: string): Certificate[] {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT * FROM certificates WHERE reader_id = ? ORDER BY issued_at DESC`
    )
    .all(readerId);
  return rows.map(toCertificate);
}

/* ------------------------------------------------------------------ */
/* Comments                                                            */
/* ------------------------------------------------------------------ */

function toComment(row: any): Comment {
  return {
    id: row.id,
    readerId: row.reader_id,
    readerName: row.reader_name,
    contentKind: row.content_kind,
    contentSlug: row.content_slug,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function createComment(input: {
  readerId: string;
  contentKind: string;
  contentSlug: string;
  body: string;
}): Comment {
  const id = newId("cmt");
  const createdAt = nowIso();

  getDatabase()
    .prepare(
      `INSERT INTO comments
         (id, reader_id, content_kind, content_slug, body, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'PUBLISHED', ?)`
    )
    .run(id, input.readerId, input.contentKind, input.contentSlug, input.body, createdAt);

  return { ...getComment(id)! };
}

export function getComment(id: string): Comment | null {
  const row: any = getDatabase()
    .prepare(
      `SELECT c.*, r.name AS reader_name
         FROM comments c JOIN readers r ON r.id = c.reader_id
        WHERE c.id = ?`
    )
    .get(id);
  return row ? toComment(row) : null;
}

/** Published comments on one piece of content, oldest first. */
export function listComments(
  contentKind: string,
  contentSlug: string
): Comment[] {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT c.*, r.name AS reader_name
         FROM comments c JOIN readers r ON r.id = c.reader_id
        WHERE c.content_kind = ? AND c.content_slug = ? AND c.status = 'PUBLISHED'
        ORDER BY c.created_at`
    )
    .all(contentKind, contentSlug);
  return rows.map(toComment);
}

/** Every comment regardless of status, for the moderation screen. */
export function listAllComments(limit = 200): Comment[] {
  const rows: any[] = getDatabase()
    .prepare(
      `SELECT c.*, r.name AS reader_name
         FROM comments c JOIN readers r ON r.id = c.reader_id
        ORDER BY c.created_at DESC
        LIMIT ?`
    )
    .all(limit);
  return rows.map(toComment);
}

export function setCommentStatus(id: string, status: CommentStatus): void {
  getDatabase()
    .prepare(`UPDATE comments SET status = ? WHERE id = ?`)
    .run(status, id);
}

/**
 * Deletes a comment, but only when it belongs to the reader asking. Knowing an
 * id is not authority to remove it.
 */
export function deleteOwnComment(id: string, readerId: string): boolean {
  return (
    getDatabase()
      .prepare(`DELETE FROM comments WHERE id = ? AND reader_id = ?`)
      .run(id, readerId).changes > 0
  );
}
