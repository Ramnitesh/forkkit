import "./globals.css";
import { Providers } from "./providers";
import { Toaster } from "sonner";
import { PWARegister } from "@/components/pwa-register";
import { BrandTheme } from "@/components/brand-theme";
import brandTheme from "@/lib/brand-theme";
import { ROOT_DOMAIN, SITE_NAME, ogImageUrl } from "@/lib/seo";

const homeTitle = "Indocia - Your business, online in 60 seconds";
const homeDescription =
  "Beautiful websites for bakeries, cafés, restaurants, salons, hotels, boutiques and local shops. Customers order and book via WhatsApp.";

export const metadata = {
  metadataBase: new URL(ROOT_DOMAIN),
  title: homeTitle,
  description: homeDescription,
  keywords: [
    "business website India",
    "WhatsApp ordering",
    "online store for small business",
    "bakery website",
    "restaurant website",
    "salon booking website",
    "local business website builder",
    "Indocia",
  ],
  icons: {
    icon: "/favicon.webp?v=20260918",
    shortcut: "/favicon.webp?v=20260918",
    apple: "/favicon.webp?v=20260918",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: homeTitle,
    description: homeDescription,
    url: ROOT_DOMAIN,
    siteName: SITE_NAME,
    locale: "en_IN",
    type: "website",
    images: [{ url: ogImageUrl(homeTitle), width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: homeTitle,
    description: homeDescription,
    images: [ogImageUrl(homeTitle)],
  },
};

export const viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        {/* Keep mobile system/status areas aligned with the white dashboard header. */}
        <meta name="theme-color" content="#ffffff" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);',
          }}
        />
      </head>

      <body className="dashboard-scope">
        <BrandTheme />
        <PWARegister />

        <Providers>{children}</Providers>

        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
