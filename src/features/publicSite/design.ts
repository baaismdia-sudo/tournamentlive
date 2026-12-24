import type { SiteTheme } from "./hooks/useTournamentSite";

export type PresetId = "elite" | "classic" | "arena" | "minimal";
export type DesignOptions = {
  preset?: PresetId;
  card_style?: "rounded" | "sharp" | "soft";
  hero_style?: "split" | "banner" | "compact";
  nav_style?: "tabs" | "inline";
  banner_url?: string;
  background_color?: string;
  page_layout?: "matchday"|"editorial"|"compact";
  content_width?: "standard"|"wide";
};
export const PRESETS = [
  { id: "elite", name: "Elite Sports", description: "Stadium-inspired · dark", primary: "#B8F34A", secondary: "#145D4A", accent: "#44D7AC", mode: "dark", layout: "classic", card_style: "rounded", hero_style: "split", nav_style: "tabs" },
  { id: "classic", name: "Classic League", description: "Editorial · light", primary: "#1747A6", secondary: "#12305C", accent: "#DAA249", mode: "light", layout: "classic", card_style: "soft", hero_style: "banner", nav_style: "tabs" },
  { id: "arena", name: "Arena", description: "High energy · dark", primary: "#FB714D", secondary: "#6024A9", accent: "#FFD069", mode: "dark", layout: "modern", card_style: "sharp", hero_style: "banner", nav_style: "inline" },
  { id: "minimal", name: "Minimal Pro", description: "Clean and focused · light", primary: "#0F766E", secondary: "#344758", accent: "#0D9488", mode: "light", layout: "minimal", card_style: "soft", hero_style: "compact", nav_style: "inline" },
] as const;
export function safeImageUrl(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}
export function getDesign(theme?: Partial<SiteTheme> | null) {
  const saved = theme?.design_options ?? {};
  const preset = PRESETS.find(p => p.id === saved.preset) ?? PRESETS.find(p => p.id === (theme?.layout_variant === "minimal" ? "minimal" : theme?.layout_variant === "modern" ? "arena" : "elite"))!;
  return {
    preset: preset.id,
    card_style: ["rounded","sharp","soft"].includes(saved.card_style ?? "") ? saved.card_style! : preset.card_style,
    hero_style: ["split","banner","compact"].includes(saved.hero_style ?? "") ? saved.hero_style! : preset.hero_style,
    nav_style: ["tabs","inline"].includes(saved.nav_style ?? "") ? saved.nav_style! : preset.nav_style,
    page_layout: ["matchday","editorial","compact"].includes(saved.page_layout??"") ? saved.page_layout! : preset.id==="minimal"?"compact":preset.id==="classic"?"editorial":"matchday",
    content_width: saved.content_width==="wide"?"wide":"standard",
    banner_url: safeImageUrl(saved.banner_url) ?? "",
    background_color: /^#[0-9a-f]{6}$/i.test(saved.background_color ?? "") ? saved.background_color! : "",
  };
}
export function presetTheme(id: PresetId): SiteTheme {
  const p = PRESETS.find(p => p.id === id)!;
  return {
    primary_color: p.primary, secondary_color: p.secondary, accent_color: p.accent, font_heading: "Space Grotesk", font_body: "Inter", dark_mode_enabled: true, layout_variant: p.layout, theme_mode: p.mode,
    design_options: { preset: p.id, card_style: p.card_style, hero_style: p.hero_style, nav_style: p.nav_style, page_layout:p.id==="minimal"?"compact":p.id==="classic"?"editorial":"matchday",content_width:"standard", banner_url: "", background_color: "" }
  };
}
export const SECTION_LABELS: Record<string, string> = {
  hero: "Hero banner", quick_stats: "Tournament overview", live_matches: "Live scores", upcoming_matches: "Upcoming fixtures",
  standings: "Standings", latest_results: "Latest results", featured_teams: "Teams", leaders: "Player leaders",
  featured_players: "Players", rounds: "Tournament rounds", news: "Latest news", gallery: "Gallery", sponsors: "Sponsors", streams: "Live streams",
};
export type HomepageSection = { key: string; visible: boolean };
export const DEFAULT_SECTIONS = Object.keys(SECTION_LABELS).map(key => ({ key, visible: true }));
export function resolveSections(value: unknown): HomepageSection[] {
  if (!Array.isArray(value) || !value.length) return DEFAULT_SECTIONS.map(s => ({...s}));
  const oldDefault = ["hero","quick_stats","live_matches","upcoming_matches","latest_results","featured_teams","featured_players","sponsors","news","gallery"];
  if(value.length===oldDefault.length && value.every((s,i)=>s?.key===oldDefault[i]&&s.visible===true)) return DEFAULT_SECTIONS.map(s=>({...s}));
  const seen = new Set<string>();
  const rows: HomepageSection[] = [];
  for (const item of value) {
    if (!item || typeof item.key !== "string" || !Object.prototype.hasOwnProperty.call(SECTION_LABELS, item.key) || seen.has(item.key)) continue;
    seen.add(item.key); rows.push({key:item.key, visible:item.visible !== false});
  }
  return [...rows, ...DEFAULT_SECTIONS.filter(s => !seen.has(s.key)).map(s=>({...s}))];
}

export function isTournamentArchive(t:{status:string;rental_ends_at?:string|null},now=Date.now()){return t.status==="archived"||Boolean(t.rental_ends_at&&new Date(t.rental_ends_at).getTime()<=now);}
