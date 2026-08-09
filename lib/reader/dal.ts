import "server-only";

import { cache } from "react";

import * as readers from "@/lib/db/reader-repository";

/**
 * Data access for the reader side of the site.
 *
 * Reading the site does not require an account, so unlike the books data access
 * layer nothing here redirects. Callers get null and decide what to show —
 * usually a prompt to sign in beside the thing an account would unlock.
 */

/** The signed-in reader, or null. Memoised for the duration of one request. */
export const getCurrentReader = cache(
  async (): Promise<readers.Reader | null> => {
    // Imported lazily so modules that only want the types do not pull the
    // cookie machinery in at module scope.
    const { readReaderSession } = await import("./session");
    const session = await readReaderSession();
    if (!session) return null;
    return readers.getReader(session.readerId);
  }
);

/**
 * Lessons the current reader has finished in a path.
 *
 * Empty for a guest, which is the honest answer: their progress lives in their
 * own browser and the server has never seen it.
 */
export const getCompletedLessons = cache(
  async (pathSlug: string): Promise<string[]> => {
    const reader = await getCurrentReader();
    if (!reader) return [];
    return readers.listCompletedLessons(reader.id, pathSlug);
  }
);

/** The certificate the current reader holds for a path, if any. */
export const getCertificateForPath = cache(
  async (pathSlug: string): Promise<readers.Certificate | null> => {
    const reader = await getCurrentReader();
    if (!reader) return null;
    return readers.getCertificateFor(reader.id, pathSlug);
  }
);

/** Published comments on a piece of content. Visible to everyone. */
export const getComments = cache(
  async (contentKind: string, contentSlug: string) => {
    return readers.listComments(contentKind, contentSlug);
  }
);
