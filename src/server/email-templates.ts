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
  /** Why this person got the email, e.g. "you launched TaskPilot". */
  reason: string;
  /** Left out of service emails, which can't be turned off. */
  settingsUrl?: string;
  unsubscribeUrl?: string;
  /** What the unsubscribe link turns off, e.g. "comment emails". */
  unsubscribeLabel?: string;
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

function footerLinks(links: EmailLinks) {
  const parts = [
    links.settingsUrl &&
      `<a href="${escapeHtml(links.settingsUrl)}" style="color:${MUTED};text-decoration:underline;">Email settings</a>`,
    links.unsubscribeUrl &&
      `<a href="${escapeHtml(links.unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">Unsubscribe from ${escapeHtml(links.unsubscribeLabel ?? "these emails")}</a>`,
  ].filter(Boolean);
  return parts.length ? "<br>" + parts.join(" · ") : "";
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
      <a href="${escapeHtml(links.siteUrl)}" style="text-decoration:none;font-family:${FONT};font-size:17px;font-weight:700;color:${INK};"><img src="${escapeHtml(links.logoUrl)}" width="28" height="28" alt="" style="vertical-align:middle;border-radius:7px;margin-right:8px;">GetLaunched</a>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:18px;padding:32px 30px;font-family:${FONT};">
      <h1 style="margin:0 0 18px;font-size:24px;line-height:30px;font-weight:750;color:${INK};letter-spacing:-0.4px;">${heading}</h1>
      ${body}
    </td></tr>
    <tr><td style="padding:18px 8px 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};text-align:center;">
      You’re getting this because ${escapeHtml(links.reason)}.${footerLinks(links)}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function paragraph(html: string) {
  return `<p style="margin:0 0 18px;font-size:15px;line-height:23px;color:${COPY};">${html}</p>`;
}

function textFooter(links: EmailLinks) {
  let footer = `\n\n—\nYou're getting this because ${links.reason}.`;
  if (links.settingsUrl) footer += `\nEmail settings: ${links.settingsUrl}`;
  if (links.unsubscribeUrl)
    footer += `\nUnsubscribe from ${links.unsubscribeLabel ?? "these emails"}: ${links.unsubscribeUrl}`;
  return footer;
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
    "Fifty upvotes puts you among the most supported launches on GetLaunched.",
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
    "One thousand upvotes. Your launch is one of the most loved on GetLaunched.",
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
      ? `I just launched ${product.name} on GetLaunched. I'd love your upvote!`
      : `${product.name} just reached ${count.toLocaleString("en-US")} upvotes on GetLaunched. Thank you! 🙏`,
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
      ? `${product.name} is the #1 product of the week on GetLaunched! 🥇`
      : `${product.name} is in the top 3 on GetLaunched this week. Help us reach #1!`,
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

function noteBlock(note: string) {
  return note
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr><td style="border-left:3px solid ${LINE};background:#f7f8fa;border-radius:0 12px 12px 0;padding:12px 16px;font-size:14px;line-height:21px;color:${INK};">${escapeHtml(note).replace(/\n/g, "<br>")}</td></tr></table>`
    : "";
}

const LAUNCH_STATUS_COPY = {
  hidden: {
    subject: (name: string) => `${name} was taken down from GetLaunched`,
    lines: [
      "We’ve taken your launch off GetLaunched, so its page and homepage listing aren’t visible right now. Your upvotes and comments are kept.",
      "If you think this is a mistake, reply to this email and tell us what changed.",
    ],
    note: "Reason",
    cta: "Open your dashboard",
  },
  restored: {
    subject: (name: string) => `${name} is back on GetLaunched`,
    lines: ["Your launch is live again, with all of its upvotes and comments."],
    note: "Note from the team",
    cta: "View your launch",
  },
  refunded: {
    subject: (name: string) => `We refunded your payment for ${name}`,
    lines: [
      "We’ve refunded your launch payment in full. It goes back to the card or account you paid with and usually shows up within 5–10 business days, depending on your bank.",
      "Sorry it didn’t work out this time. You’re welcome to launch again whenever you’re ready.",
    ],
    note: "Note from the team",
    cta: "Open your dashboard",
  },
} as const;

/** Service email about the maker's own launch: taken down, restored, refunded. */
export function launchStatusEmail({
  product,
  links,
  event,
  note,
  dashboardUrl,
}: {
  product: EmailProduct;
  links: EmailLinks;
  event: keyof typeof LAUNCH_STATUS_COPY;
  note: string;
  dashboardUrl: string;
}): RenderedEmail {
  const copy = LAUNCH_STATUS_COPY[event];
  const subject = oneLine(copy.subject(product.name));
  const target = event === "restored" ? product.url : dashboardUrl;
  const html = layout({
    preheader: copy.lines[0],
    heading: escapeHtml(subject),
    links,
    body:
      copy.lines.map((line) => paragraph(escapeHtml(line))).join("") +
      noteBlock(note) +
      `<div style="margin:0 0 24px;">${button(target, copy.cta)}</div>` +
      productCard(product),
  });
  const text = `${subject}\n\n${copy.lines.join("\n\n")}${note ? `\n\n${copy.note}: ${note}` : ""}\n\n${copy.cta}: ${target}${textFooter(links)}`;
  return { subject, html, text };
}

/** Service email to someone who asked to be listed on directories. */
export function directoryRequestEmail({
  links,
  status,
  productName,
  website,
  note,
  directoriesUrl,
}: {
  links: EmailLinks;
  status: "done" | "rejected";
  productName: string;
  website: string;
  note: string;
  directoriesUrl: string;
}): RenderedEmail {
  const done = status === "done";
  const subject = oneLine(
    done
      ? `${productName} has been submitted to directories`
      : `We couldn’t list ${productName}`,
  );
  const lines = done
    ? [
        `Good news: we’ve submitted ${productName} (${website}) to the directories you asked for.`,
        "Some directories review listings by hand, so it can take a few days for every listing to appear.",
      ]
    : [
        `We looked at ${productName} (${website}), but we couldn’t submit it to directories this time.`,
        "Reply to this email if you have questions or want us to take another look.",
      ];
  const html = layout({
    preheader: lines[0]!,
    heading: escapeHtml(subject),
    links,
    body:
      lines.map((line) => paragraph(escapeHtml(line))).join("") +
      noteBlock(note) +
      `<div style="margin:0 0 4px;">${button(directoriesUrl, "Browse directories", done)}</div>`,
  });
  const text = `${subject}\n\n${lines.join("\n\n")}${note ? `\n\nNote from the team: ${note}` : ""}\n\nBrowse directories: ${directoriesUrl}${textFooter(links)}`;
  return { subject, html, text };
}

/** Service email about a paid directory submission order. */
export function directoryOrderEmail({
  links,
  event,
  productName,
  live = 0,
  review = 0,
  failed = 0,
  orderUrl,
}: {
  links: EmailLinks;
  event: "paid" | "done";
  productName: string;
  live?: number;
  review?: number;
  failed?: number;
  orderUrl: string;
}): RenderedEmail {
  const paid = event === "paid";
  const subject = oneLine(
    paid
      ? `We’re submitting ${productName} to directories`
      : `${productName}: directory submissions finished`,
  );
  const lines = paid
    ? [
        `Thanks for your order. We’re starting with the directories that don’t need an account.`,
        "Some directories send a sign-up link or code by email. To let us finish those too, choose the email they should use: an address on your domain (like listings@yourdomain.com) forwarded to your private GetLaunched inbox, or the inbox address itself. It takes two minutes.",
      ]
    : [
        `We’ve finished submitting ${productName}.`,
        `${live} listing${live === 1 ? " is" : "s are"} live, ${review} ${review === 1 ? "is" : "are"} waiting for the directory’s review and ${failed} couldn’t be listed. Your dashboard has every listing link, and we keep checking the ones in review.`,
      ];
  const cta = paid ? "Connect your email" : "See your listings";
  const html = layout({
    preheader: lines[0]!,
    heading: escapeHtml(subject),
    links,
    body:
      lines.map((line) => paragraph(escapeHtml(line))).join("") +
      `<div style="margin:0 0 4px;">${button(orderUrl, cta)}</div>`,
  });
  const text = `${subject}\n\n${lines.join("\n\n")}\n\n${cta}: ${orderUrl}${textFooter(links)}`;
  return { subject, html, text };
}

const RANK_COLORS = ["#d99a00", "#8a94a6", "#b8703a"];

/** Monday email: last week's top launches. */
export function digestEmail({
  links,
  week,
  winners,
  weekUrl,
  launchUrl,
}: {
  links: EmailLinks;
  week: string;
  winners: { rank: number; product: EmailProduct; score: number }[];
  weekUrl: string;
  launchUrl: string;
}): RenderedEmail {
  const first = winners[0]!.product.name;
  const subject = oneLine(`${first} won ${week} on GetLaunched 🏆`);
  const rows = winners
    .map(
      ({ rank, product, score }) => `<tr><td style="padding:0 0 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${LINE};border-radius:14px;"><tr>
  <td width="36" align="center" valign="middle" style="padding:14px 0 14px 12px;font-size:18px;font-weight:800;color:${RANK_COLORS[rank - 1] ?? BRAND};">#${rank}</td>
  <td width="44" valign="middle" style="padding:14px 12px 14px 10px;"><a href="${escapeHtml(product.url)}"><img src="${escapeHtml(product.logoUrl)}" width="44" height="44" alt="" style="display:block;border-radius:11px;border:1px solid ${LINE};"></a></td>
  <td valign="middle" style="padding:14px 14px 14px 0;">
    <a href="${escapeHtml(product.url)}" style="font-size:16px;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(product.name)}</a>
    <div style="font-size:13px;line-height:18px;color:${COPY};margin-top:2px;">${escapeHtml(product.tagline)}</div>
    <div style="font-size:13px;font-weight:700;color:${INK};margin-top:4px;"><span style="color:${BRAND};">▲</span> ${score.toLocaleString("en-US")} upvotes</div>
  </td>
</tr></table>
</td></tr>`,
    )
    .join("");
  const intro = `Here are the most upvoted launches of ${week}. Congratulations to the makers!`;
  const html = layout({
    preheader: winners
      .map(({ rank, product }) => `#${rank} ${product.name}`)
      .join(" · "),
    heading: `The winners of ${escapeHtml(week)}`,
    links,
    body:
      paragraph(escapeHtml(intro)) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;">${rows}</table>` +
      `<div style="margin:0 0 8px;">${button(weekUrl, `See all of ${week}`)}${button(launchUrl, "Launch your product", false)}</div>`,
  });
  const text = `The winners of ${week}\n\n${intro}\n\n${winners
    .map(
      ({ rank, product, score }) =>
        `#${rank} ${product.name}: ${product.tagline} (${score} upvotes)\n${product.url}`,
    )
    .join(
      "\n\n",
    )}\n\nSee all of ${week}: ${weekUrl}\nLaunch your product: ${launchUrl}${textFooter(links)}`;
  return { subject, html, text };
}

export type ReportLine = {
  product: EmailProduct;
  views: number;
  clicks: number;
  votes: number;
  comments: number;
  /** Views the week before, to show the change. */
  previousViews: number;
  /** All-time upvotes. */
  score: number;
};

const count = (value: number) => value.toLocaleString("en-US");
const plural = (value: number, word: string) =>
  `${count(value)} ${word}${value === 1 ? "" : "s"}`;

/** "+25%", "−10%", "new" or "" (no change worth showing). */
export function viewChange(views: number, previous: number) {
  if (!previous) return views ? "new" : "";
  const change = Math.round(((views - previous) / previous) * 100);
  if (!change) return "";
  return change > 0 ? `+${change}%` : `−${Math.abs(change)}%`;
}

/** The Monday report for a maker: last week's numbers for each launch. */
export function makerReportEmail({
  links,
  week,
  lines,
  dashboardUrl,
}: {
  links: EmailLinks;
  week: string;
  lines: ReportLine[];
  dashboardUrl: string;
}): RenderedEmail {
  const total = (key: "views" | "clicks" | "votes") =>
    lines.reduce((sum, line) => sum + line[key], 0);
  const subject = oneLine(
    `Your ${week} on GetLaunched: ${plural(total("views"), "view")}, ${plural(total("clicks"), "click")}`,
  );
  const stat = (label: string, value: number, note = "") =>
    `<td width="25%" valign="top" style="padding:10px 8px;background:#f8f9fb;border-radius:10px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:${MUTED};">${label}</div>
      <div style="font-size:20px;font-weight:800;color:${INK};margin-top:2px;">${count(value)}${
        note
          ? ` <span style="font-size:12px;font-weight:700;color:${note.startsWith("−") ? "#c2261a" : "#15803d"};">${escapeHtml(note)}</span>`
          : ""
      }</div>
    </td>`;
  const gap = `<td width="6" style="font-size:0;">&nbsp;</td>`;
  const cards = lines
    .map(
      (line) => `<tr><td style="padding:0 0 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${LINE};border-radius:14px;"><tr><td style="padding:14px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td width="44" valign="middle" style="padding:0 12px 0 0;"><a href="${escapeHtml(line.product.url)}"><img src="${escapeHtml(line.product.logoUrl)}" width="44" height="44" alt="" style="display:block;border-radius:11px;border:1px solid ${LINE};"></a></td>
    <td valign="middle">
      <a href="${escapeHtml(line.product.url)}" style="font-size:16px;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(line.product.name)}</a>
      <div style="font-size:13px;color:${COPY};margin-top:2px;"><span style="color:${BRAND};">▲</span> ${plural(line.score, "upvote")} in total</div>
    </td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>
    ${stat("Views", line.views, viewChange(line.views, line.previousViews))}${gap}${stat("Clicks", line.clicks)}${gap}${stat("Upvotes", line.votes)}${gap}${stat("Comments", line.comments)}
  </tr></table>
</td></tr></table>
</td></tr>`,
    )
    .join("");
  const intro = `Here’s how your launch${lines.length === 1 ? "" : "es"} did in ${week}: page views, clicks through to your website, new upvotes and new comments.`;
  const tip =
    "Tip: share your product page and add the GetLaunched badge to your site. Most votes come from people you send.";
  const html = layout({
    preheader: `${plural(total("views"), "view")}, ${plural(total("clicks"), "click")} and ${plural(total("votes"), "upvote")} last week`,
    heading: `Your launches in ${escapeHtml(week)}`,
    links,
    body:
      paragraph(escapeHtml(intro)) +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px;">${cards}</table>` +
      paragraph(escapeHtml(tip)) +
      `<div style="margin:0 0 4px;">${button(dashboardUrl, "Open your dashboard")}</div>`,
  });
  const text = `Your launches in ${week}\n\n${intro}\n\n${lines
    .map((line) => {
      const change = viewChange(line.views, line.previousViews);
      return `${line.product.name} (${line.product.url})\n${plural(line.views, "view")}${change ? ` (${change})` : ""}, ${plural(line.clicks, "click")}, ${plural(line.votes, "new upvote")}, ${plural(line.comments, "new comment")}. ${plural(line.score, "upvote")} in total.`;
    })
    .join(
      "\n\n",
    )}\n\n${tip}\n\nOpen your dashboard: ${dashboardUrl}${textFooter(links)}`;
  return { subject, html, text };
}

/** Service email asking someone to join a launch as a co-maker. */
export function coMakerInviteEmail({
  links,
  productName,
  inviterName,
  answerUrl,
}: {
  links: EmailLinks;
  productName: string;
  inviterName: string;
  answerUrl: string;
}): RenderedEmail {
  const subject = oneLine(
    `${inviterName} added you as a maker of ${productName}`,
  );
  const lines = [
    `${inviterName} launched ${productName} on GetLaunched and listed you as one of its makers.`,
    "Accept the invite to show up as a maker on the launch page and on your maker profile. Sign in with this email address to answer.",
    "If you don’t know this product, you can ignore this email or decline the invite.",
  ];
  const html = layout({
    preheader: lines[0]!,
    heading: escapeHtml(subject),
    links,
    body:
      lines.map((line) => paragraph(escapeHtml(line))).join("") +
      `<div style="margin:0 0 8px;">${button(answerUrl, "Answer the invite")}</div>`,
  });
  const text = `${subject}\n\n${lines.join("\n\n")}\n\nAnswer the invite: ${answerUrl}${textFooter(links)}`;
  return { subject, html, text };
}

export type DirectoryOfferTrigger = "launch" | "free_done" | "existing";
export type DirectoryOfferRow = { name: string; live: boolean };
export type DirectoryOfferPlan = {
  name: string;
  detail: string;
  price: string;
  url: string;
  recommended?: boolean;
};

function sectionTitle(title: string) {
  return `<div style="width:32px;height:3px;background:${BRAND};border-radius:2px;margin:30px 0 12px;font-size:0;line-height:0;">&nbsp;</div><h2 style="margin:0 0 14px;font-size:19px;line-height:25px;font-weight:750;color:${INK};letter-spacing:-0.2px;">${escapeHtml(title)}</h2>`;
}

function directoryBoard(
  title: string,
  badge: string,
  rows: DirectoryOfferRow[],
) {
  const pill = (live: boolean) =>
    live
      ? `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#e5f6ea;color:#17703a;font-size:12px;font-weight:600;line-height:16px;">Live</span>`
      : `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#eef0f4;color:#4b5468;font-size:12px;font-weight:600;line-height:16px;">Submitted</span>`;
  const body = rows
    .map(
      (row) =>
        `<tr><td style="padding:11px 16px;border-top:1px solid ${LINE};font-size:14px;line-height:20px;color:${INK};">${escapeHtml(row.name)}</td><td align="right" style="padding:11px 16px;border-top:1px solid ${LINE};">${pill(row.live)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 6px;background:#f7f8fa;border:1px solid ${LINE};border-radius:16px;"><tr><td style="padding:16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;">
<tr><td style="padding:14px 16px 12px;font-size:15px;line-height:20px;font-weight:700;color:${INK};">${escapeHtml(title)}</td><td align="right" style="padding:14px 16px 12px;"><span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#fff1e8;color:#b5440a;font-size:12px;font-weight:600;line-height:16px;">${escapeHtml(badge)}</span></td></tr>
${body}
</table></td></tr></table>`;
}

function planRows(plans: DirectoryOfferPlan[]) {
  const rows = plans
    .map(
      (plan, index) =>
        `<tr><td style="padding:16px 18px;${index ? `border-top:1px solid ${LINE};` : ""}">
  <a href="${escapeHtml(plan.url)}" style="font-size:15px;line-height:21px;font-weight:700;color:${INK};text-decoration:none;">${escapeHtml(plan.name)}</a>${plan.recommended ? ` <span style="display:inline-block;padding:2px 9px;margin-left:4px;border-radius:999px;background:#fff1e8;color:#b5440a;font-size:12px;font-weight:600;line-height:16px;vertical-align:1px;">Recommended</span>` : ""}
  <div style="font-size:13px;line-height:19px;color:${COPY};margin-top:2px;">${escapeHtml(plan.detail)}</div>
</td><td align="right" valign="middle" style="padding:16px 18px;${index ? `border-top:1px solid ${LINE};` : ""}font-size:20px;line-height:24px;font-weight:750;color:${INK};white-space:nowrap;">${escapeHtml(plan.price)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;border:1px solid ${LINE};border-radius:14px;">${rows}</table>`;
}

function proofRows(lines: string[]) {
  const rows = lines
    .map(
      (line, index) =>
        `<tr><td width="28" valign="top" style="padding:12px 0 12px 16px;${index ? `border-top:1px solid ${LINE};` : ""}font-size:15px;line-height:20px;color:#17703a;font-weight:700;">✓</td><td style="padding:12px 16px 12px 6px;${index ? `border-top:1px solid ${LINE};` : ""}font-size:14px;line-height:20px;color:${INK};">${escapeHtml(line)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px;border:1px solid ${LINE};border-radius:14px;">${rows}</table>`;
}

/**
 * The offer of the paid directory service: after a launch goes live, after
 * the free directories finish, or once to makers who launched before. Every
 * number in it is real (worked out when it is sent); the board is marked
 * "Example" unless it shows the maker's own listings.
 */
export function directoryOfferEmail({
  links,
  trigger,
  productName,
  listed = 0,
  live = 0,
  board,
  proof,
  plans,
  timing,
  plansUrl,
  listUrl,
}: {
  links: EmailLinks;
  trigger: DirectoryOfferTrigger;
  productName: string;
  /** Free orders: how many of their directories went through. */
  listed?: number;
  live?: number;
  /** Their own listings (free_done) or an example. */
  board: { own: boolean; rows: DirectoryOfferRow[] };
  /** Lines like "250 of 250 directories submitted", from recent orders. */
  proof: string[];
  plans: DirectoryOfferPlan[];
  /** e.g. "Recent orders finished in about 4 days." */
  timing: string;
  plansUrl: string;
  listUrl: string;
}): RenderedEmail {
  const most = plans.reduce(
    (count, plan) => Math.max(count, Number(/\d+/.exec(plan.name)?.[0] ?? 0)),
    0,
  );
  const subject = oneLine(
    trigger === "free_done"
      ? `${productName} is in ${listed} directories. Want ${most} more?`
      : trigger === "launch"
        ? `Next for ${productName}: get listed in ${most} directories`
        : `Get ${productName} listed in ${most} directories`,
  );
  const heading =
    trigger === "free_done"
      ? "Your free directories are done"
      : `Let us submit ${productName} to directories for you`;
  const how =
    "Submitting by hand takes hours: every directory asks for the same name, logo and description in a different form, and many want a sign-up and an email confirmation first. We do all of it for you, and your dashboard shows each listing as it goes through.";
  const intro =
    trigger === "free_done"
      ? [
          `We’ve finished ${productName}’s free directories: ${listed} ${listed === 1 ? "listing is" : "listings are"} submitted${live ? `, ${live} of them already live` : ""}.`,
          `The free plan only uses directories with an open form. A paid plan adds the ones that need an account and an email confirmation, on top of what you have, in the same dashboard.`,
        ]
      : trigger === "launch"
        ? [
            `${productName} is live on GetLaunched. The next step most makers take is getting listed in startup and AI directories: every listing is another backlink and another place people find you.`,
            how,
          ]
        : [
            `Thanks for launching ${productName} on GetLaunched. We now also submit products to startup and AI directories: every listing is another backlink and another place people find you.`,
            how,
          ];
  const boardTitle = board.own
    ? `${productName}’s directories`
    : "Your directories";
  const html = layout({
    preheader: intro[0]!,
    heading: escapeHtml(heading),
    links,
    body:
      intro.map((line) => paragraph(escapeHtml(line))).join("") +
      (board.rows.length
        ? directoryBoard(
            boardTitle,
            board.own ? "Yours" : "Example",
            board.rows,
          )
        : "") +
      (proof.length
        ? sectionTitle("Our recent orders") + proofRows(proof)
        : "") +
      sectionTitle("Pick a plan") +
      planRows(plans) +
      paragraph(escapeHtml(`One payment, no subscription. ${timing}`)) +
      `<div style="margin:0 0 14px;">${button(plansUrl, trigger === "free_done" ? "Add more directories" : "See the plans")}</div>` +
      `<p style="margin:0;font-size:14px;line-height:21px;"><a href="${escapeHtml(listUrl)}" style="color:${COPY};text-decoration:underline;">Rather do it yourself? See the full directory list</a></p>`,
  });
  const text = [
    subject,
    "",
    ...intro.flatMap((line) => [line, ""]),
    ...(board.rows.length
      ? [
          `${boardTitle}${board.own ? "" : " (example)"}:`,
          ...board.rows.map(
            (row) => `- ${row.name}: ${row.live ? "Live" : "Submitted"}`,
          ),
          "",
        ]
      : []),
    ...(proof.length
      ? ["Our recent orders:", ...proof.map((line) => `- ${line}`), ""]
      : []),
    "Plans:",
    ...plans.map(
      (plan) =>
        `- ${plan.name}, ${plan.price}${plan.recommended ? " (recommended)" : ""}: ${plan.detail}. ${plan.url}`,
    ),
    "",
    `One payment, no subscription. ${timing}`,
    "",
    `See the plans: ${plansUrl}`,
    `Rather do it yourself? The full directory list: ${listUrl}`,
  ].join("\n");
  return { subject, html, text: text + textFooter(links) };
}
