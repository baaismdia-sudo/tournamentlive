import {PlanFeaturePicker} from "../../features/admin/components/PlanFeaturePicker";
import { rentalDurations, money } from "../../lib/rentals";
import { useState } from "react";
import { Copy } from "lucide-react";
import { AdminDataTable, type Column } from "../../features/admin/components/AdminDataTable";
import { Drawer } from "../../features/admin/components/Drawer";
import { useAdminTable } from "../../features/admin/hooks/useAdminTable";
import { ButtonSpinner } from "../../components/ui/LoadingSpinner";
import {supabase} from "../../lib/supabaseClient";
import {availableRentalSlug,normalizeRentalSlug,isRentalSlugConflict} from "../../features/admin/rentalPlanSlug";
import { getErrorMessage } from "../../lib/errors";

interface RentalPlan {
  id: string;
  name: string;
  slug: string;
  duration: string;
  price_cents: number;
  custom_duration_days:number|null;
  currency: string;
  features: string[];
  max_teams: number | null;
  tier: string; max_tournaments: number|null; addon_prices: Record<string,number>; addon_max_hours:number;
  is_active: boolean;
  sort_order: number;
}

const DURATIONS = Object.keys(rentalDurations);

const emptyForm = {
  name: "",
  slug: "",
  duration: "1_day",
  price_cents: 0,
  custom_duration_days: "",
  currency: "INR",
  features: "",
  max_teams: "",
  tier:"essential", max_tournaments:"1", addon_prices:"2:49, 5:99, 10:179", addon_max_hours:"10",
  is_active: true,
  sort_order: 0,
};

export default function RentalPlansPage() {
  const table = useAdminTable<RentalPlan>("rental_plans", "name");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<RentalPlan | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [actionError,setActionError]=useState<string|null>(null);
  const [slugEdited,setSlugEdited]=useState(false);
  const [busyDuplicate,setBusyDuplicate]=useState(false);
  async function existingSlugs(exceptId?:string){
    const slugs:string[]=[];
    for(let offset=0;;offset+=1000){
      let q=supabase.from("rental_plans").select("slug").order("id").range(offset,offset+999);
      if(exceptId)q=q.neq("id",exceptId);
      const {data,error}=await q;
      if(error)throw error;
      slugs.push(...(data??[]).map(row=>row.slug));
      if((data??[]).length<1000)break;
    }
    return slugs;
  }
  async function createWithUniqueSlug(values:Record<string,unknown>,preferred:string){
    // The database constraint remains authoritative, including simultaneous saves.
    for(let attempt=0;attempt<3;attempt++){
      const slug=availableRentalSlug(preferred,await existingSlugs());
      try{await table.create({...values,slug});return;}catch(err){if(!isRentalSlugConflict(err)||attempt===2)throw err;}
    }
  }

  const openCreate = () => {
    setEditing(null);
    setFormError(null);setSlugEdited(false);
    setForm(emptyForm);
    setDrawerOpen(true);
  };

  const openEdit = (plan: RentalPlan) => {
    setEditing(plan);setFormError(null);setSlugEdited(true);
    setForm({
      name: plan.name,
      slug: plan.slug,
      duration: plan.duration,
      price_cents: plan.price_cents,
      custom_duration_days: plan.custom_duration_days?.toString()??"",
      currency: plan.currency,
      features: plan.features.join(", "),
      max_teams: plan.max_teams?.toString() ?? "",
      tier:plan.tier??"legacy",max_tournaments:String(plan.max_tournaments??1),addon_prices:Object.entries(plan.addon_prices??{}).map(([h,v])=>h+":"+v/100).join(", "),addon_max_hours:String(plan.addon_max_hours??10),
      is_active: plan.is_active,
      sort_order: plan.sort_order,
    });
    setDrawerOpen(true);
  };

  const duplicate = async (plan: RentalPlan) => {
    if(busyDuplicate)return;setBusyDuplicate(true);setActionError(null);
    try{await createWithUniqueSlug({
      name: `${plan.name} (Copy)`,
      duration: plan.duration,
      price_cents: plan.price_cents,
      custom_duration_days: plan.custom_duration_days,
      currency: plan.currency,
      features: plan.features,
      max_teams: plan.max_teams, tier:plan.tier,max_tournaments:plan.max_tournaments,addon_prices:plan.addon_prices,addon_max_hours:plan.addon_max_hours,
      is_active: false,
      sort_order: plan.sort_order + 1,
    },plan.slug+"-copy");}catch(err){setActionError(isRentalSlugConflict(err)?"A plan with this identifier already exists. Please try again.":getErrorMessage(err));}finally{setBusyDuplicate(false);}
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setIsSaving(true);
    try {
      if(!form.name.trim()||!Number.isSafeInteger(form.price_cents)||form.price_cents<0||!/^([A-Z]{3})$/.test(form.currency))throw new Error("Enter a valid name, slug, price and currency.");
      if(form.duration==="custom"&&(!Number.isInteger(Number(form.custom_duration_days))||Number(form.custom_duration_days)<1||Number(form.custom_duration_days)>36500))throw new Error("Enter 1–36500 custom rental days.");
      const preferred=normalizeRentalSlug(form.slug||form.name)||"plan";
      const maxSlots=Number(form.max_tournaments),maxHours=Number(form.addon_max_hours);
      if(!Number.isInteger(maxSlots)||maxSlots<1||maxSlots>20||!Number.isInteger(maxHours)||maxHours<0||maxHours>720)throw new Error("Enter 1–20 tournament slots and 0–720 add-on hours.");
      const addonPrices:Record<string,number>={};
      for(const item of form.addon_prices.split(",").map(x=>x.trim()).filter(Boolean)){const [h,v,...rest]=item.split(":").map(x=>x.trim());if(rest.length||!/^\d+$/.test(h)||Number(h)<1||Number(h)>720||!v||!Number.isFinite(Number(v))||Number(v)<0||Object.prototype.hasOwnProperty.call(addonPrices,String(Number(h))))throw new Error("Use unique hour:price pairs, e.g. 2:49, 5:99, 10:179.");addonPrices[String(Number(h))]=Math.round(Number(v)*100);}
      const features=form.features.split(",").map(f=>f.trim()).filter(Boolean);
      const values = {
        name: form.name.trim(),
        slug: editing&&form.slug===editing.slug?editing.slug:preferred,
        duration: form.duration,
        custom_duration_days: form.duration==="custom"?Number(form.custom_duration_days):null,
        price_cents: Number(form.price_cents),
        currency: form.currency,
        features, tier:form.tier,max_tournaments:maxSlots,addon_prices:addonPrices,addon_max_hours:maxHours,has_public_website:features.includes("public_website"),has_custom_domain:features.includes("custom_domain"),has_white_label:features.includes("white_label"),has_priority_support:features.includes("priority_support"),
        max_teams: form.max_teams ? Number(form.max_teams) : null,
        is_active: form.is_active,
        sort_order: Number(form.sort_order),
      };
      if (editing) {
        if(values.slug!==editing.slug&&availableRentalSlug(preferred,await existingSlugs(editing.id))!==preferred){
          throw new Error("This slug belongs to another rental plan (including disabled plans). Choose a different slug; the existing plan will not be overwritten.");
        }
        await table.update(editing.id, values);
      } else {
        await createWithUniqueSlug(values,preferred);
      }
      setDrawerOpen(false);
    } catch (err) {
      setFormError(isRentalSlugConflict(err)?"This slug belongs to another rental plan. Choose a different slug and save again.":getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const columns: Column<RentalPlan>[] = [
    { header: "Name", render: (p) => <span className="font-medium text-[var(--color-heading)]">{p.name}</span> },
    { header: "Duration", render: (p) => <span className="capitalize">{p.duration==="custom"?`${p.custom_duration_days??"?"} days`:rentalDurations[p.duration]??p.duration}</span> },
    { header: "Price", render: (p) => money(p.price_cents,p.currency) },
    {header:"Tier / slots",render:p=><span className="capitalize">{p.tier} · {p.max_tournaments??1}</span>},
    {header:"Add-ons",render:p=><span className="text-xs">{Object.entries(p.addon_prices??{}).map(([h,v])=>h+"h "+money(v,p.currency)).join(" · ")||"Disabled"}</span>},
    { header: "Max Teams", render: (p) => p.max_teams ?? "Unlimited" },
    {
      header: "Status",
      render: (p) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${p.is_active ? "bg-[color:color-mix(in_srgb,var(--color-success)_10%,transparent)] text-[var(--color-success)]" : "bg-[color:color-mix(in_srgb,var(--color-muted)_10%,transparent)] text-[var(--color-muted)]"}`}>
          {p.is_active ? "Active" : "Disabled"}
        </span>
      ),
    },
    {
      header: "Duplicate",
      render: (p) => (
        <button disabled={busyDuplicate} onClick={() => void duplicate(p)} className="text-[var(--color-muted)] hover:text-[var(--color-primary-ink)]" aria-label="Duplicate plan">
          <Copy size={15} />
        </button>
      ),
    },
  ];

  return (
    <>
      <title>Rental Plans · Scorio Admin</title>
      {actionError&&<p role="alert" className="px-3 text-sm text-[var(--color-danger)]">{actionError}</p>}
      <AdminDataTable
        title="Rental Plans"
        description="The pricing tiers organizers see at checkout and on the landing page."
        columns={columns}
        rows={table.rows}
        isLoading={table.isLoading}
        error={table.error}
        search={table.search}
        onSearchChange={table.setSearch}
        onCreate={openCreate}
        onEdit={openEdit}
        onDelete={(p) => {if(window.confirm("Disable this rental plan? Existing rental contracts are retained.")){setActionError(null);void table.update(p.id,{is_active:false}).catch(e=>setActionError(getErrorMessage(e)));}}}
        page={table.page}
        totalPages={table.totalPages}
        onPageChange={table.setPage}
        emptyLabel="No rental plans yet"
      />

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editing ? "Edit plan" : "New plan"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)] dark:bg-red-900/20">{formError}</p>}
          <TextField label="Name" value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v, ...(!editing&&!slugEdited?{slug:normalizeRentalSlug(v)}:{}) }))} />
          <TextField label="Slug" value={form.slug} onChange={(v) => {setSlugEdited(true);setForm((f) => ({ ...f, slug: v }));}} />
          {!editing&&<p className="text-xs text-[var(--color-muted)]">A unique slug is generated automatically if the name is already used.</p>}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">Duration</label>
            <select
              value={form.duration}
              onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              {DURATIONS.map((d) => (
                <option key={d} value={d}>{rentalDurations[d]}</option>
              ))}
            </select>
          </div>
          {form.duration==="custom"&&<TextField label="Custom duration (days)" type="number" value={form.custom_duration_days} onChange={v=>setForm(f=>({...f,custom_duration_days:v}))}/>}
          <div className="grid grid-cols-2 gap-3">
            <TextField label={`Price (${form.currency})`} type="number" value={String(form.price_cents/100)} onChange={(v) => setForm((f) => ({ ...f, price_cents: Math.round(Number(v)*100) }))} />
            <TextField label="Currency" value={form.currency} onChange={(v) => setForm((f) => ({ ...f, currency: v }))} />
          </div>
          <label className="block text-sm">Tier<select className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2.5" value={form.tier} onChange={e=>setForm(f=>({...f,tier:e.target.value}))}>{["essential","premium","legacy"].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
          <TextField label="Tournament slots per rental" type="number" value={form.max_tournaments} onChange={v=>setForm(f=>({...f,max_tournaments:v}))}/>
          <TextField label="Add-ons (hours:price in currency units, comma-separated; blank disables)" value={form.addon_prices} onChange={v=>setForm(f=>({...f,addon_prices:v}))}/>
          <TextField label="Maximum total add-on hours per tournament" type="number" value={form.addon_max_hours} onChange={v=>setForm(f=>({...f,addon_max_hours:v}))}/>
          <p className="text-xs text-[var(--color-muted)]">Feature and slot changes apply to new contracts. Existing contracts can be overridden in Tournament rentals.</p>
          <TextField label="Max teams (blank = unlimited)" type="number" value={form.max_teams} onChange={(v) => setForm((f) => ({ ...f, max_teams: v }))} />
          <PlanFeaturePicker value={form.features} onChange={v=>setForm(f=>({...f,features:v}))}/>
          <TextField label="Sort order" type="number" value={String(form.sort_order)} onChange={(v) => setForm((f) => ({ ...f, sort_order: Number(v) }))} />
          <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} className="rounded" />
            Active (visible on pricing page)
          </label>
          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60"
          >
            {isSaving && <ButtonSpinner />}
            {editing ? "Save changes" : "Create plan"}
          </button>
        </form>
      </Drawer>
    </>
  );
}

function TextField({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[color:color-mix(in_srgb,var(--color-primary)_20%,transparent)]"
      />
    </div>
  );
}
