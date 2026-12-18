import { RELAUNCH_COOLDOWN_DAYS } from "~/server/relaunch";
import { FREE_PER_WEEK, PICK_WEEKS } from "~/server/schedule";
import { DIRECTORY_PLANS } from "./directory-service";
import { LAUNCH_PLANS, usd } from "./pricing";
import { REFUND_WINDOW_DAYS } from "./refunds";

const { starter, growth } = DIRECTORY_PLANS;

export type FaqSection = {
  id: string;
  title: string;
  items: readonly (readonly [question: string, answer: string])[];
};

/** The questions on /faq. Numbers come from config so they stay true. */
export const SITE_FAQ: readonly FaqSection[] = [
  {
    id: "launching",
    title: "Launching",
    items: [
      [
        "What is GetLaunched?",
        "A weekly launch board for SaaS products. Makers launch their product for a week, people upvote, comment and review, and the top products of each week are remembered in the Hall of Fame. We also submit products to startup directories for you, as a one-time service.",
      ],
      [
        "Is launching free?",
        `Yes. A free launch gets a product page with upvotes, comments and reviews. A Premium launch costs ${usd(LAUNCH_PLANS.Premium.cents)} once and is listed above free launches, with a gold badge and a dofollow link.`,
      ],
      [
        "When does my launch go live?",
        `Launch weeks start on Monday at 00:00 UTC. There are ${FREE_PER_WEEK} free spots each week; when a week is full, a free launch moves to the next week with a spot. Paid launches can pick this week or any of the next ${PICK_WEEKS} weeks.`,
      ],
      [
        "Can I relaunch my product?",
        `Yes, ${RELAUNCH_COOLDOWN_DAYS} days after your last launch went live. Use the Relaunch button on your product page and say what’s new. A relaunch gets its own page and week, starting from zero upvotes, and your old page stays up and links to it. Only the product’s makers can relaunch it.`,
      ],
      [
        "Can someone else launch my product?",
        "No. Each website has one live launch, and only its makers (the owner and the co-makers they invite) can relaunch it. If you made the product with others, add them as co-makers.",
      ],
      [
        "Can I edit my launch after it goes live?",
        "Yes. You can edit the name, tagline, description, images, links and FAQ from your dashboard at any time.",
      ],
    ],
  },
  {
    id: "ranking",
    title: "Ranking and backlinks",
    items: [
      [
        "How are launches ranked?",
        "By upvotes during the launch week. Premium launches are listed above free ones. The top three of each week get a medal and a place in the Hall of Fame.",
      ],
      [
        "Do I get a dofollow backlink?",
        "Premium launches always get a dofollow link to your website. Free launches get a dofollow link while our badge is on your site; we check for it, and you can ask for a check from your launch page.",
      ],
      [
        "Can I offer a deal to the community?",
        "Yes. Add a launch deal, such as a discount code, from your launch page. Deals are listed on your product page and on the Deals page.",
      ],
    ],
  },
  {
    id: "directories",
    title: "Directory submissions",
    items: [
      [
        "What does the directory service do?",
        `We submit your product to startup and SaaS directories for you: ${starter.directoryCount} directories for $${starter.price} or ${growth.directoryCount} for $${growth.price}, paid once. Your dashboard shows the status of every submission.`,
      ],
      [
        "Will every directory list my product?",
        "Not always. Each directory has its own review, and some take weeks. We submit to all of them and show you which are live, pending or need something from you.",
      ],
      [
        "What about directories that send a confirmation email?",
        "We give you an inbox address for your order. Forward mail for a listings@ address on your domain to it, and confirmation emails are handled as part of the submission. Any codes they contain show on your dashboard.",
      ],
    ],
  },
  {
    id: "account",
    title: "Payments and account",
    items: [
      [
        "Is anything a subscription?",
        "No. Launches and directory submissions are one-time payments. Only sidebar ads renew, every week, until you cancel them.",
      ],
      [
        "Can I get a refund?",
        `Yes, for anything we haven’t delivered. A Premium launch is refunded in full until it goes live. Directory packages are refunded in full until we start submitting, and if we submit to fewer directories than promised you get the missed share back. Ads can be cancelled any time and run to the end of the paid week. Email us within ${REFUND_WINDOW_DAYS} days of paying; the refund policy has the details.`,
      ],
      [
        "How do I sign in?",
        "With a magic link sent to your email, or with Google. There is no password to remember.",
      ],
      [
        "How do I delete my account?",
        "From your dashboard settings. Deleting your account removes your launches, comments and votes, and cancels any ads. While a payment or refund is still in progress, wait for it to finish first.",
      ],
    ],
  },
];
