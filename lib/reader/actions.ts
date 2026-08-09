"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  checkPasswordStrength,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/password";
import * as readers from "@/lib/db/reader-repository";
import { getLessonsForPath, getPathBySlug } from "@/lib/learn";

import { getCurrentReader } from "./dal";
import { endReaderSession, startReaderSession } from "./session";

export interface ReaderFormState {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  values?: Record<string, string>;
}

/* ------------------------------------------------------------------ */
/* Accounts                                                            */
/* ------------------------------------------------------------------ */

const joinSchema = z.object({
  name: z.string().trim().min(2, "Enter your name."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Choose a password."),
});

export async function joinAsReader(
  _previous: ReaderFormState,
  formData: FormData
): Promise<ReaderFormState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { name: raw.name, email: raw.email };

  const parsed = joinSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
      values,
    };
  }

  const strength = checkPasswordStrength(parsed.data.password);
  if (!strength.acceptable) {
    return { fieldErrors: { password: strength.issues }, values };
  }

  if (readers.readerEmailExists(parsed.data.email)) {
    return {
      fieldErrors: { email: ["An account already exists with this email."] },
      values,
    };
  }

  const { hash, salt } = await hashPassword(parsed.data.password);
  const reader = readers.createReader({
    email: parsed.data.email,
    name: parsed.data.name,
    passwordHash: hash,
    passwordSalt: salt,
  });

  const userAgent = (await headers()).get("user-agent") ?? undefined;
  await startReaderSession({ readerId: reader.id, userAgent });

  revalidatePath("/", "layout");
  return { ok: true, message: `Welcome, ${reader.name}.` };
}

const signInSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function signInAsReader(
  _previous: ReaderFormState,
  formData: FormData
): Promise<ReaderFormState> {
  const raw = {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
  const values = { email: raw.email };

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
      values,
    };
  }

  const reader = readers.findReaderByEmailWithSecret(parsed.data.email);

  // Hash against a decoy when the account does not exist, so both paths cost
  // the same and the form cannot be used to discover who has registered.
  const matches = reader
    ? await verifyPassword(
        parsed.data.password,
        reader.passwordHash,
        reader.passwordSalt
      )
    : await verifyPassword(parsed.data.password, "00".repeat(64), "decoy");

  if (!reader || !matches) {
    return { error: "Email or password is incorrect.", values };
  }

  readers.recordReaderLogin(reader.id);

  const userAgent = (await headers()).get("user-agent") ?? undefined;
  await startReaderSession({ readerId: reader.id, userAgent });

  revalidatePath("/", "layout");
  return { ok: true, message: `Welcome back, ${reader.name}.` };
}

export async function signOutReader(): Promise<void> {
  await endReaderSession();
  revalidatePath("/", "layout");
}

/* ------------------------------------------------------------------ */
/* Learning progress                                                   */
/* ------------------------------------------------------------------ */

/**
 * Records a lesson as finished for the signed-in reader.
 *
 * A guest gets a quiet no-op rather than an error: their progress is kept in
 * their own browser by the client component that calls this, and failing loudly
 * would turn "not signed in" into something that looks broken.
 */
export async function completeLesson(
  pathSlug: string,
  lessonSlug: string
): Promise<{ signedIn: boolean; completed: string[] }> {
  const reader = await getCurrentReader();
  if (!reader) return { signedIn: false, completed: [] };

  readers.markLessonComplete({ readerId: reader.id, pathSlug, lessonSlug });
  revalidatePath(`/learn/${pathSlug}`);

  return {
    signedIn: true,
    completed: readers.listCompletedLessons(reader.id, pathSlug),
  };
}

export async function uncompleteLesson(
  pathSlug: string,
  lessonSlug: string
): Promise<{ signedIn: boolean; completed: string[] }> {
  const reader = await getCurrentReader();
  if (!reader) return { signedIn: false, completed: [] };

  readers.unmarkLessonComplete({ readerId: reader.id, pathSlug, lessonSlug });
  revalidatePath(`/learn/${pathSlug}`);

  return {
    signedIn: true,
    completed: readers.listCompletedLessons(reader.id, pathSlug),
  };
}

/**
 * Adopts progress a reader built up as a guest.
 *
 * Someone who works through three lessons and then makes an account has done
 * that work; throwing it away because it happened before they signed up would
 * be indefensible. The client hands over what it has in localStorage once, and
 * only lessons that genuinely exist in the path are accepted, so the endpoint
 * cannot be used to fabricate a completed path.
 */
export async function adoptGuestProgress(
  pathSlug: string,
  lessonSlugs: string[]
): Promise<{ adopted: number }> {
  const reader = await getCurrentReader();
  if (!reader) return { adopted: 0 };

  const lessons = await getLessonsForPath(pathSlug);
  const real = new Set(lessons.map((lesson) => lesson.slug));

  let adopted = 0;
  for (const slug of lessonSlugs) {
    if (!real.has(slug)) continue;
    readers.markLessonComplete({ readerId: reader.id, pathSlug, lessonSlug: slug });
    adopted += 1;
  }

  if (adopted > 0) revalidatePath(`/learn/${pathSlug}`);
  return { adopted };
}

/* ------------------------------------------------------------------ */
/* Certificates                                                        */
/* ------------------------------------------------------------------ */

/**
 * Issues the certificate for a completed path.
 *
 * Completion is recomputed here from the server's own record rather than
 * trusted from the caller. The claim button only appears when the page thinks
 * the path is done, but the button is not the check — a form post is a form
 * post, and anyone can send one.
 */
export async function claimCertificate(
  _previous: ReaderFormState,
  formData: FormData
): Promise<ReaderFormState> {
  const reader = await getCurrentReader();
  if (!reader) {
    return { error: "Sign in to claim your certificate." };
  }

  const pathSlug = String(formData.get("pathSlug") ?? "");
  const path = await getPathBySlug(pathSlug);
  if (!path) return { error: "That learning path no longer exists." };

  const lessons = await getLessonsForPath(pathSlug);
  if (lessons.length === 0) {
    return { error: "That path has no lessons yet." };
  }

  const completed = new Set(readers.listCompletedLessons(reader.id, pathSlug));
  const outstanding = lessons.filter((lesson) => !completed.has(lesson.slug));

  if (outstanding.length > 0) {
    return {
      error: `${outstanding.length} lesson${
        outstanding.length === 1 ? "" : "s"
      } still to finish before this can be issued.`,
    };
  }

  const certificate = readers.issueCertificate({
    readerId: reader.id,
    pathSlug,
    readerName: reader.name,
    pathTitle: path.title,
    lessonCount: lessons.length,
  });

  revalidatePath(`/learn/${pathSlug}`);
  return {
    ok: true,
    message: `Certificate ${certificate.id} issued.`,
  };
}

/* ------------------------------------------------------------------ */
/* Comments                                                            */
/* ------------------------------------------------------------------ */

const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(2, "Say a little more than that.")
    .max(4000, "Keep it under 4000 characters."),
});

export async function postComment(
  _previous: ReaderFormState,
  formData: FormData
): Promise<ReaderFormState> {
  const reader = await getCurrentReader();
  if (!reader) {
    return { error: "Sign in to leave a comment." };
  }

  const contentKind = String(formData.get("contentKind") ?? "");
  const contentSlug = String(formData.get("contentSlug") ?? "");
  if (!contentKind || !contentSlug) {
    return { error: "Could not tell which article this belongs to." };
  }

  const parsed = commentSchema.safeParse({ body: formData.get("body") });
  if (!parsed.success) {
    return {
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<
        string,
        string[]
      >,
    };
  }

  readers.createComment({
    readerId: reader.id,
    contentKind,
    contentSlug,
    body: parsed.data.body,
  });

  revalidatePath(`/${contentKind}/${contentSlug}`);
  return { ok: true, message: "Posted." };
}

export async function deleteComment(formData: FormData): Promise<void> {
  const reader = await getCurrentReader();
  if (!reader) return;

  const id = String(formData.get("commentId") ?? "");
  const contentKind = String(formData.get("contentKind") ?? "");
  const contentSlug = String(formData.get("contentSlug") ?? "");

  // Scoped to the asking reader: knowing an id is not authority to remove it.
  if (readers.deleteOwnComment(id, reader.id)) {
    revalidatePath(`/${contentKind}/${contentSlug}`);
  }
}
