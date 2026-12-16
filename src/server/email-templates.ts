/**
 * Notification email templates. Table layout with inline styles so they
 * render in Gmail, Outlook and Apple Mail. All user text is escaped.
 */
const BRAND = "#e9580b";
const INK = "#141927";
const COPY = "#4b5468";
const MUTED = "#8a93a6";
const LINE = "#e6e8ee";
const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Keeps subjects on one line and reasonably short. */
function oneLine(value: string, max = 80) {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
}

export type EmailProduct = {
  id: string;
  name: string;
  tagline: string;
  url: string;
  logoUrl: string;
};

export type EmailLinks = {
  siteUrl: string;
  logoUrl: string;
  settingsUrl: string;
  unsubscribeUrl: string;
  /** Why this person got the email, e.g. "you launched TaskPilot". */
  reason: string;
  /** What the unsubscribe link turns off, e.g. "comment emails". */
  unsubscribeLabel: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

function button(href: string, label: string, primary = true) {
  const style = primary
    ? `background:${BRAND};color:#ffffff;border:1px solid ${BRAND};`
    : `background:#ffffff;color:${INK};border:1px solid ${LINE};`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;margin:0 8px 8px 0;"><tr><td style="border-radius:10px;${style}"><a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 22px;font-family:${FONT};font-size:15px;font-weight:600;line-height:20px;text-decoration:none;border-radius:10px;${primary ? "color:#ffffff;" : `color:${INK};`}">${escapeHtml(label)}</a></td></tr></table>`;
}

function productCard(product: EmailProduct) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${LINE};border-radius:14px;">
<tr><td style="padding:14px 16px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="52" valign="middle" style="padding-right:14px;"><img src="${escapeHtml(product.logoUrl)}" width="52" height="52" alt="" style="display:block;border-radius:12px;border:1px solid ${LINE};"></td>
    <td valign="middle" style="font-family:${FONT};">
      <a href="${escapeHtml(product.url)}" style="font-size:16px;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(product.name)}</a>
      <div style="font-size:13px;line-height:18px;color:${COPY};margin-top:2px;">${escapeHtml(product.tagline)}</div>
    </td>
  </tr></table>
</td></tr></table>`;
}

function layout({
  preheader,
  heading,
  body,
  links,
}: {
  preheader: string;
  heading: string;
  body: string;
  links: EmailLinks;
}) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f5f8;">
<tr><td align="center" style="padding:28px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
    <tr><td style="padding:0 4px 18px;">
      <a href="${escapeHtml(links.siteUrl)}" style="text-decoration:none;font-family:${FONT};font-size:17px;font-weight:700;color:${INK};"><img src="${escapeHtml(links.logoUrl)}" width="28" height="28" alt="" style="vertical-align:middle;border-radius:7px;margin-right:8px;">ListMySaaS</a>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;padding:32px 30px;font-family:${FONT};">
      <h1 style="margin:0 0 18px;font-size:24px;line-height:30px;font-weight:750;color:${INK};letter-spacing:-0.4px;">${heading}</h1>
      ${body}
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};text-align:center;">
      You’re getting this because ${escapeHtml(links.reason)}.<br>
      <a href="${escapeHtml(links.settingsUrl)}" style="color:${MUTED};text-decoration:underline;">Email settings</a> · <a href="${escapeHtml(links.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">Unsubscribe from ${escapeHtml(links.unsubscribeLabel)}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function paragraph(html: string) {
  return `<p style="margin:0 0 18px;font-size:15px;line-height:23px;color:${COPY};">${html}</p>`;
}

function textFooter(links: EmailLinks) {
  return `\n\n—\nYou're getting this because ${links.reason}.\nEmail settings: ${links.settingsUrl}\nUnsubscribe from ${links.unsubscribeLabel}: ${links.unsubscribeUrl}`;
}

export function commentEmail({
  product,
  links,
  actor,
  body,
  commentUrl,
  reply,
}: {
  product: EmailProduct;
  links: EmailLinks;
  actor: string;
  body: string;
  commentUrl: string;
  /** True when the comment replies to the maker's own comment. */
  reply: boolean;
}): RenderedEmail {
  const action = reply ? "replied to you on" : "commented on";
  const subject = oneLine(`${actor} ${action} ${product.name}`);
  const quote = escapeHtml(body).replace(/\n/g, "<br>");
  const html = layout({
    preheader: oneLine(body, 120),
    heading: `${escapeHtml(actor)} ${action} <span style="color:${BRAND};">${escapeHtml(product.name)}</span>`,
    links,
    body:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr><td style="border-left:3px solid ${BRAND};background:#fff7f0;border-radius:0 12px 12px 0;padding:14px 16px;font-size:15px;line-height:23px;color:${INK};">${quote}</td></tr></table>` +
      paragraph(
        "Makers who reply quickly get more upvotes and more people trying their product. A short thank-you goes a long way.",
      ) +
      `<div style="margin:0 0 24px;">${button(commentUrl, `Reply to ${oneLine(actor, 40)}`)}</div>` +
      productCard(product),
  });
  const text = `${actor} ${action} ${product.name}:\n\n"${body}"\n\nReply: ${commentUrl}${textFooter(links)}`;
  return { subject, html, text };
}

function shareLinks(product: EmailProduct, message: string) {
  const x =
    "https://x.com/intent/post?text=" +
    encodeURIComponent(message) +
    "&url=" +
    encodeURIComponent(product.url);
  const linkedin =
    "https://www.linkedin.com/sharing/share-offsite/?url=" +
    encodeURIComponent(product.url);
  return { x, linkedin };
}

const MILESTONE_COPY: Record<number, [title: string, line: string]> = {
  1: [
    "just got its first upvote 🎉",
    "Someone discovered your launch and liked it. Every top launch started right here.",
  ],
  10: [
    "hit 10 upvotes 🔥",
    "Ten people backed your launch. This is when momentum starts to build.",
  ],
  50: [
    "reached 50 upvotes 🚀",
    "Fifty upvotes puts you among the most supported launches on ListMySaaS.",
  ],
  100: [
    "crossed 100 upvotes 💯",
    "A hundred upvotes is a milestone most launches never reach. Congratulations!",
  ],
  500: [
    "reached 500 upvotes 🏆",
    "Five hundred people have backed your product. That’s a real community.",
  ],
  1000: [
    "reached 1,000 upvotes 👑",
    "One thousand upvotes. Your launch is one of the most loved on ListMySaaS.",
  ],
};

export function milestoneEmail({
  product,
  links,
  count,
}: {
  product: EmailProduct;
  links: EmailLinks;
  count: number;
}): RenderedEmail {
  const [title, line] = MILESTONE_COPY[count] ?? [
    `reached ${count.toLocaleString("en-US")} upvotes 🎉`,
    "Your launch keeps growing.",
  ];
  const share = shareLinks(
    product,
    count === 1
      ? `I just launched ${product.name} on ListMySaaS. I'd love your upvote!`
      : `${product.name} just reached ${count.toLocaleString("en-US")} upvotes on ListMySaaS. Thank you! 🙏`,
  );
  const subject = oneLine(`${product.name} ${title}`);
  const html = layout({
    preheader: line,
    heading: `${escapeHtml(product.name)} ${escapeHtml(title)}`,
    links,
    body:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr><td align="center" style="background:#fff7f0;border-radius:14px;padding:22px 12px;">
        <div style="font-size:44px;line-height:48px;font-weight:800;color:${BRAND};letter-spacing:-1px;">▲ ${count.toLocaleString("en-US")}</div>
        <div style="font-size:13px;color:${COPY};margin-top:4px;text-transform:uppercase;letter-spacing:1px;">${count === 1 ? "upvote" : "upvotes"}</div>
      </td></tr></table>` +
      paragraph(escapeHtml(line)) +
      paragraph(
        "Share your launch with your audience. Most upvotes come from people you bring.",
      ) +
      `<div style="margin:0 0 24px;">${button(share.x, "Share on X")}${button(share.linkedin, "Share on LinkedIn", false)}${button(product.url, "View launch", false)}</div>` +
      productCard(product),
  });
  const text = `${product.name} ${title}\n\n${line}\n\nShare on X: ${share.x}\nShare on LinkedIn: ${share.linkedin}\nView your launch: ${product.url}${textFooter(links)}`;
  return { subject, html, text };
}

export function rankEmail({
  product,
  links,
  rank,
  week,
}: {
  product: EmailProduct;
  links: EmailLinks;
  /** 1 for #1, 3 for "top 3". */
  rank: 1 | 3;
  week: string;
}): RenderedEmail {
  const top = rank === 1;
  const headline = top
    ? `is the #1 product of ${week} 🥇`
    : `is in the top 3 of ${week} 🏅`;
  const line = top
    ? "Your launch is leading the board this week. Keep the momentum going until the week closes on Sunday (UTC)."
    : "Your launch is on the podium this week. A little more support could take it to #1.";
  const share = shareLinks(
    product,
    top
      ? `${product.name} is the #1 product of the week on ListMySaaS! 🥇`
      : `${product.name} is in the top 3 on ListMySaaS this week. Help us reach #1!`,
  );
  const subject = oneLine(`${product.name} ${headline}`);
  const html = layout({
    preheader: line,
    heading: `${escapeHtml(product.name)} ${escapeHtml(headline)}`,
    links,
    body:
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr><td align="center" style="background:${top ? "#fff6dc" : "#fff7f0"};border-radius:14px;padding:22px 12px;">
        <div style="font-size:44px;line-height:48px;font-weight:800;color:${top ? "#c98a00" : BRAND};">${top ? "#1" : "Top 3"}</div>
        <div style="font-size:13px;color:${COPY};margin-top:4px;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(week)}</div>
      </td></tr></table>` +
      paragraph(escapeHtml(line)) +
      `<div style="margin:0 0 24px;">${button(share.x, "Share on X")}${button(share.linkedin, "Share on LinkedIn", false)}${button(product.url, "View launch", false)}</div>` +
      productCard(product),
  });
  const text = `${product.name} ${headline}\n\n${line}\n\nShare on X: ${share.x}\nShare on LinkedIn: ${share.linkedin}\nView your launch: ${product.url}${textFooter(links)}`;
  return { subject, html, text };
}
