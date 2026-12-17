import { z } from "zod";
import { websiteURL } from "~/lib/launch";

export const BIO_MAX = 280;

const link = (hosts?: RegExp, message = "") =>
  z.union([
    z.literal(""),
    hosts
      ? websiteURL.refine(
          (value) => URL.canParse(value) && hosts.test(new URL(value).hostname),
          message,
        )
      : websiteURL,
  ]);

export const PROFILE_LINKS = [
  { key: "website", label: "Website", placeholder: "yoursite.com" },
  { key: "x", label: "X", placeholder: "x.com/you" },
  { key: "github", label: "GitHub", placeholder: "github.com/you" },
  { key: "linkedin", label: "LinkedIn", placeholder: "linkedin.com/in/you" },
] as const;

export const makerProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    bio: z.string().trim().max(BIO_MAX),
    website: link(),
    x: link(/^(www\.)?(x|twitter)\.com$/i, "Use an x.com link"),
    github: link(/^(www\.)?github\.com$/i, "Use a github.com link"),
    linkedin: link(/(^|\.)linkedin\.com$/i, "Use a linkedin.com link"),
    /** Left out: keep the photo. Null: remove it. */
    photo: z
      .string()
      .max(650000)
      .regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/)
      .nullable()
      .optional(),
  })
  .strict();
export type MakerProfileInput = z.infer<typeof makerProfileSchema>;
