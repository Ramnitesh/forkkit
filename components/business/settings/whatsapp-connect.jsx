"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { WhatsAppIcon } from "@/components/landing/whatsapp-support-button";
import StatusBadge from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FB_ORIGINS = ["https://www.facebook.com", "https://web.facebook.com"];
const FINISH_EVENTS = ["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"];

const STATUS_BADGES = {
  connected: { tone: "success", label: "Connected" },
  pending: { tone: "info", label: "Connecting…" },
  action_required: { tone: "warning", label: "Needs attention" },
  failed: { tone: "danger", label: "Failed" },
  disconnected: { tone: "neutral", label: "Not connected" },
};

const READINESS_NOTES = {
  templates_pending: "Message templates are waiting for WhatsApp approval.",
  billing_required: "WhatsApp needs a payment method on your WhatsApp Business account.",
  restricted: "WhatsApp has restricted this account.",
};

async function whatsappRequest(path = "", options = {}) {
  const res = await fetch(`/api/business/whatsapp${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("indocia-token")}`,
    },
  });

  const payload = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(payload.error || "Request failed");

  return payload;
}

function loadFacebookSdk({ appId, graphApiVersion }) {
  return new Promise((resolve, reject) => {
    const init = () => {
      window.FB.init({ appId, version: graphApiVersion, xfbml: false, cookie: true });
      resolve(window.FB);
    };

    if (window.FB) return init();

    window.fbAsyncInit = init;

    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.onerror = () => reject(new Error("Could not load Facebook"));
    document.body.appendChild(script);
  });
}

const TEMPLATE_TONES = {
  approved: "success",
  pending: "warning",
  rejected: "danger",
  sync_failed: "danger",
  paused: "warning",
  disabled: "danger",
};

const RECONCILE_TRIES = 4;
const RECONCILE_WAIT_MS = 3000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Connect the business's own WhatsApp number through Meta Embedded Signup. */
export function WhatsappConnect() {
  const [state, setState] = useState({ loading: true });
  const [busy, setBusy] = useState(false);
  const [templates, setTemplates] = useState(null);
  const [testPhone, setTestPhone] = useState("");
  const mountedRef = useRef(true);
  const sessionRef = useRef(null);
  const codeRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setState(await whatsappRequest());
    } catch (e) {
      setState({ loading: false, error: e.message });
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  /*
   * A signup can land on a transient failure and sit on "pending". After the
   * popup finishes, ask the platform to finish it (reconcile is idempotent)
   * a few times rather than leaving "Connecting…" on screen.
   */
  async function settle(connection) {
    let current = connection;

    for (let i = 0; i < RECONCILE_TRIES && current?.status === "pending"; i++) {
      await wait(RECONCILE_WAIT_MS);
      if (!mountedRef.current) return;

      try {
        const { data } = await whatsappRequest("/reconcile", { method: "POST" });
        current = data;
        setState({ configured: true, connection: data });
      } catch {
        /* Try again; the Retry button is the fallback. */
      }
    }

    if (current?.status === "connected") toast.success("WhatsApp connected");
  }

  /* Capture the session event (phone_number_id etc.) the popup posts. */
  useEffect(() => {
    const onMessage = (event) => {
      if (!FB_ORIGINS.includes(event.origin)) return;

      try {
        const data = JSON.parse(event.data);

        if (data.type === "WA_EMBEDDED_SIGNUP" && FINISH_EVENTS.includes(data.event)) {
          sessionRef.current = data;
          submitWhenReady();
        }
      } catch {}
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });

  /* The code and the session event arrive in either order; send on both. */
  async function submitWhenReady() {
    const code = codeRef.current;
    const sessionInfo = sessionRef.current;

    if (!code || !sessionInfo) return;

    codeRef.current = null;
    sessionRef.current = null;

    try {
      const { data } = await whatsappRequest("/signup", {
        method: "POST",
        body: JSON.stringify({ code, sessionInfo }),
      });

      setState({ configured: true, connection: data });

      if (data?.status === "pending") {
        await settle(data);
      } else {
        toast.success("WhatsApp connected");
      }
    } catch (e) {
      /* The signup call may have reached the platform; check where it got to. */
      const latest = await whatsappRequest().catch(() => null);

      if (latest?.connection?.status === "pending") {
        setState(latest);
        await settle(latest.connection);
      } else {
        toast.error(e.message);
        load();
      }
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  /* coexistence keeps the number usable in the WhatsApp Business app. */
  const connect = async (coexistence = false) => {
    setBusy(true);
    codeRef.current = null;
    sessionRef.current = null;

    try {
      const { data: config } = await whatsappRequest("/config");
      await whatsappRequest("/connect", { method: "POST" });
      const FB = await loadFacebookSdk(config);

      FB.login(
        (response) => {
          const code = response?.authResponse?.code;

          if (!code) {
            setBusy(false); /* closed the popup */
            return;
          }

          codeRef.current = code;
          submitWhenReady();
        },
        {
          config_id: config.configurationId,
          response_type: "code",
          override_default_response_type: true,
          extras: {
            setup: {},
            sessionInfoVersion: "3",
            ...(coexistence ? { featureType: "whatsapp_business_app_onboarding" } : {}),
          },
        },
      );
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  /* Sync with Meta, then show where each template stands. */
  const checkTemplates = async () => {
    setBusy(true);

    try {
      const { data } = await whatsappRequest("/sync", { method: "POST" });
      setTemplates(Array.isArray(data) ? data : []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);

    try {
      await whatsappRequest("/test", {
        method: "POST",
        body: JSON.stringify({ to: testPhone }),
      });
      toast.success("Test message sent. Check that phone's WhatsApp.");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const act = async (path, options, done) => {
    setBusy(true);

    try {
      await whatsappRequest(path, options);
      if (done) toast.success(done);
      await load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const connection = state.connection;
  const rawStatus = connection?.status || "disconnected";
  const signupState = connection?.signupState || null;
  const pending = rawStatus === "pending";
  /* Pending with no signup yet is not connecting: offer Connect again. */
  const status = pending && !signupState ? "disconnected" : rawStatus;
  const stuck = ["failed", "exchange_uncertain"].includes(signupState);
  /* Connecting only while the platform is actually working on a signup. */
  const connecting = pending && signupState && !stuck;
  const badge = STATUS_BADGES[connecting ? "pending" : status === "pending" ? "failed" : status] || STATUS_BADGES.disconnected;

  return (
    <Card className="p-4 shadow-none sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <WhatsAppIcon className="h-5 w-5 shrink-0 text-success" />
          WhatsApp for your customers
        </h3>

        {!state.loading && state.configured && (
          <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
        )}
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        Connect your own WhatsApp Business number to send order updates to customers from it.
      </p>

      {state.loading ? (
        <p className="mt-3 text-xs text-muted-foreground">Loading…</p>
      ) : state.error ? (
        <p className="mt-3 text-xs text-danger">{state.error}</p>
      ) : !state.configured ? (
        <p className="mt-3 text-xs text-muted-foreground">
          WhatsApp is not available yet. Please check back soon.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {connection?.maskedPhoneNumber && (
            <p className="text-sm">
              {connection.phoneDisplayName ? `${connection.phoneDisplayName} · ` : ""}
              {connection.maskedPhoneNumber}
            </p>
          )}

          {status === "connected" && READINESS_NOTES[connection.readiness] && (
            <p className="text-xs text-muted-foreground">{READINESS_NOTES[connection.readiness]}</p>
          )}

          {status === "connected" && ["YELLOW", "RED"].includes(connection.qualityRating) && (
            <p className="text-xs text-warning">
              Your WhatsApp quality rating is {connection.qualityRating.toLowerCase()}. Fewer
              customers should be blocking or reporting your messages.
            </p>
          )}

          {["disconnected", "failed"].includes(status) && (
            <p className="text-xs text-muted-foreground">
              The second option keeps your number working in the WhatsApp Business app too.
            </p>
          )}

          {connection?.isOnBizApp && status === "connected" && (
            <p className="text-xs text-muted-foreground">
              This number is also active in the WhatsApp Business app.
            </p>
          )}

          {status === "connected" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Send a test message</Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  className="h-9 max-w-[220px]"
                  type="tel"
                  inputMode="tel"
                  placeholder="+91 98765 43210"
                  value={testPhone}
                  disabled={busy}
                  onChange={(e) => setTestPhone(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={busy || testPhone.trim().length < 5}
                  onClick={sendTest}
                >
                  Send test message
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Sends the order update template from your number. It must be approved first.
              </p>
            </div>
          )}

          {templates && (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {templates.length === 0 && (
                <li className="px-3 py-2 text-xs text-muted-foreground">No templates found.</li>
              )}
              {templates.map((template) => (
                <li
                  key={`${template.name}-${template.language}`}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="min-w-0 truncate text-xs">
                    {template.name} <span className="text-muted-foreground">({template.language})</span>
                  </span>
                  <StatusBadge tone={TEMPLATE_TONES[template.status] || "neutral"}>
                    {String(template.status || "unknown").replace(/_/g, " ")}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}

          {state.stale && (
            <p className="text-xs text-muted-foreground">Showing the last known status.</p>
          )}

          <div className="flex flex-wrap gap-2">
            {(["disconnected", "failed"].includes(status) || (pending && stuck)) && (
              <>
                <Button size="sm" disabled={busy} onClick={() => connect(false)}>
                  {busy ? "Connecting…" : "Connect WhatsApp"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => connect(true)}
                >
                  Use my WhatsApp Business app number
                </Button>
              </>
            )}

            {(stuck || ["pending", "failed"].includes(status)) && connection?.requiredAction && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => act("/reconcile", { method: "POST" }, "Retrying")}
              >
                Retry
              </Button>
            )}

            {status === "connected" && (
              <Button size="sm" variant="outline" disabled={busy} onClick={checkTemplates}>
                Check templates
              </Button>
            )}

            {["connected", "action_required"].includes(status) && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Disconnect WhatsApp? Customer messages will stop.")) {
                    act("", { method: "DELETE" }, "WhatsApp disconnected");
                  }
                }}
              >
                Disconnect
              </Button>
            )}
          </div>

          {status === "action_required" && (
            <p className="text-xs text-muted-foreground">
              Disconnect, then connect again to fix this.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
