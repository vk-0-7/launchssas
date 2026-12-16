import Image from "next/image";
import Link from "next/link";
import { RiLinkedinBoxFill, RiMailLine, RiTwitterXLine } from "react-icons/ri";
import { siteConfig } from "~/config/site";

type FooterLink = readonly [label: string, href: string];

const contact: FooterLink[] = siteConfig.email
  ? [["Contact", "mailto:" + siteConfig.email]]
  : [];

// Only pages that exist in this app.
const sections: Record<string, FooterLink[]> = {
  Launch: [
    ["This week’s launches", "/"],
    ["All products", "/?view=products"],
    ["Launch your product", "/dashboard/product/new"],
    ["Dashboard", "/dashboard"],
  ],
  Grow: [
    ["Submit to directories", "/directories"],
    ["Advertise", "/dashboard/ads/new?slot=left"],
    ["Your ads", "/dashboard/ads"],
  ],
  Company: [["Pricing", "/pricing"], ...contact],
};

const social = [
  { href: siteConfig.twitter, label: "X", Icon: RiTwitterXLine },
  { href: siteConfig.linkedin, label: "LinkedIn", Icon: RiLinkedinBoxFill },
  {
    href: siteConfig.email && "mailto:" + siteConfig.email,
    label: "Email",
    Icon: RiMailLine,
  },
].filter((item) => item.href);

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
          {Object.entries(sections).map(([title, links]) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith("/") ? (
                      <Link href={href}>{label}</Link>
                    ) : (
                      <a href={href}>{label}</a>
                    )}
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
