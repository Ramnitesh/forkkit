export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/business/",
        "/platform/",
        "/admin/",
        "/api/",
        "/login",
        "/signup",
      ],
    },

    sitemap: "https://indocia.in/sitemap.xml",
  };
}
