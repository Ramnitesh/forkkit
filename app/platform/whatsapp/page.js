"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import PlatformHeader from "@/components/platform/ui/PlatformHeader";
import LoadingState from "@/components/platform/ui/LoadingState";
import { platformApi } from "@/components/platform/ui/platformApi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_META = {
  pending: {
    label: "Pending",
    icon: Clock3,
    className: "bg-amber-50 text-amber-700",
  },
  sent: {
    label: "Sent",
    icon: Send,
    className: "bg-blue-50 text-blue-700",
  },
  delivered: {
    label: "Delivered",
    icon: CheckCircle2,
    className: "bg-green-50 text-green-700",
  },
  failed: {
    label: "Failed",
    icon: XCircle,
    className: "bg-red-50 text-red-700",
  },
};

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PlatformWhatsappPage() {
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [config, setConfig] = useState({ senders: [], templates: [] });
  const [tenants, setTenants] = useState([]);
  const [users, setUsers] = useState([]);

  const [recipientType, setRecipientType] = useState("tenant");
  const [recipientId, setRecipientId] = useState("");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [sender, setSender] = useState("");
  const [template, setTemplate] = useState("");
  const [variables, setVariables] = useState({});

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHistory = useCallback(async ({ silent = true } = {}) => {
    setHistoryLoading(true);

    try {
      const data = await platformApi("whatsapp-message-history");
      setHistory(Array.isArray(data?.messages) ? data.messages : []);
    } catch (error) {
      if (!silent) {
        toast.error(error?.message || "Unable to load message history");
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [configData, tenantsData, usersData] = await Promise.all([
        platformApi("whatsapp-messaging-config"),
        platformApi("tenants"),
        platformApi("users"),
      ]);

      const senders = Array.isArray(configData?.senders) ? configData.senders : [];
      const templates = Array.isArray(configData?.templates)
        ? configData.templates
        : [];

      setConfig({ senders, templates });
      setTenants(Array.isArray(tenantsData?.tenants) ? tenantsData.tenants : []);
      setUsers(Array.isArray(usersData?.users) ? usersData.users : []);

      setSender(senders[0]?.id || "");
      setTemplate(templates[0]?.key || "");

      await loadHistory({ silent: true });
    } catch (error) {
      toast.error(error?.message || "Unable to load WhatsApp options");
    } finally {
      setLoading(false);
    }
  }, [loadHistory]);

  useEffect(() => {
    load();
  }, [load]);

  /* Delivery status can change after the send, so poll the history. */
  useEffect(() => {
    const timer = setInterval(() => loadHistory({ silent: true }), 20000);

    return () => clearInterval(timer);
  }, [loadHistory]);

  const recipients = recipientType === "tenant" ? tenants : users;

  const filteredRecipients = useMemo(() => {
    const term = recipientSearch.trim().toLowerCase();

    if (!term) return recipients;

    return recipients.filter((recipient) =>
      [
        recipient.name,
        recipient.email,
        recipient.slug,
        recipient.tenantSlug,
        recipient.phone,
        recipient.whatsappNumber,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [recipients, recipientSearch]);

  const selectedRecipient = recipients.find(
    (recipient) => recipient.id === recipientId,
  );

  const selectedTemplate = config.templates.find(
    (item) => item.key === template,
  );

  const recipientPhone =
    recipientType === "tenant"
      ? selectedRecipient?.whatsappNumber || selectedRecipient?.phone
      : selectedRecipient?.phone;

  /*
   * Pre-fill the template's variables from the chosen recipient so the admin
   * only has to confirm them (or override them) before sending.
   */
  useEffect(() => {
    if (!selectedTemplate || !selectedRecipient) {
      setVariables({});
      return;
    }

    const defaults = {
      name: selectedRecipient.name || selectedRecipient.email || "",
      slug:
        recipientType === "tenant"
          ? selectedRecipient.slug
          : selectedRecipient.tenantSlug,
    };

    const next = {};

    for (const variable of selectedTemplate.variables || []) {
      next[variable.key] = defaults[variable.key] || "";
    }

    setVariables(next);
  }, [recipientId, recipientType, template, selectedRecipient, selectedTemplate]);

  function changeRecipientType(nextType) {
    setRecipientType(nextType);
    setRecipientId("");
    setRecipientSearch("");
  }

  async function handleSend() {
    if (!recipientId) {
      toast.error("Choose a recipient first");
      return;
    }

    if (!sender || !template) {
      toast.error("Choose a sender and a template");
      return;
    }

    setSending(true);

    try {
      await platformApi(null, {
        method: "POST",
        body: {
          action: "send-whatsapp-message",
          recipientType,
          recipientId,
          sender,
          template,
          variables,
        },
      });

      toast.success(
        `WhatsApp template sent to ${selectedRecipient?.name || recipientPhone}`,
      );

      await loadHistory({ silent: true });
    } catch (error) {
      toast.error(error?.message || "Unable to send WhatsApp message");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return <LoadingState cards={2} />;
  }

  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <PlatformHeader
        title="Send WhatsApp Message"
        description="Manually send a configured WhatsApp template to a store or user"
        onRefresh={load}
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <Card className="p-5 sm:p-6">
          <div className="space-y-6">
            <section>
              <h2 className="text-sm font-bold text-slate-900">1. Recipient</h2>
              <p className="mt-1 text-xs text-slate-500">
                Send to a store owner (tenant) or an individual platform user.
              </p>

              <div className="mt-3 inline-flex rounded-xl border bg-muted/40 p-1">
                {[
                  { key: "tenant", label: "Store" },
                  { key: "user", label: "User" },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => changeRecipientType(option.key)}
                    className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                      recipientType === option.key
                        ? "bg-background text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <Label htmlFor="recipient-search">Find recipient</Label>
                  <Input
                    id="recipient-search"
                    value={recipientSearch}
                    onChange={(event) => setRecipientSearch(event.target.value)}
                    placeholder="Search by name, slug, email or phone"
                    className="mt-1.5"
                  />
                </div>

                <div>
                  <Label htmlFor="recipient">Select recipient</Label>
                  <Select
                    value={recipientId || undefined}
                    onValueChange={setRecipientId}
                  >
                    <SelectTrigger id="recipient" className="mt-1.5">
                      <SelectValue
                        placeholder={
                          recipientType === "tenant"
                            ? "Choose a store"
                            : "Choose a user"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredRecipients.map((recipient) => (
                        <SelectItem key={recipient.id} value={recipient.id}>
                          {recipient.name || recipient.email}
                          {recipient.slug || recipient.tenantSlug
                            ? ` · ${recipient.slug || recipient.tenantSlug}`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!filteredRecipients.length && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      No matching {recipientType === "tenant" ? "stores" : "users"}.
                    </p>
                  )}
                </div>

                {selectedRecipient && (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    WhatsApp number on file:{" "}
                    <span className="font-semibold text-slate-800">
                      {recipientPhone || "none - add a number first"}
                    </span>
                  </p>
                )}
              </div>
            </section>

            <section className="border-t pt-6">
              <h2 className="text-sm font-bold text-slate-900">2. Message</h2>
              <p className="mt-1 text-xs text-slate-500">
                Sender accounts and templates come from your deployment config.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="whatsapp-sender">Sender</Label>
                  <Select value={sender || undefined} onValueChange={setSender}>
                    <SelectTrigger id="whatsapp-sender" className="mt-1.5">
                      <SelectValue placeholder="Choose a sender" />
                    </SelectTrigger>
                    <SelectContent>
                      {config.senders.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="whatsapp-template">Template</Label>
                  <Select
                    value={template || undefined}
                    onValueChange={setTemplate}
                  >
                    <SelectTrigger id="whatsapp-template" className="mt-1.5">
                      <SelectValue placeholder="Choose a template" />
                    </SelectTrigger>
                    <SelectContent>
                      {config.templates.map((item) => (
                        <SelectItem key={item.key} value={item.key}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {selectedTemplate && (
                <div className="mt-4 space-y-3">
                  {(selectedTemplate.variables || []).map((variable) => (
                    <div key={variable.key}>
                      <Label htmlFor={`var-${variable.key}`}>
                        {variable.label}
                      </Label>
                      <Input
                        id={`var-${variable.key}`}
                        value={variables[variable.key] || ""}
                        onChange={(event) =>
                          setVariables((current) => ({
                            ...current,
                            [variable.key]: event.target.value,
                          }))
                        }
                        placeholder={variable.label}
                        className="mt-1.5"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </Card>

        <Card className="h-fit p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-green-600" />
            <h2 className="text-sm font-bold text-slate-900">Ready to send</h2>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Recipient</dt>
              <dd className="font-semibold text-slate-800">
                {selectedRecipient?.name || selectedRecipient?.email || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Number</dt>
              <dd className="font-semibold text-slate-800">
                {recipientPhone || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Sender</dt>
              <dd className="font-semibold text-slate-800">
                {config.senders.find((item) => item.id === sender)?.label || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Template</dt>
              <dd className="font-semibold text-slate-800">
                {selectedTemplate?.label || "—"}
              </dd>
            </div>
          </dl>

          <Button
            type="button"
            className="mt-6 w-full"
            disabled={sending || !recipientId || !sender || !template}
            onClick={handleSend}
          >
            {sending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-1.5 h-4 w-4" />
            )}
            {sending ? "Sending..." : "Send WhatsApp message"}
          </Button>

          <p className="mt-3 text-xs leading-5 text-slate-500">
            Delivery uses the shared Hexatech WhatsApp template API (the same
            account as the welcome message), not the login OTP hook. Every
            attempt is logged below and in the activity log.
          </p>
        </Card>
      </div>

      <Card className="mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Delivery history</h2>
            <p className="mt-1 text-xs text-slate-500">
              Latest 50 messages. Status updates as the WhatsApp hook reports
              delivery.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={historyLoading}
            onClick={() => loadHistory({ silent: false })}
          >
            <RefreshCw
              className={`mr-1.5 h-4 w-4 ${historyLoading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 pr-3 font-semibold">Recipient</th>
                <th className="py-2 pr-3 font-semibold">Template</th>
                <th className="py-2 pr-3 font-semibold">Sender</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Sent</th>
                <th className="py-2 pr-3 font-semibold">Delivered</th>
                <th className="py-2 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => {
                const meta = STATUS_META[item.status] || STATUS_META.pending;
                const StatusIcon = meta.icon;

                const details = item.error
                  ? item.error
                  : Object.entries(item.variables || {})
                      .map(([key, value]) => `${key}: ${value}`)
                      .join(" · ");

                return (
                  <tr key={item.id} className="border-b last:border-0">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-800">
                        {item.recipientLabel || item.phone}
                      </p>
                      <p className="text-xs text-slate-500">{item.phone}</p>
                    </td>
                    <td className="py-3 pr-3 text-slate-700">{item.template}</td>
                    <td className="py-3 pr-3 text-slate-700">{item.sender}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.className}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {formatDate(item.sentAt)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-slate-600">
                      {formatDate(item.deliveredAt)}
                    </td>
                    <td className="py-3 text-xs text-slate-500">{details || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!history.length && (
            <p className="py-8 text-center text-sm text-slate-500">
              No messages sent yet.
            </p>
          )}
        </div>
      </Card>
    </main>
  );
}
