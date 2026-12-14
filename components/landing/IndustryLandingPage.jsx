"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionValue, useTransform } from "framer-motion";
import WhatsAppSupportButton from "@/components/landing/whatsapp-support-button";
import { Footer, Navbar } from "@/components/landing/landing-chrome";
import { Hero } from "@/components/landing/landing-hero";
import {
  CTA,
  Demos,
  FAQ,
  Intro,
  Marquee,
  Related,
  Steps,
  WhatsAppDemo,
} from "@/components/landing/landing-sections";

export { Footer, Navbar };

export default function IndustryLandingPage({ config, beforeFooter }) {
  const [tenants, setTenants] = useState([]);
  const heroRef = useRef(null);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotX = useTransform(my, [-0.5, 0.5], [8, -8]);
  const rotY = useTransform(mx, [-0.5, 0.5], [-12, 12]);

  useEffect(() => {
    const query =
      config.slug && config.slug !== "general"
        ? `?industry=${encodeURIComponent(config.slug)}`
        : "";

    fetch(`/api/public/demo-tenants${query}`)
      .then(async (r) => {
        const text = await r.text();

        try {
          const d = JSON.parse(text);
          setTenants(d.tenants || []);
        } catch (e) {
          console.error("TENANTS JSON ERROR:", e);
        }
      })
      .catch((err) => {
        console.error("TENANTS FETCH ERROR:", err);
      });
  }, [config.slug]);

  const onMove = (event) => {
    const rect = heroRef.current?.getBoundingClientRect();
    if (!rect) return;

    mx.set((event.clientX - rect.left) / rect.width - 0.5);
    my.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-neutral-950 text-white">
      <Navbar config={config} />
      <Hero config={config} heroRef={heroRef} onMove={onMove} />
      <Marquee items={config.marquee} />
      <Steps config={config} />
      <WhatsAppDemo config={config} />
      <Intro config={config} />
      <FAQ config={config} />
      <Demos config={config} tenants={tenants} />
      <Related config={config} />
      <CTA config={config} />
      {beforeFooter}
      <Footer config={config} reserveSupportSpace />

      <WhatsAppSupportButton />

      <style jsx global>{`
        @keyframes marquee {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-33.333%);
          }
        }

        .animate-marquee {
          animation: marquee 30s linear infinite;
        }
      `}</style>
    </div>
  );
}
