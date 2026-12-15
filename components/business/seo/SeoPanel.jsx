"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import FormField from "@/components/common/form-field";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { getTenantOrigin } from "@/lib/business/navigation";

async function seoRequest(options = {}) {
  const res = await fetch("/api/business/seo", {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
    },
  });

  const payload = await res.json();

  if (!res.ok) throw new Error(payload.error || "Request failed");

  return payload.settings;
}

/** How the store appears on search engines. Opened from the Features page. */
export default function SeoPanel() {
  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoadError("");
      setForm(await seoRequest());
    } catch (error) {
      setLoadError(error.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function save() {
    setSaving(true);

    try {
      setForm(await seoRequest({ method: "PUT", body: JSON.stringify(form) }));
      toast.success("Search settings saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (loadError) return <ErrorAlert>{loadError}</ErrorAlert>;
  if (!form) return <ListSkeleton />;

  const origin = getTenantOrigin(form.slug);
  /* The same rule app/t/[slug]/layout.js uses for the page title. */
  const title = form.seoTitle.trim() || `${form.name} - ${form.tagline || "Made with love"}`;
  const previewTitle = /indocia/i.test(title) ? title : `${title} | Indocia`;
  const sitemapUrl = `${origin}/sitemap.xml`;
  const set = (key) => (event) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  async function copySitemap() {
    try {
      await navigator.clipboard.writeText(sitemapUrl);
      toast.success("Sitemap link copied");
    } catch {
      toast.error("Could not copy. Select the link and copy it.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border p-4">
        <p className="text-xs text-muted-foreground">Preview of your search result</p>
        <p className="mt-2 truncate text-xs text-muted-foreground">{origin}</p>
        <p className="truncate text-base font-semibold text-primary">
          {previewTitle}
        </p>
        <p className="line-clamp-2 text-sm text-foreground">
          {form.seoDesc || form.tagline || "Made with love"}
        </p>
      </div>

      <FormField label={`Search title (${form.seoTitle.length}/70)`} htmlFor="seo-title">
        <Input
          id="seo-title"
          value={form.seoTitle}
          maxLength={70}
          placeholder={`${form.name} - what you sell, your area`}
          onChange={set("seoTitle")}
        />
      </FormField>

      <FormField label={`Search description (${form.seoDesc.length}/160)`} htmlFor="seo-desc">
        <Textarea
          id="seo-desc"
          value={form.seoDesc}
          maxLength={160}
          rows={3}
          placeholder="One or two sentences on what you sell and where"
          onChange={set("seoDesc")}
        />
      </FormField>

      <FormField label="Google verification code (optional)" htmlFor="seo-google">
        <Input
          id="seo-google"
          value={form.googleVerification}
          placeholder="Paste the HTML tag from Google Search Console"
          onChange={set("googleVerification")}
        />
      </FormField>

      <Button onClick={save} disabled={saving}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Save
      </Button>

      <div className="rounded-xl border border-border p-4">
        <p className="text-sm font-semibold text-foreground">Get listed on Google faster</p>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
          <li>Add {origin} in Google Search Console and choose the HTML tag method.</li>
          <li>Paste the tag above, save, then press Verify in Search Console.</li>
          <li>Submit the sitemap link below under Sitemaps.</li>
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="break-all text-xs text-foreground">{sitemapUrl}</code>
          <Button size="sm" variant="outline" onClick={copySitemap}>
            <Copy className="mr-1 h-3.5 w-3.5" />
            Copy
          </Button>
        </div>
      </div>
    </div>
  );
}
