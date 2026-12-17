/**
 * The fixed product categories. Launch forms pick one of these; older
 * free-text categories are mapped with `categoryFor`. Each has a page at
 * /categories/<slug>.
 */
export type Category = {
  slug: string;
  name: string;
  description: string;
  /** Lowercase words that map free text onto this category. */
  aliases: string[];
};

export const CATEGORIES: Category[] = [
  {
    slug: "ai",
    name: "AI",
    description:
      "AI assistants, agents, chatbots and tools built on machine learning.",
    aliases: [
      "ai",
      "artificial intelligence",
      "ai tool",
      "ai tools",
      "llm",
      "llms",
      "machine learning",
      "ml",
      "chatbot",
      "gpt",
      "agents",
      "ai agents",
    ],
  },
  {
    slug: "developer-tools",
    name: "Developer tools",
    description:
      "Tools for developers: APIs, SDKs, testing, hosting, databases and coding helpers.",
    aliases: [
      "developer tools",
      "developer tool",
      "devtool",
      "devtools",
      "dev tools",
      "developer",
      "developers",
      "api",
      "apis",
      "coding",
      "programming",
      "engineering",
      "devops",
      "database",
      "hosting",
    ],
  },
  {
    slug: "no-code",
    name: "No-code",
    description: "Build apps, sites and automations without writing code.",
    aliases: [
      "no-code",
      "no code",
      "nocode",
      "low-code",
      "low code",
      "automation",
      "automations",
      "website builder",
    ],
  },
  {
    slug: "productivity",
    name: "Productivity",
    description:
      "Tasks, notes, calendars and tools that help you get more done.",
    aliases: [
      "productivity",
      "tasks",
      "task management",
      "notes",
      "note taking",
      "todo",
      "calendar",
      "time tracking",
      "project management",
    ],
  },
  {
    slug: "marketing",
    name: "Marketing",
    description: "SEO, email marketing, ads and growth tools.",
    aliases: [
      "marketing",
      "seo",
      "email marketing",
      "growth",
      "advertising",
      "ads",
      "newsletter",
      "content marketing",
    ],
  },
  {
    slug: "sales",
    name: "Sales",
    description: "CRMs, outreach, lead generation and sales tools.",
    aliases: [
      "sales",
      "crm",
      "lead generation",
      "leads",
      "outreach",
      "cold email",
    ],
  },
  {
    slug: "analytics",
    name: "Analytics",
    description: "Web analytics, dashboards, data and business intelligence.",
    aliases: [
      "analytics",
      "analytics tool",
      "data",
      "dashboards",
      "bi",
      "business intelligence",
      "reporting",
      "monitoring",
    ],
  },
  {
    slug: "design",
    name: "Design",
    description: "Design tools, UI kits, graphics and creative software.",
    aliases: [
      "design",
      "design tools",
      "ui",
      "ux",
      "graphics",
      "creative",
      "illustration",
      "icons",
      "mockups",
    ],
  },
  {
    slug: "writing",
    name: "Writing & content",
    description: "Writing, copywriting, blogging and content creation.",
    aliases: [
      "writing",
      "content",
      "content creation",
      "copywriting",
      "blogging",
      "blog",
    ],
  },
  {
    slug: "social-media",
    name: "Social media",
    description: "Scheduling, growth and analytics for social networks.",
    aliases: [
      "social media",
      "social",
      "twitter",
      "linkedin",
      "instagram",
      "tiktok",
      "creator tools",
      "creators",
    ],
  },
  {
    slug: "video-audio",
    name: "Video & audio",
    description: "Video editing, recording, podcasts, music and audio tools.",
    aliases: [
      "video",
      "audio",
      "video & audio",
      "podcast",
      "podcasting",
      "music",
      "voice",
      "video editing",
    ],
  },
  {
    slug: "customer-support",
    name: "Customer support",
    description: "Help desks, live chat, feedback and customer success.",
    aliases: [
      "customer support",
      "support",
      "help desk",
      "helpdesk",
      "live chat",
      "customer success",
      "feedback",
    ],
  },
  {
    slug: "communication",
    name: "Communication",
    description: "Team chat, meetings, email clients and collaboration.",
    aliases: [
      "communication",
      "collaboration",
      "team",
      "messaging",
      "meetings",
      "email",
      "remote work",
    ],
  },
  {
    slug: "finance",
    name: "Finance",
    description: "Payments, invoicing, accounting, budgeting and fintech.",
    aliases: [
      "finance",
      "fintech",
      "payments",
      "invoicing",
      "accounting",
      "budgeting",
      "billing",
      "crypto",
      "investing",
    ],
  },
  {
    slug: "ecommerce",
    name: "E-commerce",
    description: "Online stores, Shopify apps and selling online.",
    aliases: [
      "ecommerce",
      "e-commerce",
      "shopify",
      "store",
      "online store",
      "retail",
    ],
  },
  {
    slug: "hr-recruiting",
    name: "HR & recruiting",
    description: "Hiring, recruiting, payroll and people management.",
    aliases: [
      "hr",
      "recruiting",
      "hiring",
      "jobs",
      "payroll",
      "human resources",
    ],
  },
  {
    slug: "education",
    name: "Education",
    description: "Learning, courses, tutoring and edtech.",
    aliases: [
      "education",
      "edtech",
      "learning",
      "courses",
      "e-learning",
      "teaching",
    ],
  },
  {
    slug: "health-fitness",
    name: "Health & fitness",
    description: "Health, fitness, wellness and mental health apps.",
    aliases: [
      "health",
      "fitness",
      "wellness",
      "healthcare",
      "mental health",
      "medical",
    ],
  },
  {
    slug: "security",
    name: "Security & privacy",
    description: "Security, privacy, passwords and compliance tools.",
    aliases: [
      "security",
      "privacy",
      "cybersecurity",
      "passwords",
      "compliance",
      "vpn",
    ],
  },
  {
    slug: "other",
    name: "Other",
    description: "Products that don't fit the other categories.",
    aliases: ["other"],
  },
];

const bySlug = new Map(CATEGORIES.map((category) => [category.slug, category]));
const OTHER = bySlug.get("other")!;

export function categoryBySlug(slug: string) {
  return bySlug.get(slug) ?? null;
}

/** The category a free-text value belongs to ("Other" when nothing fits). */
export function categoryFor(value: string | null | undefined): Category {
  const text = (value ?? "").trim().toLowerCase();
  if (!text) return OTHER;
  const exact = CATEGORIES.find(
    (category) =>
      category.name.toLowerCase() === text ||
      category.slug === text ||
      category.aliases.includes(text),
  );
  if (exact) return exact;
  // "AI writing assistant" → AI; match whole words of the aliases.
  const words = ` ${text.replace(/[^a-z0-9&+-]+/g, " ")} `;
  return (
    CATEGORIES.find((category) =>
      category.aliases.some((alias) => words.includes(` ${alias} `)),
    ) ?? OTHER
  );
}

export const CATEGORY_NAMES = CATEGORIES.map((category) => category.name);
