import Link from "next/link";
import { notFound } from "next/navigation";
import { blogPosts } from "@/screens/blog-posts";
import { marketingMetadata } from "@/screens/marketing-metadata";
import { PublicHero, publicLink } from "@/screens/public-site";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return blogPosts.map(({ slug }) => ({ slug }));
}

async function getPost(params: Props["params"]) {
  const { slug } = await params;
  const post = blogPosts.find((article) => article.slug === slug);
  if (!post) notFound();
  return post;
}

export async function generateMetadata({ params }: Props) {
  const post = await getPost(params);
  return marketingMetadata(`/blog/${post.slug}`, post.title, post.description);
}

export default async function BlogPost({ params }: Props) {
  const post = await getPost(params);
  return (
    <article>
      <PublicHero title={post.title} summary={post.description} />
      <div className="mx-auto grid max-w-3xl gap-7 px-4 py-10 sm:px-7 sm:py-14">
        <Link href="/blog" className={`${publicLink} w-fit`}>
          ← All guides
        </Link>
        {post.sections.map(({ title, text }) => (
          <section key={title}>
            <h2 className="text-2xl leading-snug font-semibold tracking-tight">{title}</h2>
            <p className="mt-2 leading-relaxed text-gray-700">{text}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
