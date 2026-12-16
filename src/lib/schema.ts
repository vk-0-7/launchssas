import { absoluteUrl, siteConfig } from "~/config/site";

export function organizationAndWebsiteSchema() {
  return { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${absoluteUrl()}#organization`, name: siteConfig.name, url: absoluteUrl(), logo: absoluteUrl(siteConfig.logo) },
    { "@type": "WebSite", "@id": `${absoluteUrl()}#website`, name: siteConfig.name, url: absoluteUrl(), publisher: { "@id": `${absoluteUrl()}#organization` } },
  ] };
}
