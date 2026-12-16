/**
 * Only publish feedback that a customer has explicitly approved for marketing.
 * While this list is empty, the landing page shows generic founder perspectives instead.
 */
export type PublishedTestimonial = {
  id: string;
  quote: string;
  name: string;
  role: string;
  company?: string;
  photoUrl?: string;
  sourceUrl?: string;
};

export const publishedTestimonials: PublishedTestimonial[] = [];
