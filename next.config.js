const nextConfig = {
  output: "standalone",
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
  poweredByHeader: false,
  experimental: {
    webpackMemoryOptimizations: true,
  },
  // Renamed from experimental.serverComponentsExternalPackages in Next 15
  serverExternalPackages: ["pg", "fontkit"],
  webpack(config, { dev }) {
    if (dev) {
      // Reduce CPU/memory from file watching
      config.watchOptions = {
        poll: 2000, // check every 2 seconds
        aggregateTimeout: 300, // wait before rebuilding
        ignored: ["**/node_modules"],
      };
    }
    // Externalize 'fs' module to prevent pg package resolution errors
    config.resolve.alias = {
      ...config.resolve.alias,
      fs: false,
    };
    // Also add fs as an empty module resolution
    config.ignoreWarnings = [
      { module: /pg-connection-string/ },
    ];
    return config;
  },
  /* Fingerprint devices (ZKTeco / eSSL ADMS) hard-code /iclock/* paths. */
  async rewrites() {
    return [{ source: "/iclock/:path*", destination: "/api/adms/iclock/:path*" }];
  },
  async headers() {
    const headers = [];

    if (process.env.NODE_ENV === "production") {
      headers.push({
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      });
    }

    headers.push(
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=86400",
          },
        ],
      },
      {
        source: "/((?!t/).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
      /* Storefronts may be framed by our own dashboard (Theme Settings preview). */
      {
        source: "/t/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    );

    return headers;
  },
};

module.exports = nextConfig;
