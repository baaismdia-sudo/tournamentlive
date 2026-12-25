import { dateTime, money, rentalStatus, rentalDurations } from "../../lib/rentals";
import { getErrorMessage } from "../../lib/errors";
import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { AdminDataTable, type Column } from "../../features/admin/components/AdminDataTable";

interface SubscriptionRow {
  id: string;
  status: "trialing" | "active" | "past_due" | "cancelled" | "expired";
  starts_at: string;
  ends_at: string | null;
  auto_renew: boolean; paused_at?:string|null;
  tournament_id:string|null; tournament:{name:string}|null;plan_name_snapshot:string|null;price_cents_snapshot:number|null;currency_snapshot:string|null;duration_snapshot:string|null;
  organizer: { full_name: string; email: string } | null;
  plan: { name: string; price_cents: number; currency: string; duration: string } | null;
}

const STATUS_STYLE: Record<string, string> = {
  trialing: "bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)] text-[var(--color-warning)]",
  active: "bg-[color:color-mix(in_srgb,var(--color-success)_10%,transparent)] text-[var(--color-success)]",
  past_due: "bg-[color:color-mix(in_srgb,var(--color-danger)_10%,transparent)] text-[var(--color-danger)]",
  cancelled: "bg-[color:color-mix(in_srgb,var(--color-muted)_10%,transparent)] text-[var(--color-muted)]",
  expired: "bg-[color:color-mix(in_srgb,var(--color-muted)_10%,transparent)] text-[var(--color-muted)]",
};

const PAGE_SIZE = 15;

/**
 * Platform-wide subscription oversight — every organizer's plan, status, and
 * renewal date in one place. This is distinct from Rental Plans (which
 * defines what plans exist) and from an organizer's own Billing page (which
 * only shows their own subscription).
 */
export default function AdminSubscriptionsPage() {
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [params] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(params.get("status") ?? "");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase
      .from("subscriptions")
      .select(
        "id,status,starts_at,ends_at,auto_renew,paused_at,tournament_id,plan_name_snapshot,price_cents_snapshot,currency_snapshot,duration_snapshot,tournament:tournaments!subscriptions_tournament_id_fkey(name),organizer:profiles(full_name,email),plan:rental_plans(name,price_cents,currency,duration)",
        { count: "exact" }
      )
      .order("starts_at", { ascending: false })
      .range(from, to);
    if (statusFilter) query = query.eq("status", statusFilter);
    if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`, { foreignTable: "organizer" });
    const { data, error: err, count } = await query;
    if (err) {
      setError(err.message);
      setIsLoading(false);
      return;
    }
    setRows((data ?? []) as unknown as SubscriptionRow[]);
    setTotal(count ?? 0);
    setIsLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter, search]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const [busy,setBusy] = useState("");
  const act = async (row:SubscriptionRow, kind:"extend"|"suspend"|"pause"|"resume"|"cancel") => {
    if(busy)return;
    let args:Record<string,unknown>={p_subscription_id:row.id};
    if(kind==="extend"){const v=window.prompt("Extend the latest rental by how many days?","7");if(v===null)return;const days=Number(v);if(!Number.isInteger(days)||days<1||days>3650){notify("Enter a valid number of days.");return;}args.p_days=days;}
    if(kind==="cancel"){const reason=window.prompt("Reason for cancelling this rental (no automatic refund):");if(reason===null)return;args.p_reason=reason;}
    if(kind==="pause"&&!window.confirm("Pause rental now? Remaining time will be preserved."))return;
    if(kind==="suspend"&&!window.confirm("Suspend this rental and restrict access?"))return;
    setBusy(row.id);try{const {error}=await supabase.rpc(`admin_${kind}_subscription`,args);if(error)throw error;notify("Rental updated.");await load();}catch(err){notify(getErrorMessage(err));}finally{setBusy("");}
  };
  const columns: Column<SubscriptionRow>[] = [
    {
      header: "Organizer",
      render: (r) => (
        <div>
          <div className="font-medium text-[var(--color-heading)]">{r.organizer?.full_name ?? "—"}</div>
          <div className="text-xs text-[var(--color-muted)]">{r.organizer?.email ?? ""}</div>
        </div>
      ),
    },
    {header:"Tournament",render:r=>r.tournament?.name??"Legacy / unlinked"},
    {
      header: "Plan",
      render: (r) => (
        <div>
          <div>{r.plan_name_snapshot??r.plan?.name??"—"}</div>
          <div className="text-xs text-[var(--color-muted)]">{r.price_cents_snapshot==null?"Legacy amount not recorded":money(r.price_cents_snapshot,r.currency_snapshot??"INR")} · {rentalDurations[r.duration_snapshot??r.plan?.duration??""]??"—"}</div>
        </div>
      ),
    },
    {
      header: "Status",
      render: (r) => (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[r.status]}`}>
          {r.paused_at&&r.status==="past_due"?"Paused":rentalStatus(r.status,r.starts_at,r.ends_at??"")}
        </span>
      ),
    },
    { header: "Started", render: (r) => dateTime(r.starts_at) },
    { header: "Renews / Ends", render: (r) => dateTime(r.ends_at) },

    {
      header: "Actions",
      render: (r) => (
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          {r.tournament_id&&["active","trialing","expired"].includes(r.status)&&<button disabled={busy===r.id} onClick={()=>act(r,"extend")} className="text-[var(--color-primary-ink)] hover:underline">Extend</button>}
          {r.status==="active"&&r.tournament_id&&<button disabled={busy===r.id} onClick={()=>act(r,"pause")} className="text-[var(--color-warning)] hover:underline">Pause time</button>}
          {["active","trialing"].includes(r.status)&&<button disabled={busy===r.id} onClick={()=>act(r,"suspend")} className="text-[var(--color-warning)] hover:underline">Suspend</button>}
          {r.status==="past_due"&&<button disabled={busy===r.id} onClick={()=>act(r,"resume")} className="text-[var(--color-success)] hover:underline">Resume</button>}
          {["active","trialing","past_due"].includes(r.status)&&<button disabled={busy===r.id} onClick={()=>act(r,"cancel")} className="text-[var(--color-danger)] hover:underline">Cancel</button>}
        </div>
      ),
    },
  ];

  return (
    <>
      <title>Subscriptions · Scorio Admin</title>
      {toast && <div className="fixed right-4 top-4 z-50 rounded-lg bg-[var(--color-heading)] px-4 py-2 text-sm text-[var(--color-background)] shadow-lg">{toast}</div>}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {["", "trialing", "active", "past_due", "cancelled", "expired"].map((s) => (
          <button
            key={s || "all"}
            onClick={() => { setPage(1); setStatusFilter(s); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition ${
              statusFilter === s
                ? "border-[var(--color-primary)] bg-[color:color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary-ink)]"
                : "border-[var(--color-border)] text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]"
            }`}
          >
            {s==="trialing"?"Scheduled":s==="past_due"?"Suspended":s ? s.replace("_", " ") : "All"}
          </button>
        ))}
      </div>

      <AdminDataTable
        title="Tournament rentals"
        description="View rental contracts, dates, extensions, suspensions and expiry."
        columns={columns}
        rows={rows}
        isLoading={isLoading}
        error={error}
        search={search}
        onSearchChange={(v) => { setPage(1); setSearch(v); }}
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        onPageChange={setPage}
        emptyLabel="No subscriptions found"
      />
    </>
  );
}
