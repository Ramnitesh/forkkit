import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, Navbar } from "@/components/landing/IndustryLandingPage";
import JsonLd from "@/components/seo/json-ld";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getAllPosts, getPost } from "@/lib/blog";
import { POST_CONTENT } from "@/lib/blog/content";
import {
  pageMetadata,
  blogPostJsonLd,
  breadcrumbJsonLd,
} from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = getPost(slug);

  if (!post) return {};

  return pageMetadata({
    title: `${post.title} | Indocia`,
    description: post.description,
    path: `/blog/${slug}`,
    type: "article",
  });
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const post = getPost(slug);

  if (!post) notFound();

  const Content = POST_CONTENT[slug];
  const config = getIndustryLanding("home");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      blogPostJsonLd(post),
      breadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Blog", path: "/blog" },
        { name: post.title, path: `/blog/${post.slug}` },
      ]),
    ],
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <JsonLd data={jsonLd} />
      <Navbar config={config} />

      <article className="container mx-auto max-w-3xl px-6 pb-16 pt-36">
        <nav
          aria-label="Breadcrumb"
          className="mb-8 flex items-center gap-2 text-xs text-white/40"
        >
          <Link href="/" className="transition hover:text-white">
            Home
          </Link>
          <span>/</span>
          <Link href="/blog" className="transition hover:text-white">
            Blog
          </Link>
        </nav>

        <div className="flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/50"
            >
              {tag}
            </span>
          ))}
        </div>

        <h1 className="mt-5 text-3xl font-black leading-tight tracking-tight md:text-5xl">
          {post.title}
        </h1>

        <div className="mt-5 flex items-center gap-3 text-sm text-white/40">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-fuchsia-500 text-xs font-bold text-white">
            IN
          </span>
          <span>Indocia Team</span>
          <span className="h-1 w-1 rounded-full bg-white/20" />
          <time dateTime={post.publishedAt}>
            {new Date(post.publishedAt).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </time>
        </div>

        <div className="mt-10 space-y-4 text-base">{Content && <Content />}</div>

        <div className="mt-14 rounded-2xl border border-white/10 bg-white/5 p-7">
          <h2 className="text-xl font-black">
            Put it into practice with Indocia
          </h2>
          <p className="mt-2 text-sm leading-6 text-white/60">
            Create a free storefront, share your link, and start receiving
            orders and bookings on WhatsApp. Setup takes about a minute.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/signup"
              className="rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
            >
              Start free
            </Link>
            <Link
              href="/industries"
              className="rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              Browse industries
            </Link>
          </div>
        </div>

        {post.related?.length > 0 && (
          <div className="mt-12">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-white/40">
              Keep reading
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {post.related.map((href) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/60 transition hover:border-orange-400/40 hover:text-white"
                >
                  {href.replace(/^\//, "").replace(/-/g, " ")} →
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mt-10">
          <Link
            href="/blog"
            className="text-sm font-semibold text-orange-400 transition hover:text-orange-300"
          >
            ← All articles
          </Link>
        </div>
      </article>

      <Footer config={config} />
    </div>
  );
}
