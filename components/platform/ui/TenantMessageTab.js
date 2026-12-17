"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle } from "lucide-react";

import FormField from "@/components/common/form-field";
import SelectField from "@/components/common/select-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getTenantUrl } from "@/lib/business/navigation";
import { buildWhatsAppUrl, openExternalUrl } from "@/lib/core/phone";
import {
  MESSAGE_TEMPLATES,
  buildTemplateValues,
  fillTemplate,
  pickOwner,
} from "@/lib/platform/store-message-templates";

export default function TenantMessageTab({ tenant, users = [] }) {
  const [recipient, setRecipient] = useState("business");
  const [templateKey, setTemplateKey] = useState(MESSAGE_TEMPLATES[0].key);

  const businessPhone = tenant?.whatsappNumber || tenant?.whatsapp || tenant?.phone || "";
  const owner = pickOwner(users);
  const ownerPhone = owner?.phone || "";
  const phone = recipient === "owner" ? ownerPhone : businessPhone;

  const values = useMemo(
    () =>
      buildTemplateValues({
        tenant,
        users,
        storeUrl: tenant?.slug ? getTenantUrl(tenant.slug) : "",
      }),
    [tenant, users],
  );

  const template = MESSAGE_TEMPLATES.find((t) => t.key === templateKey) || MESSAGE_TEMPLATES[0];
  const [message, setMessage] = useState(() => fillTemplate(template.body, values));

  /* Picking a template (or new store data) refills the editable message. */
  useEffect(() => {
    setMessage(fillTemplate(template.body, values));
  }, [template, values]);

  function share() {
    openExternalUrl(buildWhatsAppUrl(phone, message));
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Send to" htmlFor="message-recipient">
          <SelectField
            ariaLabel="Send to"
            value={recipient}
            onChange={setRecipient}
            options={[
              ["business", `Business${businessPhone ? ` (${businessPhone})` : " (no number)"}`],
              ["owner", `Owner${owner?.name ? ` - ${owner.name}` : ""}${ownerPhone ? ` (${ownerPhone})` : " (no number)"}`],
            ]}
          />
        </FormField>

        <FormField label="Message template" htmlFor="message-template">
          <SelectField
            ariaLabel="Message template"
            value={templateKey}
            onChange={setTemplateKey}
            options={MESSAGE_TEMPLATES.map((t) => [t.key, t.label])}
          />
        </FormField>
      </div>

      <FormField label="Message (edit before sending)" htmlFor="message-body">
        <Textarea id="message-body" rows={7} value={message} onChange={(e) => setMessage(e.target.value)} />
      </FormField>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Opens WhatsApp with this message ready to send. {phone ? "" : "No number saved for this recipient; you can pick the contact in WhatsApp."}
        </p>
        <Button type="button" onClick={share} disabled={!message.trim()}>
          <MessageCircle className="mr-2 h-4 w-4" /> Share on WhatsApp
        </Button>
      </div>
    </div>
  );
}
