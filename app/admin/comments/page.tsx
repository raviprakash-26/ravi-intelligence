import { MessageSquare } from "lucide-react";
import { redirect } from "next/navigation";

import { CmsLayout } from "@/components/admin/cms-layout";
import { Card } from "@/components/ui/card";
import { moderateComment } from "@/lib/admin/actions";
import { isAdmin } from "@/lib/admin/session";
import { listAllComments } from "@/lib/db/reader-repository";

export const dynamic = "force-dynamic";

export default async function AdminCommentsPage() {
  // The proxy already turned away anyone without a cookie, but a page is not
  // allowed to assume that: this re-checks the signature rather than its
  // presence, and it is the check that actually counts.
  if (!(await isAdmin())) redirect("/admin/login");

  const comments = listAllComments();

  return (
    <CmsLayout>
      <div className="space-y-8">
        <header className="border-b border-zinc-800 pb-4">
          <h1 className="text-xl font-black tracking-wider uppercase text-zinc-100 flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-blue-500" />
            Comments
          </h1>
          <p className="text-[11px] text-zinc-500 mt-1.5">
            Hiding a comment leaves it in place and reversible. Nothing here
            deletes a reader&apos;s words outright.
          </p>
        </header>

        {comments.length === 0 ? (
          <Card className="p-8 bg-zinc-900 border-zinc-800 text-center">
            <p className="text-xs text-zinc-500">No comments yet.</p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {comments.map((comment) => {
              const hidden = comment.status === "HIDDEN";
              return (
                <Card
                  key={comment.id}
                  className="p-4 bg-zinc-900 border-zinc-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="text-xs font-bold text-zinc-100 truncate">
                        {comment.readerName}
                      </span>
                      <span className="text-[10px] text-zinc-500 shrink-0">
                        {comment.contentKind}/{comment.contentSlug}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={
                          hidden
                            ? "text-[10px] font-bold uppercase tracking-wider text-amber-400"
                            : "text-[10px] font-bold uppercase tracking-wider text-emerald-400"
                        }
                      >
                        {comment.status}
                      </span>
                      <form action={moderateComment}>
                        <input
                          type="hidden"
                          name="commentId"
                          value={comment.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value={hidden ? "PUBLISHED" : "HIDDEN"}
                        />
                        <button
                          type="submit"
                          className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                        >
                          {hidden ? "Restore" : "Hide"}
                        </button>
                      </form>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
                    {comment.body}
                  </p>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </CmsLayout>
  );
}
