"use client";

import * as React from "react";
import { Send, CheckCircle2, AlertCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { subscribe } from "@/lib/newsletter/actions";

/**
 * @param source Where the subscription came from, e.g. "blog/some-article".
 *   Recorded so it is possible to tell which writing actually earns
 *   subscriptions.
 */
export function NewsletterForm({ source }: { source?: string } = {}) {
  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = React.useState("");
  const [successMessage, setSuccessMessage] = React.useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    // Checked here for a quick answer, and again on the server, which is the
    // check that counts.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setStatus("error");
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setStatus("loading");

    const data = new FormData();
    data.set("email", email);
    if (source) data.set("source", source);

    try {
      const result = await subscribe({}, data);
      if (result.error) {
        setStatus("error");
        setErrorMessage(result.error);
        return;
      }
      setSuccessMessage(result.message ?? "You are on the list.");
      setStatus("success");
      setEmail("");
    } catch {
      setStatus("error");
      setErrorMessage("Something went wrong. Please try again.");
    }
  };

  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        {status === "success" ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="flex items-center gap-3 p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
            <div className="text-sm font-medium">{successMessage}</div>
          </motion.div>
        ) : (
          <motion.form
            onSubmit={handleSubmit}
            className="space-y-2.5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                placeholder="Enter your work email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (status === "error") setStatus("idle");
                }}
                disabled={status === "loading"}
                className="flex-1 h-11 px-4 rounded-lg border border-border bg-slate-50 dark:bg-slate-900/50 text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-60 text-sm transition-all"
                required
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="h-11 cursor-pointer font-semibold"
                disabled={status === "loading"}
              >
                {status === "loading" ? "Subscribing..." : "Join Hub"}
                <Send className="h-4 w-4 ml-1.5" />
              </Button>
            </div>

            {status === "error" && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center gap-2 text-xs font-semibold text-rose-500"
              >
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{errorMessage}</span>
              </motion.div>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
