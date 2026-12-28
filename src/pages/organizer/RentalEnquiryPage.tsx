import {livePlatformPolling} from "../../lib/observability/livePlatformPolling";
import { Link, useSearchParams } from "react-router-dom";
import { rentalRef, money, rentalDurations } from "../../lib/rentals";
import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { TextField, TextAreaField, SelectField } from "../../features/admin/components/FormField";
import { ButtonSpinner } from "../../components/ui/LoadingSpinner";
import { submitRentalEnquiry } from "../../services/supabase/rentalEnquiries";
import { getErrorMessage } from "../../lib/errors";

interface Plan { id: string; name: string; duration: string; price_cents: number; currency: string; max_tournaments:number|null }
interface AddonOption {subscription_id:string;tournament_id:string;tournament_name:string;plan_id:string;plan_name:string;currency:string;addon_prices:Record<string,number>;remaining_hours:number}
interface TournamentOption { id: string; name: string; sport: string; rental_plan_id: string|null; starts_at:string|null; ends_at:string|null }

const emptyForm = {
  rentalPlanId: "", tournamentId: "", fullName: "", organizationName: "", tournamentName: "", sport: "",
  country: "India", state: "", city: "", contactEmail: "", contactPhone: "", whatsappNumber: "",
  requestedStartAt: "", tournamentStartsAt: "", tournamentEndsAt: "", expectedTeams: "", expectedPlayers: "", message: "", couponCode: "",
};

export default function RentalEnquiryPage() {
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const [addonMode,setAddonMode]=useState(params.has("addon"));
  const [addonOptions,setAddonOptions]=useState<AddonOption[]>([]);
  const [addonId,setAddonId]=useState(params.get("addon")??"");
  const [addonHours,setAddonHours]=useState("");
  const [extraSlots,setExtraSlots]=useState<string[]>([]);
  const requestedTournament=params.get("tournament")??"";
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tournaments, setTournaments] = useState<TournamentOption[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{id:string;whatsappUrl:string}|null>(null);

  useEffect(() => {let alive=true; const load=async()=>{const {data,error}=await supabase.from("rental_plans").select("id, name, duration, price_cents, currency, max_tournaments").eq("is_active", true).order("sort_order");if(alive&&!error)setPlans(data??[]);};const stop=livePlatformPolling("rental_plans",load);return()=>{alive=false;stop();};},[]);
  useEffect(() => {
    if(profile) supabase.from("tournaments").select("id,name,sport,rental_plan_id,starts_at,ends_at").eq("organizer_id",profile.id).is("deleted_at", null).neq("status","suspended").then(({ data,error }) => {if(error){setError(error.message);return;}setTournaments(data??[]);const t=(data??[]).find(t=>t.id===requestedTournament);if(t)setForm(f=>({...f,tournamentId:t.id,tournamentName:t.name,sport:t.sport,tournamentStartsAt:t.starts_at?.slice(0,10)??"",tournamentEndsAt:t.ends_at?.slice(0,10)??""}));});
  }, [profile?.id,requestedTournament]);

  useEffect(() => {
    if (profile) {
      setForm((f) => ({ ...f, fullName: profile.full_name, organizationName: profile.full_name, contactEmail: profile.email, contactPhone: profile.phone ?? "", whatsappNumber: profile.phone ?? "" }));
    }
  }, [profile]);

  useEffect(()=>{if(profile)void supabase.rpc("my_rental_addon_options").then(({data,error})=>{if(error)setError(error.message);else setAddonOptions((data??[]) as AddonOption[]);});},[profile?.id]);
  const addon=addonOptions.find(a=>a.subscription_id===addonId);
  const slotLimit=plans.find(p=>p.id===form.rentalPlanId)?.max_tournaments??1;
  const selectTournament = (id: string) => {
    setExtraSlots([]);
    const t = tournaments.find((tt) => tt.id === id);
    setForm((f) => ({ ...f, tournamentId: id, tournamentName: t?.name ?? "", sport: t?.sport ?? "",  tournamentStartsAt:t?.starts_at?.slice(0,10)??"",tournamentEndsAt:t?.ends_at?.slice(0,10)??"" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t=addonMode?tournaments.find(t=>t.id===addon?.tournament_id):tournaments.find(t=>t.id===form.tournamentId);
    if (!t || (addonMode?(!addon||!addonHours||Number(addonHours)>addon.remaining_hours):!form.rentalPlanId) || !form.fullName || !form.organizationName || !form.contactPhone) {
      setError("Tournament, plan, name, organization and phone are required.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await submitRentalEnquiry({
        rentalPlanId: addonMode?addon!.plan_id:form.rentalPlanId, tournamentId: t.id, slotTournamentIds:addonMode?[t.id]:[t.id,...extraSlots.filter(Boolean).slice(0,slotLimit-1)],slotNames:addonMode?[t.name]:[t.name,...extraSlots.filter(Boolean).slice(0,slotLimit-1).map(id=>tournaments.find(x=>x.id===id)?.name??id)],addonSubscriptionId:addonMode?addonId:undefined,addonHours:addonMode?Number(addonHours):undefined, requestedStartAt:form.requestedStartAt?new Date(form.requestedStartAt).toISOString():undefined,
        fullName: form.fullName, organizationName: form.organizationName, tournamentName: t.name,
        sport: t.sport, country: form.country, state: form.state, city: form.city,
        contactEmail: form.contactEmail, contactPhone: form.contactPhone, whatsappNumber: form.whatsappNumber || form.contactPhone,
        tournamentStartsAt: form.tournamentStartsAt || undefined, tournamentEndsAt: form.tournamentEndsAt || undefined,
        expectedTeams: form.expectedTeams ? Number(form.expectedTeams) : undefined,
        expectedPlayers: form.expectedPlayers ? Number(form.expectedPlayers) : undefined,
        message: form.message, couponCode: addonMode?undefined:form.couponCode,
      });
      setSubmitted(result);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6 p-6">
      <title>Rental Enquiry · Scorio</title>
      <div>
        <h1 className="font-heading text-xl font-bold text-[var(--color-heading)]">Activate or renew a rental</h1>
        <p className="text-sm text-[var(--color-muted)]">Select your tournament and desired rental dates. Agree the contract and payment through WhatsApp; Scorio verifies payment before activation.</p>
      </div>

      {submitted ? (
        <div className="rounded-card border border-[color:color-mix(in_srgb,var(--color-success)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--color-success)_5%,transparent)] p-6 text-center">
          <MessageCircle size={28} className="mx-auto mb-3 text-[var(--color-success)]" />
          <p className="font-medium text-[var(--color-heading)]">Rental request saved</p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Use the button below to send your details to Scorio on WhatsApp. Your request has been saved; payment has not been collected.
          </p>
          <p className="my-3 break-all text-xs font-mono">{rentalRef(submitted.id)}</p><a href={submitted.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-black"><MessageCircle size={16}/> Open WhatsApp</a><Link className="mt-3 block text-sm text-[var(--color-primary-ink)]" to="/dashboard/subscription">Track my request</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-card border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)] dark:bg-red-900/20">{error}</p>}

          {tournaments.length===0&&<p className="text-sm">No available tournaments. <Link to="/dashboard/tournaments/new" className="underline">Create a tournament first.</Link></p>}
          <div className="flex gap-2">{[false,true].map(m=><button type="button" key={String(m)} onClick={()=>{setAddonMode(m);setError(null);}} className={`flex-1 rounded-lg border p-2 text-sm ${addonMode===m?"border-[var(--color-primary)] text-[var(--color-primary-ink)]":"border-[var(--color-border)]"}`}>{m?"Add-on hours":"Rent / renew"}</button>)}</div>
          {addonMode?<><SelectField label="Previously paid tournament" value={addonId} onChange={v=>{setAddonId(v);setAddonHours("");}} options={[{value:"",label:"Select a rental"},...addonOptions.filter(a=>a.remaining_hours>0&&Object.keys(a.addon_prices).length).map(a=>({value:a.subscription_id,label:a.tournament_name+" · "+a.plan_name}))]}/>
          {addon&&<><SelectField label="Additional hours" value={addonHours} onChange={setAddonHours} options={[{value:"",label:"Select extension"},...Object.entries(addon.addon_prices).filter(([h])=>Number(h)<=addon.remaining_hours).map(([h,v])=>({value:h,label:h+" hours — "+money(v,addon.currency)}))]}/><p className="text-xs text-[var(--color-muted)]">{addon.remaining_hours} hours remaining. Extends only this tournament after payment verification; expired rentals restart from approval.</p></>}
          {!addonOptions.length&&<p className="text-sm text-[var(--color-muted)]">No eligible paid rental is available for extension.</p>}</>:<>
          <SelectField label="Rental plan" value={form.rentalPlanId} onChange={(v) => {setForm((f) => ({ ...f, rentalPlanId: v }));setExtraSlots([]);}} options={[{ value: "", label: "Select a plan" }, ...plans.map((p) => ({ value: p.id, label: `${p.name} · ${rentalDurations[p.duration]??p.duration} — ${money(p.price_cents,p.currency)} · ${p.max_tournaments??1} slot(s)` }))]} />
          <SelectField label="Tournament to rent or renew" value={form.tournamentId} onChange={selectTournament} options={[{ value: "", label: "Select your tournament" }, ...tournaments.map((t) => ({ value: t.id, label: t.name }))]} />

          {Array.from({length:Math.max(0,slotLimit-1)},(_,i)=><SelectField key={i} label={`Tournament slot ${i+2} (optional)`} value={extraSlots[i]??""} onChange={v=>setExtraSlots(old=>{const next=[...old];next[i]=v;return next;})} options={[{value:"",label:"Leave available for admin assignment"},...tournaments.filter(t=>t.id!==form.tournamentId&&!extraSlots.some((id,j)=>j!==i&&id===t.id)).map(t=>({value:t.id,label:t.name}))]}/>)}
          {slotLimit>1&&<p className="text-xs text-[var(--color-muted)]">One payment covers these slots for the same base rental period. Contact Scorio to fill or replace a slot later.</p>}</>}
          <TextField label="Full name" value={form.fullName} onChange={(v) => setForm((f) => ({ ...f, fullName: v }))} />
          <TextField label="Organization" value={form.organizationName} onChange={(v) => setForm((f) => ({ ...f, organizationName: v }))} />
          <p className="text-sm text-[var(--color-muted)]">{form.tournamentName} {form.sport&&`· ${form.sport}`}</p>
          <TextField label="Requested rental activation (optional)" type="datetime-local" value={form.requestedStartAt} onChange={v=>setForm(f=>({...f,requestedStartAt:v}))}/><p className="text-xs text-[var(--color-muted)]">Choose a future date if needed. Early renewal will never remove remaining days.</p>

          <div className="grid grid-cols-3 gap-3">
            <TextField label="Country" value={form.country} onChange={(v) => setForm((f) => ({ ...f, country: v }))} />
            <TextField label="State" value={form.state} onChange={(v) => setForm((f) => ({ ...f, state: v }))} />
            <TextField label="City" value={form.city} onChange={(v) => setForm((f) => ({ ...f, city: v }))} />
          </div>

          <TextField label="Email" value={form.contactEmail} onChange={(v) => setForm((f) => ({ ...f, contactEmail: v }))} />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Phone" value={form.contactPhone} onChange={(v) => setForm((f) => ({ ...f, contactPhone: v }))} />
            <TextField label="WhatsApp number" value={form.whatsappNumber} onChange={(v) => setForm((f) => ({ ...f, whatsappNumber: v }))} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <TextField label="Tournament start" type="date" value={form.tournamentStartsAt} onChange={(v) => setForm((f) => ({ ...f, tournamentStartsAt: v }))} />
            <TextField label="Tournament end" type="date" value={form.tournamentEndsAt} onChange={(v) => setForm((f) => ({ ...f, tournamentEndsAt: v }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Expected teams" type="number" value={form.expectedTeams} onChange={(v) => setForm((f) => ({ ...f, expectedTeams: v }))} />
            <TextField label="Expected players" type="number" value={form.expectedPlayers} onChange={(v) => setForm((f) => ({ ...f, expectedPlayers: v }))} />
          </div>

          {!addonMode&&<><TextField label="Coupon code (optional)" value={form.couponCode} onChange={v=>setForm(f=>({...f,couponCode:v.toUpperCase()}))}/><p className="text-xs text-[var(--color-muted)]">The discount is validated and applied to your saved quote before WhatsApp confirmation.</p></>}
          <TextAreaField label="Additional notes (optional)" value={form.message} onChange={(v) => setForm((f) => ({ ...f, message: v }))} />

          <button type="submit" disabled={isSubmitting||!tournaments.length} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60">
            {isSubmitting && <ButtonSpinner />}
            <MessageCircle size={16} /> Save rental request
          </button>
        </form>
      )}
    </div>
  );
}
