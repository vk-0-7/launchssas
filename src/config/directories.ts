import type { CatalogListing } from "@prisma/client";

// Checked 16 December 2026.
// score: Ahrefs Domain Rating, as published by SaaSCity on 16 December 2026.
// pricing and linkType: read from each site's own pricing page and live
// listings where possible, otherwise from published lists that agree.
// linkType "Conditional" means a followed link depends on a paid plan, a badge,
// verification or a top ranking. null means it could not be confirmed.
type Directory = [
  slug: string,
  name: string,
  website: string,
  description: string,
  category: string,
  score: number,
  pricing: "Free" | "Free + paid" | "Paid" | null,
  linkType: "Dofollow" | "Nofollow" | "Conditional" | null,
];

const LAUNCH = "Launch Platform";
const SAAS = "SaaS Directory";
const AI = "AI Directory";
const REVIEWS = "Review Site";
const OPEN_SOURCE = "Open Source";
const COMMUNITY = "Community";
const DATABASE = "Startup Database";

// prettier-ignore
const directories: Directory[] = [
  ["producthunt-com", "Product Hunt", "https://www.producthunt.com", "Daily launches of new tech products, ranked by community upvotes.", LAUNCH, 92, "Free", "Nofollow"],
  ["fazier-com", "Fazier", "https://fazier.com", "Daily launch board. The free plan needs a link back to Fazier.", LAUNCH, 86, "Free + paid", "Conditional"],
  ["peerpush-com", "PeerPush", "https://peerpush.com", "Product discovery for people and AI assistants, with a free queue.", LAUNCH, 80, "Free + paid", "Dofollow"],
  ["pitchwall-co", "PitchWall", "https://pitchwall.co", "Daily AI, SaaS and startup launches. Free launches wait 30 days or more.", LAUNCH, 79, "Free + paid", "Dofollow"],
  ["betalist-com", "BetaList", "https://betalist.com", "Early access to upcoming and newly launched internet startups.", LAUNCH, 77, "Paid", null],
  ["smollaunch-com", "Smol Launch", "https://smollaunch.com", "Weekly launch board for indie makers, ranked by votes.", LAUNCH, 77, "Free + paid", "Conditional"],
  ["uneed-best", "Uneed", "https://www.uneed.best", "Daily launches. A followed link needs 20 upvotes or a paid slot.", LAUNCH, 77, "Free + paid", "Conditional"],
  ["launchigniter-com", "LaunchIgniter", "https://launchigniter.com", "A week on the homepage, with followed links for the top three or paid launches.", LAUNCH, 76, "Free + paid", "Conditional"],
  ["startupbase-io", "StartupBase", "https://startupbase.io", "Daily product launches with a permanent listing page.", LAUNCH, 76, "Free + paid", "Conditional"],
  ["openhunts-com", "OpenHunts", "https://openhunts.com", "Weekly launches for small startups. The free queue is over a year long.", LAUNCH, 75, "Free + paid", "Conditional"],
  ["tinylaunch-com", "TinyLaunch", "https://www.tinylaunch.com", "Community-voted launches for small products and indie projects.", LAUNCH, 75, "Free + paid", "Conditional"],
  ["devhunt-org", "DevHunt", "https://devhunt.org", "Weekly launchpad where developers vote on new developer tools.", LAUNCH, 71, "Free + paid", "Conditional"],
  ["tinystartups-com", "Tiny Startups", "https://www.tinystartups.com", "Permanent listing pages and a weekly leaderboard for tiny startups.", LAUNCH, 71, "Free + paid", "Conditional"],
  ["microlaunch-net", "Microlaunch", "https://microlaunch.net", "Launches, reviews and deals for makers and indie products.", LAUNCH, 65, "Free + paid", "Dofollow"],
  ["launchingnext-com", "Launching Next", "https://www.launchingnext.com", "New startups and side projects, featured every day.", LAUNCH, 58, "Free + paid", null],

  ["twelve-tools", "Twelve Tools", "https://twelve.tools", "Twelve new tools a day. The free listing needs a link back.", SAAS, 85, "Free + paid", "Dofollow"],
  ["findly-tools", "Findly.tools", "https://findly.tools", "Curated tools for developers, creators and founders. The free listing needs a badge.", SAAS, 83, "Free + paid", "Dofollow"],
  ["alternativeto-net", "AlternativeTo", "https://alternativeto.net", "Crowd-sourced alternatives to well-known apps and software.", SAAS, 82, "Free", "Nofollow"],
  ["saashub-com", "SaaSHub", "https://www.saashub.com", "Software alternatives and comparisons, with priority for verified products.", SAAS, 82, "Free + paid", "Conditional"],
  ["turbo0-com", "Turbo0", "https://turbo0.com", "Directory of AI tools, SaaS and digital products for creators.", SAAS, 81, "Free + paid", "Dofollow"],
  ["crozdesk-com", "Crozdesk", "https://crozdesk.com", "Business software discovery and comparison across major categories.", SAAS, 74, "Free + paid", "Nofollow"],
  ["trustmrr-com", "TrustMRR", "https://trustmrr.com", "Startups with verified revenue. A followed link is a paid add-on.", SAAS, 73, "Free + paid", "Conditional"],
  ["european-alternatives-eu", "European Alternatives", "https://european-alternatives.eu", "European alternatives for cloud services and SaaS products.", SAAS, 72, null, "Dofollow"],
  ["startupstash-com", "Startup Stash", "https://startupstash.com", "Curated directory of tools and resources for startups.", SAAS, 67, "Paid", "Dofollow"],
  ["postmake-io", "Postmake", "https://postmake.io", "Tools for building a startup. The free listing needs a badge.", SAAS, 65, "Free + paid", "Dofollow"],

  ["dang-ai", "Dang.ai", "https://dang.ai", "Directory of more than 5,000 AI tools. The free listing needs a link back.", AI, 83, "Free + paid", null],
  ["theresanaiforthat-com", "There's An AI For That", "https://theresanaiforthat.com", "AI tools searchable by the task you want done.", AI, 78, "Paid", null],
  ["futurepedia-io", "Futurepedia", "https://www.futurepedia.io", "AI tools and software for work and everyday life.", AI, 74, "Paid", null],
  ["toolify-ai", "Toolify", "https://www.toolify.ai", "Large AI tool directory sorted by category.", AI, 73, "Paid", null],
  ["futuretools-io", "Future Tools", "https://futuretools.io", "AI tools and news curated by Matt Wolfe.", AI, 70, "Free", null],
  ["opentools-ai", "OpenTools", "https://opentools.ai", "AI tools by task, category and price, plus MCP servers.", AI, 68, "Paid", "Dofollow"],
  ["topai-tools", "TopAI.tools", "https://topai.tools", "AI tool discovery by category and use case.", AI, 66, "Paid", null],

  ["sourceforge-net", "SourceForge", "https://sourceforge.net", "Open-source projects and business software, with user reviews.", REVIEWS, 93, "Free", "Nofollow"],
  ["capterra-com", "Capterra", "https://www.capterra.com", "Business software reviews and comparisons for companies choosing tools.", REVIEWS, 91, "Free + paid", "Nofollow"],
  ["g2-com", "G2", "https://www.g2.com", "Verified user reviews for teams comparing business software.", REVIEWS, 91, "Free + paid", "Nofollow"],
  ["goodfirms-co", "GoodFirms", "https://www.goodfirms.co", "B2B reviews of software products and service companies.", REVIEWS, 87, "Free + paid", "Nofollow"],
  ["trustradius-com", "TrustRadius", "https://www.trustradius.com", "In-depth B2B software reviews for business buyers.", REVIEWS, 85, "Free + paid", "Nofollow"],
  ["softwaresuggest-com", "SoftwareSuggest", "https://www.softwaresuggest.com", "Business software reviews and comparisons for buying teams.", REVIEWS, 78, "Free + paid", "Nofollow"],

  ["libhunt-com", "LibHunt", "https://www.libhunt.com", "Open-source projects and libraries, with their alternatives.", OPEN_SOURCE, 67, "Free", "Dofollow"],
  ["openalternative-co", "OpenAlternative", "https://openalternative.co", "Curated open-source alternatives to everyday SaaS products.", OPEN_SOURCE, 61, "Free", "Dofollow"],
  ["opensourcealternative-to", "OpenSourceAlternative.to", "https://www.opensourcealternative.to", "Open-source alternatives to proprietary software. The free waitlist is 6+ months.", OPEN_SOURCE, 48, "Free + paid", "Dofollow"],

  ["crunchbase-com", "Crunchbase", "https://www.crunchbase.com", "Company profiles with funding and leadership data.", DATABASE, 91, "Free + paid", null],
  ["f6s-com", "F6S", "https://www.f6s.com", "Startup profiles, accelerator programs, jobs and deals.", DATABASE, 83, "Free", null],
  ["indiehackers-com", "Indie Hackers", "https://www.indiehackers.com", "Founder community with a database of independent products.", COMMUNITY, 82, "Free", "Nofollow"],
  ["peerlist-io", "Peerlist Launchpad", "https://peerlist.io/launchpad", "Weekly Monday launches inside a professional network for makers.", COMMUNITY, 78, "Free", null],
  ["huzzler-so", "Huzzler", "https://huzzler.so", "Founder community with permanent product pages and written reviews.", COMMUNITY, 73, "Free + paid", "Conditional"],
];

export const directoryCatalog: CatalogListing[] = directories.map(
  ([slug, name, website, description, category, score, pricing, linkType]) => ({
    slug,
    kind: "directory",
    name,
    website,
    description,
    category,
    // Launching Next has no usable logo file, so it keeps a catalog icon.
    icon:
      slug === "launchingnext-com" ? "rocket" : `/directory-logos/${slug}.png`,
    tone: "blue",
    score,
    pricing,
    linkType,
    featured: false,
    sample: false,
    launchedAt: null,
    comments: 0,
  }),
);
