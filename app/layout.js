import "./globals.css";
import { Providers } from "./providers";
import { Toaster } from "sonner";
import { PWARegister } from "@/components/pwa-register";

export const metadata = {
  title: "Indocia - Your business, online in 60 seconds",
  description:
    "Beautiful storefronts for bakeries, florists, cafés, tiffin services and coworking spaces. Customers order via WhatsApp.",
  icons: {
    icon: "/favicon.webp?v=20260918",
    shortcut: "/favicon.webp?v=20260918",
    apple: "/favicon.webp?v=20260918",
  },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);',
          }}
        />
      </head>

      <body>
        <PWARegister />

        <Providers>{children}</Providers>

        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
