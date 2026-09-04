export async function generateMetadata({ params }) {
  const { slug } = await params;

  const businessName = slug
    ? slug.replace(/-/g, " ").replace(/\b\w/g, (char) => char.toUpperCase())
    : "Indocia";

  return {
    title: `${businessName} - Indocia`,
    description: `${businessName} - Your shop, online in 60 seconds.`,
  };
}

export default function TenantLayout({ children }) {
  return children;
}
