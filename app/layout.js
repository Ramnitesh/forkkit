import "./globals.css";
import { Providers } from "./providers";
import { Toaster } from "sonner";
import { PWARegister } from "@/components/pwa-register";
import { BrandTheme } from "@/components/brand-theme";
import MicrosoftClarity from "@/components/analytics/microsoft-clarity";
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
  other: {
    "apple-mobile-web-app-status-bar-style": "default",
  },
};

export const viewport = {
  themeColor: brandTheme.headerBackground,
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
          <script
            dangerouslySetInnerHTML={{
              __html:
                'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);',
            }}
          />
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{var k='indocia-last-app-route',f='indocia-app-route-restored';if(sessionStorage.getItem(f))return;sessionStorage.setItem(f,'1');var p=['/business','/partner','/platform'],s=localStorage.getItem(k);if(!s)return;var u=new URL(s,location.href),a=u.pathname;if(u.origin!==location.origin||!p.some(function(x){return a===x||a.indexOf(x+'/')===0})||a.indexOf('/login')!==-1)return;var t=a.indexOf('/partner')===0?localStorage.getItem('indocia-partner-token'):localStorage.getItem('indocia-token');if(!t)return;if(a.indexOf('/platform')===0){var o=null;try{o=JSON.parse(localStorage.getItem('indocia-user')||'null')}catch(e){}if(!o||o.role!=='admin')return}var d=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true,c=location.pathname,r=c==='/'?d:p.indexOf(c)!==-1;if(!r)return;var v=a+u.search+u.hash;if(v!==location.pathname+location.search+location.hash)location.replace(v)}catch(e){}})();`,
            }}
          />

      </head>

      <body>
        <BrandTheme />
        <PWARegister />
        <MicrosoftClarity />

        <Providers>{children}</Providers>

        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
