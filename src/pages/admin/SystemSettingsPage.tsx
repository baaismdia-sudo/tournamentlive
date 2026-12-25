import {ImageUploadField} from "../../components/ui/ImageUploadField";
import {safeImageUrl} from "../../features/publicSite/design";
import MarketingDemoSettings from "./MarketingDemoSettings";
import { Phone, Mail, Instagram, MessageCircle, ExternalLink } from "lucide-react";
import { contactDetails, instagramUrl } from "../../features/marketing/hooks/platformContact";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { PageLoader } from "../../components/ui/LoadingSpinner";
import { SuccessBanner, ErrorState } from "../../components/ui/ErrorState";
import { ButtonSpinner } from "../../components/ui/LoadingSpinner";

interface SettingRow {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
}

const GROUPS: { title: string; keys: string[] }[] = [
  { title: "Branding", keys: ["website_name", "logo_url", "favicon_url", "primary_color", "secondary_color", "accent_color"] },
  { title: "Localization", keys: ["default_language", "default_timezone", "default_currency"] },
  
  { title: "Access", keys: ["registration_enabled", "google_login_enabled", "email_verification_required", "default_signup_role", "session_timeout_minutes"] },
  { title: "Platform", keys: ["maintenance_mode","announcement_bar"] },
];

function renderValue(v: unknown): string {
  if (typeof v === "string") return v;
  return v==null?"":JSON.stringify(v);
}

export default function SystemSettingsPage() {
  const [settings, setSettings] = useState<Record<string, SettingRow>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [uploadBusy,setUploadBusy]=useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error,setError]=useState("");
  const [savedKey, setSavedKey] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("system_settings")
      .select("*")
      .then(({ data,error }) => {
        if(error){setError(error.message);setIsLoading(false);return;}
        const map: Record<string, SettingRow> = {};
        const draftMap: Record<string, string> = {};
        (data ?? []).forEach((row) => {
          map[row.key] = row as SettingRow;
          draftMap[row.key] = renderValue(row.value);
          if(row.key==="social_links"){const social=row.value&&typeof row.value==="object"?row.value as Record<string,unknown>:{};draftMap.instagram=instagramUrl(social.instagram);}
        });
        const defaults:Record<string,string>={website_name:"Scorio",logo_url:"",favicon_url:"",primary_color:"#00E575",secondary_color:"#FF4500",accent_color:"#4DA3FF"};
        const overrides=(map.brand_overrides?.value??{}) as Record<string,string>;
        for(const key of Object.keys(defaults))draftMap[key]=overrides[key]??defaults[key];
        setSettings(map);
        setDrafts(draftMap);
        setIsLoading(false);
      });
  }, []);

  const save = async (key: string) => {
    setSavingKey(key);
    setSavedKey(null);setError("");
    try {
      const raw = drafts[key]??"";
      let parsed: unknown = raw;
      if (raw === "true" || raw === "false") parsed = raw === "true";
      else if (key==="session_timeout_minutes") parsed = Number(raw);
      if (["primary_color","secondary_color","accent_color"].includes(key)&&!/^#[0-9a-f]{6}$/i.test(raw)) throw new Error("Use a six-digit hex color.");
      if (["logo_url","favicon_url"].includes(key)&&raw&&!safeImageUrl(raw)) throw new Error("Upload an image or use a public HTTP(S) URL.");
      if(key==="contact_email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim()))throw new Error("Enter a valid email address.");
      if(["contact_phone","whatsapp_number"].includes(key)&&(!/^\+?[\d\s()-]+$/.test(raw.trim())||raw.replace(/\D/g,"").length<7||raw.replace(/\D/g,"").length>15))throw new Error("Enter a phone number with country code.");
      let dbKey=key;
      if(key==="instagram"){dbKey="social_links";const url=instagramUrl(raw);if(raw.trim()&&!url)throw new Error("Enter a valid Instagram username or profile URL.");const current=settings.social_links?.value;parsed={...(current&&typeof current==="object"&&!Array.isArray(current)?current:{}),instagram:url};}
      else if(["contact_email","contact_phone","whatsapp_number"].includes(key))parsed=raw.trim();
      const {data,error}=await supabase.from("system_settings").upsert({key:dbKey,value:parsed},{onConflict:"key"}).select("id,key,value,description").single();
      if(error||!data)throw new Error(error?.message||"Unable to save setting.");
      if(GROUPS[0].keys.includes(key)){
        const next={...(settings.brand_overrides?.value as Record<string,unknown>??{}),[key]:parsed};
        const {data:b,error:be}=await supabase.from("system_settings").upsert({key:"brand_overrides",value:next},{onConflict:"key"}).select("*").single();if(be)throw be;
        setSettings(prev=>({...prev,brand_overrides:b as SettingRow}));
      }
      setSettings(prev=>({...prev,[dbKey]:data as SettingRow}));window.dispatchEvent(new Event("scorio-settings-updated"));
      if(key==="instagram")setDrafts(d=>({...d,instagram:instagramUrl((data.value as Record<string,unknown>).instagram)}));
      setSavedKey(key);
    } catch(err){setError(err instanceof Error?err.message:"Unable to save setting.");} finally {
      setSavingKey(null);
    }
  };

  if (isLoading) return <PageLoader label="Loading system settings..." />;

  const contact=contactDetails(Object.values(settings));
  return (
    <div className="space-y-8 p-4 sm:p-6">
      <title>System Settings · Scorio Admin</title>
      <div>
        <h1 className="font-heading text-xl font-bold text-[var(--color-heading)]">System Settings</h1>
        <p className="text-sm text-[var(--color-muted)]">Platform-wide configuration. Public contact changes are reflected automatically.</p>
      </div>

      {error&&<ErrorState message={error}/>}
      <section className="space-y-5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-heading text-lg font-bold text-[var(--color-heading)]">Public contact & social links</h2><p className="mt-1 text-xs text-[var(--color-muted)]">These details appear on Scorio’s marketing contact page and footer.</p></div><a href="/contact" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold">View contact page <ExternalLink size={14}/></a></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[{key:"contact_phone",label:"Phone",value:contact.phone,icon:Phone},{key:"whatsapp_number",label:"WhatsApp",value:contact.whatsapp,icon:MessageCircle},{key:"contact_email",label:"Email",value:contact.email,icon:Mail},{key:"instagram",label:"Instagram",value:contact.instagram||"Not configured",icon:Instagram}].map(({key,label,value,icon:Icon})=><div key={key} className="min-w-0 space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-4"><div className="flex items-center gap-2 text-sm font-semibold"><Icon size={17} className="text-[var(--color-primary-ink)]"/>{label}</div><p className="break-all text-xs text-[var(--color-muted)]">Published: {value}</p><input aria-label={label} type={key==="contact_email"?"email":key==="instagram"?"text":"tel"} placeholder={key==="instagram"?"@username or Instagram URL":""} value={drafts[key]??""} onChange={e=>setDrafts(d=>({...d,[key]:e.target.value}))} className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5 text-sm"/><button disabled={savingKey!==null} onClick={()=>void save(key)} className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-[var(--color-on-primary)] disabled:opacity-50">{savingKey===key?"Saving…":savedKey===key?"Saved":"Save"}</button></div>)}
        </div>
      </section>
      <MarketingDemoSettings />
      {GROUPS.map((group) => (
        <section key={group.title} className="space-y-3 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          <h2 className="font-heading text-sm font-semibold text-[var(--color-heading)]">{group.title}</h2>
          {group.keys.map((key) => {
            const row = settings[key];
            if (!row) return null;
            const providerOnly=["email_verification_required","default_signup_role","session_timeout_minutes","default_language","default_timezone","default_currency"].includes(key);
            return (
              <div key={key} className="flex flex-wrap items-end gap-3 border-t border-[var(--color-border)] pt-3 first:border-t-0 first:pt-0">
                <div className="flex-1">
                  <label className="mb-1 block text-sm font-medium text-[var(--color-text)]">{row.description ?? key}</label>
                  {["logo_url","favicon_url"].includes(key)?<ImageUploadField label={key==="logo_url"?"Upload logo":"Upload favicon"} value={drafts[key]??""} onChange={v=>setDrafts(d=>({...d,[key]:v}))} onBusy={setUploadBusy}/>:<input
                    disabled={providerOnly}
                    type={["primary_color","secondary_color","accent_color"].includes(key)?"color":"text"}
                    value={drafts[key] ?? ""}
                    onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
                  />}{providerOnly&&<p className="mt-1 text-xs text-[var(--color-muted)]">Provider / application-level setting; not changed by this panel.</p>}
                </div>
                <button
                  onClick={() => save(key)}
                  disabled={savingKey !== null||uploadBusy||providerOnly}
                  className="flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60"
                >
                  {savingKey === key && <ButtonSpinner />}
                  Save
                </button>
                {savedKey === key && <SuccessBanner message="Saved" />}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
