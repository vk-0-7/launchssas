import Image from "next/image";
import Link from "next/link";
import {
  RiArrowUpLine,
  RiLinkedinBoxFill,
  RiMailLine,
  RiRocket2Line,
  RiTwitterXLine,
} from "react-icons/ri";
import { siteConfig } from "~/config/site";
import { FIRST_WEEK, launchWeek, WEEK_MS, weekLabel } from "~/lib/launch-week";

type FooterLink = readonly [label: string, href: string];

const contact: FooterLink[] = siteConfig.email
  ? [["Contact", "mailto:" + siteConfig.email]]
  : [];

/** "Ask AI about GetLaunched": opens each assistant with the question typed in. */
const AI_QUESTION = `What is GetLaunched (${siteConfig.domain}) and how does it help SaaS founders launch their product and get listed on directories?`;
const askAI: FooterLink[] = [
  ["ChatGPT", "https://chatgpt.com/?q="],
  ["Claude", "https://claude.ai/new?q="],
  ["Perplexity", "https://www.perplexity.ai/search?q="],
  ["Grok", "https://grok.com/?q="],
].map(([label, base]) => [label!, base + encodeURIComponent(AI_QUESTION)]);

function sections(lastWeek: string | null): Record<string, FooterLink[]> {
  // Only pages that exist in this app.
  return {
    Launch: [
      ["This week’s launches", "/"],
      ...(lastWeek
        ? ([["Last week’s winners", "/?week=" + lastWeek]] as FooterLink[])
        : []),
      ["Upcoming", "/upcoming"],
      ["Hall of Fame", "/winners"],
      ["Top 100", "/top"],
      ["Deals", "/deals"],
      ["All products", "/?view=products"],
      ["Categories", "/categories"],
      ["Launch your product", "/dashboard/product/new"],
      ["Dashboard", "/dashboard"],
    ],
    Grow: [
      ["Submit to directories", "/directories"],
      ["Directory catalog", "/directories#directory-list"],
      ["How it works", "/directories#how"],
      ["Advertise", "/dashboard/ads/new?slot=left"],
      ["Your ads", "/dashboard/ads"],
    ],
    Resources: [
      ["FAQ", "/faq"],
      ["Blog", "/blog"],
      ["Free SEO tools", "/tools"],
      ["Directory FAQ", "/directories#faq"],
      ["Pricing FAQ", "/pricing#faq"],
      ["llms.txt", "/llms.txt"],
    ],
    Company: [
      ["About", "/about"],
      ["Pricing", "/pricing"],
      ["Changelog", "/changelog"],
      ...contact,
    ],
    "Ask AI about us": askAI,
  };
}

const social = [
  { href: siteConfig.twitter, label: "X", Icon: RiTwitterXLine },
  { href: siteConfig.linkedin, label: "LinkedIn", Icon: RiLinkedinBoxFill },
  {
    href: siteConfig.email && "mailto:" + siteConfig.email,
    label: "Email",
    Icon: RiMailLine,
  },
].filter((item) => item.href);

function FooterAnchor({ label, href }: { label: string; href: string }) {
  if (href.startsWith("/")) return <Link href={href}>{label}</Link>;
  if (href.startsWith("mailto:")) return <a href={href}>{label}</a>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

export function LaunchFooter() {
  const week = launchWeek();
  const daysLeft = Math.max(
    1,
    Math.ceil((week + WEEK_MS - Date.now()) / 86_400_000),
  );
  const lastWeek =
    week > FIRST_WEEK
      ? new Date(week - WEEK_MS).toISOString().slice(0, 10)
      : null;
  return (
    <>
      {/* TODO: Add the featured-on badge carousel when the badges are ready. */}
      <div className="launch-badge-space" aria-hidden="true" />
      <footer className="launch-footer" id="footer">
        <div className="footer-intro">
          <div>
            <Link className="footer-brand" href="/">
              <Image src="/launches/mark.svg" width={32} height={32} alt="" />
              GetLaunched
            </Link>
            <p>The Product Hunt alternative. Get found on Google and AI.</p>
            <p className="footer-week" suppressHydrationWarning>
              <span className="footer-live" aria-hidden="true" />
              {weekLabel(week)} is live · closes in {daysLeft}{" "}
              {daysLeft === 1 ? "day" : "days"}
            </p>
            <Link className="footer-cta" href="/dashboard/product/new">
              <RiRocket2Line aria-hidden="true" /> Launch your product
            </Link>
          </div>
          {social.length > 0 && (
            <div className="footer-social">
              {social.map(({ href, label, Icon }) => (
                <a key={label} href={href} aria-label={label}>
                  <Icon />
                </a>
              ))}
            </div>
          )}
        </div>
        <nav aria-label="Footer" className="footer-sections">
          {Object.entries(sections(lastWeek)).map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={label}>
                    <FooterAnchor label={label} href={href} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="footer-legal">
          <span>© {new Date().getFullYear()} GetLaunched</span>
          <Link href="/terms-and-conditions">Terms of Service</Link>
          <Link href="/privacy-policy">Privacy Policy</Link>
          <Link href="/refund-policy">Refund Policy</Link>
          <a className="footer-top" href="#">
            Back to top <RiArrowUpLine aria-hidden="true" />
          </a>
        </div>
      </footer>
    </>
  );
}
