import type { ReactNode } from "react";
import { SiteFooter } from "./Landing";
import { Nav } from "./Nav";

export function LegalPage({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <main className="lms-page lms-legal-page min-h-screen">
      <div className="lms-legal-nav"><Nav /></div>
      <article className="lms-legal-document">
        <header className="lms-legal-header">
          <p>Legal</p>
          <h1>{title}</h1>
          <span>{summary}</span>
          <small><strong>Last updated:</strong> TODO</small>
        </header>
        <div className="lms-legal-copy">{children}</div>
      </article>
      <SiteFooter />
    </main>
  );
}
