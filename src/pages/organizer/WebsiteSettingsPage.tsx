import { useEffect, useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { GripVertical, Eye, EyeOff, RotateCcw, Copy, Monitor, Smartphone, Sun, Moon, ExternalLink, Check, Palette, Layers, LayoutTemplate, Search, ChevronUp, ChevronDown, Image, PanelTop, PanelBottom, Menu, FileText, FolderOpen, History, Save, Tablet, Lock, Pencil } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { TournamentSelector } from "../../features/organizer/components/TournamentSelector";
import { useOrganizerTournaments } from "../../features/organizer/hooks/useOrganizerTournaments";
import { TextField, TextAreaField, CheckboxField, SelectField } from "../../features/admin/components/FormField";
import { PageLoader, ButtonSpinner } from "../../components/ui/LoadingSpinner";
import { SuccessBanner, ErrorState } from "../../components/ui/ErrorState";
import { EmptyState } from "../../features/admin/components/EmptyState";
import { Globe } from "lucide-react";
import { getTournamentUrl } from "../../lib/publicUrls";
import { getErrorMessage } from "../../lib/errors";
import { Link } from "react-router-dom";
import { getDesign, getStudio, isTournamentArchive, PRESETS, presetTheme, resolveSections, SECTION_LABELS, DEFAULT_SECTIONS, safeImageUrl, type HomepageSection, type PresetId, type DesignOptions } from "../../features/publicSite/design";
import { WebsiteStudioPanels, StudioImageField, type StudioTab } from "./WebsiteStudioPanels";
import { DesignPreview } from "../../features/publicSite/components/DesignPreview";
import type { SiteTheme, SiteTournament } from "../../features/publicSite/hooks/useTournamentSite";

const BASE_TEMPLATES = [
  { name: "Classic", primary: "#4F46E5", secondary: "#7C3AED", accent: "#06B6D4", layout: "classic" },
  { name: "Modern", primary: "#0EA5E9", secondary: "#6366F1", accent: "#22D3EE", layout: "modern" },
  { name: "Sports", primary: "#16A34A", secondary: "#F59E0B", accent: "#06B6D4", layout: "modern" },
  { name: "Minimal", primary: "#111827", secondary: "#6B7280", accent: "#9CA3AF", layout: "minimal" },
  { name: "Dark", primary: "#8B5CF6", secondary: "#6366F1", accent: "#22D3EE", layout: "modern" },
  { name: "Light", primary: "#4F46E5", secondary: "#7C3AED", accent: "#06B6D4", layout: "classic" },
  { name: "Professional", primary: "#1E3A8A", secondary: "#334155", accent: "#0EA5E9", layout: "classic" },
  { name: "Football", primary: "#15803D", secondary: "#FACC15", accent: "#06B6D4", layout: "modern" },
  { name: "Cricket", primary: "#1D4ED8", secondary: "#DC2626", accent: "#F59E0B", layout: "modern" },
  { name: "Esports", primary: "#7C3AED", secondary: "#EC4899", accent: "#22D3EE", layout: "modern" },
];

interface CustomTheme { design_options?: DesignOptions; theme_mode?: SiteTheme["theme_mode"]; font_heading?: string; font_body?: string; dark_mode_enabled?: boolean; id: string; name: string; primary_color: string; secondary_color: string; accent_color: string; layout_variant: string; is_base_template: boolean }

export default function WebsiteSettingsPage() {
  const { profile } = useAuth();
  const { tournaments, selectedId, setSelectedId, isLoading: tournamentsLoading } = useOrganizerTournaments();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [darkPreview, setDarkPreview] = useState(true);
  const [themeBusy, setThemeBusy] = useState(false);
  const [tab, setTab] = useState<StudioTab>("branding");

  const [canEdit,setCanEdit]=useState(false);
  const [ownerId,setOwnerId]=useState("");
  const [uploading,setUploading]=useState(false);
  const [sectionEdit,setSectionEdit]=useState("hero");
  const [snapshotStatus,setSnapshotStatus]=useState("");
  const [publishedSnapshot,setPublishedSnapshot]=useState("");
  const [history,setHistory]=useState<{at:string;value:string}[]>([]);
  const [theme, setTheme] = useState<SiteTheme>(presetTheme("elite"));
  const [previewTournament,setPreviewTournament] = useState<SiteTournament|null>(null);
  const [site, setSite] = useState({ site_title: "", tagline: "", show_sponsors: true, show_gallery: true, show_news: true, show_live_stream: false, footer_text: "" });
  const [seo, setSeo] = useState({ meta_title: "", meta_description: "" });
  const [sections, setSections] = useState<HomepageSection[]>(DEFAULT_SECTIONS);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [newThemeName, setNewThemeName] = useState("");

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setIsLoading(true); setCanEdit(false); setSnapshotStatus("");setHistory([]);setSaved(false); setError(null); setLoadError(null);
    Promise.all([
      supabase.from("website_themes").select("primary_color,secondary_color,accent_color,font_heading,font_body,dark_mode_enabled,layout_variant,theme_mode,design_options").eq("tournament_id", selectedId).maybeSingle(),
      supabase.from("site_settings").select("site_title,tagline,show_sponsors,show_gallery,show_news,show_live_stream,footer_text,homepage_sections").eq("tournament_id", selectedId).maybeSingle(),
      supabase.from("seo_settings").select("meta_title,meta_description").eq("tournament_id", selectedId).maybeSingle(),
      supabase.from("tournaments").select("id,name,slug,sport,season,description,status,logo_url,cover_image_url,starts_at,ends_at,rental_ends_at,organizer_id").eq("id",selectedId).maybeSingle(),
      supabase.rpc("can_manage_tournament",{p_tournament_id:selectedId}),
    ]).then(([themeRes, siteRes, seoRes,tournamentRes,permissionRes]) => {
      if (!active) return;
      const failure = themeRes.error || siteRes.error || seoRes.error || tournamentRes.error;
      if (failure) { setLoadError(failure.message); return; }
      const loaded = (themeRes.data ?? presetTheme("elite")) as SiteTheme;
      setTheme(loaded); setDarkPreview(loaded.theme_mode==="dark" || (loaded.theme_mode!=="light"&&loaded.dark_mode_enabled));
      setPreviewTournament(tournamentRes.data);setOwnerId(tournamentRes.data?.organizer_id||"");setCanEdit(permissionRes.data===true && !!tournamentRes.data && !isTournamentArchive(tournamentRes.data));
      const { homepage_sections, ...settings } = siteRes.data ?? {};
      const nextSite={site_title:"",tagline:"",show_sponsors:true,show_gallery:true,show_news:true,show_live_stream:false,footer_text:"",...settings};
      const nextSections=resolveSections(homepage_sections);
      const nextSeo={meta_title:"",meta_description:"",...seoRes.data};
      setSite(nextSite);setSections(nextSections);setSeo(nextSeo);
      const baseline=JSON.stringify({theme:loaded,site:nextSite,sections:nextSections,seo:nextSeo});
      setPublishedSnapshot(baseline);
      try{setHistory(JSON.parse(localStorage.getItem(`scorio-studio-history:${profile?.id}:${selectedId}`)||"[]"));}catch{setHistory([]);}

    }).catch(err=>{if(active) setLoadError(getErrorMessage(err));}).finally(()=>{if(active) setIsLoading(false);});
    return ()=>{active=false;};
  }, [selectedId,reload,profile?.id]);
  useEffect(() => {
    if (!profile) return;
    let active=true;
    supabase.from("custom_themes").select("*").or(`organizer_id.eq.${profile.id},is_base_template.eq.true`).then(({data,error})=>{
      if(!active) return;
      if(error) setError(error.message); else setCustomThemes((data ?? []) as CustomTheme[]);
    });
    return ()=>{active=false;};
  }, [profile?.id]);
  useEffect(()=>{setSaved(false);},[theme,site,seo,sections]);
  const selected=tournaments.find(t=>t.id===selectedId);
  const editable=canEdit&&!isLoading&&!loadError&&!!selected&&!isTournamentArchive(selected);
  const storageKey=`scorio-studio-draft:${profile?.id}:${selectedId}`;
  const historyKey=`scorio-studio-history:${profile?.id}:${selectedId}`;
  const snapshot=JSON.stringify({theme,site,sections,seo});
  const dirty=!!publishedSnapshot&&snapshot!==publishedSnapshot;
  const asset={tournamentId:selectedId,ownerId,userId:profile?.id||"",onBusy:setUploading,onError:setError};
  const loadSnapshot=(raw:string)=>{try{const v=JSON.parse(raw);if(!v.theme||!v.site||!v.seo||!Array.isArray(v.sections))throw new Error("Invalid design snapshot.");setTheme(v.theme);setSite(v.site);setSeo(v.seo);setSections(resolveSections(v.sections));setSnapshotStatus("Design loaded into editor. Publish to apply it.");}catch(err){setError(getErrorMessage(err));}};
  const saveDraft=()=>{if(!editable||uploading)return;try{localStorage.setItem(storageKey,snapshot);setSnapshotStatus("Draft saved on this browser. Public website unchanged.");}catch{setError("Unable to save a local draft. Browser storage may be full.");}};
  const restoreDraft=()=>{try{const raw=localStorage.getItem(storageKey);if(!raw){setSnapshotStatus("No draft saved on this browser.");return;}loadSnapshot(raw);}catch{setError("Unable to load draft.");}};
  useEffect(()=>{if(!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const save = async () => {
    if (!editable || !selectedId || isSaving || uploading) return;
    if (theme.design_options?.banner_url && !safeImageUrl(theme.design_options.banner_url)) {setError("Enter a valid HTTPS or HTTP banner image URL.");return;}
    const st=getStudio(theme);
    if([st.logo_url,st.favicon_url,st.share_image_url,...sections.map(s=>s.image_url)].some(v=>v&&!safeImageUrl(v))){setError("Enter valid HTTPS or HTTP image URLs.");return;}
    if((st.footer_links??[]).some(l=>!l.label.trim()||!safeImageUrl(l.url))){setError("Each footer link needs a label and valid URL.");return;}
    setIsSaving(true); setSaved(false); setError(null);
    try {
      const { error } = await supabase.rpc("save_tournament_website", {p_tournament_id:selectedId,p_theme:theme,p_site:{...site,homepage_sections:sections},p_seo:seo});
      if(error) throw error;
      setSaved(true);setPublishedSnapshot(snapshot);setSnapshotStatus("Published design saved to Supabase.");
      try {const versions=[{at:new Date().toISOString(),value:publishedSnapshot},...history].filter(x=>x.value).slice(0,15);localStorage.setItem(historyKey,JSON.stringify(versions));setHistory(versions);localStorage.removeItem(storageKey);}catch{ /* Published changes remain saved even if browser storage is unavailable. */ }
    } catch(err){setError(getErrorMessage(err));} finally{setIsSaving(false);}
  };

  const applyTemplate = (t: { primary: string; secondary: string; accent: string; layout: string }) => {
    setTheme((prev) => ({ ...prev, primary_color: t.primary, secondary_color: t.secondary, accent_color: t.accent, layout_variant: t.layout, design_options:{...prev.design_options,preset: t.layout==="minimal"?"minimal":t.layout==="modern"?"arena":"classic"} }));
  };

  const applyCustomTheme = (t: CustomTheme) => {
    setTheme((prev) => ({ ...prev, primary_color: t.primary_color, secondary_color: t.secondary_color, accent_color: t.accent_color, layout_variant: t.layout_variant, font_heading:t.font_heading ?? prev.font_heading, font_body:t.font_body ?? prev.font_body,dark_mode_enabled:t.dark_mode_enabled ?? prev.dark_mode_enabled,theme_mode:t.theme_mode??prev.theme_mode,design_options:{...t.design_options,studio:prev.design_options?.studio} }));
    if(t.theme_mode==="light"||t.theme_mode==="dark")setDarkPreview(t.theme_mode==="dark");
  };

  const saveAsCustomTheme = async () => {
    if (!profile || !newThemeName.trim() || themeBusy) return;
    setThemeBusy(true);setError(null);
    try {
    const { data, error } = await supabase.from("custom_themes").insert({
      organizer_id: profile.id, name: newThemeName.trim(), primary_color: theme.primary_color, secondary_color: theme.secondary_color,
      accent_color: theme.accent_color, font_heading: theme.font_heading, font_body: theme.font_body, layout_variant: theme.layout_variant,
      dark_mode_enabled: theme.dark_mode_enabled, design_options: {...theme.design_options,studio:undefined}, theme_mode: theme.theme_mode??"auto",
    }).select().single();
    if(error) throw error;
    if (data) setCustomThemes((prev) => [...prev, data as CustomTheme]);
    setNewThemeName("");
    }catch(err){setError(getErrorMessage(err));}finally{setThemeBusy(false);}
  };

  const applyPreset = (id:PresetId) => {const next=presetTheme(id);setTheme(prev=>({...next,design_options:{...next.design_options,banner_url:prev.design_options?.banner_url??"",background_color:prev.design_options?.background_color??"",hero_position:prev.design_options?.hero_position,hero_shade:prev.design_options?.hero_shade,studio:prev.design_options?.studio}}));setDarkPreview(next.theme_mode==="dark");};
  const resetTheme = () => {setTheme(prev=>({...presetTheme("elite"),design_options:{...presetTheme("elite").design_options,studio:prev.design_options?.studio}}));setDarkPreview(true);};
  const design = getDesign(theme);
  const changeDesign = <K extends keyof DesignOptions>(key:K,value:DesignOptions[K]) => setTheme(t=>({...t,design_options:{...t.design_options,[key]:value}}));

  const toggleSection = (key: string) => setSections((prev) => prev.map((s) => (s.key === key ? { ...s, visible: !s.visible } : s)));

  const moveSection=(index:number,delta:number)=>setSections(prev=>{const next=[...prev],target=index+delta;if(target<0||target>=next.length)return prev;[next[index],next[target]]=[next[target],next[index]];return next;});
  if (tournamentsLoading) return null;
  if (tournaments.length === 0) return <EmptyState icon={Globe} title="Create a tournament first" />;

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
      <title>Website Studio · Scorio</title>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><div className="mb-1 flex items-center gap-2 text-xs text-[var(--color-muted)]"><Globe size={14}/> Tournament website</div><h1 className="font-heading text-2xl font-bold text-[var(--color-heading)]">Website Studio</h1><p className="mt-1 text-sm text-[var(--color-muted)]">Design and manage your tournament’s public website.</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <TournamentSelector tournaments={tournaments} selectedId={selectedId} onChange={id=>{if(!isSaving&&!themeBusy&&!uploading&&(!dirty||window.confirm("Switch tournaments without publishing? Save a draft first to keep your changes.")))setSelectedId(id);}}/>
          {selected&&<a href={getTournamentUrl(selected.slug)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"><ExternalLink size={15}/> View site</a>}
          <button onClick={saveDraft} disabled={!editable||isSaving||uploading} className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50"><Save size={15}/> Save draft</button><button onClick={save} disabled={!editable||isSaving||uploading} className="flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-on-primary)] disabled:opacity-50">{isSaving?<ButtonSpinner/>:<Check size={16}/>} Publish design</button>
        </div>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-xs"><span className="flex items-center gap-2 font-semibold"><span className={`h-2 w-2 rounded-full ${dirty?"bg-amber-400":"bg-emerald-500"}`}/>{dirty?"Unpublished changes":"Published design"}</span><span className="text-[var(--color-muted)]">{snapshotStatus||"Design publishing does not activate or renew a rental."}</span></div>
      {isLoading?<PageLoader label="Loading website settings..."/>:loadError?<ErrorState message={loadError} onRetry={()=>setReload(x=>x+1)}/>:<>
        {saved&&<SuccessBanner message="Website design published successfully."/>}{!editable&&<div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm"><Lock size={18}/><div><strong>Read-only website</strong><p>Editing is unavailable for this tournament. Archived tournaments stay read-only until an authorized renewal.</p><Link className="underline" to={`/dashboard/subscription?tournament=${selectedId}`}>Rental details</Link></div></div>}
        {error&&<ErrorState message={error}/>}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(315px,390px)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <nav aria-label="Website Studio tools" className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
              {([{key:"branding",label:"Design",icon:Palette},{key:"hero",label:"Hero image",icon:Image},{key:"identity",label:"Identity",icon:Image},{key:"themes",label:"Templates",icon:LayoutTemplate},{key:"sections",label:"Homepage",icon:Layers},{key:"pages",label:"Pages",icon:FileText},{key:"navigation",label:"Navigation",icon:Menu},{key:"header",label:"Header",icon:PanelTop},{key:"footer",label:"Footer",icon:PanelBottom},{key:"content",label:"Content",icon:FolderOpen},{key:"seo",label:"SEO",icon:Search},{key:"history",label:"History",icon:History}] as const).map(({key,label,icon:Icon})=><button key={key} disabled={uploading} onClick={()=>setTab(key)} aria-pressed={tab===key} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs font-medium ${tab===key?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]"}`}><Icon size={17}/>{label}</button>)}
            </nav>
            <fieldset key={selectedId} disabled={isSaving||uploading||!editable} className="min-w-0 space-y-4">
          {tab==="hero"&&<section className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"><div><h2 className="font-heading text-base font-bold">Hero image & banner</h2><p className="mt-1 text-xs text-[var(--color-muted)]">Upload your tournament’s main homepage image. A wide landscape photo (1920 × 1080) works best.</p></div><StudioImageField label="Website hero image" wide fallbackUrl={previewTournament?.cover_image_url} value={theme.design_options?.banner_url??""} onChange={v=>changeDesign("banner_url",v)} asset={asset}/><SelectField label="Hero layout" value={design.hero_style} onChange={v=>changeDesign("hero_style",v as DesignOptions["hero_style"])} options={[{value:"split",label:"Split scoreboard"},{value:"banner",label:"Wide banner"},{value:"compact",label:"Compact"}]}/><SelectField label="Image focal point" value={design.hero_position} onChange={v=>changeDesign("hero_position",v as DesignOptions["hero_position"])} options={[{value:"center",label:"Center"},{value:"top",label:"Top"},{value:"bottom",label:"Bottom"},{value:"left",label:"Left"},{value:"right",label:"Right"}]}/><label className="block text-sm font-medium">Image shading <span className="float-right text-xs text-[var(--color-muted)]">{design.hero_shade}%</span><input type="range" min="35" max="95" step="5" value={design.hero_shade} onChange={e=>changeDesign("hero_shade",Number(e.target.value))} className="mt-2 block w-full accent-[var(--color-primary)]"/></label><p className="text-xs text-[var(--color-muted)]">Image shading keeps text readable. Review desktop and mobile previews before publishing.</p></section>}
          {tab === "branding" && (
            <section className="space-y-4 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-semibold text-[var(--color-heading)]">Branding</h2>
                <button onClick={resetTheme} className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-danger)]">
                  <RotateCcw size={13} /> Reset theme
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map(p=><button key={p.id} onClick={()=>applyPreset(p.id)} aria-pressed={design.preset===p.id} className={`rounded-lg border p-2.5 text-left ${design.preset===p.id?"border-[var(--color-primary)]":"border-[var(--color-border)]"}`}><div className="mb-2 h-12 rounded-md p-2" style={{background:p.mode==="dark"?"#101b26":"#e9edf5"}}><span className="block h-2 w-2/3 rounded" style={{background:p.primary}}/><span className="mt-1 block h-4 rounded" style={{background:`linear-gradient(110deg,${p.secondary},${p.primary})`}}/></div><span className="block text-xs font-semibold">{p.name}</span><span className="text-[10px] text-[var(--color-muted)]">{p.description}</span></button>)}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">Primary</label>
                  <input type="color" value={theme.primary_color} onChange={(e) => setTheme((t) => ({ ...t, primary_color: e.target.value }))} className="h-10 w-full rounded-lg border border-[var(--color-border)]" />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">Secondary</label>
                  <input type="color" value={theme.secondary_color} onChange={(e) => setTheme((t) => ({ ...t, secondary_color: e.target.value }))} className="h-10 w-full rounded-lg border border-[var(--color-border)]" />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">Accent</label>
                  <input type="color" value={theme.accent_color} onChange={(e) => setTheme((t) => ({ ...t, accent_color: e.target.value }))} className="h-10 w-full rounded-lg border border-[var(--color-border)]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Heading font" value={theme.font_heading} onChange={(v) => setTheme((t) => ({ ...t, font_heading: v }))} />
                <TextField label="Body font" value={theme.font_body} onChange={(v) => setTheme((t) => ({ ...t, font_body: v }))} />
              </div>
              <SelectField label="Default appearance" value={theme.theme_mode??"auto"} onChange={v=>{setTheme(t=>({...t,theme_mode:v as SiteTheme["theme_mode"]}));setDarkPreview(v==="dark"||(v==="auto"&&theme.dark_mode_enabled));}} options={[{value:"dark",label:"Dark"},{value:"light",label:"Light"},{value:"auto",label:"Auto (dark-mode setting)"}]}/>
              <SelectField label="Website page layout" value={design.page_layout} onChange={v=>changeDesign("page_layout",v as DesignOptions["page_layout"])} options={[{value:"matchday",label:"Matchday · paired scoreboard and standings"},{value:"editorial",label:"Editorial · full-width sections"},{value:"compact",label:"Compact · focused and minimal"}]}/>
              <SelectField label="Content width" value={design.content_width} onChange={v=>changeDesign("content_width",v as DesignOptions["content_width"])} options={[{value:"standard",label:"Standard"},{value:"wide",label:"Wide stadium layout"}]}/>
              <SelectField label="Hero layout" value={design.hero_style} onChange={v=>changeDesign("hero_style",v as DesignOptions["hero_style"])} options={[{value:"split",label:"Split scoreboard"},{value:"banner",label:"Wide banner"},{value:"compact",label:"Compact"}]}/>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Card style" value={design.card_style} onChange={v=>changeDesign("card_style",v as DesignOptions["card_style"])} options={[{value:"rounded",label:"Rounded"},{value:"soft",label:"Soft corners"},{value:"sharp",label:"Sharp"}]}/>
                <SelectField label="Navigation style" value={design.nav_style} onChange={v=>changeDesign("nav_style",v as DesignOptions["nav_style"])} options={[{value:"tabs",label:"Pill tabs"},{value:"inline",label:"Underline"}]}/>
              </div>
              <button type="button" onClick={()=>setTab("hero")} className="w-full rounded-xl border border-[var(--color-border)] px-3 py-3 text-left text-sm font-semibold hover:border-[var(--color-primary)]">Edit hero image & banner →</button>

              <div className="flex items-center justify-between gap-3"><label className="text-sm font-medium">Page background</label><input aria-label="Page background" type="color" value={design.background_color||(darkPreview?"#0B0D12":"#F8FAFC")} onChange={e=>changeDesign("background_color",e.target.value)} className="h-9 w-16 rounded border"/><button onClick={()=>changeDesign("background_color","")} className="text-xs text-[var(--color-muted)]">Use default</button></div>
              <CheckboxField label="Enable dark mode toggle on public site" checked={theme.dark_mode_enabled} onChange={(v) => setTheme((t) => ({ ...t, dark_mode_enabled: v }))} />
              <TextField label="Site title" value={site.site_title ?? ""} onChange={(v) => setSite((s) => ({ ...s, site_title: v }))} />
              <TextField label="Tagline" value={site.tagline ?? ""} onChange={(v) => setSite((s) => ({ ...s, tagline: v }))} />
              <TextAreaField label="Footer text" value={site.footer_text ?? ""} onChange={(v) => setSite((s) => ({ ...s, footer_text: v }))} />

            </section>
          )}

          {tab === "sections" && (
            <section className="space-y-3 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <h2 className="font-heading text-sm font-semibold text-[var(--color-heading)]">Homepage sections</h2>
              <p className="text-xs text-[var(--color-muted)]">Drag to reorder. Toggle to show or hide on the public homepage.</p>
              <Reorder.Group axis="y" values={sections} onReorder={setSections} className="space-y-2">
                {sections.map((section,index) => (
                  <SectionRow key={section.key} section={section} onToggle={() => toggleSection(section.key)} onUp={()=>moveSection(index,-1)} onDown={()=>moveSection(index,1)} first={index===0} last={index===sections.length-1} />
                ))}
              </Reorder.Group>
              <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-3"><div className="flex items-center gap-2 text-sm font-semibold"><Pencil size={15}/> Edit section content</div><SelectField label="Section" value={sectionEdit} onChange={setSectionEdit} options={sections.filter(s=>s.key!=="quick_stats").map(s=>({value:s.key,label:SECTION_LABELS[s.key]}))}/>{sections.filter(s=>s.key===sectionEdit).map(s=><div key={s.key} className="space-y-3"><TextField label="Custom heading" value={s.title||""} onChange={v=>setSections(prev=>prev.map(x=>x.key===s.key?{...x,title:v}:x))}/><TextAreaField label="Description" value={s.description||""} onChange={v=>setSections(prev=>prev.map(x=>x.key===s.key?{...x,description:v}:x))}/>{["announcement","custom_content"].includes(s.key)&&<StudioImageField label="Section image" asset={asset} value={s.image_url||""} onChange={v=>setSections(prev=>prev.map(x=>x.key===s.key?{...x,image_url:v}:x))}/>}</div>)}</div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <CheckboxField label="Show sponsors sitewide" checked={site.show_sponsors} onChange={(v) => setSite((s) => ({ ...s, show_sponsors: v }))} />
                <CheckboxField label="Show gallery sitewide" checked={site.show_gallery} onChange={(v) => setSite((s) => ({ ...s, show_gallery: v }))} />
                <CheckboxField label="Show news sitewide" checked={site.show_news} onChange={(v) => setSite((s) => ({ ...s, show_news: v }))} />
                <CheckboxField label="Show live stream sitewide" checked={site.show_live_stream} onChange={(v) => setSite((s) => ({ ...s, show_live_stream: v }))} />
              </div>
            </section>
          )}

          {tab === "themes" && (
            <section className="space-y-6">
              <div className="rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                <h2 className="mb-3 font-heading text-sm font-semibold text-[var(--color-heading)]">Additional colour templates</h2>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {BASE_TEMPLATES.map((t) => (
                    <button key={t.name} onClick={() => applyTemplate(t)} className="rounded-lg border border-[var(--color-border)] p-2.5 text-center text-xs font-medium hover:border-[var(--color-primary)]">
                      <span className="mx-auto mb-1.5 flex h-7 w-7 rounded-full" style={{ background: `linear-gradient(135deg, ${t.primary}, ${t.secondary})` }} />
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                <h2 className="mb-3 font-heading text-sm font-semibold text-[var(--color-heading)]">Your saved themes</h2>
                {customThemes.filter((t) => !t.is_base_template).length === 0 ? (
                  <p className="text-sm text-[var(--color-muted)]">No custom themes saved yet.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {customThemes.filter((t) => !t.is_base_template).map((t) => (
                      <button key={t.id} onClick={() => applyCustomTheme(t)} className="rounded-lg border border-[var(--color-border)] p-2.5 text-center text-xs font-medium hover:border-[var(--color-primary)]">
                        <span className="mx-auto mb-1.5 flex h-7 w-7 rounded-full" style={{ background: `linear-gradient(135deg, ${t.primary_color}, ${t.secondary_color})` }} />
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex gap-2">
                  <input value={newThemeName} onChange={(e) => setNewThemeName(e.target.value)} placeholder="Name this theme..." className="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]" />
                  <button onClick={saveAsCustomTheme} disabled={!newThemeName.trim()||themeBusy} className="flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50">
                    <Copy size={14} /> Save current as theme
                  </button>
                </div>
              </div>
            </section>
          )}

          {tab === "seo" && (
            <section className="space-y-4 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <h2 className="font-heading text-sm font-semibold text-[var(--color-heading)]">SEO</h2>
              <TextField label="Meta title" value={seo.meta_title ?? ""} onChange={(v) => setSeo((s) => ({ ...s, meta_title: v }))} />
              <TextAreaField label="Meta description" value={seo.meta_description ?? ""} onChange={(v) => setSeo((s) => ({ ...s, meta_description: v }))} />
              <p className="text-xs text-[var(--color-muted)]">
                Open Graph and Twitter Card tags render automatically from these fields via the site's Seo
                component. Per-tournament sitemap.xml/robots.txt need a serverless route to serve correct
                content-type headers — this SPA can't generate those as static files per tenant, flagged as a
                follow-up rather than faked.
              </p>
            </section>
          )}

            <WebsiteStudioPanels tab={tab} theme={theme} onStudio={v=>changeDesign("studio",v)} asset={asset} selectedId={selectedId}/>
            {tab==="history"&&<section className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"><h2 className="font-heading font-bold">Drafts & previous designs</h2><p className="text-xs text-[var(--color-muted)]">Saved drafts and up to 15 prior designs on this browser. Restoring loads a design into the editor, not the public website.</p><button onClick={restoreDraft} className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm">Restore saved draft</button><button onClick={()=>loadSnapshot(publishedSnapshot)} className="block rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm">Reset to last published design</button>{history.map((v,i)=><button key={i} onClick={()=>loadSnapshot(v.value)} className="flex w-full items-center justify-between rounded-lg border border-[var(--color-border)] p-3 text-sm"><span>{new Date(v.at).toLocaleString()}</span><span className="text-[var(--color-muted)]">Restore</span></button>)}</section>}
            </fieldset>
          </div>
          <aside className="min-w-0 lg:sticky lg:top-4">
            <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
                <div><h2 className="text-sm font-semibold">Live design preview</h2><p className="text-[11px] text-[var(--color-muted)]">Homepage design preview · sample match data · unpublished changes</p></div>
                <div className="flex items-center gap-1">
                  <button aria-label="Desktop preview" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")} className={`rounded-lg p-2 ${device==="desktop"?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}><Monitor size={17}/></button>
                  <button aria-label="Tablet preview" aria-pressed={device==="tablet"} onClick={()=>setDevice("tablet")} className={`rounded-lg p-2 ${device==="tablet"?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}><Tablet size={17}/></button><button aria-label="Mobile preview" aria-pressed={device==="mobile"} onClick={()=>setDevice("mobile")} className={`rounded-lg p-2 ${device==="mobile"?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}><Smartphone size={17}/></button>
                  <button aria-label="Toggle preview appearance" aria-pressed={darkPreview} onClick={()=>setDarkPreview(x=>!x)} className="rounded-lg p-2 text-[var(--color-muted)]">{darkPreview?<Sun size={17}/>:<Moon size={17}/>}</button>
                </div>
              </header>
              <div className="max-h-[80vh] min-h-[510px] overflow-auto bg-[var(--color-surface-secondary)] p-3 sm:p-5">
                {previewTournament&&<DesignPreview theme={theme} tournament={previewTournament} settings={{...site,homepage_sections:sections}} mode={darkPreview?"dark":"light"} mobile={device==="mobile"} tablet={device==="tablet"}/>}
              </div>
            </div>
          </aside>
        </div>
      </>}
    </div>
  );
}

function SectionRow({section,onToggle,onUp,onDown,first,last}:{section:HomepageSection;onToggle:()=>void;onUp:()=>void;onDown:()=>void;first:boolean;last:boolean}) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={section} dragListener={false} dragControls={controls} className="flex items-center justify-between rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <button onPointerDown={(e) => controls.start(e)} className="cursor-grab touch-none text-[var(--color-muted)] active:cursor-grabbing" aria-label="Drag to reorder">
          <GripVertical size={16} />
        </button>
        <span className={`text-sm ${section.visible ? "text-[var(--color-text)]" : "text-[var(--color-muted)] line-through"}`}>{SECTION_LABELS[section.key] ?? section.key}</span>
      </div>
      <div className="flex items-center gap-1.5"><button onClick={onUp} disabled={first} aria-label="Move section up" className="p-1 text-[var(--color-muted)] disabled:opacity-30"><ChevronUp size={14}/></button><button onClick={onDown} disabled={last} aria-label="Move section down" className="p-1 text-[var(--color-muted)] disabled:opacity-30"><ChevronDown size={14}/></button>
      <button onClick={onToggle} aria-label={section.visible ? "Hide section" : "Show section"} className="text-[var(--color-muted)] hover:text-[var(--color-primary-ink)]">
        {section.visible ? <Eye size={16} /> : <EyeOff size={16} />}
      </button></div>
    </Reorder.Item>
  );
}
