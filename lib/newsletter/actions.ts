"use server";

import { z } from "zod";

import * as subscribers from "@/lib/db/newsletter-repository";
import { subscribeToNewsletter, type NewsletterConfig } from "@/lib/newsletter";

export interface SubscribeState {
  ok?: boolean;
  message?: string;
  error?: string;
}

const schema = z.object({
  email: z.email("Please enter a valid email address."),
  source: z.string().max(200).optional(),
});

/**
 * Reads the mailing provider from the environment, if one is configured.
 *
 * The list is kept here regardless. A provider is where the sending happens,
 * not where the truth lives, and a site that only has its subscribers inside
 * someone else's account has no list of its own.
 */
function providerConfig(): NewsletterConfig | null {
  const provider = process.env.NEWSLETTER_PROVIDER as
    | NewsletterConfig["provider"]
    | undefined;
  const apiKey = process.env.NEWSLETTER_API_KEY;

  if (!provider || !apiKey) return null;

  return {
    provider,
    apiKey,
    listId: process.env.NEWSLETTER_LIST_ID,
    formId: process.env.NEWSLETTER_FORM_ID,
  };
}

/**
 * Records a newsletter subscription.
 *
 * This replaces a `setTimeout` that showed "you have successfully subscribed"
 * and threw the address away. Every subscription taken through the site before
 * now is gone; there is nothing to recover, which is worth knowing rather than
 * discovering later.
 */
export async function subscribe(
  _previous: SubscribeState,
  formData: FormData
): Promise<SubscribeState> {
  const parsed = schema.safeParse({
    email: String(formData.get("email") ?? ""),
    source: String(formData.get("source") ?? "") || undefined,
  });

  if (!parsed.success) {
    return {
      error:
        z.flattenError(parsed.error).fieldErrors.email?.[0] ??
        "Please enter a valid email address.",
    };
  }

  let outcome: subscribers.SubscribeOutcome;
  try {
    ({ outcome } = subscribers.subscribe({
      email: parsed.data.email,
      source: parsed.data.source,
    }));
  } catch (error) {
    console.error("[newsletter] could not record subscription", error);
    return { error: "Something went wrong. Please try again." };
  }

  // Forward to the mailing provider when one is configured. A failure here is
  // logged and swallowed: the address is already safely on the list, and
  // telling someone their subscription failed when it did not would be worse
  // than a quiet gap for the operator to reconcile.
  const config = providerConfig();
  if (config && outcome !== "ALREADY_SUBSCRIBED") {
    try {
      const result = await subscribeToNewsletter(parsed.data.email, config);
      if (!result.success) {
        console.error("[newsletter] provider rejected subscription", result.message);
      }
    } catch (error) {
      console.error("[newsletter] provider call failed", error);
    }
  }

  if (outcome === "ALREADY_SUBSCRIBED") {
    return { ok: true, message: "You are already on the list." };
  }

  return {
    ok: true,
    message:
      outcome === "RESUBSCRIBED"
        ? "Welcome back — you are on the list again."
        : "You are on the list. Look out for the next one.",
  };
}
