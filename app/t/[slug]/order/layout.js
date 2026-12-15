/* A customer's own page: never listed by search engines. */
export const metadata = {
  robots: { index: false, follow: false },
};

export default function PrivatePageLayout({ children }) {
  return children;
}
