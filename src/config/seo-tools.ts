/** The free SEO tools at /tools/<slug>. Copy lives here so pages stay thin. */
export type SeoTool = {
  slug: string;
  name: string;
  /** One line for cards and the hub page. */
  summary: string;
  /** <title> and meta description. */
  title: string;
  description: string;
  intro: string;
  faq: readonly (readonly [question: string, answer: string])[];
};

export const SEO_TOOLS = [
  {
    slug: "meta-tag-checker",
    name: "Meta tag checker",
    summary:
      "Check a page’s title, description, canonical, headings and 12 other SEO basics.",
    title: "Free meta tag checker: test any page’s SEO tags",
    description:
      "Paste a URL to check its title, meta description, canonical link, H1, robots tag, Open Graph, Twitter card, structured data and more. Free, no sign-up.",
    intro:
      "Enter any public page and we read its HTML the way a search engine does. You get a pass, warning or fail for each tag, with what to change.",
    faq: [
      [
        "How long should a title tag be?",
        "Between 30 and 60 characters. Google shows about 600 pixels of a title, which is roughly 60 characters; longer titles are cut off with an ellipsis.",
      ],
      [
        "How long should a meta description be?",
        "Between 70 and 160 characters. Google often rewrites descriptions, but a clear one of that length is used most of the time.",
      ],
      [
        "Does the checker run JavaScript?",
        "No. It reads the HTML your server sends, which is what most crawlers and link previews see first. If your tags are only added by JavaScript, render them on the server.",
      ],
    ],
  },
  {
    slug: "open-graph-checker",
    name: "Open Graph preview",
    summary:
      "See how a link will look when shared on X, LinkedIn, Facebook and Slack.",
    title: "Open Graph checker: preview your link on X, LinkedIn and Facebook",
    description:
      "Preview how your page looks when shared on X, LinkedIn, Facebook and Slack, and find missing og:image, og:title and twitter:card tags. Free.",
    intro:
      "Launch day is mostly people sharing your link. Check that every network shows your image, title and description before you post.",
    faq: [
      [
        "What size should an og:image be?",
        "1200 × 630 pixels (1.91:1) works on every network. Keep important text away from the edges; some apps crop to a square.",
      ],
      [
        "Why does X show a small card?",
        "Without twitter:card set to summary_large_image, X shows a small square thumbnail. Add that tag to get the full-width image.",
      ],
      [
        "I fixed my tags but the old preview still shows.",
        "Networks cache previews. Use LinkedIn’s Post Inspector or Facebook’s Sharing Debugger to refresh them, or add a query string to the URL you share.",
      ],
    ],
  },
  {
    slug: "robots-txt-checker",
    name: "Robots.txt and sitemap checker",
    summary:
      "Make sure search engines may crawl your site and can find your sitemap.",
    title: "Robots.txt and sitemap checker",
    description:
      "Check that your robots.txt doesn’t block search engines, that it lists your sitemap, and how many URLs your sitemap holds. Free, no sign-up.",
    intro:
      "One wrong line in robots.txt can hide a whole site from Google. Enter your domain to check robots.txt and the sitemaps it points to.",
    faq: [
      [
        "Do I need a robots.txt?",
        "No, but it is the standard place to point crawlers to your sitemap. Without one, everything may be crawled.",
      ],
      [
        "Where should my sitemap live?",
        "Usually at /sitemap.xml. List it in robots.txt with a “Sitemap:” line and submit it in Google Search Console.",
      ],
      [
        "Does “Disallow” remove a page from Google?",
        "No. It stops crawling, but a blocked page can still be indexed from links. To keep a page out of results, use a noindex robots meta tag and let it be crawled.",
      ],
    ],
  },
  {
    slug: "serp-preview",
    name: "Google SERP preview",
    summary:
      "Write a title and description and see how they look in Google results.",
    title: "Google SERP snippet preview tool",
    description:
      "Preview your page’s title and meta description as a Google search result on desktop and mobile, with character counts. Free.",
    intro:
      "Type a title and description to see your search result before you publish. The counters turn orange when Google is likely to cut the text.",
    faq: [
      [
        "Will Google use my exact title?",
        "Mostly. Google rewrites titles that are too long, stuffed with keywords or don’t match the page. A clear title within 60 characters is usually kept.",
      ],
      [
        "Why is my description different in results?",
        "Google picks the text that best matches each search. A specific description that answers the main query is shown more often.",
      ],
    ],
  },
  {
    slug: "utm-builder",
    name: "UTM link builder",
    summary:
      "Build tagged links so you know which launch posts bring visitors.",
    title: "UTM link builder for launch campaigns",
    description:
      "Build UTM-tagged links for your launch posts on X, Reddit, newsletters and directories, and see which ones bring visitors in your analytics. Free.",
    intro:
      "Tag every link you share on launch day. Your analytics then shows which post, community or directory brought each visitor.",
    faq: [
      [
        "Which UTM parameters do I need?",
        "utm_source (where: reddit, x, newsletter) and utm_medium (how: social, email, referral) are enough for most launches. Add utm_campaign to group a launch.",
      ],
      [
        "Should I use UTM links on my own site?",
        "No. Tagging internal links starts a new session and hides where visitors really came from. Use them only on links you share elsewhere.",
      ],
    ],
  },
] as const satisfies readonly SeoTool[];

export type SeoToolSlug = (typeof SEO_TOOLS)[number]["slug"];

export const seoTool = (slug: string): SeoTool | undefined =>
  SEO_TOOLS.find((tool) => tool.slug === slug);
