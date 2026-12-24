import { useEffect, useState, useMemo } from "react";
import { getDesign, PRESETS } from "../design";
import type { SiteTheme } from "./useTournamentSite";

const LIGHT_BASE = { background: "#F8FAFC", surface: "#FFFFFF", surfaceSecondary: "#F1F5F9", border: "#E2E8F0", heading: "#0F172A", text: "#475569", muted: "#64748B" };
const DARK_BASE = { background: "#0B0D12", surface: "#14171F", surfaceSecondary: "#1C202B", border: "#2A2F3B", heading: "#F8FAFC", text: "#CBD5E1", muted: "#94A3B8" };

/**
 * Pick black-ish or white text for a given fill colour by WCAG contrast, so a
 * button painted with ANY organizer-chosen primary colour stays readable
 * (organizers can choose very light or very dark brand colours).
 */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#FFFFFF";
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(parseInt(h.slice(0, 2), 16)) + 0.7152 * lin(parseInt(h.slice(2, 4), 16)) + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
  const contrastWhite = 1.05 / (L + 0.05);
  const contrastDark = (L + 0.05) / 0.055; // vs #0A0F1D (L≈0.005)
  return contrastWhite >= contrastDark ? "#FFFFFF" : "#0A0F1D";
}

/**
 * Per-tournament theming, scoped to the public site subtree only — this is
 * intentionally separate from the SaaS platform's ThemeContext (dashboard
 * dark mode) per the branding-separation rule: a viewer toggling dark mode
 * on a tournament site has no effect on (and no relation to) the platform
 * chrome, and vice versa.
 */
export function usePublicSiteTheme(theme: SiteTheme | null) {
  const [mode, setMode] = useState<"light" | "dark">("dark");

  useEffect(() => {
    if (!theme) { setMode("dark"); return; }
    if (theme.theme_mode === "light" || theme.theme_mode === "dark") setMode(theme.theme_mode);
    else setMode(theme.dark_mode_enabled ? "dark" : "light");
  }, [theme?.theme_mode, theme?.dark_mode_enabled]);

  // The Advanced Branding UI tells organizers fonts are "loaded from Google
  // Fonts automatically" — this makes that true. Without it, picking e.g.
  // "Poppins" saves correctly but the font file is never fetched, so the
  // browser silently falls back to a default font and the chosen font
  // never actually renders, even though everything else in the pipeline
  // (DB save, CSS var) is correct.
  useEffect(() => {
    const families = Array.from(new Set([theme?.font_heading, theme?.font_body].filter(f => f && !["Inter","Space Grotesk"].includes(f)))) as string[];
    if (families.length === 0) return;

    const linkId = "tournament-google-fonts";
    let link = document.getElementById(linkId) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    const query = families.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&");
    link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;

    return () => {
      // Left in place intentionally: removing it on unmount would cause a
      // flash of unstyled/fallback font when navigating between pages of
      // the same tournament site (each page mount/unmounts this hook).
    };
  }, [theme?.font_heading, theme?.font_body]);

  const cssVars = useMemo(() => getPublicThemeVars(theme, mode), [theme, mode]);

  return { mode, toggleMode: () => setMode((m) => (m === "light" ? "dark" : "light")), cssVars };
}

export function getPublicThemeVars(theme: SiteTheme | null, mode: "light" | "dark") {
    const base = mode === "dark" ? DARK_BASE : LIGHT_BASE;
    const design = getDesign(theme);
    const preset = PRESETS.find(p => p.id === design.preset)!;
    const primary = theme?.primary_color ?? preset.primary;
    const secondary = theme?.secondary_color ?? preset.secondary;
    const accent = theme?.accent_color ?? preset.accent;
    return {
      "--color-primary": primary,
      "--color-primary-hover": primary,
      "--color-on-primary": readableOn(primary),
      "--color-primary-ink": readableOn(primary) === (mode === "dark" ? "#FFFFFF" : "#0A0F1D") ? base.heading : primary,
      "--color-secondary": secondary,
      "--color-accent": accent,
      "--color-success": "#10B981",
      "--color-on-success": readableOn("#10B981"),
      "--color-warning": "#F59E0B",
      "--color-danger": "#EF4444",
      "--color-info": "#3B82F6",
      "--color-background": design.background_color ? (readableOn(design.background_color) === (mode === "dark" ? "#FFFFFF" : "#0A0F1D") ? design.background_color : `color-mix(in srgb, ${base.background} 85%, ${design.background_color})`) : base.background,
      "--color-surface": base.surface,
      "--color-surface-secondary": base.surfaceSecondary,
      "--color-border": base.border,
      "--color-heading": base.heading,
      "--color-text": base.text,
      "--color-muted": base.muted,
      "--gradient-brand": `linear-gradient(135deg, ${primary}, ${secondary})`,
      "--shadow-sm": "0 1px 2px rgba(15,23,42,0.06)",
      "--shadow-md": "0 4px 16px rgba(15,23,42,0.1)",
      "--shadow-lg": "0 12px 32px rgba(15,23,42,0.14)",
      "--color-brand": primary,
      "--color-surface-alt": base.surfaceSecondary,
      "--color-text-muted": base.muted,
      "--font-heading": theme?.font_heading === "Space Grotesk" || !theme?.font_heading ? `"Space Grotesk Variable", "Space Grotesk", sans-serif` : theme.font_heading === "Inter" ? `"Inter Variable", Inter, sans-serif` : `'${theme.font_heading}', sans-serif`,
      "--font-body": theme?.font_body === "Inter" || !theme?.font_body ? `"Inter Variable", Inter, sans-serif` : theme.font_body === "Space Grotesk" ? `"Space Grotesk Variable", "Space Grotesk", sans-serif` : `'${theme.font_body}', sans-serif`,
    } as React.CSSProperties;
}

