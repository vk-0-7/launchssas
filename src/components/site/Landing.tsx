import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronDown, Globe2, Link2, Menu } from "lucide-react";
import { PiCheckBold, PiSpinnerGapBold } from "react-icons/pi";
import logo from "~/app/logo.png";
import { publishedTestimonials } from "~/content/testimonials";

const founderPerspectives = [
  {
    quote: "Submitting to directories one by one took me a full weekend. I want that handled so I can get back to building.",
    role: "SaaS founder",
    context: "A familiar indie launch workflow",
    initials: "SF",
  },
  {
    quote: "Backlinks and early discovery matter, but writing the same listing copy fifty different ways is pure busywork.",
    role: "Indie hacker",
    context: "A familiar solo founder workflow",
    initials: "IH",
  },
  {
    quote: "I just want one place to see where my product is listed, what's live, and what's still pending review.",
    role: "Growth marketer",
    context: "A familiar SaaS marketing workflow",
    initials: "GM",
  },
];

// TODO: replace with real proof screenshots.
const testimonialProofImages = [
  "/images/placeholder/slide-1.svg",
  "/images/placeholder/slide-2.svg",
  "/images/placeholder/slide-3.svg",
];
import { LandingAccountActions } from "./LandingAccountActions";
import { PostPerformanceVisual } from "./PostPerformanceVisual";
import { PricingSection } from "./PricingSection";
import { TestimonialsMarquee } from "./TestimonialsMarquee";
import { HeroCarousel } from "./HeroCarousel";
import { heroImages, submissionSteps } from "~/config/landing";

const navLinks = [
  { href: "#features", label: "Features" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

function UrlVisual() {
  return <div className="lms-feature-visual lms-feature-url"><div className="lms-mini-browser"><div className="lms-mini-browser-bar"><span /><span /><span /></div><div className="lms-mini-url"><Globe2 className="h-4 w-4" /><span>yourproduct.com</span><Link2 className="ml-auto h-4 w-4 text-[#5b4be8]" /></div><div className="lms-mini-status"><span className="lms-status-dot" />Reading your product...</div></div></div>;
}

function CreationProgressVisual() {
  const activeStep = 2;
  return <div className="lms-feature-visual lms-feature-scan">
    <div className="lms-feature-scan-card">
      <h3>Listing yourproduct.com</h3>
      <ol>
        {submissionSteps.map((label, index) => <li key={label} className={index === activeStep ? "is-active" : index < activeStep ? "is-complete" : ""}>
          <span>{index === activeStep ? <PiSpinnerGapBold className="lms-onboarding-spinner" aria-hidden="true" /> : index < activeStep ? <PiCheckBold aria-hidden="true" /> : null}</span>
          {label}
        </li>)}
      </ol>
      <p>Submitting to 100+ directories…</p>
    </div>
  </div>;
}

function ProductSteps({ images }: { images: string[] }) {
  const steps = [
    { title: "1. Add your product URL", description: "GetLaunched reads your website and drafts listing copy, categories, and tags for your product.", visual: <UrlVisual /> },
    { title: "2. We submit everywhere", description: "Your product is submitted to 100+ hand-picked SaaS directories, launch platforms, and marketplaces.", visual: <CreationProgressVisual /> },
    { title: "3. Track every listing", description: "See which listings are live, pending, or need action, with links you can share and backlinks you can verify.", visual: <PostPerformanceVisual images={images} /> },
  ];
  return <section id="features" className="lms-content-section"><h2 className="lms-section-heading">From product URL to 100+ listings. <span>Three simple steps.</span></h2><div className="lms-steps-grid">{steps.map(step => <article key={step.title} className="lms-step-card">{step.visual}<div className="lms-step-copy"><h3>{step.title}</h3><p>{step.description}</p></div></article>)}</div></section>;
}

function TestimonialsSection() {
  const hasPublishedTestimonials = publishedTestimonials.length > 0;
  const testimonials = hasPublishedTestimonials
    ? publishedTestimonials.map((testimonial) => ({
        key: testimonial.id,
        quote: testimonial.quote,
        name: testimonial.name,
        meta: [testimonial.role, testimonial.company].filter(Boolean).join(" · "),
        photoUrl: testimonial.photoUrl ?? null,
        initials: testimonial.name.split(" ").map((part) => part[0]).join("").slice(0, 2),
      }))
    : founderPerspectives.map((perspective) => ({
        key: perspective.role,
        quote: perspective.quote,
        name: perspective.role,
        meta: perspective.context,
        photoUrl: null,
        initials: perspective.initials,
      }));

  return <section className="lms-content-section lms-testimonials-section">
    <div className="lms-testimonials-heading">
      <p>{hasPublishedTestimonials ? "Founder feedback" : "Founder perspectives"}</p>
      <h2>{hasPublishedTestimonials ? "How founders use GetLaunched." : "What directory submission should actually feel like."}</h2>
    </div>
    <TestimonialsMarquee
      testimonials={testimonials}
      proofImages={testimonialProofImages}
    />
  </section>;
}

function FounderStory() {
  // TODO: replace with the real founder story and photo.
  return <section className="lms-founder-story" aria-labelledby="lms-founder-story-title">
    <div className="lms-founder-story-avatar" aria-hidden="true">
      <span className="flex h-full w-full items-center justify-center bg-[#5b4be8] text-3xl font-bold text-white">GL</span>
    </div>
    <header>
      <h2 id="lms-founder-story-title">Hey, I&apos;m <span>the founder.</span></h2>
      <p>Indie hacker and the builder behind GetLaunched</p>
    </header>
    <div className="lms-founder-story-copy">
      <p>I&apos;ve launched several SaaS products, and every launch had the same chore: submitting the product to dozens of directories by hand.</p>
      <p>Each site wanted a slightly different description, logo size, category, and account. <strong>It ate whole weekends.</strong></p>
      <p>So I built GetLaunched. Paste your URL once, and your product gets listed across 100+ directories while you get back to building.</p>
    </div>
    <Link href="/dashboard">Get listed <ArrowUpRight className="h-4 w-4" /></Link>
  </section>;
}

function FinalCta() {
  return (
    <section className="lms-final-cta" aria-labelledby="lms-cta-heading">
      <Image
        src="/images/cta/cta-background.webp"
        alt=""
        fill
        sizes="(min-width: 1152px) 1088px, calc(100vw - 32px)"
        className="lms-final-cta-media"
      />
      <div className="lms-final-cta-content">
        <h2 id="lms-cta-heading">
          Get your SaaS listed on 100+ directories
        </h2>
        <p>
          One URL, one payment, and a live report of every listing.
        </p>
        <Link href="/dashboard">
          Get listed <ArrowUpRight className="h-5 w-5" />
        </Link>
      </div>
    </section>
  );
}

// TODO: final FAQ copy.
export const faqs = [
  { question: "What does GetLaunched do?", answer: "We submit your SaaS to 100+ curated directories, launch platforms, and marketplaces, and give you a dashboard showing the status of every listing." },
  { question: "What do I need to get started?", answer: "Your product URL. We draft the listing copy, categories, and tags from your site, and you can review them before anything is submitted." },
  { question: "How long does it take?", answer: "Submissions start right after you confirm your listing details. Most directories review within days; some take a few weeks." },
  { question: "Do you guarantee every listing goes live?", answer: "No. Each directory has its own review process. We submit to all of them and show you which are live, pending, or need action." },
  { question: "Will I get backlinks?", answer: "Many directories include a link to your site. Some links are nofollow; the report shows what each listing includes." },
  { question: "Is it a subscription?", answer: "No. Launches and directory submissions are one-time payments. Only sidebar ads renew, at $4.99 a week until you cancel." },
];

export function FaqSection() {
  return (
    <section id="faq" className="lms-faq-section">
      <div className="lms-faq-intro">
        <p>FAQ</p>
        <h2>Questions, answered.</h2>
        <span>Everything you need to know before listing your product.</span>
      </div>
      <div className="lms-faq-list">
        {faqs.map(faq => (
          <details key={faq.question}>
            <summary>{faq.question}<ChevronDown className="h-5 w-5" /></summary>
            <p>{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

const footerGroups = [
  { title: "Launch", links: [{ label: "This week’s launches", href: "/" }, { label: "All products", href: "/?view=products" }, { label: "Launch your product", href: "/dashboard/product/new" }] },
  { title: "Product", links: [{ label: "Submit to directories", href: "/directories" }, { label: "Pricing", href: "/pricing" }, { label: "FAQ", href: "/pricing#faq" }, { label: "llms.txt", href: "/llms.txt" }] },
  { title: "Legal", links: [{ label: "Privacy Policy", href: "/privacy-policy" }, { label: "Terms of Service", href: "/terms-and-conditions" }, { label: "Refund Policy", href: "/refund-policy" }] },
];

export function SiteFooter() {
  return (
    <footer className="lms-footer">
      <div className="lms-footer-main">
        <div className="lms-footer-brand">
          <Link href="/" className="lms-footer-mark" aria-label="GetLaunched home"><Image src={logo} alt="" className="lms-logo-image" /></Link>
          <p>Get your SaaS listed on 100+ directories and launch platforms from one product URL.</p>
        </div>
        {footerGroups.map(group => (
          <div key={group.title} className="lms-footer-group">
            <h3>{group.title}</h3>
            <nav aria-label={`${group.title} footer links`}>
              {group.links.map(link => <Link key={link.label} href={link.href}>{link.label}</Link>)}
            </nav>
          </div>
        ))}
      </div>
      <div className="lms-footer-bottom">© {new Date().getFullYear()} GetLaunched. All rights reserved.</div>
    </footer>
  );
}

export function Landing({ initialSignedIn }: { initialSignedIn: boolean }) {
  return (
    <main className="lms-page lms-home min-h-screen overflow-hidden">
      <nav className="lms-nav sticky top-0 z-50 w-full bg-[#f3f4ef] px-4 py-3 md:px-6">
        <div className="relative mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="flex items-center gap-1.5 md:flex-1 md:gap-2">
            <Image src={logo} alt="" className="lms-logo-image lms-landing-nav-logo rounded-[8px]" priority />
            <span className="lms-brand-copy font-bold tracking-[-.035em] text-[#232323]">GetLaunched</span>
          </Link>

          <div className="absolute left-1/2 hidden -translate-x-1/2 items-center md:flex">
            {navLinks.map((link) => <Link key={link.href} href={link.href} className="lms-nav-copy rounded-md px-4 py-2 font-medium text-[#333] transition-opacity hover:opacity-50">{link.label}</Link>)}
          </div>

          <div className="hidden items-center justify-end gap-3 md:flex md:flex-1">
            <LandingAccountActions variant="nav" initialSignedIn={initialSignedIn} />
          </div>
          <details className="lms-mobile-nav md:hidden"><summary aria-label="Open navigation"><Menu className="h-6 w-6" /></summary><div>{navLinks.map((link) => <Link key={link.href} href={link.href}>{link.label}</Link>)}<LandingAccountActions variant="mobile-nav" initialSignedIn={initialSignedIn} /></div></details>
        </div>
      </nav>

      <section className="relative flex flex-col items-center justify-center overflow-hidden px-4 pt-2 pb-8 text-center md:pt-10">
        <div className="relative z-10 flex w-screen flex-col items-center justify-center px-4 text-center md:px-0">
          <h1 className="lms-hero-title lms-display-bold mt-10 mb-4 whitespace-pre-line font-extrabold tracking-tight text-[#333] md:tracking-normal">Get your SaaS listed{"\n"}on 100+ directories</h1>
          <p className="lms-hero-subtitle lms-display-medium mb-2 max-w-[650px] font-semibold text-[#868686]">Paste your product URL. GetLaunched writes your listings and submits them to directories, launch platforms, and marketplaces for you</p>

          <LandingAccountActions variant="hero" initialSignedIn={initialSignedIn} />

          <div id="how-it-works" className="lms-reference-media mt-16 w-full">
            <HeroCarousel images={heroImages} />
          </div>
        </div>
      </section>
      <ProductSteps images={heroImages} />
      <TestimonialsSection />
      <FaqSection />
      <PricingSection />
      <FounderStory />
      <FinalCta />
      <SiteFooter />
    </main>
  );
}
