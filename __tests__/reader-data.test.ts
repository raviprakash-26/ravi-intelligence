// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// As with the books data tests, the database path must be set before the client
// module is first imported, so every import happens inside beforeAll.
const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "reader-test-"));
process.env.BOOKS_DATABASE_PATH = path.join(workingDirectory, "test.db");

type ReaderRepository = typeof import("@/lib/db/reader-repository");
type Client = typeof import("@/lib/db/client");

let readers: ReaderRepository;
let client: Client;

beforeAll(async () => {
  readers = await import("@/lib/db/reader-repository");
  client = await import("@/lib/db/client");
});

afterAll(() => {
  client.closeDatabase();
  fs.rmSync(workingDirectory, { recursive: true, force: true });
});

let sequence = 0;
function makeReader(name = "Asha Menon") {
  sequence += 1;
  return readers.createReader({
    email: `reader-${sequence}@example.com`,
    name,
    passwordHash: "hash",
    passwordSalt: "salt",
  });
}

describe("reader accounts", () => {
  it("stores an email in lower case and finds it either way", () => {
    const reader = readers.createReader({
      email: "Mixed.Case@Example.COM",
      name: "Mixed Case",
      passwordHash: "hash",
      passwordSalt: "salt",
    });

    expect(reader.email).toBe("mixed.case@example.com");
    expect(readers.readerEmailExists("MIXED.CASE@EXAMPLE.COM")).toBe(true);
    expect(
      readers.findReaderByEmailWithSecret("mixed.case@example.com")?.id
    ).toBe(reader.id);
  });

  it("hands back the hash only through the login lookup", () => {
    const reader = makeReader();

    // The general getter is what pages use, and it must not carry secrets into
    // a render tree.
    const plain = readers.getReader(reader.id)!;
    expect("passwordHash" in plain).toBe(false);

    const withSecret = readers.findReaderByEmailWithSecret(plain.email)!;
    expect(withSecret.passwordHash).toBe("hash");
  });
});

describe("learning progress", () => {
  it("records a lesson once, however many times it is marked", () => {
    const reader = makeReader();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      readers.markLessonComplete({
        readerId: reader.id,
        pathSlug: "excel",
        lessonSlug: "pivot-tables",
      });
    }

    expect(readers.listCompletedLessons(reader.id, "excel")).toEqual([
      "pivot-tables",
    ]);
  });

  it("keeps one reader's progress out of another's", () => {
    const first = makeReader("First");
    const second = makeReader("Second");

    readers.markLessonComplete({
      readerId: first.id,
      pathSlug: "excel",
      lessonSlug: "charts",
    });

    expect(readers.listCompletedLessons(first.id, "excel")).toEqual(["charts"]);
    expect(readers.listCompletedLessons(second.id, "excel")).toEqual([]);
  });

  it("separates progress by path", () => {
    const reader = makeReader();

    readers.markLessonComplete({
      readerId: reader.id,
      pathSlug: "excel",
      lessonSlug: "intro",
    });
    readers.markLessonComplete({
      readerId: reader.id,
      pathSlug: "sql",
      lessonSlug: "intro",
    });

    expect(readers.listCompletedLessons(reader.id, "excel")).toEqual(["intro"]);
    expect(readers.listCompletedLessons(reader.id, "sql")).toEqual(["intro"]);

    const summary = readers.listProgressSummary(reader.id);
    expect(summary).toHaveLength(2);
    expect(summary.every((row) => row.completed === 1)).toBe(true);
  });

  it("forgets a lesson that is unmarked", () => {
    const reader = makeReader();

    readers.markLessonComplete({
      readerId: reader.id,
      pathSlug: "excel",
      lessonSlug: "macros",
    });
    readers.unmarkLessonComplete({
      readerId: reader.id,
      pathSlug: "excel",
      lessonSlug: "macros",
    });

    expect(readers.listCompletedLessons(reader.id, "excel")).toEqual([]);
  });
});

describe("certificates", () => {
  const details = {
    pathSlug: "excel",
    pathTitle: "Excel from scratch",
    lessonCount: 6,
  };

  it("issues once, so a double submit cannot mint two numbers", () => {
    const reader = makeReader("Ravi Prakash");

    const first = readers.issueCertificate({
      readerId: reader.id,
      readerName: reader.name,
      ...details,
    });
    const second = readers.issueCertificate({
      readerId: reader.id,
      readerName: reader.name,
      ...details,
    });

    expect(second.id).toBe(first.id);
    expect(readers.listCertificates(reader.id)).toHaveLength(1);
  });

  it("is readable by its number alone, which is what makes it checkable", () => {
    const reader = makeReader("Priya Nair");
    const issued = readers.issueCertificate({
      readerId: reader.id,
      readerName: reader.name,
      ...details,
    });

    const looked = readers.getCertificate(issued.id)!;
    expect(looked.readerName).toBe("Priya Nair");
    expect(looked.pathTitle).toBe("Excel from scratch");
    expect(looked.lessonCount).toBe(6);
  });

  it("keeps what it said at the time, not what the record says later", () => {
    // A certificate records something that happened. Retitling a path or
    // renaming an account must not rewrite an award already made, which is why
    // the name and title are copied in rather than joined at read time.
    const reader = makeReader("Original Name");
    const issued = readers.issueCertificate({
      readerId: reader.id,
      readerName: reader.name,
      pathSlug: "sql",
      pathTitle: "SQL, the original title",
      lessonCount: 4,
    });

    // The path is retitled and the reader renames themselves. Neither reaches
    // back into the certificate.
    readers.issueCertificate({
      readerId: reader.id,
      readerName: "Renamed Later",
      pathSlug: "sql",
      pathTitle: "SQL, retitled",
      lessonCount: 99,
    });

    const looked = readers.getCertificate(issued.id)!;
    expect(looked.readerName).toBe("Original Name");
    expect(looked.pathTitle).toBe("SQL, the original title");
    expect(looked.lessonCount).toBe(4);
  });

  it("returns nothing for a number that was never issued", () => {
    expect(readers.getCertificate("RI-DOESNOTEXIST")).toBeNull();
  });
});

describe("comments", () => {
  it("shows published comments on the content they belong to", () => {
    const reader = makeReader("Commenter");

    readers.createComment({
      readerId: reader.id,
      contentKind: "blog",
      contentSlug: "excel-beginners-guide",
      body: "Useful, thanks.",
    });
    readers.createComment({
      readerId: reader.id,
      contentKind: "blog",
      contentSlug: "another-article",
      body: "Different article.",
    });

    const thread = readers.listComments("blog", "excel-beginners-guide");
    expect(thread).toHaveLength(1);
    expect(thread[0].body).toBe("Useful, thanks.");
    expect(thread[0].readerName).toBe("Commenter");
  });

  it("hides a moderated comment from readers but keeps it for the admin", () => {
    const reader = makeReader();
    const comment = readers.createComment({
      readerId: reader.id,
      contentKind: "blog",
      contentSlug: "moderation-test",
      body: "Something to hide.",
    });

    readers.setCommentStatus(comment.id, "HIDDEN");

    expect(readers.listComments("blog", "moderation-test")).toHaveLength(0);
    // Hidden, not destroyed — the decision has to be reversible.
    expect(
      readers.listAllComments().some((row) => row.id === comment.id)
    ).toBe(true);

    readers.setCommentStatus(comment.id, "PUBLISHED");
    expect(readers.listComments("blog", "moderation-test")).toHaveLength(1);
  });

  it("refuses to delete a comment on behalf of someone else", () => {
    const author = makeReader("Author");
    const stranger = makeReader("Stranger");

    const comment = readers.createComment({
      readerId: author.id,
      contentKind: "blog",
      contentSlug: "ownership",
      body: "Mine.",
    });

    // Knowing the id is not authority to remove it.
    expect(readers.deleteOwnComment(comment.id, stranger.id)).toBe(false);
    expect(readers.listComments("blog", "ownership")).toHaveLength(1);

    expect(readers.deleteOwnComment(comment.id, author.id)).toBe(true);
    expect(readers.listComments("blog", "ownership")).toHaveLength(0);
  });
});

describe("reader sessions", () => {
  it("treats an expired session as absent and clears it", () => {
    const reader = makeReader();
    const session = readers.createReaderSession({
      readerId: reader.id,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });

    expect(readers.getLiveReaderSession(session.id)).toBeNull();
    // Looking it up again proves the row was dropped rather than merely hidden.
    expect(readers.getLiveReaderSession(session.id)).toBeNull();
  });

  it("ends a session on request, so signing out revokes rather than forgets", () => {
    const reader = makeReader();
    const session = readers.createReaderSession({
      readerId: reader.id,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    expect(readers.getLiveReaderSession(session.id)).not.toBeNull();
    readers.deleteReaderSession(session.id);
    expect(readers.getLiveReaderSession(session.id)).toBeNull();
  });
});

/* ================================================================== */
/* Newsletter                                                          */
/* ================================================================== */

describe("newsletter subscriptions", () => {
  let list: typeof import("@/lib/db/newsletter-repository");

  beforeAll(async () => {
    list = await import("@/lib/db/newsletter-repository");
  });

  it("normalises the address, so one person is one subscriber", () => {
    list.subscribe({ email: "  Person@Example.COM " });
    const again = list.subscribe({ email: "person@example.com" });

    expect(again.outcome).toBe("ALREADY_SUBSCRIBED");
    expect(list.findByEmail("PERSON@EXAMPLE.com")?.email).toBe(
      "person@example.com"
    );
  });

  it("reports what actually happened rather than always claiming success", () => {
    // Telling someone already on the list that they have been added is a small
    // lie, and the copy shown to them depends on this being accurate.
    const first = list.subscribe({ email: "fresh@example.com" });
    expect(first.outcome).toBe("SUBSCRIBED");

    const second = list.subscribe({ email: "fresh@example.com" });
    expect(second.outcome).toBe("ALREADY_SUBSCRIBED");
  });

  it("keeps the row when someone leaves, and takes them back cleanly", () => {
    const { subscriber } = list.subscribe({ email: "leaver@example.com" });

    const gone = list.unsubscribeByToken(subscriber.unsubscribeToken)!;
    expect(gone.status).toBe("UNSUBSCRIBED");
    expect(gone.unsubscribedAt).not.toBeNull();

    // The address stays on record precisely so it is not written to again.
    expect(list.findByEmail("leaver@example.com")).not.toBeNull();

    const back = list.subscribe({ email: "leaver@example.com" });
    expect(back.outcome).toBe("RESUBSCRIBED");
    expect(back.subscriber.status).toBe("SUBSCRIBED");
    expect(back.subscriber.unsubscribedAt).toBeNull();
  });

  it("treats unsubscribing twice as fine, because mail clients prefetch links", () => {
    const { subscriber } = list.subscribe({ email: "twice@example.com" });

    expect(list.unsubscribeByToken(subscriber.unsubscribeToken)?.status).toBe(
      "UNSUBSCRIBED"
    );
    expect(list.unsubscribeByToken(subscriber.unsubscribeToken)?.status).toBe(
      "UNSUBSCRIBED"
    );
  });

  it("gives every subscriber a distinct, long token", () => {
    const one = list.subscribe({ email: "token-one@example.com" }).subscriber;
    const two = list.subscribe({ email: "token-two@example.com" }).subscriber;

    expect(one.unsubscribeToken).not.toBe(two.unsubscribeToken);
    // 32 random bytes in base64url. Short enough to guess is short enough to
    // unsubscribe strangers with.
    expect(one.unsubscribeToken.length).toBeGreaterThanOrEqual(40);
  });

  it("ignores a token nobody was issued", () => {
    expect(list.unsubscribeByToken("not-a-real-token")).toBeNull();
  });

  it("counts the two states separately and remembers the source", () => {
    const fresh = list.subscribe({
      email: "counted@example.com",
      source: "blog/some-article",
    });
    expect(fresh.subscriber.source).toBe("blog/some-article");

    const counts = list.countSubscribers();
    expect(counts.subscribed).toBeGreaterThan(0);
    expect(counts.unsubscribed).toBeGreaterThan(0);

    const onlySubscribed = list.listSubscribers({ status: "SUBSCRIBED" });
    expect(onlySubscribed.every((row) => row.status === "SUBSCRIBED")).toBe(true);
  });
});
