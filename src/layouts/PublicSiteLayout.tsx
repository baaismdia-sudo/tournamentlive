import { useState, useEffect, useRef } from "react";
import { Outlet, Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X, Sun, Moon, Search, Trophy, Radio } from "lucide-react";
import { useTournamentSite } from "../features/publicSite/hooks/useTournamentSite";
import { usePublicSiteTheme } from "../features/publicSite/hooks/usePublicSiteTheme";
import { PageLoader } from "../components/ui/LoadingSpinner";
import { ErrorState } from "../components/ui/ErrorState";
import { Seo } from "../components/seo/Seo";
import { FloatingWhatsAppButton } from "../pages/publicSite/ContactPage";
import { getDesign } from "../features/publicSite/design";
import "../features/publicSite/premium.css";
import { supabase } from "../lib/supabaseClient";

type NavigationLink = { label: string; to: string; external?: boolean };
const NAV_ITEMS = (slug: string): NavigationLink[] => [
  { label: "Home", to: `/tournament/${slug}` },
  { label: "Live Scores", to: `/tournament/${slug}/live` },
  { label: "Fixtures", to: `/tournament/${slug}/fixtures` },
  { label: "Results", to: `/tournament/${slug}/results` },
  { label: "Points Table", to: `/tournament/${slug}/points-table` },
  { label: "Teams", to: `/tournament/${slug}/teams` },
  { label: "Players", to: `/tournament/${slug}/players` },
  { label: "Statistics", to: `/tournament/${slug}/statistics` },
  { label: "Gallery", to: `/tournament/${slug}/gallery` },
  { label: "Sponsors", to: `/tournament/${slug}/sponsors` },
  { label: "News", to: `/tournament/${slug}/news` },
];

export default function PublicSiteLayout() {
  const { tournament, theme, siteSettings, seo, isLoading, notFound } = useTournamentSite();
  const { mode, toggleMode, cssVars } = usePublicSiteTheme(theme);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [contactPhone, setContactPhone] = useState<string | null>(null);
  const location = useLocation();
  const [customLinks, setCustomLinks] = useState<{ tournamentId: string; links: NavigationLink[] } | null>(null);
  const lastView = useRef("");
  const tournamentId = tournament?.id;

  useEffect(() => {
    if (!tournamentId || !tournament?.slug) return;
    let active = true;
    const slug = tournament.slug;
    async function loadLinks() {
      const { data: menu } = await supabase.from("navigation_menus").select("id").eq("tournament_id", tournamentId).order("created_at").limit(1).maybeSingle();
      if (!menu) { if (active) setCustomLinks({ tournamentId: tournamentId!, links: [] }); return; }
      const [items, pages] = await Promise.all([
        supabase.from("navigation_items").select("label,link_type,url,custom_page_id").eq("menu_id", menu.id).order("sort_order"),
        supabase.from("custom_pages").select("id,slug").eq("tournament_id", tournamentId).eq("is_published", true),
      ]);
      const links: NavigationLink[] = [];
      for (const item of items.data ?? []) {
        if (item.link_type === "custom_page") {
          const page = pages.data?.find(p => p.id === item.custom_page_id);
          if (page) links.push({ label: item.label, to: `/tournament/${slug}/page/${encodeURIComponent(page.slug)}` });
        } else if (item.link_type === "external" && item.url) {
          try { const url = new URL(item.url); if (url.protocol === "https:" || url.protocol === "http:") links.push({ label: item.label, to: url.href, external: true }); } catch { /* Invalid saved URL. */ }
        }
      }
      if (active) setCustomLinks({ tournamentId: tournamentId!, links });
    }
    void loadLinks();
    const timer = window.setInterval(loadLinks, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [tournamentId, tournament?.slug]);

  useEffect(() => {
    if (!tournamentId || isLoading || siteSettings?.maintenance_mode) return;
    const key = tournamentId + location.pathname;
    if (lastView.current === key) return;
    lastView.current = key;
    try {
      let session = sessionStorage.getItem("scorio-public-session");
      if (!session) { session = crypto.randomUUID(); sessionStorage.setItem("scorio-public-session", session); }
      void supabase.from("page_views").insert({ tournament_id: tournamentId, path: location.pathname.slice(0, 500), session_id: session, device: window.innerWidth < 768 ? "mobile" : "desktop" }).then(() => {});
    } catch { /* Analytics must never affect the public site. */ }
  }, [tournamentId, location.pathname, isLoading, siteSettings?.maintenance_mode]);

  useEffect(() => {
    if (!tournament) return;
    supabase.from("tournament_settings").select("contact_phone").eq("tournament_id", tournament.id).single().then(({ data }) => setContactPhone(data?.contact_phone ?? null));
  }, [tournament]);

  if (isLoading) return <PageLoader label="Loading tournament site..." />;
  if (notFound || !tournament) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <ErrorState title="Tournament not found" message="This tournament site doesn't exist or isn't published yet." />
      </div>
    );
  }

  if (siteSettings?.maintenance_mode) {
    return (
      <div style={cssVars} data-public-theme={mode} className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--color-background)] p-6 text-center">
        <p className="font-heading text-xl font-semibold text-[var(--color-heading)]">We'll be back shortly</p>
        <p className="text-sm text-[var(--color-muted)]">{tournament.name} is undergoing maintenance.</p>
      </div>
    );
  }

  const design = getDesign(theme);
  const navItems = NAV_ITEMS(tournament.slug).filter(item => (item.label !== "Sponsors" || siteSettings?.show_sponsors !== false) && (item.label !== "Gallery" || siteSettings?.show_gallery !== false) && (item.label !== "News" || siteSettings?.show_news !== false)).concat(customLinks?.tournamentId === tournament.id ? customLinks.links : []);
  return (
    <div style={cssVars} data-public-theme={mode} data-preset={design.preset} data-card-style={design.card_style} data-nav-style={design.nav_style} className="scorio-public min-h-screen bg-[var(--color-background)] font-body">
      <Seo
        title={seo?.meta_title ?? tournament.name}
        description={seo?.meta_description ?? tournament.description ?? `Live scores, fixtures, and results for ${tournament.name}`}
        path={location.pathname}
        imageUrl={seo?.og_image_url ?? tournament.cover_image_url ?? undefined}
      />

      <header className="sp-site-header sticky top-0 z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to={`/tournament/${tournament.slug}`} className="flex min-w-0 flex-1 items-center gap-3">
            {tournament.logo_url ? (
              <img src={tournament.logo_url} alt={tournament.name} className="h-11 w-11 shrink-0 rounded-lg object-contain" loading="lazy" />
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)]"><Trophy size={23}/></span>
            )}
            <span className="min-w-0"><span className="block truncate font-heading text-lg font-extrabold text-[var(--color-heading)]">{siteSettings?.site_title || tournament.name}</span><span className="block truncate text-[10px] font-semibold uppercase tracking-widest text-[var(--color-muted)]">{tournament.sport}{tournament.season ? ` · ${tournament.season}` : ""}</span></span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <Link to={`/tournament/${tournament.slug}/live`} className="sp-header-live hidden sm:flex"><Radio size={15}/> Live scores</Link>
            <Link to={`/tournament/${tournament.slug}/search`} aria-label="Search" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]">
              <Search size={18} />
            </Link>
            {theme?.dark_mode_enabled !== false && <button onClick={toggleMode} aria-label="Toggle dark mode" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]">
              {mode === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>}
            <button onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle menu" aria-expanded={mobileOpen} className="rounded-lg p-2 text-[var(--color-text)] lg:hidden">
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
          <nav className="sp-site-nav hidden w-full min-w-0 overflow-x-auto lg:flex">
            {navItems.map((item, index) => item.external ? (
              <a key={index} href={item.to} target="_blank" rel="noopener noreferrer" className="sp-nav-link">{item.label}</a>
            ) : (
              <NavLink
                key={index}
                to={item.to}
                end={item.to === `/tournament/${tournament.slug}`}
                className={({ isActive }) => `sp-nav-link ${isActive ? "sp-nav-active" : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        {mobileOpen && (
          <nav className="flex flex-col gap-1 border-t border-[var(--color-border)] px-4 py-3 lg:hidden">
            {navItems.map((item, index) => item.external ? (
              <a key={index} href={item.to} target="_blank" rel="noopener noreferrer" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-text)]">{item.label}</a>
            ) : (
              <Link key={index} to={item.to} onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]">
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet context={{ tournament, theme, siteSettings, seo }} />
      </main>

      <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-heading font-semibold text-[var(--color-heading)]">{tournament.name}</p>
              {siteSettings?.tagline && <p className="text-sm text-[var(--color-muted)]">{siteSettings.tagline}</p>}
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-[var(--color-muted)]">
              <Link to={`/tournament/${tournament.slug}/about`} className="hover:text-[var(--color-primary-ink)]">About</Link>
              <Link to={`/tournament/${tournament.slug}/contact`} className="hover:text-[var(--color-primary-ink)]">Contact</Link>
              <Link to={`/tournament/${tournament.slug}/privacy`} className="hover:text-[var(--color-primary-ink)]">Privacy</Link>
              <Link to={`/tournament/${tournament.slug}/terms`} className="hover:text-[var(--color-primary-ink)]">Terms</Link>
            </div>
          </div>
          <p className="mt-6 text-xs text-[var(--color-muted)]">{siteSettings?.footer_text ?? `© ${new Date().getFullYear()} ${tournament.name}. Powered by Scorio.`}</p>
        </div>
      </footer>

      {contactPhone && <FloatingWhatsAppButton phone={contactPhone} />}
    </div>
  );
}
