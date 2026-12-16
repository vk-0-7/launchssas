import { expect, it } from "vitest";
import {
  commentEmail,
  escapeHtml,
  milestoneEmail,
  rankEmail,
} from "~/server/email-templates";

const product = {
  id: "p1",
  name: 'Task<Pilot> & "Co"',
  tagline: "Plans <b>your</b> week",
  url: "https://listmysaas.com/products/p1",
  logoUrl: "https://listmysaas.com/api/products/p1/logo",
};
const links = {
  siteUrl: "https://listmysaas.com/",
  logoUrl: "https://listmysaas.com/email/logo.png",
  settingsUrl: "https://listmysaas.com/dashboard#email-settings",
  unsubscribeUrl: "https://listmysaas.com/unsubscribe?u=1&s=comments&t=x",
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
    'href="https://listmysaas.com/unsubscribe?u=1&amp;s=comments&amp;t=x"',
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
