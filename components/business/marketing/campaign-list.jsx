"use client";

/* The saved campaigns with their copy, edit and share buttons. */

import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatValidDate, getCampaignEmoji, getCampaignTitle } from "./occasions";

export function CampaignList({
  campaigns,
  openCreate,
  openEdit,
  primaryColor,
  accentColor,
  renderAdvertisement,
  handleCopy,
  copiedId,
  deleteCampaign,
  handleDownload,
  downloadingId,
  handleWhatsApp,
  sharingId,
}) {
  return (
    <>
      {campaigns.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: `${primaryColor}10`,
              color: primaryColor,
            }}
          >
            <Sparkles className="h-7 w-7" />
          </div>

          <h2 className="mt-5 text-xl font-bold text-foreground">
            Create your first advertisement
          </h2>

          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
            Create festive offers, promotional campaigns, special events, or
            completely custom advertisements and share them with your
            customers.
          </p>

          <button
            type="button"
            onClick={openCreate}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="mr-2 h-4 w-4" />
            Create Advertisement
          </button>
        </div>
      ) : (
        <div className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Your Advertisements
              </h2>

              <p className="text-sm text-muted-foreground">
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
                className="overflow-hidden rounded-2xl border border-border bg-card shadow-none"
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
                        <h3 className="truncate font-bold text-foreground">
                          {getCampaignTitle(campaign)}
                        </h3>

                        <p className="mt-0.5 text-xs text-muted-foreground">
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

                  <div className="mt-5 overflow-hidden rounded-2xl bg-muted">
                    {renderAdvertisement(campaign)}
                  </div>
                </div>

                <div className="grid grid-cols-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => handleCopy(campaign)}
                    className="flex items-center justify-center gap-2 px-3 py-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted"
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
                    className="flex items-center justify-center gap-2 border-l border-border px-3 py-3 text-xs font-semibold text-muted-foreground transition hover:bg-muted"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteCampaign(campaign.id)}
                    className="flex items-center justify-center gap-2 border-l border-border px-3 py-3 text-xs font-semibold text-danger transition hover:bg-danger-surface"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                </div>

                <div className="grid grid-cols-2 border-t border-border">
                  <button
                    type="button"
                    disabled={downloadingId === campaign.id}
                    onClick={() => handleDownload(campaign)}
                    className="flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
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
                    className="flex items-center justify-center gap-2 border-l border-border bg-whatsapp px-3 py-3 text-sm font-semibold text-whatsapp-foreground transition hover:bg-whatsapp/90 disabled:opacity-50"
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
    </>
  );
}
