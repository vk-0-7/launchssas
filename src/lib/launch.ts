import { categoryFor } from "~/config/categories";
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
export const detailsSchema = z.object({
  description: z.string().trim().max(2000).default(""),
  // One of the fixed categories; free text is mapped onto the closest one.
  category: z
    .string()
    .trim()
    .max(60)
    .default("")
    .transform((value) => (value ? categoryFor(value).name : "")),
  pricing: z.string().max(40).default(""),
  audience: z.string().trim().max(160).default(""),
  tech: z.string().trim().max(160).default(""),
  social: z.union([z.literal(""), websiteURL]).default(""),
  video: z
    .union([
      z.literal(""),
      websiteURL.refine(
        (v) =>
          URL.canParse(v) &&
          /(^|\.)(youtube\.com|youtu\.be|loom\.com|vimeo\.com)$/i.test(
            new URL(v).hostname,
          ),
      ),
    ])
    .default(""),
});
export const launchSchema = z.object({
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().min(1).max(80),
  website: websiteURL,
  logo: image,
  gallery: z.array(image).max(6),
  details: detailsSchema,
  plan: z.enum(["Free", ...paidPlans]),
  homepageAd: z.boolean(),
});
