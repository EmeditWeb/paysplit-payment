import Link from "next/link";
import { blogPosts } from "@/screens/blog-posts";
import { marketingMetadata } from "@/screens/marketing-metadata";
import { PublicHero, publicLink, publicWrap } from "@/screens/public-site";

const title = "PaySplit Blog";
const summary =
  "Practical guides to planning payday, setting up split rules, and sending your money where it needs to go.";
export const metadata = marketingMetadata("/blog", "Blog", summary);

export default function Blog() {
  return (
    <>
      <PublicHero title={title} summary={summary} />
      <div className={`${publicWrap} grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-3 lg:py-14`}>
        {blogPosts.map((post) => (
          <article
            key={post.slug}
            className="flex flex-col items-start rounded-[20px] border border-border bg-surface p-5 sm:p-6"
          >
            <p className="text-sm font-semibold text-primary-700">{post.topic}</p>
            <h2 className="mt-3 text-xl leading-tight font-semibold tracking-tight">{post.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-gray-700">{post.description}</p>
            <Link
              href={`/blog/${post.slug}`}
              className={`${publicLink} mt-auto pt-3`}
              aria-label={`Read ${post.title}`}
            >
              Read guide{" "}
              <span aria-hidden="true" className="ml-2">
                →
              </span>
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}
