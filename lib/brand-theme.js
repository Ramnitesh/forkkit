/**
 * Single source of truth for app brand colors.
 * Change values here to update brand colors across the app.
 *
 * - `cssVars`: HSL values (without hsl()) used by Tailwind/CSS variables.
 * - `pos`: fixed POS palette tokens (hex) used by Tailwind `pos.*` utilities.
 * Brand palette: orange and rose red (rose dominant).
 */
const brandTheme = {
  headerBackground: "#FFFFFF",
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
