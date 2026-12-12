"use client";

/* Create or edit a campaign, with a live preview. */

import { CalendarDays, Sparkles, X } from "lucide-react";
import { OCCASIONS } from "./occasions";

export function CampaignEditor({
  editingId,
  setShowEditor,
  occasionId,
  handleOccasionChange,
  primaryColor,
  accentColor,
  customOccasion,
  setCustomOccasion,
  offer,
  setOffer,
  message,
  setMessage,
  validUntil,
  setValidUntil,
  createCampaign,
  advertisementRef,
  renderAdvertisement,
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 sm:p-6">
      <div className="mx-auto flex min-h-full max-w-6xl items-center justify-center">
        <div className="w-full overflow-hidden rounded-3xl bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                {editingId
                  ? "Edit Advertisement"
                  : "Create Advertisement"}
              </h2>

              <p className="mt-0.5 text-xs text-muted-foreground">
                Create a branded image customers can share on WhatsApp.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid lg:grid-cols-[420px_1fr]">
            <div className="border-b border-border p-5 lg:border-b-0 lg:border-r sm:p-6">
              <div>
                <label className="mb-2 block text-sm font-semibold text-foreground">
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
                  <label className="mb-2 block text-sm font-semibold text-foreground">
                    Custom Occasion
                  </label>

                  <input
                    value={customOccasion}
                    onChange={(event) =>
                      setCustomOccasion(event.target.value)
                    }
                    placeholder="e.g. Grand Opening"
                    className="h-11 w-full rounded-xl border border-border px-3 text-sm outline-none transition focus:border-primary"
                  />
                </div>
              )}

              <div className="mt-5">
                <label className="mb-2 block text-sm font-semibold text-foreground">
                  Offer
                </label>

                <input
                  value={offer}
                  onChange={(event) => setOffer(event.target.value)}
                  placeholder="20% OFF"
                  className="h-11 w-full rounded-xl border border-border px-3 text-sm font-semibold outline-none transition focus:border-primary"
                />
              </div>

              <div className="mt-5">
                <label className="mb-2 block text-sm font-semibold text-foreground">
                  Message
                </label>

                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={4}
                  placeholder="Write your promotional message..."
                  className="w-full resize-none rounded-xl border border-border px-3 py-3 text-sm leading-6 outline-none transition focus:border-primary"
                />
              </div>

              <div className="mt-5">
                <label className="mb-2 block text-sm font-semibold text-foreground">
                  Valid Until
                </label>

                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

                  <input
                    type="date"
                    value={validUntil}
                    onChange={(event) =>
                      setValidUntil(event.target.value)
                    }
                    className="h-11 w-full rounded-xl border border-border pl-10 pr-3 text-sm outline-none transition focus:border-primary"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setValidUntil("")}
                  className="mt-2 text-xs font-medium text-muted-foreground hover:text-muted-foreground"
                >
                  No expiry date
                </button>
              </div>

              <div className="mt-6 rounded-xl bg-muted p-4">
                <div className="flex items-start gap-3">
                  <Sparkles
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{
                      color: accentColor,
                    }}
                  />

                  <p className="text-xs leading-5 text-muted-foreground">
                    Your business name, logo, brand colors, and storefront
                    link will automatically appear in the advertisement.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="h-11 flex-1 rounded-xl bg-secondary px-4 text-sm font-semibold text-secondary-foreground transition hover:bg-secondary/80"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={createCampaign}
                  className="h-11 flex-1 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
                >
                  {editingId
                    ? "Update Advertisement"
                    : "Save Advertisement"}
                </button>
              </div>
            </div>

            <div className="bg-muted p-5 sm:p-8">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-foreground">
                    Live Preview
                  </div>

                  <div className="text-xs text-muted-foreground">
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
  );
}
