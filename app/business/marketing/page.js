"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { getTenantUrl } from "@/lib/navigation";
import { toast } from "sonner";

import {
  CalendarDays,
  Check,
  Copy,
  Download,
  ExternalLink,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

const OCCASIONS = [
  {
    id: "ganesh-chaturthi",
    label: "Ganesh Chaturthi",
    emoji: "🙏",
    greeting: "Happy Ganesh Chaturthi!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "navratri",
    label: "Navratri",
    emoji: "💃",
    greeting: "Happy Navratri!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "dussehra",
    label: "Dussehra",
    emoji: "🏹",
    greeting: "Happy Dussehra!",
    defaultMessage:
      "Celebrate this auspicious occasion with us and enjoy our special offer!",
  },
  {
    id: "diwali",
    label: "Diwali",
    emoji: "🪔",
    greeting: "Happy Diwali!",
    defaultMessage: "Light up your Diwali with our special festive offer!",
  },
  {
    id: "holi",
    label: "Holi",
    emoji: "🌈",
    greeting: "Happy Holi!",
    defaultMessage:
      "Celebrate Holi with your loved ones and enjoy our special offer!",
  },
  {
    id: "christmas",
    label: "Christmas",
    emoji: "🎄",
    greeting: "Merry Christmas!",
    defaultMessage: "Make this Christmas extra special with our festive offer!",
  },
  {
    id: "new-year",
    label: "New Year",
    emoji: "🎉",
    greeting: "Happy New Year!",
    defaultMessage: "Start the new year with something special from us!",
  },
  {
    id: "valentines-day",
    label: "Valentine's Day",
    emoji: "❤️",
    greeting: "Happy Valentine's Day!",
    defaultMessage: "Celebrate love with our special Valentine's Day offer!",
  },
  {
    id: "custom",
    label: "Custom Occasion",
    emoji: "✨",
    greeting: "Special Offer",
    defaultMessage: "Enjoy our exclusive special offer for a limited time!",
  },
];

const STORAGE_KEY = "indocia-marketing-campaigns";

const createId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const formatValidDate = (date) => {
  if (!date) return "";

  const parsed = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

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

  const getCampaignTitle = (campaign) => {
    if (campaign.occasionId === "custom") {
      return campaign.customOccasion || "Special Offer";
    }

    return (
      OCCASIONS.find((item) => item.id === campaign.occasionId)?.label ||
      "Special Offer"
    );
  };

  const getCampaignEmoji = (campaign) => {
    return (
      OCCASIONS.find((item) => item.id === campaign.occasionId)?.emoji || "✨"
    );
  };

  const getCampaignGreeting = (campaign) => {
    if (campaign.occasionId === "custom") {
      return campaign.customOccasion || "Special Offer";
    }

    return (
      OCCASIONS.find((item) => item.id === campaign.occasionId)?.greeting ||
      "Special Offer"
    );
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

  const renderAdvertisement = (campaign, hidden = false) => {
    const title = getCampaignTitle(campaign);
    const emoji = getCampaignEmoji(campaign);
    const greeting = getCampaignGreeting(campaign);

    return (
      <div
        ref={(element) => {
          if (element) {
            previewRefs.current[campaign.id] = element;
          }
        }}
        className={`relative mx-auto w-full max-w-[520px] overflow-hidden rounded-[28px] bg-white shadow-xl ${
          hidden ? "pointer-events-none absolute -left-[99999px] top-0" : ""
        }`}
      >
        <div
          className="absolute inset-x-0 top-0 h-2"
          style={{
            background: `linear-gradient(90deg, ${primaryColor}, ${accentColor})`,
          }}
        />

        <div
          className="absolute -right-24 -top-24 h-56 w-56 rounded-full opacity-10"
          style={{
            backgroundColor: accentColor,
          }}
        />

        <div
          className="absolute -bottom-28 -left-28 h-64 w-64 rounded-full opacity-10"
          style={{
            backgroundColor: primaryColor,
          }}
        />

        <div className="relative px-7 pb-8 pt-9">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              {logo ? (
                <img
                  src={logo}
                  alt={businessName}
                  crossOrigin="anonymous"
                  className="h-14 w-14 rounded-2xl object-cover"
                />
              ) : (
                <div
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold text-white"
                  style={{
                    backgroundColor: primaryColor,
                  }}
                >
                  {businessName.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="truncate text-base font-bold text-slate-900">
                  {businessName}
                </div>

                <div className="text-xs text-slate-400">
                  Special Advertisement
                </div>
              </div>
            </div>

            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl"
              style={{
                backgroundColor: `${accentColor}18`,
              }}
            >
              {emoji}
            </div>
          </div>

          <div className="mt-8 text-center">
            <div
              className="text-xs font-bold uppercase tracking-[0.2em]"
              style={{
                color: accentColor,
              }}
            >
              {title}
            </div>

            <h2
              className="mt-3 text-2xl font-black leading-tight sm:text-3xl"
              style={{
                color: primaryColor,
              }}
            >
              {greeting}
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-500">
              {campaign.message}
            </p>
          </div>

          <div
            className="relative mt-7 overflow-hidden rounded-2xl px-5 py-6 text-center"
            style={{
              background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/75">
              Special Offer
            </div>

            <div className="mt-2 text-4xl font-black text-white sm:text-5xl">
              {campaign.offer}
            </div>
          </div>

          {campaign.validUntil && (
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
              <CalendarDays className="h-4 w-4" />

              <span>Valid until {formatValidDate(campaign.validUntil)}</span>
            </div>
          )}

          <div
            className="mt-6 rounded-2xl px-5 py-4"
            style={{
              backgroundColor: `${primaryColor}08`,
            }}
          >
            <div className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Order Online
            </div>

            <div
              className="mt-2 break-all text-center text-xs font-bold"
              style={{
                color: primaryColor,
              }}
            >
              {storefrontUrl}
            </div>
          </div>

          <div className="mt-5 text-center text-xs font-medium text-slate-400">
            Share this offer with your friends and family
          </div>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
        <div className="mx-auto max-w-7xl">
          <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" />

          <div className="mt-3 h-5 w-96 max-w-full animate-pulse rounded-lg bg-slate-200" />

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-72 animate-pulse rounded-2xl bg-white shadow-sm"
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
          <Megaphone className="mx-auto h-10 w-10 text-slate-300" />

          <h2 className="mt-4 text-xl font-bold">Unable to load marketing</h2>

          <p className="mt-2 text-sm text-slate-500">
            Please refresh the page and try again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
                style={{
                  backgroundColor: primaryColor,
                }}
              >
                <Megaphone className="h-5 w-5" />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Marketing
                </h1>

                <p className="text-sm text-slate-500">
                  Create beautiful ads and share them individually or broadcast
                  them to all your customers on WhatsApp.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90"
            style={{
              backgroundColor: primaryColor,
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Create Advertisement
          </button>
        </div>

        {storefrontUrl && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: `${accentColor}18`,
                  color: accentColor,
                }}
              >
                <ExternalLink className="h-4 w-4" />
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-400">
                  Your storefront
                </div>

                <div
                  className="truncate text-sm font-semibold"
                  style={{
                    color: primaryColor,
                  }}
                >
                  {storefrontUrl}
                </div>
              </div>
            </div>

            <a
              href={storefrontUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Open Storefront
              <ExternalLink className="ml-2 h-4 w-4" />
            </a>
          </div>
        )}

        {campaigns.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: `${primaryColor}10`,
                color: primaryColor,
              }}
            >
              <Sparkles className="h-7 w-7" />
            </div>

            <h2 className="mt-5 text-xl font-bold text-slate-900">
              Create your first advertisement
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              Create festive offers, promotional campaigns, special events, or
              completely custom advertisements and share them with your
              customers.
            </p>

            <button
              type="button"
              onClick={openCreate}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-semibold text-white"
              style={{
                backgroundColor: primaryColor,
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Create Advertisement
            </button>
          </div>
        ) : (
          <div className="mt-8">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Your Advertisements
                </h2>

                <p className="text-sm text-slate-500">
                  {campaigns.length}{" "}
                  {campaigns.length === 1 ? "advertisement" : "advertisements"}{" "}
                  created
                </p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {campaigns.map((campaign) => (
                <div
                  key={campaign.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{
                            backgroundColor: `${accentColor}18`,
                          }}
                        >
                          {getCampaignEmoji(campaign)}
                        </div>

                        <div className="min-w-0">
                          <h3 className="truncate font-bold text-slate-900">
                            {getCampaignTitle(campaign)}
                          </h3>

                          <p className="mt-0.5 text-xs text-slate-400">
                            {campaign.validUntil
                              ? `Valid until ${formatValidDate(
                                  campaign.validUntil,
                                )}`
                              : "No expiry date"}
                          </p>
                        </div>
                      </div>

                      <div
                        className="shrink-0 rounded-full px-3 py-1 text-xs font-bold"
                        style={{
                          backgroundColor: `${primaryColor}10`,
                          color: primaryColor,
                        }}
                      >
                        {campaign.offer}
                      </div>
                    </div>

                    <div className="mt-5 overflow-hidden rounded-2xl bg-slate-50">
                      {renderAdvertisement(campaign)}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleCopy(campaign)}
                      className="flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      {copiedId === campaign.id ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}

                      {copiedId === campaign.id ? "Copied" : "Copy"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEdit(campaign)}
                      className="flex items-center justify-center gap-2 border-l border-slate-100 px-3 py-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      <Pencil className="h-4 w-4" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteCampaign(campaign.id)}
                      className="flex items-center justify-center gap-2 border-l border-slate-100 px-3 py-3 text-xs font-semibold text-red-500 transition hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </button>
                  </div>

                  <div className="grid grid-cols-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={downloadingId === campaign.id}
                      onClick={() => handleDownload(campaign)}
                      className="flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" />

                      {downloadingId === campaign.id
                        ? "Creating..."
                        : "Download"}
                    </button>

                    <button
                      type="button"
                      disabled={sharingId === campaign.id}
                      onClick={() => handleWhatsApp(campaign)}
                      className="flex items-center justify-center gap-2 border-l border-slate-100 px-3 py-3 text-sm font-semibold text-green-600 transition hover:bg-green-50 disabled:opacity-50"
                    >
                      <MessageCircle className="h-4 w-4" />

                      {sharingId === campaign.id ? "Creating..." : "WhatsApp"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {showEditor && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-6">
            <div className="mx-auto flex min-h-full max-w-6xl items-center justify-center">
              <div className="w-full overflow-hidden rounded-3xl bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {editingId
                        ? "Edit Advertisement"
                        : "Create Advertisement"}
                    </h2>

                    <p className="mt-0.5 text-xs text-slate-500">
                      Create a branded image customers can share on WhatsApp.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowEditor(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid lg:grid-cols-[420px_1fr]">
                  <div className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r sm:p-6">
                    <div>
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Occasion
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        {OCCASIONS.map((occasion) => {
                          const active = occasionId === occasion.id;

                          return (
                            <button
                              key={occasion.id}
                              type="button"
                              onClick={() => handleOccasionChange(occasion.id)}
                              className="flex items-center gap-2 rounded-xl border px-3 py-3 text-left text-sm font-medium transition"
                              style={
                                active
                                  ? {
                                      borderColor: primaryColor,
                                      backgroundColor: `${primaryColor}08`,
                                      color: primaryColor,
                                    }
                                  : undefined
                              }
                            >
                              <span className="text-lg">{occasion.emoji}</span>

                              <span className="truncate">{occasion.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {occasionId === "custom" && (
                      <div className="mt-5">
                        <label className="mb-2 block text-sm font-semibold text-slate-700">
                          Custom Occasion
                        </label>

                        <input
                          value={customOccasion}
                          onChange={(event) =>
                            setCustomOccasion(event.target.value)
                          }
                          placeholder="e.g. Grand Opening"
                          className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-400"
                        />
                      </div>
                    )}

                    <div className="mt-5">
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Offer
                      </label>

                      <input
                        value={offer}
                        onChange={(event) => setOffer(event.target.value)}
                        placeholder="20% OFF"
                        className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold outline-none transition focus:border-slate-400"
                      />
                    </div>

                    <div className="mt-5">
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Message
                      </label>

                      <textarea
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        rows={4}
                        placeholder="Write your promotional message..."
                        className="w-full resize-none rounded-xl border border-slate-200 px-3 py-3 text-sm leading-6 outline-none transition focus:border-slate-400"
                      />
                    </div>

                    <div className="mt-5">
                      <label className="mb-2 block text-sm font-semibold text-slate-700">
                        Valid Until
                      </label>

                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                        <input
                          type="date"
                          value={validUntil}
                          onChange={(event) =>
                            setValidUntil(event.target.value)
                          }
                          className="h-11 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none transition focus:border-slate-400"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setValidUntil("")}
                        className="mt-2 text-xs font-medium text-slate-400 hover:text-slate-600"
                      >
                        No expiry date
                      </button>
                    </div>

                    <div className="mt-6 rounded-xl bg-slate-50 p-4">
                      <div className="flex items-start gap-3">
                        <Sparkles
                          className="mt-0.5 h-4 w-4 shrink-0"
                          style={{
                            color: accentColor,
                          }}
                        />

                        <p className="text-xs leading-5 text-slate-500">
                          Your business name, logo, brand colors, and storefront
                          link will automatically appear in the advertisement.
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowEditor(false)}
                        className="h-11 flex-1 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={createCampaign}
                        className="h-11 flex-1 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
                        style={{
                          backgroundColor: primaryColor,
                        }}
                      >
                        {editingId
                          ? "Update Advertisement"
                          : "Save Advertisement"}
                      </button>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-5 sm:p-8">
                    <div className="mb-4 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          Live Preview
                        </div>

                        <div className="text-xs text-slate-400">
                          This is the image customers will receive.
                        </div>
                      </div>

                      <div
                        className="rounded-full px-3 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: `${primaryColor}10`,
                          color: primaryColor,
                        }}
                      >
                        Preview
                      </div>
                    </div>

                    <div ref={advertisementRef}>
                      {renderAdvertisement(
                        {
                          id: "editor-preview",
                          occasionId,
                          customOccasion,
                          offer,
                          message,
                          validUntil,
                        },
                        false,
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {previewCampaign && renderAdvertisement(previewCampaign, true)}
      </div>
    </div>
  );
}
