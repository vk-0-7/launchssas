import Link from "next/link";
import { FcGoogle } from "react-icons/fc";
import {
  RiArrowRightLine,
  RiClaudeFill,
  RiGeminiFill,
  RiOpenaiFill,
  RiPerplexityFill,
} from "react-icons/ri";
import "~/styles/home-hero.css";

const assistants = [RiOpenaiFill, RiClaudeFill, RiGeminiFill, RiPerplexityFill];

/** Headline above the launch feed. Holds the homepage's only h1. */
export function HomeHero() {
  return (
    <section className="home-hero">
      <h1>
        Launch your product and get found on{" "}
        <span className="home-hero-term">
          <span className="home-hero-chip is-google" aria-hidden="true">
            <FcGoogle />
          </span>{" "}
          Google
        </span>{" "}
        &amp;{" "}
        <span className="home-hero-term">
          <span className="home-hero-chip is-ai" aria-hidden="true">
            {assistants.map((Icon, index) => (
              <Icon key={index} style={{ animationDelay: `${index * 2}s` }} />
            ))}
          </span>{" "}
          AI search
        </span>
      </h1>
      <p>
        Launch free and get a <strong>dofollow backlink</strong> with our badge.
        Your page stays up after launch week, so people and AI assistants can
        keep finding it.
      </p>
      <div className="home-hero-actions">
        <Link className="home-hero-launch" href="/dashboard/product/new">
          Launch your product <RiArrowRightLine aria-hidden="true" />
        </Link>
        <Link className="home-hero-browse" href="/directories">
          Browse directories
        </Link>
      </div>
    </section>
  );
}
