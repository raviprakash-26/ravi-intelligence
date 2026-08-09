import { NextResponse, type NextRequest } from "next/server";

import { listComments } from "@/lib/db/reader-repository";
import { getCurrentReader } from "@/lib/reader/dal";

/**
 * The comment thread for one piece of content, plus who is asking.
 *
 * This exists so article pages can stay prerendered. Reading a session cookie
 * during render opts the whole route into dynamic rendering — Partial
 * Prerendering would confine that to the component, but it is not enabled here
 * and turning it on changes caching behaviour across the entire site. Articles
 * are the site's main content and are worth keeping static, so the thread is
 * fetched after hydration instead. It sits below the fold; the round trip costs
 * the reader nothing they will notice.
 *
 * Only published comments are returned, and the viewer block carries the id and
 * display name alone — never the email.
 */
export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  const slug = request.nextUrl.searchParams.get("slug");

  if (!kind || !slug) {
    return NextResponse.json(
      { error: "kind and slug are required" },
      { status: 400 }
    );
  }

  const [comments, reader] = await Promise.all([
    Promise.resolve(listComments(kind, slug)),
    getCurrentReader(),
  ]);

  return NextResponse.json(
    {
      comments: comments.map((comment) => ({
        id: comment.id,
        readerId: comment.readerId,
        readerName: comment.readerName,
        body: comment.body,
        createdAt: comment.createdAt,
      })),
      viewer: reader ? { id: reader.id, name: reader.name } : null,
    },
    // A thread is per-reader (it marks your own comments) and changes as people
    // post, so it must never be held in a shared cache.
    { headers: { "Cache-Control": "no-store" } }
  );
}
