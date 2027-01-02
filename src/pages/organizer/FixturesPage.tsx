import {FullSchedule} from "../../features/showcase/ShowcasePublic";
import {QualificationBuilder} from "../../features/organizer/components/QualificationBuilder";
import {downloadFixturePoster} from "../../shared/utils/fixturePoster";
import { useEffect, useState } from "react";
import {FixtureFormatBuilder} from "../../features/organizer/components/FixtureFormatBuilder";
import { supabase } from "../../lib/supabaseClient";
import { AdminDataTable, type Column } from "../../features/admin/components/AdminDataTable";
import { Drawer } from "../../features/admin/components/Drawer";
import { TextField } from "../../features/admin/components/FormField";
import { TournamentSelector } from "../../features/organizer/components/TournamentSelector";
import { useOrganizerTournaments } from "../../features/organizer/hooks/useOrganizerTournaments";
import { ButtonSpinner } from "../../components/ui/LoadingSpinner";
import { EmptyState } from "../../features/admin/components/EmptyState";
import { CalendarDays } from "lucide-react";

interface Fixture {
  id: string;
  round_name: string;
  scheduled_at: string | null;
  venue: string | null;
}
interface TeamOption { id: string; name: string }

const emptyForm = { round_name: "", scheduled_at: "", venue: "" };

export default function FixturesPage() {
  const { tournaments, selectedId, setSelectedId, isLoading: tournamentsLoading } = useOrganizerTournaments();
  if (tournamentsLoading) return null;
  if (tournaments.length === 0 || !selectedId) return <EmptyState icon={CalendarDays} title="Create a tournament first" />;
  return <FixtureWorkspace key={selectedId} selectedId={selectedId} tournaments={tournaments} setSelectedId={setSelectedId}/>;
}

function FixtureWorkspace({selectedId,tournaments,setSelectedId}:{selectedId:string;tournaments:ReturnType<typeof useOrganizerTournaments>["tournaments"];setSelectedId:(id:string)=>void}) {
  const [tab,setTab]=useState<"list"|"format"|"qualification"|"schedule">("schedule");
  const [search,setSearch]=useState("");
  const [posterBusy,setPosterBusy]=useState(false);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [rows, setRows] = useState<Fixture[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [editing,setEditing]=useState<Fixture|null>(null);

  useEffect(() => {
    let active=true;
    supabase.from("teams").select("id, name").eq("tournament_id", selectedId).is("deleted_at", null).then(({ data,error }) => {if(active){if(error)setError(error.message);else setTeams(data ?? []);}});
    return ()=>{active=false;};
  }, [selectedId]);

  const load = async () => {
    if (!selectedId) return;
    setIsLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase.from("fixtures").select("*").eq("tournament_id", selectedId).order("scheduled_at");
    if (fetchError) setError(fetchError.message);
    else setRows((data ?? []) as Fixture[]);
    setIsLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(isSaving)return;
    if(!form.round_name.trim()){setError("Enter a round name.");return;}
    setIsSaving(true);
    try {
      const {error}=editing?await supabase.rpc("edit_fixture_round",{p_fixture:editing.id,p_name:form.round_name,p_date:form.scheduled_at?new Date(form.scheduled_at).toISOString():null,p_venue:form.venue||null}):await supabase.from("fixtures").insert({
        tournament_id: selectedId,
        round_name: form.round_name,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        venue: form.venue || null,
      });
      if(error)throw error;
      setDrawerOpen(false);
      setForm(emptyForm);
      load();
    } catch(e){setError((e as Error).message);} finally {
      setIsSaving(false);
    }
  };

  const remove = async (f: Fixture) => {
    const {error}=await supabase.from("fixtures").delete().eq("id", f.id);if(error){setError(error.message);return;}
    load();
  };

  const columns: Column<Fixture>[] = [
    { header: "Round", render: (f) => <span className="font-medium text-[var(--color-heading)]">{f.round_name}</span> },
    { header: "Scheduled", render: (f) => (f.scheduled_at ? new Date(f.scheduled_at).toLocaleString() : "—") },
    { header: "Venue", render: (f) => f.venue ?? "—" },
  ];


  return (
    <>
      <title>Fixtures · Scorio</title>
      <div className="space-y-4 px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-xl font-bold text-[var(--color-heading)]">Fixture management</h1>
          <TournamentSelector tournaments={tournaments} selectedId={selectedId} onChange={setSelectedId} />
        </div>
        <nav aria-label="Fixture workspace" className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-1">
          {([["schedule","Schedule & bracket"],["format","Set up format"],["qualification","Next round"],["list","Manage rounds"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} className={`min-w-0 rounded-lg px-1.5 py-2.5 text-xs font-semibold sm:text-sm ${tab===id?"bg-[var(--color-primary)] text-[var(--color-on-primary)]":"text-[var(--color-muted)]"}`}>{label}</button>)}
        </nav>
        {tab==="list"&&!isLoading&&!rows.length&&<button className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-on-primary)]" onClick={()=>setTab("format")}>Set up tournament format</button>}
      </div>
      {tab==="schedule"&&<div className="mx-4 mt-4 space-y-3 sm:mx-6"><div className="flex flex-wrap gap-2"><button className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-on-primary)]" onClick={()=>setTab("format")}>Set up / generate fixtures</button><button className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold" onClick={()=>setTab("qualification")}>Create next round</button></div><FullSchedule id={selectedId} name={tournaments.find(t=>t.id===selectedId)?.name??"Tournament"} slug={tournaments.find(t=>t.id===selectedId)?.slug??"tournament"} staff/></div>}
      {tab==="format"&&<FixtureFormatBuilder tournamentId={selectedId} onCreated={()=>{void load();}} onCustomRound={()=>setTab("qualification")}/>}
      {tab==="qualification"&&<QualificationBuilder tournamentId={selectedId} teams={teams} onCreated={()=>{void load();}}/>}
      {tab==="list"&&<>
      <div className="mx-6 mt-4"><button disabled={posterBusy} className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold" onClick={async()=>{setPosterBusy(true);setError(null);try{const {data,error}=await supabase.from("matches").select("id,status,round,scheduled_at,venue,home:teams!matches_home_team_id_fkey(name,logo_url),away:teams!matches_away_team_id_fkey(name,logo_url)").eq("tournament_id",selectedId).order("scheduled_at");if(error)throw error;const matches=(data??[]) as unknown as import("../../shared/utils/fixturePoster").PosterMatch[];if(!matches.length)throw new Error("No matches to export");for(let i=0;i<matches.length;i+=12)await downloadFixturePoster(tournaments.find(t=>t.id===selectedId)?.name??"Tournament",matches.slice(i,i+12),"fixtures-"+(i/12+1));}catch(e){setError((e as Error).message);}finally{setPosterBusy(false);}}}>{posterBusy?"Preparing…":"Download fixture posters (PNG)"}</button></div>
      <AdminDataTable
        title="Fixtures"
        description="Rounds for the selected tournament. Matches within each round are managed from Matches."
        columns={columns}
        rows={rows.filter(f=>[f.round_name,f.venue,f.scheduled_at].some(v=>v?.toLowerCase().includes(search.trim().toLowerCase())))}
        isLoading={isLoading}
        error={error}
        search={search}
        onSearchChange={setSearch}
        onCreate={() => {setError(null);setEditing(null);setForm(emptyForm);setDrawerOpen(true);}}
        onEdit={f=>{setError(null);setEditing(f);setForm({round_name:f.round_name,scheduled_at:f.scheduled_at?new Date(new Date(f.scheduled_at).getTime()-new Date(f.scheduled_at).getTimezoneOffset()*60000).toISOString().slice(0,16):"",venue:f.venue??""});setDrawerOpen(true);}}
        onDelete={remove}
        page={1}
        totalPages={1}
        onPageChange={() => {}}
        emptyLabel="No fixtures yet — add teams, then generate or create rounds"
      />
      </>}

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editing?"Edit round":"New round"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
          <TextField label="Round name" value={form.round_name} onChange={(v) => setForm((f) => ({ ...f, round_name: v }))} />
          <TextField label="Scheduled at" type="datetime-local" value={form.scheduled_at} onChange={(v) => setForm((f) => ({ ...f, scheduled_at: v }))} />
          <TextField label="Venue" value={form.venue} onChange={(v) => setForm((f) => ({ ...f, venue: v }))} />
          <button type="submit" disabled={isSaving} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-60">
            {isSaving && <ButtonSpinner />}
            {editing?"Save changes":"Add round"}
          </button>
        </form>
      </Drawer>
    </>
  );
}
