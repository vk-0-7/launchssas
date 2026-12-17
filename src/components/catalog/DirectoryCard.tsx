import Link from "next/link";
import { RiArrowRightLine } from "react-icons/ri";
import { DIRECTORY_PLANS } from "~/config/directory-service";
import "~/styles/directory-card.css";

const { starter, growth } = DIRECTORY_PLANS;

/** Sells directory submissions, below the left sidebar ad. */
export function DirectoryCard() {
  return (
    <section className="directory-card" aria-labelledby="directory-card-title">
      <small>Done for you</small>
      <h2 id="directory-card-title">
        We submit you to {growth.directoryCount} startup directories
      </h2>
      <p>
        Forms, sign-ups and email confirmations handled. You see every result.
      </p>
      <dl>
        {[starter, growth].map((plan) => (
          <div key={plan.directoryCount}>
            <dt>{plan.directoryCount} directories</dt>
            <dd>${plan.price}</dd>
          </div>
        ))}
      </dl>
      <Link href="/directories">
        Submit my product <RiArrowRightLine aria-hidden="true" />
      </Link>
    </section>
  );
}
