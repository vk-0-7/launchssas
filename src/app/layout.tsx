import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist, Playfair_Display } from "next/font/google";
import { Toaster } from "sonner";
import { VercelAnalytics } from "~/components/analytics/vercel-analytics";
import { PostHogInit } from "~/components/analytics/posthog-init";
import { PostHogIdentify } from "~/components/analytics/posthog-identify";
import { OrganicAttribution } from "~/components/analytics/organic-attribution";
import { absoluteUrl, siteConfig } from "~/config/site";
import { organizationAndWebsiteSchema } from "~/lib/schema";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  icons: { icon: [{ url: siteConfig.logo, type: "image/svg+xml", sizes: "any" }] },
  title: { default: "GetLaunched | Submit your SaaS to 100+ directories", template: "%s | GetLaunched" },
  description: siteConfig.description,
  robots: { index: true, follow: true },
  openGraph: { type: "website", url: absoluteUrl(), siteName: siteConfig.name, title: "GetLaunched | Submit your SaaS to 100+ directories", description: siteConfig.description, images: [{ url: "/opengraph-image.png", width: 1200, height: 675, alt: "GetLaunched" }] },
  twitter: { card: "summary_large_image", title: "GetLaunched | Submit your SaaS to 100+ directories", description: siteConfig.description, images: ["/twitter-image.png"] },
};

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", style: ["normal", "italic"] });

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${playfair.variable}`}>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationAndWebsiteSchema()),
          }}
        />
        <VercelAnalytics />
        <PostHogInit />
        <PostHogIdentify />
        <OrganicAttribution />
        <Toaster />
        {children}
      </body>
    </html>
  );
}
