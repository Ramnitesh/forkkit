/**
 * Single source of truth for app brand colors.
 * Change values here to update brand colors across the app.
 *
 * - `cssVars`: HSL values (without hsl()) used by Tailwind/CSS variables.
 * - `pos`: fixed POS palette tokens (hex) used by Tailwind `pos.*` utilities.
 * - `headerBackground`: white app/dashboard header and its system chrome.
 * - `siteHeaderBackground`: dark marketing website header and its system chrome.
 * Brand palette: orange and rose red (rose dominant).
 */
const brandTheme = {
  headerBackground: "#FFFFFF",
  siteHeaderBackground: "#0A0A0A",
  cssVars: {
    light: {
      "--primary": "346.8 77.2% 49.8%",
      "--primary-foreground": "355.7 100% 97.3%",
      "--ring": "346.8 77.2% 49.8%",
      "--chart-1": "346.8 77.2% 49.8%",
      "--chart-2": "24.6 95% 53.1%",
      "--chart-3": "346.8 77.2% 49.8%",
      "--sidebar-primary": "346.8 77.2% 49.8%",
      "--sidebar-primary-foreground": "355.7 100% 97.3%",
      "--sidebar-ring": "346.8 77.2% 49.8%",
      "--brand-1": "346.8 77.2% 49.8%",
      "--brand-2": "24.6 95% 53.1%",
      "--brand-gradient": "linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)",
      "--success": "142 71% 45%",
      "--success-foreground": "0 0% 100%",
      "--success-surface": "142 76% 96%",
      "--warning": "38 92% 50%",
      "--warning-foreground": "26 83% 14%",
      "--warning-surface": "48 96% 96%",
      "--danger": "0 84.2% 60.2%",
      "--danger-foreground": "210 40% 98%",
      "--danger-surface": "0 86% 97%",
      "--info": "217 91% 60%",
      "--info-foreground": "0 0% 100%",
      "--info-surface": "214 95% 97%",
      "--whatsapp": "142 69% 58%",
      "--whatsapp-foreground": "0 0% 100%",
    },
    dark: {
      "--primary": "346.8 77.2% 49.8%",
      "--primary-foreground": "355.7 100% 97.3%",
      "--ring": "346.8 77.2% 49.8%",
      "--chart-1": "346.8 77.2% 49.8%",
      "--chart-2": "24.6 95% 53.1%",
      "--chart-3": "346.8 77.2% 49.8%",
      "--sidebar-primary": "346.8 77.2% 49.8%",
      "--sidebar-primary-foreground": "355.7 100% 97.3%",
      "--sidebar-ring": "346.8 77.2% 49.8%",
      "--brand-1": "346.8 77.2% 49.8%",
      "--brand-2": "24.6 95% 53.1%",
      "--brand-gradient": "linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)",
      "--success": "142 50% 35%",
      "--success-foreground": "0 0% 100%",
      "--success-surface": "142 30% 12%",
      "--warning": "38 92% 50%",
      "--warning-foreground": "48 96% 88%",
      "--warning-surface": "38 40% 14%",
      "--danger": "0 62.8% 30.6%",
      "--danger-foreground": "210 40% 98%",
      "--danger-surface": "0 40% 14%",
      "--info": "217 70% 45%",
      "--info-foreground": "0 0% 100%",
      "--info-surface": "217 40% 14%",
      "--whatsapp": "142 52% 42%",
      "--whatsapp-foreground": "0 0% 100%",
    },
  },
  pos: {
    primary: "#F43F5E",
    "primary-dark": "#E11D48",
    "brand-2": "#F97316",
    ink: "#111827",
    muted: "#64748B",
    canvas: "#F8FAFC",
    card: "#FFFFFF",
    line: "#E2E8F0",
    success: "#16A34A",
  },
};

module.exports = brandTheme;
module.exports.brandTheme = brandTheme;
