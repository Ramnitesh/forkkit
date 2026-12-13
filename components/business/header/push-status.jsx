"use client";

export default function PushStatus({ push }) {
  const {
    pushState,
    pushPublicKey,
    setPushPromptOpen,
    sendPushTest,
    pushBusy,
    pushTestMessage,
  } = push;

  return (
    <>
      {pushState !== "enabled" && (
        <div className="flex items-center justify-between gap-3 border-b border-neutral-100 bg-violet-50/70 px-4 py-2.5">
          <p className="text-[11px] leading-snug text-violet-900">
            {pushState === "unconfigured"
              ? "Background notifications need server push setup."
              : pushState === "denied"
                ? "Notifications are blocked. Allow them in browser or device settings."
                : pushState === "unsupported"
                  ? "Background alerts are unsupported here. On iPhone, use the Home Screen app on iOS 16.4+."
                  : "Turn on alerts to hear new orders and bookings as they arrive."}
          </p>
          {pushState === "default" && pushPublicKey && (
            <button
              type="button"
              onClick={() => setPushPromptOpen(true)}
              className="shrink-0 rounded-md bg-primary px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-violet-700"
            >
              Enable
            </button>
          )}
        </div>
      )}

      {pushState === "enabled" && (
        <div className="border-b border-neutral-100 px-4 py-2.5">
          <button
            type="button"
            onClick={sendPushTest}
            disabled={pushBusy}
            className="text-xs font-semibold disabled:opacity-60 border border-input bg-secondary text-secondary-foreground hover:bg-secondary/80"
          >
            {pushBusy ? "Sending test…" : "Send test notification"}
          </button>
          <p
            role="status"
            className="mt-1 text-[11px] text-neutral-500"
          >
            {pushTestMessage ||
              "A test-only alert will arrive in about 12 seconds. No order or regular notification is created."}
          </p>
        </div>
      )}
    </>
  );
}
