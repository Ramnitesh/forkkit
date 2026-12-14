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
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/common/empty-state";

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
        <div className="mt-8">
          <EmptyState
            icon={Sparkles}
            title="Create your first advertisement"
            description="Create festive offers, promotional campaigns, special events, or completely custom advertisements and share them with your customers."
            action={
              <Button type="button" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Create Advertisement
              </Button>
            }
          />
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
                  <Button
                    type="button"
                    onClick={() => handleCopy(campaign)}
                    variant="ghost"
                    className="rounded-none h-auto py-3"
                  >
                    {copiedId === campaign.id ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}

                    {copiedId === campaign.id ? "Copied" : "Copy"}
                  </Button>

                  <Button
                    type="button"
                    onClick={() => openEdit(campaign)}
                    variant="ghost"
                    className="rounded-none h-auto py-3 border-l border-border"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Button>

                  <Button
                    type="button"
                    onClick={() => deleteCampaign(campaign.id)}
                    variant="ghost"
                    className="rounded-none h-auto py-3 border-l border-border text-danger hover:bg-danger-surface hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </div>

                <div className="grid grid-cols-2 border-t border-border">
                  <Button
                    type="button"
                    disabled={downloadingId === campaign.id}
                    onClick={() => handleDownload(campaign)}
                    variant="ghost"
                    className="rounded-none h-auto py-3"
                  >
                    <Download className="h-4 w-4" />

                    {downloadingId === campaign.id
                      ? "Creating..."
                      : "Download"}
                  </Button>

                  <Button
                    type="button"
                    disabled={sharingId === campaign.id}
                    onClick={() => handleWhatsApp(campaign)}
                    variant="ghost"
                    className="rounded-none h-auto py-3 border-l border-border bg-whatsapp text-whatsapp-foreground hover:bg-whatsapp/90 hover:text-whatsapp-foreground"
                  >
                    <MessageCircle className="h-4 w-4" />

                    {sharingId === campaign.id ? "Creating..." : "WhatsApp"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
