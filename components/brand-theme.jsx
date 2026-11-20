import brandTheme from "@/lib/brand-theme";

function varsToCss(selector, vars) {
  const body = Object.entries(vars)
    .map(([key, value]) => `${key}: ${value};`)
    .join(" ");
  return `${selector} { ${body} }`;
}

/**
 * Global brand theme component.
 * Renders CSS variables from `lib/brand-theme.js` so changing colors in one
 * place updates the whole app. Include once in the root layout.
 */
export function BrandTheme() {
  const brandCss = `
    .bg-primary { background-color: transparent !important; background: var(--brand-gradient, linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)) !important; }
    .hover\\:bg-primary:hover { background-color: transparent !important; background: var(--brand-gradient, linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)) !important; }
    .hover\\:bg-primary\\/90:hover { background-color: transparent !important; background: var(--brand-gradient, linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)) !important; filter: brightness(0.93); }
    .hover\\:bg-primary\\/80:hover { background-color: transparent !important; background: var(--brand-gradient, linear-gradient(135deg, #F43F5E 0%, #F43F5E 60%, #F97316 100%)) !important; filter: brightness(0.88); }
    .bg-primary\\/5 { background-color: transparent !important; background: linear-gradient(135deg, hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.05), hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.04), hsl(var(--brand-2, 24.6 95% 53.1%) / 0.05)) !important; }
    .bg-primary\\/10 { background-color: transparent !important; background: linear-gradient(135deg, hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.1), hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.08), hsl(var(--brand-2, 24.6 95% 53.1%) / 0.1)) !important; }
    .bg-primary\\/20 { background-color: transparent !important; background: linear-gradient(135deg, hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.2), hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.16), hsl(var(--brand-2, 24.6 95% 53.1%) / 0.2)) !important; }
    .bg-primary\\/50 { background-color: transparent !important; background: linear-gradient(135deg, hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.5), hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0.4), hsl(var(--brand-2, 24.6 95% 53.1%) / 0.5)) !important; }
    .border-primary { border-color: hsl(var(--brand-1, 346.8 77.2% 49.8%)) !important; }
    .text-primary { color: hsl(var(--brand-1, 346.8 77.2% 49.8%)) !important; }
    .decoration-primary { text-decoration-color: hsl(var(--brand-1, 346.8 77.2% 49.8%)) !important; }
    .ring-primary { --tw-ring-color: hsl(var(--brand-1, 346.8 77.2% 49.8%)) !important; }
    .outline-primary { outline-color: hsl(var(--brand-1, 346.8 77.2% 49.8%)) !important; }
    .from-primary { --tw-gradient-from: hsl(var(--brand-1, 346.8 77.2% 49.8%)) var(--tw-gradient-from-position); --tw-gradient-to: hsl(var(--brand-1, 346.8 77.2% 49.8%) / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), var(--tw-gradient-to); }
    .via-primary { --tw-gradient-to: hsl(var(--brand-2, 24.6 95% 53.1%) / 0) var(--tw-gradient-to-position); --tw-gradient-stops: var(--tw-gradient-from), hsl(var(--brand-1, 346.8 77.2% 49.8%)) var(--tw-gradient-via-position), var(--tw-gradient-to); }
    .to-primary { --tw-gradient-to: hsl(var(--brand-2, 24.6 95% 53.1%)) var(--tw-gradient-to-position); }
  `;
  const css = [
    varsToCss(":root", brandTheme.cssVars.light),
    varsToCss(".dark", brandTheme.cssVars.dark),
    brandCss,
  ].join("\n");

  return <style id="brand-theme-vars" dangerouslySetInnerHTML={{ __html: css }} />;
}

export default BrandTheme;
