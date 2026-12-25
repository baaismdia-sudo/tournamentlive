import {foregroundPolling} from "../../../lib/observability/foregroundPolling";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { DesignOptions } from "../design";
import { supabase } from "../../../lib/supabaseClient";

export interface SiteTournament {
  id: string;
  name: string;
  slug: string;
  sport: string;
  season: string | null;
  description: string | null;
  status: string;
  logo_url: string | null;
  cover_image_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  rental_ends_at?: string|null;
}

export interface SiteTheme {
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  font_heading: string;
  font_body: string;
  dark_mode_enabled: boolean;
  layout_variant: string;
  design_options?: DesignOptions;
  theme_mode?: "light" | "dark" | "auto";
}

export interface SiteSettingsRow {
  site_title: string | null;
  tagline: string | null;
  favicon_url: string | null;
  show_sponsors: boolean;
  show_gallery: boolean;
  show_news: boolean;
  show_live_stream: boolean;
  footer_text: string | null;
  maintenance_mode: boolean;
  homepage_sections: { key: string; visible: boolean }[];
}

export interface SeoSettingsRow {
  meta_title: string | null;
  meta_description: string | null;
  og_image_url: string | null;
}

/**
 * Resolves the tournament + its theme/site/seo config from the :slug route
 * param. This is the single entry point every public-site page uses so the
 * slug -> tournament_id lookup (and its RLS-scoped visibility check) only
 * happens once per navigation.
 */
/**
 * Resolves the tournament + its theme/site/seo config from the :slug route
 * param. This is the single entry point every public-site page uses so the
 * slug -> tournament_id lookup (and its RLS-scoped visibility check) only
 * happens once per navigation.
 *
 * Two correctness rules this hook must maintain:
 * 1. Every state slice is reset at the start of each slug change, before the
 *    new fetch resolves — otherwise navigating from tournament A to
 *    tournament B can briefly (or, if B's config row is missing, permanently)
 *    keep showing A's branding on B's site.
 * 2. website_themes/site_settings/seo_settings are subscribed to realtime,
 *    not fetched once — otherwise an organizer's saved branding change never
 *    appears for a viewer who already has the public site open, and looks
 *    like "the site is showing old branding" even though the save worked.
 */
export function useTournamentSite() {
  const { slug } = useParams<{ slug: string }>();
  const [tournament, setTournament] = useState<SiteTournament | null>(null);
  const [theme, setTheme] = useState<SiteTheme | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettingsRow | null>(null);
  const [seo, setSeo] = useState<SeoSettingsRow | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [loadedSlug,setLoadedSlug]=useState<string|undefined>();
  const [error,setError]=useState<string|null>(null);
  const [revision,setRevision]=useState(0);
  useEffect(() => {
    if (!slug) return;
    let mounted=true, subscribedId:string|null=null;
    let channel:ReturnType<typeof supabase.channel>|null=null;
    let loaded=false;
    setLoadedSlug(slug);setTournament(null);setTheme(null);setSiteSettings(null);setSeo(null);
    setNotFound(false);setIsLoading(true);setError(null);
    const clearChannel=()=>{if(channel)void supabase.removeChannel(channel);channel=null;subscribedId=null;};
    const load=async()=>{
      try{
        const {data:t,error:lookupError}=await supabase.from("tournaments")
          .select("id, name, slug, sport, season, description, status, logo_url, cover_image_url, starts_at, ends_at, rental_ends_at").eq("slug",slug).maybeSingle();
        if(!mounted)return;
        if(lookupError)throw lookupError;
        if(!t){
          clearChannel();setTournament(null);setTheme(null);setSiteSettings(null);setSeo(null);setNotFound(true);setError(null);setIsLoading(false);loaded=false;return;
        }
        const [themeRes,siteRes,seoRes]=await Promise.all([
          supabase.from("website_themes").select("*").eq("tournament_id",t.id).maybeSingle(),
          supabase.from("site_settings").select("*").eq("tournament_id",t.id).maybeSingle(),
          supabase.from("seo_settings").select("*").eq("tournament_id",t.id).maybeSingle(),
        ]);
        if(!mounted)return;
        if(themeRes.error||siteRes.error||seoRes.error)throw themeRes.error??siteRes.error??seoRes.error;
        setTournament(t);setTheme(themeRes.data);setSiteSettings(siteRes.data as SiteSettingsRow|null);setSeo(seoRes.data);
        setNotFound(false);setError(null);setIsLoading(false);loaded=true;
        if(subscribedId!==t.id){
          clearChannel();subscribedId=t.id;
          channel=supabase.channel(`public-site:${t.id}`)
            .on("postgres_changes",{event:"*",schema:"public",table:"website_themes",filter:`tournament_id=eq.${t.id}`},p=>{if(mounted)setTheme(p.eventType==="DELETE"?null:p.new as SiteTheme);})
            .on("postgres_changes",{event:"*",schema:"public",table:"site_settings",filter:`tournament_id=eq.${t.id}`},p=>{if(mounted)setSiteSettings(p.eventType==="DELETE"?null:p.new as SiteSettingsRow);})
            .on("postgres_changes",{event:"*",schema:"public",table:"seo_settings",filter:`tournament_id=eq.${t.id}`},p=>{if(mounted)setSeo(p.eventType==="DELETE"?null:p.new as SeoSettingsRow);})
            .on("postgres_changes",{event:"UPDATE",schema:"public",table:"tournaments",filter:`id=eq.${t.id}`},p=>{if(mounted)setTournament(p.new as SiteTournament);})
            .subscribe();
        }
      }catch{
        if(mounted&&!loaded){setError("Unable to load the tournament. Check your connection and try again.");setIsLoading(false);}
      }
    };
    // Pause background reads and recover when the network or tab returns.
    const stop=foregroundPolling(load,30000);
    return()=>{mounted=false;stop();clearChannel();};
  },[slug,revision]);

  const current=loadedSlug===slug;
  return { tournament:current?tournament:null, theme:current?theme:null, siteSettings:current?siteSettings:null, seo:current?seo:null, isLoading:!current||isLoading, notFound:current&&notFound, error:current?error:null, retry:()=>setRevision(n=>n+1) };
}
