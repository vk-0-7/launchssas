import { z } from "zod";
import { websiteURL } from "./launch";
export const AD_PRICE_CENTS = 499;
export const AD_PRICE_LABEL = "$4.99/week";
export const adInput = z.object({
  website: websiteURL,
  name: z.string().trim().min(1).max(100),
  tagline: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).default(""),
  logo: z
    .string()
    .max(650000)
    .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/)
    .optional(),
  previewImage: z
    .string()
    .max(650000)
    .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/)
    .optional(),
  slot: z.enum(["left", "right"]),
  renewalConsent: z.literal(true),
});
export type AdSlot = "left" | "right";
export type PublicAd = {
  id: string;
  website: string;
  name: string;
  tagline: string;
  logo: string | null;
  previewImage: string | null;
  slot: AdSlot;
};
/** Editing a paid ad: the same fields, no new renewal consent. */
export const adEditInput = adInput.omit({ renewalConsent: true });
