import "./globals.css";
import { Providers } from "./providers";
import { Toaster } from "sonner";
import { PWARegister } from "@/components/common/pwa-register";
import { TitleCaseObserver } from "@/components/common/title-case-observer";
import { BrandTheme } from "@/components/common/brand-theme";
import MicrosoftClarity from "@/components/analytics/microsoft-clarity";
import GoogleAnalytics from "@/components/analytics/google-analytics";
import brandTheme from "@/lib/storefront/brand-theme";
import { ROOT_DOMAIN, SITE_NAME, ogImageUrl } from "@/lib/marketing/seo";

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
    apple: "/apple-touch-icon.png?v=20260918",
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
              __html: `try{localStorage.removeItem('jalkhata-auth')}catch(e){};(function(){try{var p=['/business','/partner','/platform'],c=location.pathname,site=p.every(function(x){return c!==x&&c.indexOf(x+'/')!==0})&&c.indexOf('/t/')!==0,col=site?'${brandTheme.siteHeaderBackground}':'${brandTheme.headerBackground}',m=document.querySelector('meta[name="theme-color"]:not([media])');if(m)m.setAttribute('content',col);['light','dark'].forEach(function(s){var q=document.querySelector('meta[name="theme-color"][media="(prefers-color-scheme: '+s+')"]');if(!q){q=document.createElement('meta');q.name='theme-color';q.media='(prefers-color-scheme: '+s+')';document.head.appendChild(q)}q.setAttribute('content',col)});var mf=document.querySelector('link[rel="manifest"]');if(mf)mf.setAttribute('href',site?'/manifest.webmanifest?variant=site':'/manifest.webmanifest');var k='indocia-last-app-route',f='indocia-app-route-restored';if(sessionStorage.getItem(f))return;sessionStorage.setItem(f,'1');var s=localStorage.getItem(k);if(!s)return;var u=new URL(s,location.href),a=u.pathname;if(u.origin!==location.origin||!p.some(function(x){return a===x||a.indexOf(x+'/')===0})||a.indexOf('/login')!==-1)return;var t=a.indexOf('/partner')===0?localStorage.getItem('indocia-partner-account'):localStorage.getItem('indocia-token');if(!t)return;if(a.indexOf('/platform')===0){var o=null;try{o=JSON.parse(localStorage.getItem('indocia-user')||'null')}catch(e){}if(!o||o.role!=='admin')return}var d=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true,r=c==='/'?d:p.indexOf(c)!==-1;if(!r)return;var v=a+u.search+u.hash;if(v!==location.pathname+location.search+location.hash)location.replace(v)}catch(e){}})();`,
            }}
          />

      </head>

      <body>
        <BrandTheme />
        <PWARegister />
        <TitleCaseObserver />
        <MicrosoftClarity />
        <GoogleAnalytics />

        <Providers>{children}</Providers>

        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
