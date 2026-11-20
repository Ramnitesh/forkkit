import Link from "next/link";
import { Footer, Navbar } from "@/components/landing/IndustryLandingPage";
import { getIndustryLanding } from "@/lib/industry-landing-data";
import { getAllPosts } from "@/lib/blog";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Indocia Blog - WhatsApp ordering & local business guides",
  description:
    "Practical guides for bakeries, restaurants, salons, hotels and local shops: online ordering, bookings, loyalty and getting found on Google.",
  path: "/blog",
});

export default function BlogPage() {
  const posts = getAllPosts();
  const config = getIndustryLanding("home");

  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <Navbar config={config} />

      <header className="container mx-auto px-6 pb-6 pt-36">
        <div className="max-w-3xl">
          <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary">
            Indocia Blog
          </p>
          <h1 className="text-4xl font-black leading-tight tracking-tight md:text-6xl">
            Growing a local business,{" "}
            <span className="bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent">
              one guide at a time.
            </span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-white/60">
            Practical playbooks for bakeries, restaurants, salons, hotels and
            shops - online ordering, bookings, loyalty and getting found on
            Google.
          </p>
        </div>
      </header>

      <section className="container mx-auto px-6 py-10">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group flex flex-col rounded-2xl border border-white/10 /5 p-6 transition hover:border-primary/40/40 /[0.07] border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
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

              <h2 className="mt-4 text-lg font-bold leading-snug text-white group-hover:text-primary/70">
                {post.title}
              </h2>

              <p className="mt-3 flex-1 text-sm leading-6 text-white/55">
                {post.description}
              </p>

              <div className="mt-5 flex items-center justify-between text-xs text-white/40">
                <time dateTime={post.publishedAt}>
                  {new Date(post.publishedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </time>
                <span className="text-primary/70 transition group-hover:text-primary">
                  Read →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="pb-16">
        <Footer config={config} />
      </div>
    </div>
  );
}
