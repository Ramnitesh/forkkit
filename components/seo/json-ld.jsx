/*
 * Renders schema.org JSON-LD. Server component - safe to use from any
 * page. The "<" guard keeps "</script>" inside strings from breaking out
 * of the script element.
 */
export default function JsonLd({ data }) {
  if (!data) return null;

  const json = JSON.stringify(data).replace(/</g, "\\u003c");

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
