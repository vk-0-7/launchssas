import { SEO_TOOLS } from "~/config/seo-tools";
import { absoluteUrl, siteConfig } from "~/config/site";

export const dynamic = "force-static";

/** A plain-text guide to the site for AI assistants (llmstxt.org). */
export function GET() {
  const link = (label: string, path: string, note: string) =>
    `- [${label}](${absoluteUrl(path)}): ${note}`;
  const body = `# ${siteConfig.name}

> ${siteConfig.name} is a weekly launch board for SaaS products and a done-for-you directory submission service. Makers launch their product for the week, collect upvotes and comments, and can pay once to have it submitted to hundreds of startup and SaaS directories.

## Launch board
${link("This week's launches", "/", "products launched this week, ranked by upvotes")}
${link("All products", "/?view=products", "every product launched on the site")}
${link("Launch a product", "/dashboard/product/new", "free and paid launch options")}

## Directory submissions
${link("Directories", "/directories", "the directory catalog and the paid submission service")}
${link("Pricing", "/pricing", "plans and prices")}

## Blog
${link("Blog", "/blog", "launch stories about products on the board, and launch guides")}

## Free SEO tools
${SEO_TOOLS.map((tool) => link(tool.name, `/tools/${tool.slug}`, tool.summary)).join("\n")}

## About
${link("About", "/about", "what the site is and how a launch works")}
${link("FAQ", "/faq", "launching, ranking, backlinks, directory submissions and payments")}
${link("Changelog", "/changelog", "what changed recently")}

## Legal
${link("Terms of Service", "/terms-and-conditions", "terms")}
${link("Privacy Policy", "/privacy-policy", "how data is handled")}
${link("Refund Policy", "/refund-policy", "when launches, directory submissions and ads are refunded")}
`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
