import { expect, it } from "vitest";
import {
  directoryOrderEmail,
  commentEmail,
  escapeHtml,
  makerReportEmail,
  milestoneEmail,
  rankEmail,
  viewChange,
} from "~/server/email-templates";

const product = {
  id: "p1",
  name: 'Task<Pilot> & "Co"',
  tagline: "Plans <b>your</b> week",
  url: "https://getlaunched.online/products/p1",
  logoUrl: "https://getlaunched.online/api/products/p1/logo",
};
const links = {
  siteUrl: "https://getlaunched.online/",
  logoUrl: "https://getlaunched.online/email/logo.png",
  settingsUrl: "https://getlaunched.online/dashboard/settings#email-settings",
  unsubscribeUrl: "https://getlaunched.online/unsubscribe?u=1&s=comments&t=x",
  reason: "you launched it",
  unsubscribeLabel: "comment emails",
};

it("escapes everything people can write", () => {
  expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
    "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
  );
  const email = commentEmail({
    product,
    links,
    actor: "<script>alert(1)</script>",
    body: "Love it <img src=x onerror=alert(1)>\nSecond line",
    commentUrl: product.url + "#comment-c1",
    reply: false,
  });
  expect(email.html).not.toContain("<script>");
  expect(email.html).not.toContain("<img src=x");
  expect(email.html).not.toContain("<b>your</b>");
  expect(email.html).toContain("Second line");
  expect(email.html).toContain("Task&lt;Pilot&gt; &amp; &quot;Co&quot;");
  // Links in attributes keep their query strings intact.
  expect(email.html).toContain(
    'href="https://getlaunched.online/unsubscribe?u=1&amp;s=comments&amp;t=x"',
  );
});

it("writes a comment email with a subject, reply link and text version", () => {
  const email = commentEmail({
    product: { ...product, name: "TaskPilot" },
    links,
    actor: "Sam",
    body: "Great launch!",
    commentUrl: product.url + "#comment-c1",
    reply: true,
  });
  expect(email.subject).toBe("Sam replied to you on TaskPilot");
  expect(email.html).toContain(product.url + "#comment-c1");
  expect(email.text).toContain('"Great launch!"');
  expect(email.text).toContain(links.unsubscribeUrl);
});

it("celebrates milestones and rankings with share links", () => {
  const first = milestoneEmail({
    product: { ...product, name: "TaskPilot" },
    links,
    count: 1,
  });
  expect(first.subject).toBe("TaskPilot just got its first upvote 🎉");
  expect(first.html).toContain("https://x.com/intent/post?text=");
  expect(first.html).toContain("linkedin.com/sharing/share-offsite");
  const hundred = milestoneEmail({
    product: { ...product, name: "TaskPilot" },
    links,
    count: 1000,
  });
  expect(hundred.html).toContain("▲ 1,000");
  const top = rankEmail({
    product: { ...product, name: "TaskPilot" },
    links,
    rank: 1,
    week: "Week 51",
  });
  expect(top.subject).toBe("TaskPilot is the #1 product of Week 51 🥇");
  expect(
    rankEmail({ product, links, rank: 3, week: "Week 51" }).subject,
  ).toContain("top 3");
});

it("asks for the listing email after payment and summarises when done", () => {
  const service = {
    siteUrl: links.siteUrl,
    logoUrl: links.logoUrl,
    reason: "you ordered it",
  };
  const paid = directoryOrderEmail({
    links: service,
    event: "paid",
    productName: "Acme <b>",
    orderUrl: "https://getlaunched.online/dashboard/directories/o1",
  });
  expect(paid.subject).toBe(
    "One step left: set up the listing email for Acme <b>",
  );
  expect(paid.html).toContain("Acme &lt;b&gt;");
  expect(paid.html).not.toContain("Unsubscribe");
  expect(paid.text).toContain(
    "Set up the listing email: https://getlaunched.online/dashboard/directories/o1",
  );
  const done = directoryOrderEmail({
    links: service,
    event: "done",
    productName: "Acme",
    live: 1,
    review: 12,
    failed: 3,
    orderUrl: "https://getlaunched.online/dashboard/directories/o1",
  });
  expect(done.text).toContain(
    "1 listing is live, 12 are waiting for the directory’s review and 3 couldn’t be listed",
  );
});

it("shows the change in views against the week before", () => {
  expect(viewChange(125, 100)).toBe("+25%");
  expect(viewChange(90, 100)).toBe("−10%");
  expect(viewChange(100, 100)).toBe("");
  expect(viewChange(5, 0)).toBe("new");
  expect(viewChange(0, 0)).toBe("");
});

it("writes the maker report with totals and every launch", () => {
  const email = makerReportEmail({
    links: { ...links, unsubscribeLabel: "the weekly launch report" },
    week: "Week 50, 2026",
    dashboardUrl: "https://getlaunched.online/dashboard",
    lines: [
      {
        product,
        views: 1200,
        clicks: 1,
        votes: 7,
        comments: 2,
        previousViews: 1000,
        score: 40,
      },
      {
        product: { ...product, id: "p2", name: "Second" },
        views: 34,
        clicks: 4,
        votes: 0,
        comments: 0,
        previousViews: 0,
        score: 3,
      },
    ],
  });
  expect(email.subject).toBe(
    "Your Week 50, 2026 on GetLaunched: 1,234 views, 5 clicks",
  );
  expect(email.html).toContain("Task&lt;Pilot&gt;");
  expect(email.html).not.toContain("<b>your</b>");
  expect(email.html).toContain("+20%");
  expect(email.text).toContain(
    "1,200 views (+20%), 1 click, 7 new upvotes, 2 new comments. 40 upvotes in total.",
  );
  expect(email.text).toContain("Second (https://getlaunched.online/products/p1)");
  expect(email.text).toContain("Open your dashboard");
});
