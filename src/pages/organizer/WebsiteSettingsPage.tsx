import { useEffect, useState } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { GripVertical, Eye, EyeOff, RotateCcw, Copy, Monitor, Smartphone, Sun, Moon, ExternalLink, Check, Palette, Layers, LayoutTemplate, Search, ChevronUp, ChevronDown } from "lucide-react";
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

const SECTION_LABELS: Record<string, string> = {
  hero: "Hero Banner", quick_stats: "Quick Statistics", live_matches: "Live Matches", upcoming_matches: "Upcoming Matches",
  latest_results: "Latest Results", featured_teams: "Featured Teams", featured_players: "Featured Players",
  sponsors: "Sponsors", news: "Latest News", gallery: "Gallery Preview",
};

const DEFAULT_SECTIONS = Object.keys(SECTION_LABELS).map((key) => ({ key, visible: true }));

interface HomepageSection { key: string; visible: boolean }
interface CustomTheme { font_heading?: string; font_body?: string; dark_mode_enabled?: boolean; id: string; name: string; primary_color: string; secondary_color: string; accent_color: string; layout_variant: string; is_base_template: boolean }

export default function WebsiteSettingsPage() {
  const { profile } = useAuth();
  const { tournaments, selectedId, setSelectedId, isLoading: tournamentsLoading } = useOrganizerTournaments();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [darkPreview, setDarkPreview] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);
  const [tab, setTab] = useState<"branding" | "sections" | "themes" | "seo">("branding");

  const [theme, setTheme] = useState({ primary_color: "#4F46E5", secondary_color: "#7C3AED", accent_color: "#06B6D4", font_heading: "Manrope", font_body: "Inter", dark_mode_enabled: true, layout_variant: "classic" });
  const [site, setSite] = useState({ site_title: "", tagline: "", show_sponsors: true, show_gallery: true, show_news: true, show_live_stream: false, footer_text: "" });
  const [seo, setSeo] = useState({ meta_title: "", meta_description: "" });
  const [sections, setSections] = useState<HomepageSection[]>(DEFAULT_SECTIONS);
  const [customThemes, setCustomThemes] = useState<CustomTheme[]>([]);
  const [newThemeName, setNewThemeName] = useState("");

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setIsLoading(true); setSaved(false); setError(null); setLoadError(null);
    Promise.all([
      supabase.from("website_themes").select("primary_color,secondary_color,accent_color,font_heading,font_body,dark_mode_enabled,layout_variant").eq("tournament_id", selectedId).maybeSingle(),
      supabase.from("site_settings").select("site_title,tagline,show_sponsors,show_gallery,show_news,show_live_stream,footer_text,homepage_sections").eq("tournament_id", selectedId).maybeSingle(),
      supabase.from("seo_settings").select("meta_title,meta_description").eq("tournament_id", selectedId).maybeSingle(),
    ]).then(([themeRes, siteRes, seoRes]) => {
      if (!active) return;
      const failure = themeRes.error || siteRes.error || seoRes.error;
      if (failure) { setLoadError(failure.message); return; }
      setTheme({ primary_color:"#4F46E5",secondary_color:"#7C3AED",accent_color:"#06B6D4",font_heading:"Manrope",font_body:"Inter",dark_mode_enabled:true,layout_variant:"classic", ...themeRes.data });
      const { homepage_sections, ...settings } = siteRes.data ?? {};
      setSite({site_title:"",tagline:"",show_sponsors:true,show_gallery:true,show_news:true,show_live_stream:false,footer_text:"",...settings});
      setSections(Array.isArray(homepage_sections) && homepage_sections.length ? homepage_sections : DEFAULT_SECTIONS);
      setSeo({meta_title:"",meta_description:"",...seoRes.data});
    }).catch(err=>{if(active) setLoadError(getErrorMessage(err));}).finally(()=>{if(active) setIsLoading(false);});
    return ()=>{active=false;};
  }, [selectedId,reload]);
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
  const save = async () => {
    if (!selectedId || isSaving || isLoading || loadError) return;
    setIsSaving(true); setSaved(false); setError(null);
    try {
      const results=await Promise.all([
        supabase.from("website_themes").upsert({...theme,tournament_id:selectedId},{onConflict:"tournament_id"}),
        supabase.from("site_settings").upsert({...site,homepage_sections:sections,tournament_id:selectedId},{onConflict:"tournament_id"}),
        supabase.from("seo_settings").upsert({...seo,tournament_id:selectedId},{onConflict:"tournament_id"}),
      ]);
      const errors=results.filter(r=>r.error);
      if(errors.length) throw new Error(errors.map(r=>r.error?.message).join("; "));
      setSaved(true);
    } catch(err){setError(getErrorMessage(err));} finally{setIsSaving(false);}
  };

  const applyTemplate = (t: { primary: string; secondary: string; accent: string; layout: string }) => {
    setTheme((prev) => ({ ...prev, primary_color: t.primary, secondary_color: t.secondary, accent_color: t.accent, layout_variant: t.layout }));
  };

  const applyCustomTheme = (t: CustomTheme) => {
    setTheme((prev) => ({ ...prev, primary_color: t.primary_color, secondary_color: t.secondary_color, accent_color: t.accent_color, layout_variant: t.layout_variant, font_heading:t.font_heading ?? prev.font_heading, font_body:t.font_body ?? prev.font_body,dark_mode_enabled:t.dark_mode_enabled ?? prev.dark_mode_enabled }));
  };

  const saveAsCustomTheme = async () => {
    if (!profile || !newThemeName.trim() || themeBusy) return;
    setThemeBusy(true);setError(null);
    try {
    const { data, error } = await supabase.from("custom_themes").insert({
      organizer_id: profile.id, name: newThemeName.trim(), primary_color: theme.primary_color, secondary_color: theme.secondary_color,
      accent_color: theme.accent_color, font_heading: theme.font_heading, font_body: theme.font_body, layout_variant: theme.layout_variant,
      dark_mode_enabled: theme.dark_mode_enabled,
    }).select().single();
    if(error) throw error;
    if (data) setCustomThemes((prev) => [...prev, data as CustomTheme]);
    setNewThemeName("");
    }catch(err){setError(getErrorMessage(err));}finally{setThemeBusy(false);}
  };

  const resetTheme = () => applyTemplate(BASE_TEMPLATES[0]);

  const toggleSection = (key: string) => setSections((prev) => prev.map((s) => (s.key === key ? { ...s, visible: !s.visible } : s)));

  const selected=tournaments.find(t=>t.id===selectedId);
  const moveSection=(index:number,delta:number)=>setSections(prev=>{const next=[...prev],target=index+delta;if(target<0||target>=next.length)return prev;[next[index],next[target]]=[next[target],next[index]];return next;});
  if (tournamentsLoading) return null;
  if (tournaments.length === 0) return <EmptyState icon={Globe} title="Create a tournament first" />;

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 sm:p-6">
      <title>Website Builder · Scorio</title>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><div className="mb-1 flex items-center gap-2 text-xs text-[var(--color-muted)]"><Globe size={14}/> Tournament website</div><h1 className="font-heading text-2xl font-bold text-[var(--color-heading)]">Website Builder</h1></div>
        <div className="flex flex-wrap items-center gap-2">
          <TournamentSelector tournaments={tournaments} selectedId={selectedId} onChange={id=>{if(!isSaving&&!themeBusy)setSelectedId(id);}}/>
          {selected&&<a href={getTournamentUrl(selected.slug)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"><ExternalLink size={15}/> View site</a>}
          <button onClick={save} disabled={isSaving||isLoading||!!loadError||!selectedId} className="flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-on-primary)] disabled:opacity-50">{isSaving?<ButtonSpinner/>:<Check size={16}/>} Save changes</button>
        </div>
      </header>
      <div className="flex flex-wrap gap-2 text-xs">{[["Branding","branding"],["Pages","pages"],["Navigation","navigation"],["Media","media"],["Domain","domain"]].map(([label,path])=><Link key={path} to={`/dashboard/${path}`} className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 hover:bg-[var(--color-surface)]">{label}</Link>)}</div>
      {isLoading?<PageLoader label="Loading website settings..."/>:loadError?<ErrorState message={loadError} onRetry={()=>setReload(x=>x+1)}/>:<>
        {saved&&<SuccessBanner message="Website settings saved."/>}
        {error&&<ErrorState message={error}/>}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(340px,440px)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <nav aria-label="Website builder tools" className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
              {([{key:"branding",label:"Design",icon:Palette},{key:"sections",label:"Homepage",icon:Layers},{key:"themes",label:"Templates",icon:LayoutTemplate},{key:"seo",label:"SEO",icon:Search}] as const).map(({key,label,icon:Icon})=><button key={key} onClick={()=>setTab(key)} aria-pressed={tab===key} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs font-medium ${tab===key?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]"}`}><Icon size={17}/>{label}</button>)}
            </nav>
            <fieldset disabled={isSaving} className="min-w-0 space-y-4">
          {tab === "branding" && (
            <section className="space-y-4 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-sm font-semibold text-[var(--color-heading)]">Branding</h2>
                <button onClick={resetTheme} className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-muted)] hover:text-[var(--color-danger)]">
                  <RotateCcw size={13} /> Reset theme
                </button>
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
              <SelectField label="Layout" value={theme.layout_variant} onChange={(v) => setTheme((t) => ({ ...t, layout_variant: v }))} options={[{ value: "classic", label: "Classic" }, { value: "modern", label: "Modern" }, { value: "minimal", label: "Minimal" }]} />
              <CheckboxField label="Enable dark mode toggle on public site" checked={theme.dark_mode_enabled} onChange={(v) => setTheme((t) => ({ ...t, dark_mode_enabled: v }))} />
              <TextField label="Site title" value={site.site_title ?? ""} onChange={(v) => setSite((s) => ({ ...s, site_title: v }))} />
              <TextField label="Tagline" value={site.tagline ?? ""} onChange={(v) => setSite((s) => ({ ...s, tagline: v }))} />
              <TextAreaField label="Footer text" value={site.footer_text ?? ""} onChange={(v) => setSite((s) => ({ ...s, footer_text: v }))} />

              <div
                className="mt-2 rounded-lg border border-[var(--color-border)] p-5 text-center"
                style={{ background: `linear-gradient(135deg, ${theme.primary_color}22, ${theme.secondary_color}22)` }}
              >
                <p style={{ fontFamily: theme.font_heading, color: theme.primary_color }} className="text-lg font-semibold">{site.site_title || "Your Tournament"}</p>
                <p style={{ fontFamily: theme.font_body }} className="text-xs text-[var(--color-muted)]">Live preview</p>
              </div>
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
                <h2 className="mb-3 font-heading text-sm font-semibold text-[var(--color-heading)]">Professional templates</h2>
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

            </fieldset>
          </div>
          <aside className="min-w-0 xl:sticky xl:top-4">
            <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3">
                <div><h2 className="text-sm font-semibold">Live design preview</h2><p className="text-[11px] text-[var(--color-muted)]">Illustrative layout · changes appear before saving</p></div>
                <div className="flex items-center gap-1">
                  <button aria-label="Desktop preview" aria-pressed={device==="desktop"} onClick={()=>setDevice("desktop")} className={`rounded-lg p-2 ${device==="desktop"?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}><Monitor size={17}/></button>
                  <button aria-label="Mobile preview" aria-pressed={device==="mobile"} onClick={()=>setDevice("mobile")} className={`rounded-lg p-2 ${device==="mobile"?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}><Smartphone size={17}/></button>
                  <button aria-label="Toggle preview appearance" aria-pressed={darkPreview} onClick={()=>setDarkPreview(x=>!x)} className="rounded-lg p-2 text-[var(--color-muted)]">{darkPreview?<Sun size={17}/>:<Moon size={17}/>}</button>
                </div>
              </header>
              <div className="min-h-[510px] bg-[var(--color-surface-secondary)] p-3 sm:p-5">
                <div className={`mx-auto overflow-hidden rounded-xl border shadow-sm transition-all ${device==="mobile"?"max-w-[320px]":"w-full"}`} style={{background:darkPreview?"#101827":"#fff",color:darkPreview?"#e8eef7":"#172033",borderColor:darkPreview?"#344155":"#dce2eb",fontFamily:theme.font_body}}>
                  <div className="flex items-center gap-2 border-b px-3 py-2 text-[10px] opacity-70"><span className="h-2 w-2 rounded-full bg-red-400"/><span className="h-2 w-2 rounded-full bg-yellow-400"/><span className="h-2 w-2 rounded-full bg-green-400"/><span className="truncate">{selected?.slug||"your-tournament"}</span></div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" style={{borderBottom:"1px solid #8883"}}><span className="text-sm font-bold" style={{fontFamily:theme.font_heading}}>{site.site_title||selected?.name}</span><span className="text-[10px] opacity-70">Home · Scores · Teams</span></div>
                  <div className={`space-y-4 ${theme.layout_variant==="minimal"?"p-3":"p-4"}`}>
                    {sections.filter(x=>x.visible&&(x.key!=="sponsors"||site.show_sponsors)&&(x.key!=="news"||site.show_news)&&(x.key!=="gallery"||site.show_gallery)).map(x=>x.key==="hero"?<div key={x.key} className={`overflow-hidden p-5 text-white ${theme.layout_variant==="modern"?"rounded-2xl":theme.layout_variant==="minimal"?"rounded-sm":"rounded-lg"}`} style={{background:`linear-gradient(135deg,${theme.primary_color},${theme.secondary_color})`}}><p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Tournament</p><h3 className="mt-3 text-xl font-bold" style={{fontFamily:theme.font_heading}}>{selected?.name||site.site_title||"Your tournament"}</h3><p className="mt-2 text-xs opacity-90">{site.tagline||"Fixtures, results and updates"}</p><span className="mt-4 inline-block rounded-md px-3 py-1.5 text-[10px] font-semibold" style={{background:"#fff",color:theme.primary_color}}>View matches</span></div>:<div key={x.key}><h3 className="mb-2 text-xs font-semibold" style={{fontFamily:theme.font_heading}}>{SECTION_LABELS[x.key]??x.key}</h3><div className="grid grid-cols-2 gap-2">{[0,1].map(i=><div key={i} className="rounded-lg border p-3" style={{borderColor:"#8884"}}><span className="block h-2 w-12 rounded-full" style={{background:i?theme.secondary_color:theme.accent_color}}/><span className="mt-2 block h-2 w-3/4 rounded bg-current opacity-10"/><span className="mt-2 block h-2 w-1/2 rounded bg-current opacity-10"/></div>)}</div></div>)}
                  </div>
                  <footer className="border-t px-4 py-3 text-[10px] opacity-70">{site.footer_text||`© ${selected?.name||"Tournament"} · Powered by Scorio`}</footer>
                </div>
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
