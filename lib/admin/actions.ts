"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import {
  setCommentStatus,
  type CommentStatus,
} from "@/lib/db/reader-repository";

import { isAdmin, isAdminConfigured, signInAdmin, signOutAdmin } from "./session";

export interface AdminFormState {
  error?: string;
}

export async function adminSignIn(
  _previous: AdminFormState,
  formData: FormData
): Promise<AdminFormState> {
  if (!isAdminConfigured()) {
    return {
      error:
        "No administrator password is configured. Set ADMIN_PASSWORD in the environment.",
    };
  }

  const password = String(formData.get("password") ?? "");
  const ok = await signInAdmin(password);

  if (!ok) return { error: "Incorrect password." };

  redirect("/admin");
}

export async function adminSignOut(): Promise<void> {
  await signOutAdmin();
  redirect("/admin/login");
}

/**
 * Guards an administrator action.
 *
 * Every mutation below calls this. The proxy also keeps signed-out visitors off
 * /admin, but that is a redirect for convenience, not a boundary — a Server
 * Action is reachable by anyone who can send a POST, whether or not they ever
 * loaded the page it lives on.
 */
async function requireAdmin(): Promise<boolean> {
  return isAdmin();
}

export async function moderateComment(formData: FormData): Promise<void> {
  if (!(await requireAdmin())) return;

  const id = String(formData.get("commentId") ?? "");
  const status = String(formData.get("status") ?? "") as CommentStatus;

  if (status !== "PUBLISHED" && status !== "HIDDEN") return;

  setCommentStatus(id, status);
  revalidatePath("/admin/comments");
}
