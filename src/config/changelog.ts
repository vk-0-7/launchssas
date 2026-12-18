/**
 * What changed on GetLaunched, newest first, as shown on /changelog.
 * Add an entry when something users can see ships.
 */
export type ChangelogEntry = {
  /** YYYY-MM-DD */
  date: string;
  title: string;
  items: readonly string[];
};

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    date: "2026-12-18",
    title: "Relaunches and a refund policy",
    items: [
      "Relaunch your product 30 days after its last launch, with a note on what’s new. The relaunch gets its own week and page, and the team carries over.",
      "A clear refund policy for launches, directory submissions and ads.",
      "Advertisers see how many people saw and clicked their ad, and can edit it any time without paying again.",
    ],
  },
  {
    date: "2026-12-17",
    title: "Blog, free SEO tools and comparisons",
    items: [
      "A blog with launch stories about products on the board and guides to launching a SaaS, with an RSS feed.",
      "Five free SEO tools: meta tag checker, Open Graph preview, robots.txt and sitemap checker, Google SERP preview and UTM link builder.",
      "Alternatives pages for every product, and side-by-side comparisons of any two products.",
      "Directory lists: the top directories by domain rating, free ones, dofollow ones, and lists by type.",
      "FAQ, About and this changelog.",
    ],
  },
  {
    date: "2026-12-17",
    title: "Co-makers, collections and reviews",
    items: [
      "Invite up to five co-makers to a launch. They get a Maker badge in comments and the launch on their profile.",
      "Save products, organise them into lists, and follow makers.",
      "Star ratings and reviews on product pages, with replies from the makers.",
      "Launch weeks: book a week for your launch, with a queue of upcoming launches.",
      "Free launches get a dofollow link while our badge is on the maker’s site.",
    ],
  },
  {
    date: "2026-12-17",
    title: "Directory submissions and discovery",
    items: [
      "A done-for-you directory submission service, with the status of every submission on your dashboard.",
      "Category pages, the Top 100 and the Hall of Fame.",
      "Richer product pages: pricing, platforms, app store links, a FAQ and similar products.",
      "Launch deals, and a Deals page that lists them all.",
      "A weekly report email for makers with last week’s views, website clicks, upvotes and comments.",
    ],
  },
  {
    date: "2026-12-16",
    title: "GetLaunched opens",
    items: [
      "The weekly launch board: launch a SaaS, collect upvotes and comments, and climb the week’s ranking.",
      "Product pages you can share, with replies in comments.",
      "Notifications in the app and by email for comments, upvote milestones and weekly rankings.",
      "Maker profiles, an embeddable launch badge and a weekly winners email.",
    ],
  },
];
