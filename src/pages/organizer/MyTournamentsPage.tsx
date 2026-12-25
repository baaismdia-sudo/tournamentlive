import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useOrganizerTournaments } from "../../features/organizer/hooks/useOrganizerTournaments";
import { Copy, Eye, Share2, Archive, Globe, Lock } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { getTournamentUrl } from "../../lib/publicUrls";
import { AdminDataTable, type Column } from "../../features/admin/components/AdminDataTable";
import {
  setWebsiteVisibility, canChangeWebsiteVisibility, archiveTournament, deleteTournament, duplicateTournament,
} from "../../services/supabase/tournaments";

interface TournamentRow {
  id: string;
  name: string;
  slug: string;
  sport: string;
  status: string;
  logo_url: string | null;
  is_public: boolean;
  created_at: string;
  rental_ends_at: string | null;
  rental_starts_at: string | null;
  organizer_id: string;
  subscription_id:string|null;
}

const PAGE_SIZE = 15;

export default function MyTournamentsPage() {
  const {user,roleName}=useAuth();
  const [visibilityBusy,setVisibilityBusy]=useState<string|null>(null);
  const {tournaments,isLoading:scopeLoading,error:scopeError}=useOrganizerTournaments();
  const [params,setParams]=useSearchParams();
  const focus=params.get("tournament");
  const activeOnly=params.get("status")==="active";
  const ids=tournaments.filter(t=>!focus||focus===t.id).map(t=>t.id).join(",");
  const [rows, setRows] = useState<TournamentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = async () => {
    if(scopeLoading)return;
    setIsLoading(true);setError(scopeError);
    if(!ids){setRows([]);setTotal(0);setIsLoading(false);return;}
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase.from("tournaments").select("*", { count: "exact" }).is("deleted_at", null).in("id",ids.split(",")).order("created_at", { ascending: false }).range(from, to);
    if(activeOnly)query=query.in("status",["active","expiring"]);
    if (search) query = query.ilike("name", `%${search}%`);
    const { data, error: fetchError, count } = await query;
    if (fetchError) setError(fetchError.message);
    else {
      setRows((data ?? []) as TournamentRow[]);
      setTotal(count ?? 0);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, ids, activeOnly,scopeLoading,scopeError]);

  const withReload = (fn: (id: string) => Promise<void>) => async (id: string) => {
    try{await fn(id);await load();}catch(e){setError(e instanceof Error?e.message:((e as {message?:string})?.message??"Unable to update tournament"));}
  };

  const changeVisibility = async (row:TournamentRow) => {
    if (visibilityBusy) return;
    const next = !row.is_public;
    if (!next && !window.confirm("Make this website private? Public visitors will lose access; your rental will continue.")) return;
    setVisibilityBusy(row.id);
    try {
      await setWebsiteVisibility(row.id,next);
      await load();
      setToast(next ? "Website published. You can now share the link." : "Website is private.");
      setTimeout(()=>setToast(null),3000);
    } catch(e) {setError((e as {message?:string})?.message??"Unable to change visibility");}
    finally {setVisibilityBusy(null);}
  };

  const share = (row: TournamentRow) => {
    if(!row.is_public||!canChangeWebsiteVisibility(row)){setToast("An active rental and published site are required to share.");setTimeout(()=>setToast(null),3000);return;}
    const url = getTournamentUrl(row.slug);
    navigator.clipboard.writeText(url);
    setToast(`Link copied: ${url}`);
    setTimeout(() => setToast(null), 3000);
  };

  const statusColor: Record<string, string> = {
    draft: "bg-[color:color-mix(in_srgb,var(--color-muted)_10%,transparent)] text-[var(--color-muted)]",
    pending_payment: "bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)] text-[var(--color-warning)]",
    active: "bg-[color:color-mix(in_srgb,var(--color-success)_10%,transparent)] text-[var(--color-success)]",
    expiring: "bg-[color:color-mix(in_srgb,var(--color-warning)_10%,transparent)] text-[var(--color-warning)]",
    archived: "bg-[color:color-mix(in_srgb,var(--color-muted)_10%,transparent)] text-[var(--color-muted)]",
    suspended: "bg-[color:color-mix(in_srgb,var(--color-danger)_10%,transparent)] text-[var(--color-danger)]",
  };

  const columns: Column<TournamentRow>[] = [
    {
      header: "Tournament",
      render: (t) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg bg-[var(--color-surface-secondary)]">
            {t.logo_url ? <img src={t.logo_url} alt="" className="h-full w-full object-cover" /> : <span className="text-xs text-[var(--color-muted)]">🏆</span>}
          </div>
          <Link to={`/dashboard/tournaments/${t.id}`} className="font-medium text-[var(--color-heading)] hover:text-[var(--color-primary-ink)]">
            {t.name}
          </Link>
        </div>
      ),
    },
    { header: "Sport", render: (t) => t.sport },
    { header: "Status", render: (t) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${statusColor[t.status]}`}>{t.status.replace("_", " ")}</span> },
    { header: "Website", render: (t) => (t.is_public ? <a href={getTournamentUrl(t.slug)} target="_blank" rel="noreferrer" className="text-[var(--color-primary-ink)] hover:underline">/tournament/{t.slug}</a> : "Private") },
    { header: "Created", render: (t) => new Date(t.created_at).toLocaleDateString() },
    {
      header: "Actions",
      render: (t) => (
        <div className="flex items-center gap-2.5">
          <button onClick={() => share(t)} aria-label="Share" className="text-[var(--color-muted)] hover:text-[var(--color-primary-ink)]"><Share2 size={15} /></button>
          <a href={getTournamentUrl(t.slug)} target="_blank" rel="noreferrer" aria-label="Preview" className="text-[var(--color-muted)] hover:text-[var(--color-primary-ink)]"><Eye size={15} /></a>
          <button onClick={() => withReload(duplicateTournament)(t.id)} aria-label="Duplicate" className="text-[var(--color-muted)] hover:text-[var(--color-primary-ink)]"><Copy size={15} /></button>
          {roleName==="organizer" && user?.id===t.organizer_id && canChangeWebsiteVisibility(t) ? (
            <button disabled={!!visibilityBusy} onClick={()=>changeVisibility(t)} className="flex items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-xs font-semibold text-[var(--color-primary-ink)] disabled:opacity-50">{t.is_public?<Lock size={14}/>:<Globe size={14}/>} {visibilityBusy===t.id?"Saving…":t.is_public?"Make private":"Publish website"}</button>
          ) : !canChangeWebsiteVisibility(t) && t.status!=="archived" ? <Link to={`/dashboard/subscription/enquire?tournament=${t.id}`} className="text-xs font-semibold text-[var(--color-primary-ink)]">Rent / renew</Link> : null}
          <button onClick={() => withReload(archiveTournament)(t.id)} aria-label="Archive" className="text-[var(--color-muted)] hover:text-[var(--color-danger)]"><Archive size={15} /></button>
        </div>
      ),
    },
  ];

  return (
    <div className="relative">
      <title>My Tournaments · Scorio</title>
      {(focus||activeOnly)&&<div className="flex items-center justify-between gap-2 px-6 pt-5"><p className="text-sm text-[var(--color-muted)]">{activeOnly?"Active tournaments":"Selected tournament"}</p><button onClick={()=>{setPage(1);setParams({});}} className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold">Show all tournaments</button></div>}
      <AdminDataTable
        title="My Tournaments"
        description="Every tournament you've created, and their current status."
        columns={columns}
        rows={rows}
        isLoading={isLoading||scopeLoading}
        error={error}
        search={search}
        onSearchChange={(v) => { setPage(1); setSearch(v); }}
        onDelete={(t) => withReload(deleteTournament)(t.id)}
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        onPageChange={setPage}
        emptyLabel="No tournaments yet — create your first one"
      />
      {toast && (
        <div className="fixed bottom-6 right-6 rounded-lg bg-[var(--color-heading)] px-4 py-2.5 text-sm text-[var(--color-background)] shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
