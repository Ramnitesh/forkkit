import Link from "next/link";

import { INDUSTRY_POSTS } from "./posts-industries.js";

/*
 * Renders the industry posts from their plain-data bodies (posts-industries.js).
 * Same look as the hand-written posts in content.jsx.
 */

const P = ({ children }) => (
  <p className="leading-7 text-white/70">{children}</p>
);

const H2 = ({ children }) => (
  <h2 className="pt-6 text-2xl font-black tracking-tight text-white">
    {children}
  </h2>
);

const UL = ({ items }) => (
  <ul className="space-y-2.5 text-white/70">
    {items.map((item) => (
      <li key={item} className="flex gap-3">
        <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
        <span className="leading-7">{item}</span>
      </li>
    ))}
  </ul>
);

function buildPost({ intro, sections, link }) {
  return function IndustryPost() {
    return (
      <div className="space-y-4">
        {intro.map((text) => (
          <P key={text}>{text}</P>
        ))}
        {sections.map((section) => (
          <div key={section.h} className="space-y-4">
            <H2>{section.h}</H2>
            {section.p && <P>{section.p}</P>}
            {section.items && <UL items={section.items} />}
          </div>
        ))}
        {link && (
          <P>
            The{" "}
            <Link
              href={link.href}
              className="font-semibold text-primary hover:text-primary/80"
            >
              {link.label}
            </Link>{" "}
            {link.after}
          </P>
        )}
      </div>
    );
  };
}

export const INDUSTRY_POST_CONTENT = Object.fromEntries(
  INDUSTRY_POSTS.map((post) => [post.slug, buildPost(post.body)]),
);
