import Image from "next/image";
import { notFound } from "next/navigation";
import { LaunchHeader } from "~/components/catalog/LaunchHeader";
import { detailsSchema } from "~/lib/launch";
import { db } from "~/server/db";
import "~/styles/launches.css";
import "~/styles/launch-form.css";

export default async function Product({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const product = await db.productLaunch.findUnique({
    where: { id: (await params).id, published: true },
  });
  if (!product) notFound();
  const details = detailsSchema.parse(product.details);
  return (
    <main className="launch-page lf-page">
      <div className="weekly-feed">
        <LaunchHeader />
        <article className="lf break-words">
          <section>
            <Image
              unoptimized
              src={product.logo}
              width={64}
              height={64}
              className="mb-4 rounded-xl"
              alt=""
            />
            <h1>{product.name}</h1>
            <p>{product.tagline}</p>
            <a
              className="mt-5 inline-block rounded-lg bg-orange-600 px-4 py-2 text-white hover:!text-white"
              href={product.website}
              rel={product.plan === "Free" ? "nofollow noopener" : "noopener"}
              target="_blank"
            >
              Visit website ↗
            </a>
          </section>
          <section className="space-y-4 text-sm">
            {details.description && (
              <p className="whitespace-pre-line">{details.description}</p>
            )}
            {(["category", "pricing", "audience", "tech"] as const).map(
              (key) =>
                details[key] && (
                  <p key={key}>
                    <strong className="mr-2 capitalize">{key}</strong>
                    {details[key]}
                  </p>
                ),
            )}
            {details.video && (
              <a
                className="block underline"
                rel="nofollow"
                href={details.video}
              >
                Watch demo ↗
              </a>
            )}
            {details.social && (
              <a
                className="block underline"
                rel="nofollow"
                href={details.social}
              >
                Social profile ↗
              </a>
            )}
            {product.gallery.map((src, i) => (
              <Image
                key={i}
                unoptimized
                src={src}
                width={600}
                height={340}
                className="h-auto w-full rounded-lg"
                alt={product.name + " screenshot " + (i + 1)}
              />
            ))}
          </section>
        </article>
      </div>
    </main>
  );
}
