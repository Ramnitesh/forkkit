"use client";

/* The advertisement image of a campaign, as it is shown and as it is shared. */

import { CalendarDays } from "lucide-react";
import { formatValidDate, getCampaignEmoji, getCampaignGreeting, getCampaignTitle } from "./occasions";

export function Advertisement({
  campaign,
  hidden = false,
  previewRefs,
  businessName,
  logo,
  primaryColor,
  accentColor,
  storefrontUrl,
}) {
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
      className={`relative mx-auto w-full overflow-hidden bg-card ${ hidden ? "pointer-events-none absolute -left-[99999px] top-0" : "" }`}
      style={{
        maxWidth: "520px",
        aspectRatio: "4 / 5",
        borderRadius: "clamp(16px, 5.4vw, 28px)",
        boxSizing: "border-box",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      {/* TOP GRADIENT */}
      <div
        className="absolute inset-x-0 top-0"
        style={{
          height: "1.2%",
          background: `linear-gradient(90deg, ${primaryColor}, ${accentColor})`,
        }}
      />

      {/* BACKGROUND DECORATIONS */}
      <div
        className="absolute rounded-full opacity-10"
        style={{
          right: "-18%",
          top: "-14%",
          width: "52%",
          aspectRatio: "1",
          backgroundColor: accentColor,
        }}
      />

      <div
        className="absolute rounded-full opacity-10"
        style={{
          left: "-22%",
          bottom: "-17%",
          width: "60%",
          aspectRatio: "1",
          backgroundColor: primaryColor,
        }}
      />

      {/* CONTENT */}
      <div
        className="relative flex h-full w-full flex-col"
        style={{
          paddingLeft: "7%",
          paddingRight: "7%",
          paddingTop: "7%",
          paddingBottom: "5%",
          boxSizing: "border-box",
        }}
      >
        {/* HEADER */}
        <div
          className="flex shrink-0 items-center justify-between"
          style={{
            gap: "3%",
          }}
        >
          <div
            className="flex min-w-0 items-center"
            style={{
              gap: "3%",
              flex: 1,
              minWidth: 0,
            }}
          >
            {logo ? (
              <img
                src={logo}
                alt={businessName}
                crossOrigin="anonymous"
                className="shrink-0 object-cover"
                style={{
                  width: "13%",
                  aspectRatio: "1",
                  borderRadius: "clamp(8px, 3vw, 18px)",
                }}
              />
            ) : (
              <div
                className="flex shrink-0 items-center justify-center font-bold text-white"
                style={{
                  width: "13%",
                  aspectRatio: "1",
                  borderRadius: "clamp(8px, 3vw, 18px)",
                  backgroundColor: primaryColor,
                  fontSize: "clamp(16px, 5vw, 30px)",
                }}
              >
                {businessName.charAt(0).toUpperCase()}
              </div>
            )}

            <div
              className="min-w-0"
              style={{
                flex: 1,
              }}
            >
              <div
                className="truncate font-bold text-foreground"
                style={{
                  fontSize: "clamp(12px, 3.1vw, 20px)",
                  lineHeight: "1.15",
                }}
              >
                {businessName}
              </div>

              <div
                className="text-muted-foreground"
                style={{
                  marginTop: "2%",
                  fontSize: "clamp(7px, 2vw, 12px)",
                  lineHeight: "1.2",
                }}
              >
                Special offer for you!
              </div>
            </div>
          </div>

          <div
            className="flex shrink-0 items-center justify-center rounded-full"
            style={{
              width: "11%",
              aspectRatio: "1",
              backgroundColor: `${accentColor}18`,
              fontSize: "clamp(14px, 4vw, 25px)",
            }}
          >
            {emoji}
          </div>
        </div>

        {/* MAIN MESSAGE */}
        <div
          className="shrink-0 text-center"
          style={{
            marginTop: "7%",
          }}
        >
          <div
            className="font-bold uppercase"
            style={{
              color: accentColor,
              fontSize: "clamp(7px, 1.9vw, 12px)",
              lineHeight: "1.2",
              letterSpacing: "0.2em",
            }}
          >
            {title}
          </div>

          <h2
            className="font-black"
            style={{
              marginTop: "2.5%",
              marginBottom: 0,
              color: primaryColor,
              fontSize: "clamp(20px, 6.3vw, 34px)",
              lineHeight: "1.04",
              letterSpacing: "-0.025em",
              overflowWrap: "break-word",
              wordBreak: "break-word",
            }}
          >
            {greeting}
          </h2>

          <p
            className="mx-auto text-muted-foreground"
            style={{
              marginTop: "3%",
              marginBottom: 0,
              maxWidth: "96%",
              fontSize: "clamp(9px, 2.8vw, 15px)",
              lineHeight: "1.35",
              overflowWrap: "break-word",
              wordBreak: "break-word",
            }}
          >
            {campaign.message}
          </p>
        </div>

        {/* OFFER */}
        <div
          className="relative shrink-0 overflow-hidden text-center"
          style={{
            marginTop: "6%",
            borderRadius: "clamp(12px, 4vw, 22px)",
            paddingLeft: "5%",
            paddingRight: "5%",
            paddingTop: "5%",
            paddingBottom: "5%",
            background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
            boxSizing: "border-box",
          }}
        >
          <div
            className="font-bold uppercase text-white/75"
            style={{
              fontSize: "clamp(6px, 1.8vw, 10px)",
              lineHeight: "1.2",
              letterSpacing: "0.2em",
            }}
          >
            Special Offer
          </div>

          <div
            className="font-black text-white"
            style={{
              marginTop: "2%",
              fontSize: "clamp(26px, 8vw, 42px)",
              lineHeight: "0.95",
              overflowWrap: "break-word",
              wordBreak: "break-word",
            }}
          >
            {campaign.offer}
          </div>
        </div>

        {/* VALID UNTIL */}
        {campaign.validUntil && (
          <div
            className="flex shrink-0 items-center justify-center text-muted-foreground"
            style={{
              marginTop: "3.5%",
              gap: "1.5%",
              fontSize: "clamp(7px, 2vw, 11px)",
              lineHeight: "1.25",
            }}
          >
            <CalendarDays
              style={{
                width: "clamp(11px, 3vw, 16px)",
                height: "clamp(11px, 3vw, 16px)",
                flexShrink: 0,
              }}
            />

            <span>Valid until {formatValidDate(campaign.validUntil)}</span>
          </div>
        )}

        {/* ORDER ONLINE */}
        <div
          className="shrink-0 rounded-2xl"
          style={{
            marginTop: "4%",
            paddingLeft: "5%",
            paddingRight: "5%",
            paddingTop: "3.5%",
            paddingBottom: "3.5%",
            backgroundColor: `${primaryColor}08`,
            boxSizing: "border-box",
          }}
        >
          <div
            className="text-center font-bold uppercase text-muted-foreground"
            style={{
              fontSize: "clamp(6px, 1.7vw, 10px)",
              lineHeight: "1.2",
              letterSpacing: "0.18em",
            }}
          >
            Order Online
          </div>

          <div
            className="mt-1 text-center font-bold"
            style={{
              color: primaryColor,
              fontSize: "clamp(8px, 2.2vw, 12px)",
              lineHeight: "1.25",
              overflowWrap: "anywhere",
              wordBreak: "break-word",
            }}
          >
            {storefrontUrl}
          </div>
        </div>

        {/* FOOTER */}
        <div
          className="shrink-0 text-center font-medium text-muted-foreground"
          style={{
            marginTop: "auto",
            paddingTop: "3%",
            fontSize: "clamp(6px, 1.8vw, 10px)",
            lineHeight: "1.2",
          }}
        >
          Share this offer with your friends and family
        </div>
      </div>
    </div>
  );
}
