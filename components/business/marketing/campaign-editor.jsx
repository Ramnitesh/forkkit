"use client";

/* Create or edit a campaign, with a live preview. */

import { Sparkles } from "lucide-react";
import { OCCASIONS } from "./occasions";
import Modal from "@/components/ui/modal";
import FormField from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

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
    <Modal
      title={editingId ? "Edit Advertisement" : "Create Advertisement"}
      description="Create a branded image customers can share on WhatsApp."
      maxWidth="max-w-6xl"
      bodyClassName="p-0 sm:px-0"
      onClose={() => setShowEditor(false)}
      onSave={createCampaign}
      requireChanges={Boolean(editingId)}
      saveLabel={editingId ? "Update Advertisement" : "Save Advertisement"}
    >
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
                <FormField label="Custom Occasion" htmlFor="ad-custom" className="mt-5">
                  <Input id="ad-custom" value={customOccasion} onChange={(event) => setCustomOccasion(event.target.value)} placeholder="e.g. Grand Opening" />
                </FormField>
              )}

              <FormField label="Offer" htmlFor="ad-offer" className="mt-5">
                  <Input id="ad-offer" value={offer} onChange={(event) => setOffer(event.target.value)} placeholder="20% OFF" />
                </FormField>

              <FormField label="Message" htmlFor="ad-message" className="mt-5">
                  <Textarea id="ad-message" value={message} onChange={(event) => setMessage(event.target.value)} rows={4} placeholder="Write your promotional message..." className="resize-none" />
                </FormField>

              <FormField label="Valid Until" htmlFor="ad-valid" className="mt-5">
                <Input id="ad-valid" type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
                <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setValidUntil("")}>
                  No expiry date
                </Button>
              </FormField>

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
    </Modal>
  );
}
