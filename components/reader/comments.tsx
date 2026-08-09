"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { deleteComment, postComment } from "@/lib/reader/actions";

/**
 * The comment thread under a piece of content.
 *
 * Loaded after hydration rather than rendered on the server, so that article
 * pages stay prerendered — see app/api/comments/route.ts for why that matters.
 * Comment bodies are rendered as text through React, so nothing a commenter
 * writes can execute.
 */

interface CommentRow {
  id: string;
  readerId: string;
  readerName: string;
  body: string;
  createdAt: string;
}

interface Viewer {
  id: string;
  name: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function Comments({
  contentKind,
  contentSlug,
}: {
  contentKind: string;
  contentSlug: string;
}) {
  const [comments, setComments] = React.useState<CommentRow[] | null>(null);
  const [viewer, setViewer] = React.useState<Viewer | null>(null);
  const [body, setBody] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const response = await fetch(
        `/api/comments?kind=${encodeURIComponent(contentKind)}&slug=${encodeURIComponent(contentSlug)}`
      );
      if (!response.ok) throw new Error("Could not load comments");
      const data = await response.json();
      setComments(data.comments);
      setViewer(data.viewer);
      setError(null);
    } catch {
      // An empty list rather than a spinner that never stops. The thread is
      // secondary content and must not leave the article looking broken.
      setComments([]);
      setError("Comments could not be loaded.");
    }
  }, [contentKind, contentSlug]);

  React.useEffect(() => {
    // Fetching on mount and setting state is what this rule exists to
    // discourage, and normally the answer is to load on the server instead.
    // That is the one thing this component cannot do: reading the session
    // during render would opt every article out of prerendering, which is the
    // whole reason the thread is fetched from the client. Scoped to this line.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    const data = new FormData();
    data.set("contentKind", contentKind);
    data.set("contentSlug", contentSlug);
    data.set("body", body);

    try {
      const result = await postComment({}, data);
      if (result.error || result.fieldErrors?.body?.length) {
        setError(result.error ?? result.fieldErrors!.body![0]);
        return;
      }
      setBody("");
      await load();
    } catch {
      setError("Could not post that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    const data = new FormData();
    data.set("commentId", id);
    data.set("contentKind", contentKind);
    data.set("contentSlug", contentSlug);

    // Optimistic: the row goes immediately, and a reload puts it back if the
    // server disagreed.
    setComments((current) => current?.filter((row) => row.id !== id) ?? null);
    try {
      await deleteComment(data);
    } finally {
      await load().catch(() => {});
    }
  }

  return (
    <section
      aria-label="Comments"
      className="border-t border-border mt-12 pt-8 space-y-5 max-w-[720px] mx-auto"
    >
      <h3 className="text-lg font-bold text-foreground">
        Comments{comments ? ` (${comments.length})` : ""}
      </h3>

      {comments === null ? (
        <p className="text-xs text-slate-400">Loading comments…</p>
      ) : (
        <>
          {viewer ? (
            <form onSubmit={submit} className="space-y-2.5">
              <Textarea
                rows={3}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Add to the discussion…"
                aria-label="Your comment"
                className="text-xs"
              />
              {error && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-[11px] text-rose-600 dark:text-rose-400"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {error}
                </p>
              )}
              <div className="flex justify-end">
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || body.trim().length === 0}
                  className="h-9 text-xs font-bold"
                >
                  {busy ? "Posting…" : "Post comment"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="p-5 rounded-xl border border-border bg-slate-50 dark:bg-slate-900/40 text-center space-y-2.5">
              <p className="text-xs text-slate-500">
                Sign in to join the discussion. An account is free and also keeps
                your learning progress across devices.
              </p>
              <Link href="/account">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-bold"
                >
                  Sign in or create an account
                </Button>
              </Link>
            </div>
          )}

          {comments.length > 0 && (
            <ol className="space-y-4">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="p-4 rounded-xl border border-border bg-card space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-xs font-extrabold text-foreground truncate">
                        {comment.readerName}
                      </span>
                      <time
                        dateTime={comment.createdAt}
                        className="text-[10px] text-slate-400 shrink-0"
                      >
                        {formatDate(comment.createdAt)}
                      </time>
                    </div>

                    {viewer?.id === comment.readerId && (
                      <button
                        type="button"
                        onClick={() => remove(comment.id)}
                        aria-label="Delete your comment"
                        className="text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                    {comment.body}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}
