"use client";

import * as React from "react";

import { adoptGuestProgress } from "@/lib/reader/actions";

import { getProgress, setLocalProgress } from "./learn-components";

/**
 * Reconciles a signed-in reader's server-side progress with whatever their
 * browser is holding.
 *
 * Two stores exist for one honest reason: reading the site requires no account,
 * so a guest's progress has nowhere to live but their own browser. Once they
 * sign in, the server becomes authoritative — but discarding the lessons they
 * worked through before signing up would be indefensible, so anything local and
 * not yet on the server is offered up first, then the merged list is written
 * back down.
 *
 * Renders nothing. It exists for the effect.
 */
export function LearnProgressSync({
  pathSlug,
  serverCompleted,
  signedIn,
}: {
  pathSlug: string;
  serverCompleted: string[];
  signedIn: boolean;
}) {
  // A ref, not state: this must run once per path per mount, and re-running it
  // on every render would post the same lessons repeatedly.
  const done = React.useRef(false);

  React.useEffect(() => {
    if (done.current) return;
    done.current = true;

    if (!signedIn) return;

    const local = getProgress()[pathSlug] ?? [];
    const onServer = new Set(serverCompleted);
    const localOnly = local.filter((slug) => !onServer.has(slug));

    if (localOnly.length === 0) {
      // Server already knows everything the browser does. Push its list down so
      // a reader signing in on a new device sees their history immediately.
      const merged = Array.from(new Set([...serverCompleted, ...local]));
      if (merged.length !== local.length) setLocalProgress(pathSlug, merged);
      return;
    }

    void adoptGuestProgress(pathSlug, localOnly)
      .then(() => {
        setLocalProgress(
          pathSlug,
          Array.from(new Set([...serverCompleted, ...local]))
        );
      })
      .catch(() => {
        // Nothing is lost if this fails — the local record is untouched and the
        // next visit tries again.
      });
  }, [pathSlug, serverCompleted, signedIn]);

  return null;
}
