import type { Metadata } from "next";
import { LaunchShell } from "~/components/catalog/LaunchShell";
import { CHANGELOG } from "~/config/changelog";
import { siteConfig } from "~/config/site";
import "~/styles/launches.css";
import "~/styles/product-page.css";
import "~/styles/info-pages.css";

export const metadata: Metadata = {
  title: "Changelog",
  description: `What’s new on ${siteConfig.name}: new features and improvements, newest first.`,
  alternates: { canonical: "/changelog" },
};

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default function ChangelogPage() {
  return (
    <LaunchShell className="product-page">
      <article className="product list-page info-page">
        <header className="list-head">
          <h1>Changelog</h1>
          <p>What’s new on {siteConfig.name}, newest first.</p>
        </header>
        <ol className="changelog">
          {CHANGELOG.map((entry) => (
            <li key={entry.date + entry.title}>
              <time dateTime={entry.date}>
                {dateFormat.format(new Date(entry.date + "T00:00:00Z"))}
              </time>
              <div>
                <h2>{entry.title}</h2>
                <ul>
                  {entry.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </article>
    </LaunchShell>
  );
}
