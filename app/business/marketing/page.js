"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createId as createUuid } from "@/lib/core/id";
import { getTenantUrl, openAppRoute } from "@/lib/business/navigation";
import { toast } from "sonner";
import { ExternalLink, Megaphone, Plus } from "lucide-react";
import {
  OCCASIONS,
  formatValidDate,
  getCampaignEmoji,
  getCampaignGreeting,
  getCampaignTitle,
} from "@/components/business/marketing/occasions";
import { Advertisement } from "@/components/business/marketing/advertisement";
import { CampaignList } from "@/components/business/marketing/campaign-list";
import { CampaignEditor } from "@/components/business/marketing/campaign-editor";

const STORAGE_KEY = "indocia-marketing-campaigns";

const createId = () => createUuid();

export default function MarketingPage() {
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState([]);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [sharingId, setSharingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [occasionId, setOccasionId] = useState("ganesh-chaturthi");
  const [customOccasion, setCustomOccasion] = useState("");
  const [offer, setOffer] = useState("20% OFF");
  const [message, setMessage] = useState(
    "Celebrate this auspicious occasion with us!",
  );
  const [validUntil, setValidUntil] = useState("");

  const [previewCampaign, setPreviewCampaign] = useState(null);

  const advertisementRef = useRef(null);
  const previewRefs = useRef({});

  useEffect(() => {
    const token = localStorage.getItem("indocia-token");

    fetch("/api/business/dashboard", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Unable to load tenant");
        }

        return response.json();
      })
      .then((dashboard) => {
        setTenant(dashboard.tenant || null);
      })
      .catch((error) => {
        console.error("Marketing page loading error:", error);
        toast.error("Unable to load business information");
      })
      .finally(() => {
        setLoading(false);
      });

    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (stored) {
        const parsed = JSON.parse(stored);

        if (Array.isArray(parsed)) {
          setCampaigns(parsed);
        }
      }
    } catch (error) {
      console.error("Campaign loading error:", error);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(campaigns));
    } catch (error) {
      console.error("Campaign save error:", error);
    }
  }, [campaigns]);

  const businessName = tenant?.name || tenant?.businessName || "Your Business";

  const primaryColor =
    tenant?.primaryColor || tenant?.primary_color || "#111827";

  const accentColor = tenant?.accentColor || tenant?.accent_color || "#f59e0b";

  const logo = tenant?.logo || tenant?.logoUrl || tenant?.logo_url || "";

  const storefrontUrl = useMemo(() => {
    if (!tenant?.slug) return "";

    return getTenantUrl(tenant.slug, "/");
  }, [tenant]);

  const selectedOccasion = useMemo(() => {
    return OCCASIONS.find((item) => item.id === occasionId) || OCCASIONS[0];
  }, [occasionId]);

  const occasionTitle =
    occasionId === "custom"
      ? customOccasion.trim() || "Special Offer"
      : selectedOccasion.label;

  const occasionGreeting =
    occasionId === "custom"
      ? customOccasion.trim() || "Special Offer"
      : selectedOccasion.greeting;

  const openCreate = () => {
    setEditingId(null);
    setOccasionId("ganesh-chaturthi");
    setCustomOccasion("");
    setOffer("20% OFF");
    setMessage(
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
    );
    setValidUntil("");
    setShowEditor(true);
  };

  const openEdit = (campaign) => {
    setEditingId(campaign.id);
    setOccasionId(campaign.occasionId || "custom");
    setCustomOccasion(campaign.customOccasion || "");
    setOffer(campaign.offer || "");
    setMessage(campaign.message || "");
    setValidUntil(campaign.validUntil || "");
    setShowEditor(true);
  };

  const handleOccasionChange = (id) => {
    setOccasionId(id);

    const occasion = OCCASIONS.find((item) => item.id === id);

    if (occasion) {
      setMessage(occasion.defaultMessage);
    }

    if (id !== "custom") {
      setCustomOccasion("");
    }
  };

  const createCampaign = () => {
    if (!tenant?.slug) {
      toast.error("Business information is not available");
      return;
    }

    if (occasionId === "custom" && !customOccasion.trim()) {
      toast.error("Enter a custom occasion");
      return;
    }

    if (!offer.trim()) {
      toast.error("Enter an offer");
      return;
    }

    if (!message.trim()) {
      toast.error("Enter a message");
      return;
    }

    const campaign = {
      id: editingId || createId(),
      occasionId,
      customOccasion: customOccasion.trim(),
      offer: offer.trim(),
      message: message.trim(),
      validUntil,
      createdAt: editingId
        ? campaigns.find((item) => item.id === editingId)?.createdAt ||
          new Date().toISOString()
        : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setCampaigns((current) => {
      if (editingId) {
        return current.map((item) => (item.id === editingId ? campaign : item));
      }

      return [campaign, ...current];
    });

    setShowEditor(false);
    setEditingId(null);

    toast.success(
      editingId ? "Advertisement updated" : "Advertisement created",
    );
  };

  const deleteCampaign = (id) => {
    setCampaigns((current) => current.filter((item) => item.id !== id));

    if (previewCampaign?.id === id) {
      setPreviewCampaign(null);
    }

    toast.success("Advertisement deleted");
  };

  const buildAdvertisementText = (campaign) => {
    const title = getCampaignTitle(campaign);
    const greeting = getCampaignGreeting(campaign);

    const validText = campaign.validUntil
      ? `\nValid until: ${formatValidDate(campaign.validUntil)}`
      : "";

    return `${getCampaignEmoji(campaign)} ${title}

${greeting}

🔥 ${campaign.offer}

${campaign.message}${validText}

🏪 ${businessName}

👉 Order Online:
${storefrontUrl}

✨ Don't miss this special offer!`;
  };

  const createAdvertisementImage = async (campaign) => {
    const element =
      previewRefs.current[campaign.id] || advertisementRef.current;

    if (!element) {
      throw new Error("Advertisement preview is not ready");
    }

    const { toPng } = await import("html-to-image");
    const dataUrl = await toPng(element, {
      cacheBust: true,
      pixelRatio: 2,
      backgroundColor: "#ffffff",
      skipFonts: true,
      style: {
        fontFamily: "Arial, Helvetica, sans-serif",
      },
    });

    const response = await fetch(dataUrl);
    const blob = await response.blob();

    const file = new File(
      [blob],
      `${tenant?.slug || "advertisement"}-${campaign.id}.png`,
      {
        type: "image/png",
      },
    );

    return {
      dataUrl,
      blob,
      file,
    };
  };

  const handleCopy = async (campaign) => {
    try {
      await navigator.clipboard.writeText(buildAdvertisementText(campaign));

      setCopiedId(campaign.id);

      toast.success("Advertisement text copied");

      setTimeout(() => {
        setCopiedId(null);
      }, 2000);
    } catch (error) {
      console.error("Copy failed:", error);
      toast.error("Unable to copy advertisement");
    }
  };

  const handleDownload = async (campaign) => {
    try {
      setDownloadingId(campaign.id);

      const { dataUrl } = await createAdvertisementImage(campaign);

      const link = document.createElement("a");

      link.download = `${tenant?.slug || "advertisement"}-${getCampaignTitle(
        campaign,
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")}.png`;

      link.href = dataUrl;
      link.click();

      toast.success("Advertisement downloaded");
    } catch (error) {
      console.error("Advertisement download error:", error);
      toast.error("Unable to create advertisement image");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleWhatsApp = async (campaign) => {
    if (!storefrontUrl) {
      toast.error("Storefront link is not available");
      return;
    }

    try {
      setSharingId(campaign.id);

      const { file } = await createAdvertisementImage(campaign);

      const text = buildAdvertisementText(campaign);

      const canShareFiles =
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({
          files: [file],
        });

      if (canShareFiles) {
        await navigator.share({
          title: `${businessName} - ${getCampaignTitle(campaign)}`,
          text,
          files: [file],
        });

        return;
      }

      const { dataUrl } = await createAdvertisementImage(campaign);

      const link = document.createElement("a");

      link.download = `${tenant?.slug || "advertisement"}-whatsapp.png`;
      link.href = dataUrl;
      link.click();

      const whatsappUrl = `https://wa.me/?text=` + encodeURIComponent(text);

      window.open(whatsappUrl, "_blank", "noopener,noreferrer");

      toast.success("Image downloaded. Attach it in WhatsApp.");
    } catch (error) {
      if (error?.name === "AbortError") {
        return;
      }

      console.error("WhatsApp share error:", error);
      toast.error("Unable to share advertisement");
    } finally {
      setSharingId(null);
    }
  };

  const renderAdvertisement = (campaign, hidden = false) => (
    <Advertisement
      campaign={campaign}
      hidden={hidden}
      previewRefs={previewRefs}
      businessName={businessName}
      logo={logo}
      primaryColor={primaryColor}
      accentColor={accentColor}
      storefrontUrl={storefrontUrl}
    />
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-muted p-4 sm:p-6">
        <div className="mx-auto max-w-7xl">
          <div className="h-10 w-64 animate-pulse rounded-xl bg-secondary" />

          <div className="mt-3 h-5 w-96 max-w-full animate-pulse rounded-lg bg-secondary" />

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-72 animate-pulse rounded-2xl bg-card shadow-none"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-6">
        <div className="text-center">
          <Megaphone className="mx-auto h-10 w-10 text-muted-foreground/40" />

          <h2 className="mt-4 text-xl font-bold">Unable to load marketing</h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Please refresh the page and try again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-none">
                <Megaphone className="h-5 w-5" />
              </div>

              <div>
                <p className="text-sm text-muted-foreground">
                  Create beautiful ads and share them individually or broadcast
                  them to all your customers on WhatsApp.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-none transition hover:bg-primary/90"
          >
            <Plus className="mr-2 h-4 w-4" />
            Create Advertisement
          </button>
        </div>

        {storefrontUrl && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-none sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <ExternalLink className="h-4 w-4" />
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-muted-foreground">
                  Your storefront
                </div>

                <div className="truncate text-sm font-semibold text-foreground">
                  {storefrontUrl}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openAppRoute(storefrontUrl)}
              className="inline-flex shrink-0 items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium transition bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              Open Storefront
              <ExternalLink className="ml-2 h-4 w-4" />
            </button>
          </div>
        )}

        <CampaignList
          campaigns={campaigns}
          openCreate={openCreate}
          openEdit={openEdit}
          primaryColor={primaryColor}
          accentColor={accentColor}
          renderAdvertisement={renderAdvertisement}
          handleCopy={handleCopy}
          copiedId={copiedId}
          deleteCampaign={deleteCampaign}
          handleDownload={handleDownload}
          downloadingId={downloadingId}
          handleWhatsApp={handleWhatsApp}
          sharingId={sharingId}
        />

        {showEditor && (
          <CampaignEditor
            editingId={editingId}
            setShowEditor={setShowEditor}
            occasionId={occasionId}
            handleOccasionChange={handleOccasionChange}
            primaryColor={primaryColor}
            accentColor={accentColor}
            customOccasion={customOccasion}
            setCustomOccasion={setCustomOccasion}
            offer={offer}
            setOffer={setOffer}
            message={message}
            setMessage={setMessage}
            validUntil={validUntil}
            setValidUntil={setValidUntil}
            createCampaign={createCampaign}
            advertisementRef={advertisementRef}
            renderAdvertisement={renderAdvertisement}
          />
        )}

        {previewCampaign && renderAdvertisement(previewCampaign, true)}
      </div>
    </div>
  );
}
