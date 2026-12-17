import { categoryFor } from "~/config/categories";
import {
  PLATFORMS,
  PRICING_MODELS,
  pricingModelFor,
} from "~/config/product-fields";
import { z } from "zod";
export const bundles = {
  Free: 0,
  Premium: 39,
  Growth: 217,
  Takeover: 335,
} as const;
export type Plan = keyof typeof bundles;
export const paidPlans = ["Premium", "Growth", "Takeover"] as const;
export function includesAd(plan: Plan) {
  return plan === "Growth" || plan === "Takeover";
}
export function totalFor(plan: Plan, ad: boolean) {
  return bundles[plan] + (ad && !includesAd(plan) ? 19 : 0);
}
export const websiteURL = z
  .string()
  .trim()
  .max(500)
  .transform((value) =>
    /^https?:\/\//i.test(value) ? value : "https://" + value,
  )
  .pipe(z.url({ protocol: /^https?$/ }))
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const u = new URL(value);
    return u.hostname.includes(".") && !u.username && !u.password;
  }, "Enter a valid website")
  .transform((value) => new URL(value).href);
const image = z
  .string()
  .max(650000)
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/);
/** A website URL that must be on one of the given hosts (or a subdomain). */
const urlOn = (hosts: RegExp, message: string) =>
  z
    .union([
      z.literal(""),
      websiteURL.refine(
        (v) => URL.canParse(v) && hosts.test(new URL(v).hostname),
        message,
      ),
    ])
    .default("");
const faqItem = z.object({
  question: z.string().trim().min(1).max(160),
  answer: z.string().trim().min(1).max(800),
});
export type FaqItem = z.infer<typeof faqItem>;
export const detailsSchema = z
  .object({
    description: z.string().trim().max(2000).default(""),
    // One of the fixed categories; free text is mapped onto the closest one.
    category: z
      .string()
      .trim()
      .max(60)
      .default("")
      .transform((value) => (value ? categoryFor(value).name : "")),
    // One of PRICING_MODELS. Older launches have free text here; it is mapped
    // onto a model below and kept as the price when it says more than that.
    pricing: z.string().trim().max(40).default(""),
    price: z.string().trim().max(40).default(""),
    platforms: z
      .array(z.enum(PLATFORMS))
      .max(PLATFORMS.length)
      .default([])
      .transform((list) => PLATFORMS.filter((p) => list.includes(p))),
    audience: z.string().trim().max(160).default(""),
    tech: z.string().trim().max(160).default(""),
    social: z.union([z.literal(""), websiteURL]).default(""),
    video: urlOn(
      /(^|\.)(youtube\.com|youtu\.be|loom\.com|vimeo\.com)$/i,
      "Use a YouTube, Vimeo or Loom link",
    ),
    appStore: urlOn(/^(apps|itunes)\.apple\.com$/i, "Use an App Store link"),
    playStore: urlOn(/^play\.google\.com$/i, "Use a Google Play link"),
    github: urlOn(/^github\.com$/i, "Use a GitHub link"),
    // Blank rows the maker added and left empty are dropped, not rejected.
    faq: z
      .preprocess(
        (list) =>
          Array.isArray(list)
            ? list.filter((item: { question?: unknown; answer?: unknown }) => {
                const blank = (value: unknown) =>
                  typeof value !== "string" || !value.trim();
                return !(blank(item?.question) && blank(item?.answer));
              })
            : list,
        z.array(faqItem).max(6),
      )
      .default([]),
  })
  .transform(({ pricing, price, ...rest }) => {
    const model = pricingModelFor(pricing);
    const isModel = (PRICING_MODELS as readonly string[]).includes(pricing);
    return {
      ...rest,
      pricing: model,
      price: price || (pricing && !isModel ? pricing : ""),
    };
  });
export type LaunchDetails = z.infer<typeof detailsSchema>;
export const emptyDetails: LaunchDetails = detailsSchema.parse({});
/** Stored details, read leniently so one bad old field can't break a page. */
export function readDetails(raw: unknown): LaunchDetails {
  return detailsSchema.safeParse(raw).data ?? emptyDetails;
}

const FIELD_ERRORS: Record<string, string> = {
  social: "Enter a valid social URL.",
  video: "Use a YouTube, Vimeo or Loom link for the video.",
  appStore: "Use an apps.apple.com link for the App Store.",
  playStore: "Use a play.google.com link for Google Play.",
  github: "Use a github.com link for the repository.",
  faq: "Each FAQ needs a question and an answer.",
};
/** The first problem with a maker's details, in words, or "" if none. */
export function detailsError(details: unknown) {
  const result = detailsSchema.safeParse(details);
  if (result.success) return "";
  const field = String(result.error.issues[0]?.path[0] ?? "");
  return FIELD_ERRORS[field] ?? "Check the details you entered.";
}
export const launchSchema = z.object({
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().min(1).max(80),
  website: websiteURL,
  logo: image,
  gallery: z.array(image).max(6),
  details: detailsSchema,
  plan: z.enum(["Free", ...paidPlans]),
  homepageAd: z.boolean(),
  // The Monday (YYYY-MM-DD) of the week to launch in; "" for the first
  // week available. Checked against the open weeks on the server.
  week: z.string().max(10).default(""),
});
