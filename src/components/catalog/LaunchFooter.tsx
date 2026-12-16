import Image from "next/image";
import Link from "next/link";
import {
  RiLinkedinBoxFill,
  RiMailLine,
  RiRssFill,
  RiTwitterXLine,
} from "react-icons/ri";

const sections = {
  Categories: [
    ["Productivity", "https://www.scrolllaunch.com/categories/productivity"],
    ["AI", "https://www.scrolllaunch.com/categories/ai"],
    ["SaaS", "https://www.scrolllaunch.com/categories/saas"],
    ["Marketing", "https://www.scrolllaunch.com/categories/marketing"],
    ["DevTool", "https://www.scrolllaunch.com/categories/devtool"],
    [
      "Analytics Tool",
      "https://www.scrolllaunch.com/categories/analytics-tool",
    ],
    ["All categories", "https://www.scrolllaunch.com/categories"],
  ],
  Alternatives: [
    ["Product Hunt", "https://www.scrolllaunch.com/alternatives/product-hunt"],
    ["Canva", "https://www.scrolllaunch.com/alternatives/canva"],
    ["BetaList", "https://www.scrolllaunch.com/alternatives/betalist"],
    ["Ahrefs", "https://www.scrolllaunch.com/alternatives/ahrefs"],
    ["Notion", "https://www.scrolllaunch.com/alternatives/notion"],
    ["SEMrush", "https://www.scrolllaunch.com/alternatives/semrush"],
    ["All alternatives", "https://www.scrolllaunch.com/alternatives"],
  ],
  Launch: [
    ["This week's feed", "/"],
    ["All products", "https://www.scrolllaunch.com/products"],
    ["Upcoming launches", "https://www.scrolllaunch.com/upcoming"],
    ["Recently launched", "https://www.scrolllaunch.com/recent"],
    ["Top 100", "https://www.scrolllaunch.com/top"],
    ["Week archives", "https://www.scrolllaunch.com/week"],
    ["Compare", "https://www.scrolllaunch.com/compare"],
    ["Tags", "https://www.scrolllaunch.com/tags"],
    ["Tech stack", "https://www.scrolllaunch.com/tech"],
    ["Makers", "https://www.scrolllaunch.com/makers"],
    ["Countries", "https://www.scrolllaunch.com/country"],
    ["Streaks", "https://www.scrolllaunch.com/streaks"],
    ["New Launch", "/dashboard/product/new"],
    ["Dashboard", "/dashboard"],
  ],
  "Free tools": [
    ["DR Checker", "https://www.scrolllaunch.com/tools/domain-rating"],
    ["Bulk DR", "https://www.scrolllaunch.com/tools/bulk-domain-rating"],
    ["On-Page Audit", "https://www.scrolllaunch.com/tools/seo-checker"],
    ["GEO Checker", "https://www.scrolllaunch.com/tools/geo-checker"],
    ["Keyword Ideas", "https://www.scrolllaunch.com/tools/keyword-generator"],
    ["SEO Compare", "https://www.scrolllaunch.com/tools/website-compare"],
    ["All free tools", "https://www.scrolllaunch.com/tools"],
    ["AI agent prompts", "https://www.scrolllaunch.com/prompts"],
  ],
  Resources: [
    ["Why launch here", "https://www.scrolllaunch.com/why"],
    [
      "Product Hunt alternatives",
      "https://www.scrolllaunch.com/blog/best-product-hunt-alternatives-2026",
    ],
    [
      "Best SaaS directories",
      "https://www.scrolllaunch.com/blog/best-saas-directories-2026",
    ],
    ["Newsletter", "https://www.scrolllaunch.com/newsletter"],
    ["Feeds", "https://www.scrolllaunch.com/feeds"],
    ["Embed widget", "https://www.scrolllaunch.com/embed"],
    ["Blog", "https://www.scrolllaunch.com/blog"],
    ["FAQ", "https://www.scrolllaunch.com/faq"],
    ["MCP", "https://www.scrolllaunch.com/mcp"],
    ["CLI & API", "https://www.scrolllaunch.com/cli"],
  ],
  Company: [
    ["Pricing", "/pricing"],
    ["Advertise", "https://www.scrolllaunch.com/pricing#advertise"],
    ["Affiliates", "https://www.scrolllaunch.com/affiliates"],
    ["Stats", "https://www.scrolllaunch.com/stats"],
    ["Research", "https://www.scrolllaunch.com/research"],
    ["Directories", "/directories"],
    ["DR leaderboard", "https://www.scrolllaunch.com/directories/leaderboard"],
    ["About", "https://www.scrolllaunch.com/about"],
    ["Contact", "https://www.scrolllaunch.com/about#contact"],
    ["Support", "mailto:kalash@scrolllaunch.com"],
  ],
} as const;

export function LaunchFooter() {
  return (
    <>
      {/* TODO: Add the featured-on badge carousel when the badges are ready. */}
      <div className="launch-badge-space" aria-hidden="true" />
      <footer className="launch-footer" id="footer">
        <div className="footer-intro">
          <div>
            <Link className="footer-brand" href="/">
              <Image src="/launches/mark.svg" width={32} height={32} alt="" />
              ListMySaaS
            </Link>
            <p>The Product Hunt alternative. Get found on Google and AI.</p>
          </div>
          <div className="footer-social">
            <a href="https://x.com/scrolllaunch" aria-label="X">
              <RiTwitterXLine />
            </a>
            <a
              href="https://www.linkedin.com/company/scrolllaunch/"
              aria-label="LinkedIn"
            >
              <RiLinkedinBoxFill />
            </a>
            <a
              href="https://www.scrolllaunch.com/blog/rss.xml"
              aria-label="RSS feed"
            >
              <RiRssFill />
            </a>
            <a href="mailto:kalash@scrolllaunch.com" aria-label="Email">
              <RiMailLine />
            </a>
          </div>
        </div>
        <nav aria-label="Footer" className="footer-sections">
          {Object.entries(sections).map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href}>{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="footer-legal">
          <span>© {new Date().getFullYear()} ListMySaaS</span>
          <Link href="/terms-and-conditions">Terms of Service</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
        </div>
      </footer>
    </>
  );
}
