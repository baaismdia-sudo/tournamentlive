import {foregroundPolling} from "../lib/observability/foregroundPolling";
import {ErrorState} from "../components/ui/ErrorState";
import { useState, useEffect, useRef } from "react";
import { Outlet, Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X, Sun, Moon, Search, Trophy, Radio, Archive as ArchiveIcon } from "lucide-react";
import { useTournamentSite } from "../features/publicSite/hooks/useTournamentSite";
import { usePublicSiteTheme } from "../features/publicSite/hooks/usePublicSiteTheme";
import { PageLoader } from "../components/ui/LoadingSpinner";
import { Seo } from "../components/seo/Seo";
import { FloatingWhatsAppButton } from "../pages/publicSite/ContactPage";
import { getDesign, getStudio, getStudioNav, getFooterLinks, publicPageUrl, safeImageUrl, isTournamentArchive } from "../features/publicSite/design";
import "../features/publicSite/premium.css";
import { supabase } from "../lib/supabaseClient";

type NavigationLink = { label: string; to: string; external?: boolean };

export default function PublicSiteLayout() {
  const { tournament, theme, siteSettings, seo, isLoading, notFound, error, retry } = useTournamentSite();
  const { mode, toggleMode, cssVars } = usePublicSiteTheme(theme);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [contactPhone, setContactPhone] = useState<string | null>(null);
  const location = useLocation();
  const [customLinks, setCustomLinks] = useState<{ tournamentId: string; links: NavigationLink[] } | null>(null);
  const lastView = useRef("");
  const tournamentId = tournament?.id;
  const [siteFeatures,setSiteFeatures]=useState<{id:string;features:string[]|null}|null>(null);
  useEffect(()=>{if(!tournamentId)return;let active=true;const load=async()=>{const {data,error}=await supabase.rpc("public_site_features",{p_tournament_id:tournamentId});if(active&&!error)setSiteFeatures({id:tournamentId,features:Array.isArray(data)?data:null});};const stop=foregroundPolling(load,10000);return()=>{active=false;stop();};},[tournamentId]);
  const entitled=(feature:string)=>siteFeatures?.id!==tournamentId||siteFeatures?.features==null||siteFeatures.features.includes(feature);
  const whiteLabel=siteFeatures?.id===tournamentId&&siteFeatures?.features?.includes("white_label");
  const pageFeatures:Record<string,string>={"live":"live_scoring","fixtures":"fixtures","results":"results","points-table":"points_table","teams":"teams_players","players":"teams_players","statistics":"statistics","news":"news","gallery":"gallery","sponsors":"sponsors","page":"advanced_website_studio","downloads":"standard_downloads"};


  useEffect(() => {
    if (!tournamentId || !tournament?.slug) return;
    let active = true;
    const slug = tournament.slug;
    async function loadLinks() {
      const { data: menu,error:menuError } = await supabase.from("navigation_menus").select("id").eq("tournament_id", tournamentId).order("created_at").limit(1).maybeSingle();
      if(menuError)return;
      if (!menu) { if (active) setCustomLinks({ tournamentId: tournamentId!, links: [] }); return; }
      const [items, pages] = await Promise.all([
        supabase.from("navigation_items").select("label,link_type,url,custom_page_id").eq("menu_id", menu.id).order("sort_order"),
        supabase.from("custom_pages").select("id,slug").eq("tournament_id", tournamentId).eq("is_published", true),
      ]);
      if(items.error||pages.error)return;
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
    const stop=foregroundPolling(loadLinks,30000);
    return () => { active = false; stop(); };
  }, [tournamentId, tournament?.slug]);

  useEffect(() => {
    if (!tournamentId || isLoading || siteSettings?.maintenance_mode) return;
    // An embedded marketing demo is not an organic tournament visitor.
    if (window.self !== window.top) {
      try {
        const referrer = new URL(document.referrer);
        if (referrer.origin === window.location.origin && ["/", "/demo"].includes(referrer.pathname)) return;
      } catch { /* An unknown referrer is handled as a normal public visit. */ }
    }
    const key = tournamentId + location.pathname;
    if (lastView.current === key) return;
    lastView.current = key;
    try {
      let session = sessionStorage.getItem("scorio-public-session");
      if (!session) { session = crypto.randomUUID(); sessionStorage.setItem("scorio-public-session", session); }
      void supabase.rpc("record_public_page_view",{p_tournament_id:tournamentId,p_path:location.pathname.slice(0,500),p_session_id:session,p_device:window.innerWidth<768?"mobile":"desktop"}).then(() => {});
    } catch { /* Analytics must never affect the public site. */ }
  }, [tournamentId, location.pathname, isLoading, siteSettings?.maintenance_mode]);

  useEffect(() => {
    setContactPhone(null);if (!tournamentId) return;let active=true;
    const load=()=>supabase.from("tournament_settings").select("contact_phone").eq("tournament_id", tournamentId).maybeSingle().then(({data,error})=>{if(active&&!error)setContactPhone(data?.contact_phone??null);});
    const stop=foregroundPolling(load,30000);return()=>{active=false;stop();};
  }, [tournamentId]);

  const studio=getStudio(theme);
  const favicon=safeImageUrl(studio.favicon_url)||safeImageUrl(siteSettings?.favicon_url);
  useEffect(()=>{
    if(!favicon)return;
    const link=document.createElement("link");link.rel="icon";link.href=favicon;document.head.appendChild(link);
    return ()=>{link.remove();};
  },[favicon]);
  if (isLoading) return <PageLoader label="Loading tournament site..." />;
  if(error) return <div className="mx-auto max-w-md p-6"><ErrorState title="Tournament connection unavailable" message={error} onRetry={retry}/></div>;
  if (notFound || !tournament) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center"><Trophy className="mx-auto mb-4 text-[var(--color-primary-ink)]" size={44}/><h1 className="font-heading text-2xl font-bold">Tournament access unavailable</h1><p className="mt-3 text-sm text-[var(--color-muted)]">This site requires an active Scorio rental and publication, or it may be paused or unavailable. Contact the organizer for access.</p><Link to="/" className="mt-5 inline-block rounded-lg bg-[var(--color-primary)] px-4 py-2 font-semibold text-[var(--color-on-primary)]">Explore Scorio</Link></div>
      </div>
    );
  }

  if (!entitled("public_website")&&!isTournamentArchive(tournament)) return <div className="flex min-h-screen items-center justify-center p-6"><div className="max-w-md rounded-2xl border border-[var(--color-border)] p-6 text-center"><Trophy className="mx-auto mb-3" size={36}/><h1 className="font-heading text-xl font-bold">Tournament website unavailable</h1><p className="mt-2 text-sm text-[var(--color-muted)]">The current rental does not include a public website.</p></div></div>;
  if (siteSettings?.maintenance_mode && !isTournamentArchive(tournament)) {
    return (
      <div style={cssVars} data-public-theme={mode} className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--color-background)] p-6 text-center">
        <p className="font-heading text-xl font-semibold text-[var(--color-heading)]">We'll be back shortly</p>
        <p className="text-sm text-[var(--color-muted)]">{tournament.name} is undergoing maintenance.</p>
      </div>
    );
  }

  const design = getDesign(theme);
  const archived=isTournamentArchive(tournament);
  const logo=safeImageUrl(studio.logo_url)||tournament.logo_url;
  const navItems:NavigationLink[] = getStudioNav(theme).filter(item=>item.visible && (!pageFeatures[item.key]||entitled(pageFeatures[item.key])) && (item.key!=="sponsors"||siteSettings?.show_sponsors!==false)&&(item.key!=="gallery"||siteSettings?.show_gallery!==false)&&(item.key!=="news"||siteSettings?.show_news!==false)).map(item=>({label:item.label,to:publicPageUrl(tournament.slug,item.key)})).concat(customLinks?.tournamentId===tournament.id&&entitled("advanced_website_studio")?customLinks.links:[]);
  const footerLinks=getFooterLinks(theme);
  const footerGroup=(keys:string[])=>navItems.filter(i=>!i.external&&keys.some(key=>i.to===publicPageUrl(tournament.slug,key)));
  return (
    <div style={cssVars} data-public-theme={mode} data-preset={design.preset} data-layout={design.page_layout} data-width={design.content_width} data-card-style={design.card_style} data-nav-style={design.nav_style} className="scorio-public min-h-screen bg-[var(--color-background)] font-body">
      <Seo
        title={seo?.meta_title ?? tournament.name}
        description={seo?.meta_description ?? tournament.description ?? `Live scores, fixtures, and results for ${tournament.name}`}
        path={location.pathname}
        imageUrl={safeImageUrl(studio.share_image_url) ?? seo?.og_image_url ?? tournament.cover_image_url ?? undefined}
      />

      <header className={`sp-site-header ${studio.sticky===false?"relative":"sticky top-0"} z-40 border-b border-[var(--color-border)] bg-[var(--color-surface)]`}>
        {studio.announcement&&<div className="bg-[var(--color-primary)] px-4 py-2 text-center text-xs font-semibold text-[var(--color-on-primary)]">{studio.announcement}</div>}
        <div className="sp-shell mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to={`/tournament/${tournament.slug}`} className={`flex min-w-0 flex-1 items-center gap-3 ${studio.centered?"justify-center":""}`}>
            {logo ? (
              <img src={logo} alt={tournament.name} className="h-11 w-11 shrink-0 rounded-lg object-contain" loading="lazy" />
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)]"><Trophy size={23}/></span>
            )}
            <span className="min-w-0"><span className="block truncate font-heading text-lg font-extrabold text-[var(--color-heading)]">{siteSettings?.site_title || tournament.name}</span><span className="block truncate text-[10px] font-semibold uppercase tracking-widest text-[var(--color-muted)]">{tournament.sport}{tournament.season ? ` · ${tournament.season}` : ""}</span></span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {studio.show_live!==false&&<Link to={`/tournament/${tournament.slug}/live`} className="sp-header-live hidden sm:flex"><Radio size={15}/> {archived?"Score archive":"Live scores"}</Link>}
            {studio.show_search!==false&&<Link to={`/tournament/${tournament.slug}/search`} aria-label="Search" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]">
              <Search size={18} />
            </Link>}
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
          <nav className="flex max-h-[65vh] overflow-y-auto flex-col gap-1 border-t border-[var(--color-border)] px-4 py-3 lg:hidden">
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

      <main className="sp-shell sp-content mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {archived&&<div className="sp-archive-notice" role="status"><ArchiveIcon/><div><strong>Archived tournament</strong><span>Scores and results are preserved as a read-only record. Live updates have ended.</span></div></div>}
        {(()=>{const segment=location.pathname.split("/").filter(Boolean)[2];const feature=pageFeatures[segment];return feature&&!entitled(feature)?<div className="rounded-2xl border border-[var(--color-border)] p-6 text-center"><h2 className="font-heading font-bold">This feature is not available</h2><p className="mt-2 text-sm text-[var(--color-muted)]">The organizer can enable it through their rental.</p></div>:<Outlet key={tournament.id} context={{ tournament, theme, siteSettings, seo, entitled }} />;})()}
      </main>

      <footer className="sp-footer border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-10 sm:px-6">
        <div className="sp-shell mx-auto max-w-7xl">
          <div className="sp-footer-grid"><div className="sp-footer-brand"><span className="grid h-11 w-11 place-items-center rounded-lg bg-[var(--color-primary)] text-[var(--color-on-primary)]">{logo?<img src={logo} alt="" className="h-10 w-10 object-contain"/>:<Trophy size={24}/>}</span><p className="font-heading text-xl font-bold text-[var(--color-heading)]">{siteSettings?.site_title||tournament.name}</p><p className="text-sm text-[var(--color-muted)]">{studio.footer_description || siteSettings?.tagline || [tournament.sport,tournament.season].filter(Boolean).join(" · ")}</p></div>
          {studio.footer_competition!==false&&<div><h3>Competition</h3>{footerGroup(["live","fixtures","results","points-table","teams","players","statistics"]).map(i=><Link key={i.to} to={i.to}>{archived&&i.to===publicPageUrl(tournament.slug,"live")?"Score archive":i.label}</Link>)}</div>}{studio.footer_tournament!==false&&<div><h3>Tournament</h3>{footerGroup(["news","gallery","sponsors"]).map(i=><Link key={i.to} to={i.to}>{i.label}</Link>)}<Link to={`/tournament/${tournament.slug}/about`}>About</Link><Link to={`/tournament/${tournament.slug}/contact`}>Contact</Link></div>}{footerLinks.length>0&&<div><h3>Connect</h3>{footerLinks.map((i,index)=><a key={index} href={i.url} target="_blank" rel="noopener noreferrer">{i.label}</a>)}</div>}</div>
          <div className="sp-footer-bottom"><span>{(whiteLabel?siteSettings?.footer_text?.replace(/Powered by Scorio\.?/gi,""):siteSettings?.footer_text) || `© ${new Date().getFullYear()} ${tournament.name}.`}{!whiteLabel&&!(siteSettings?.footer_text||"").includes("Powered by Scorio")&&" Powered by Scorio."}</span><span><Link to={`/tournament/${tournament.slug}/privacy`}>Privacy</Link> · <Link to={`/tournament/${tournament.slug}/terms`}>Terms</Link></span></div>
        </div>
      </footer>

      {contactPhone && <FloatingWhatsAppButton phone={contactPhone} />}
    </div>
  );
}
