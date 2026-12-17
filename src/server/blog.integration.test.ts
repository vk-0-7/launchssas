import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { db as Db } from "~/server/db";
import type * as Blog from "~/server/blog";

const database = process.env.LAUNCH_TEST_DATABASE;

describe.skipIf(!database)("blog", () => {
  let db: typeof Db;
  let blog: typeof Blog;
  const run = randomUUID().slice(0, 8);
  const maker = "blog-maker-" + run;
  const paid = "blogpaid" + run;
  const free = "blogfree" + run;
  const body = "This is the article body. ".repeat(10);
  const base = (title: string) => ({
    title,
    slug: "",
    description: "A description that is long enough to pass.",
    body,
    coverImage: "",
    productId: "",
    publish: true,
  });

  beforeAll(async () => {
    expect(new URL(database!).hostname).toBe("127.0.0.1");
    vi.stubEnv("DATABASE_URL", database);
    ({ db } = await import("~/server/db"));
    blog = await import("~/server/blog");
    await db.user.create({
      data: { id: maker, email: maker + "@example.com", name: maker },
    });
    for (const [id, plan] of [
      [paid, "Premium"],
      [free, "Free"],
    ] as const)
      await db.productLaunch.create({
        data: {
          id,
          userId: maker,
          name: "Product " + id,
          tagline: "Tagline " + id,
          website: `https://${id}.example/`,
          details: { description: "Notes for teams.", platforms: ["Web"] },
          logo: "",
          gallery: [],
          plan,
          total: plan === "Free" ? 0 : 499,
          published: true,
        },
      });
  });

  afterAll(async () => {
    await db.blogPost.deleteMany({ where: { slug: { contains: run } } });
    await db.productLaunch.deleteMany({ where: { userId: maker } });
    await db.user.deleteMany({ where: { id: maker } });
  });

  it("slugifies titles", () => {
    expect(blog.slugify("Notely: notes that write themselves!")).toBe(
      "notely-notes-that-write-themselves",
    );
    expect(blog.slugify("Café’s über tool")).toBe("cafes-uber-tool");
    expect(blog.slugify("!!!")).toBe("post");
  });

  it("creates posts with unique slugs and keeps the URL when the title changes", async () => {
    const first = await blog.savePost(base(`Hello ${run}`));
    const second = await blog.savePost(base(`Hello ${run}`));
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.slug).toBe(`hello-${run}`);
    expect(second.slug).toBe(`hello-${run}-2`);

    const renamed = await blog.savePost(base(`Renamed ${run}`), first.id);
    expect(renamed.ok && renamed.slug).toBe(`hello-${run}`);
    const stored = await db.blogPost.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(stored.title).toBe(`Renamed ${run}`);
  });

  it("rejects bad input", async () => {
    expect(await blog.savePost({ ...base("x"), body: "short" })).toMatchObject({
      ok: false,
    });
    expect(
      await blog.savePost({
        ...base(`Cover ${run}`),
        coverImage: "javascript:x",
      }),
    ).toEqual({ ok: false, message: "Use an https image URL." });
    expect(
      await blog.savePost({ ...base(`Ghost ${run}`), productId: "nope" + run }),
    ).toEqual({ ok: false, message: "No launch has that product ID." });
  });

  it("hides drafts from the public but not from admin previews", async () => {
    const draft = await blog.savePost({
      ...base(`Draft ${run}`),
      publish: false,
    });
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(await blog.postBySlug(draft.slug)).toBeNull();
    expect((await blog.postBySlug(draft.slug, true))?.title).toBe(
      `Draft ${run}`,
    );
    const { posts } = await blog.listPosts(1);
    expect(posts.some((post) => post.slug === draft.slug)).toBe(false);

    // Publishing sets the date once; saving again keeps it.
    await blog.savePost(
      { ...base(`Draft ${run}`), slug: draft.slug },
      draft.id,
    );
    const published = await db.blogPost.findUniqueOrThrow({
      where: { id: draft.id },
    });
    expect(published.publishedAt).not.toBeNull();
    await blog.savePost(
      { ...base(`Draft ${run}`), slug: draft.slug },
      draft.id,
    );
    const again = await db.blogPost.findUniqueOrThrow({
      where: { id: draft.id },
    });
    expect(again.publishedAt).toEqual(published.publishedAt);
  });

  it("links one article per launch and queues paid launches without one", async () => {
    const queued = async () =>
      (await blog.launchesWithoutArticle(500)).map((launch) => launch.id);
    expect(await queued()).toContain(paid);
    expect(await queued()).not.toContain(free);

    const story = await blog.savePost({
      ...base(`Story ${run}`),
      productId: paid,
    });
    expect(story.ok).toBe(true);
    expect(await queued()).not.toContain(paid);
    expect((await blog.articleFor(paid))?.title).toBe(`Story ${run}`);
    expect(
      await blog.savePost({ ...base(`Second ${run}`), productId: paid }),
    ).toEqual({ ok: false, message: "That launch already has an article." });

    // A hidden launch keeps its article but loses the product card.
    await db.productLaunch.update({
      where: { id: paid },
      data: { issue: "hidden" },
    });
    if (story.ok)
      expect((await blog.postBySlug(story.slug))?.product).toBeNull();
    await db.productLaunch.update({
      where: { id: paid },
      data: { issue: null },
    });
  });

  it("builds the AI brief from the listing only", () => {
    const brief = blog.launchBrief(
      {
        name: "Notely",
        tagline: "Notes for teams",
        website: "https://notely.app",
        details: {
          description: "Fast shared notes.",
          pricing: "Freemium",
          price: "$8/month",
          platforms: ["Web", "iOS"],
          faq: [{ question: "Free?", answer: "Yes, for 3 users." }],
        },
      },
      "Website text",
    );
    expect(brief).toContain("Product: Notely");
    expect(brief).toContain("Pricing: Freemium ($8/month)");
    expect(brief).toContain("Platforms: Web, iOS");
    expect(brief).toContain("Q: Free?\nA: Yes, for 3 users.");
    expect(brief).toContain("Text from the product's website:\nWebsite text");
    expect(brief).not.toContain("Built with");
  });
});
