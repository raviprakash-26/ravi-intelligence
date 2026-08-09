# Ravi Intelligence

A content and learning site with two products built into it: a public side —
articles, news, learning paths, prompts, downloadable resources and a store —
and **Books**, a double-entry accounting application for Indian retail
shopkeepers.

Next.js 16 (App Router, Turbopack), TypeScript, Tailwind, SQLite.

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

```bash
npm run build        # production build
npm test             # unit tests (Vitest)
npx playwright test  # browser tests (Playwright)
npx tsc --noEmit     # typecheck
```

Node 22 or newer is required. This is not a preference: `better-sqlite3`
declares `node >=22` and `jsdom` `^22.22.2`. On Node 20 the native module loads
and then kills the test worker with no useful error.

## Configuration

Nothing below is needed to read the site. Each one gates a feature, and each
one fails closed rather than falling back to a default.

| Variable | Needed for | Notes |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Signing in to `/admin` | Unset disables administrator sign-in entirely. There is no default. |
| `BOOKS_SESSION_SECRET` | Books sign-in | 32+ random characters. Required in production; a temporary key is generated in development, so restarting the dev server signs everyone out. |
| `READER_SESSION_SECRET` | Reader accounts | Falls back to `BOOKS_SESSION_SECRET`. |
| `ADMIN_SESSION_SECRET` | Admin cookie signing | Falls back to `BOOKS_SESSION_SECRET`. |
| `BOOKS_DATABASE_PATH` | Both databases | Defaults to a file in the project root. |
| `NEWSLETTER_PROVIDER` | Forwarding subscriptions | One of `beehiiv`, `convertkit`, `mailchimp`, `resend`. Optional — see below. |
| `NEWSLETTER_API_KEY` | Forwarding subscriptions | Required alongside the provider. |
| `NEWSLETTER_LIST_ID` / `NEWSLETTER_FORM_ID` | Forwarding subscriptions | Provider-specific. |

Subscribers are always recorded in this site's own database, whether or not a
mailing provider is configured. A provider is where sending happens, not where
the truth lives — a site whose subscriber list exists only inside someone else's
account does not have a list of its own. Configure one and subscriptions are
forwarded as well; a failure there is logged and does not lose the address.

Reader, books and administrator cookies are each signed over a distinct domain
prefix, so a cookie minted for one cannot be presented as another even when they
share a key.

## What is where

```
app/
  (public)            Articles, news, learning paths, prompts, resources, store
  account/            Reader accounts: progress, certificates
  admin/              CMS. Password-protected, checked server-side
  books/              The accounting product (see docs/books.md)
  api/                Route handlers, including the comment thread endpoint

lib/
  accounting/         Pure double-entry engine. No I/O, no framework
  auth/               scrypt password hashing, books sessions
  reader/             Reader accounts, progress, certificates, comments
  admin/              Administrator session and moderation actions
  db/                 SQLite schema, connection, repositories
  billing/            Books subscription plans and feature gates
  content.ts          Articles from MDX
  learn.ts            Learning paths and lessons
  prompts.ts          Prompt library
  resources.ts        Downloadable resources

content/              MDX and JSON: the site's actual content
__tests__/            Unit tests for the engine and both data layers
e2e/                  Playwright walkthroughs
```

## Reader accounts

Reading the site never requires an account. One adds three things: learning
progress that follows you between devices, certificates for completed paths, and
the ability to comment.

Guests still get progress — it lives in their own browser. When someone signs
in, whatever their browser is holding is offered to the server and merged in,
because discarding lessons they worked through before signing up would be
indefensible.

Certificates are issued against an account and readable by anyone holding the
certificate number, at `/learn/certificate/<id>`. That is the point of them: a
completion certificate only its owner can see is a screenshot, not a
certificate.

## Books

The accounting product has its own documentation, including the deployment
caveat that matters most — SQLite does not persist on Netlify Functions. See
[`docs/books.md`](docs/books.md).

## A note on the CMS

`/admin` writes MDX files directly into `content/`. That works on a machine with
a writable disk and does not work on a serverless host, where the filesystem is
ephemeral. Content changes made in production would not survive.
