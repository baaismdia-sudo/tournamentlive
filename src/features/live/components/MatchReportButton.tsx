import {saveReportPdf,reportDate,readableLabel} from "../../../shared/utils/reportPdf";
import { useState } from "react";
import { FileDown } from "lucide-react";
import type { MatchRow, LiveScoreRow, MatchEventRow } from "../hooks/useRealtimeMatch";
import { exportToCsv, exportToJson } from "../../../shared/utils/exporters";

interface ReportData {
  match: MatchRow;
  liveScore: LiveScoreRow | null;
  events: MatchEventRow[];
  homeTeamName: string;
  awayTeamName: string;
  tournamentName: string;
  tournamentLogo?: string | null;
  venueName?: string;
  attendance?: number | null;
}

function buildSummary(data: ReportData) {
  return {
    tournament: data.tournamentName,
    match: `${data.homeTeamName} vs ${data.awayTeamName}`,
    score: `${data.liveScore?.home_score ?? data.match.home_score} - ${data.liveScore?.away_score ?? data.match.away_score}`,
    final_score: data.match.status === "completed" ? `${data.liveScore?.home_score ?? data.match.home_score} - ${data.liveScore?.away_score ?? data.match.away_score}` : null,
    status: data.match.status,
    venue: data.venueName ?? data.match.venue ?? "—",
    attendance: data.attendance ?? "—",
  };
}

export function MatchReportButton({ data }: { data: ReportData }) {
  const [open, setOpen] = useState(false);
  const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  const filenameBase = `match-report-${data.homeTeamName}-vs-${data.awayTeamName}`.toLowerCase().replace(/\s+/g, "-");

  const downloadPdf = async () => {
    setBusy(true);setError("");
    try{
      const summary=buildSummary(data);
      const events=data.events.filter(e=>!e.undone);
      await saveReportPdf({title:"Match report",brand:data.tournamentName||"Tournament",logoUrl:data.tournamentLogo,subtitle:data.match.round||"Match centre",filename:filenameBase+".pdf",score:{home:data.homeTeamName,away:data.awayTeamName,value:summary.score,status:readableLabel(data.match.status)},summary:[{label:"Scheduled",value:reportDate(data.match.scheduled_at,true)},{label:"Venue",value:summary.venue},{label:"Attendance",value:String(summary.attendance)},{label:"Recorded events",value:String(events.length)}],sections:[{heading:"Match timeline",headers:["Minute","Team","Event","Description"],rows:events.map(e=>[e.minute!=null?String(e.minute):"—",e.team_id===data.match.home_team_id?data.homeTeamName:e.team_id===data.match.away_team_id?data.awayTeamName:"—",readableLabel(e.event_type),e.description??"—"]),numericColumns:[0]}],note:data.match.status==="completed"?"Completed match. Undone events are excluded.":"This is a snapshot of the recorded match state, not a final result."});
    }catch(e){setError(e instanceof Error?e.message:"Could not generate match report");}finally{setBusy(false);}
  };

  const downloadCsv = () => {
    exportToCsv(
      data.events.filter((e) => !e.undone).map((e) => ({ minute: e.minute, event: e.event_type, description: e.description })),
      `${filenameBase}.csv`
    );
  };

  const downloadJson = () => {
    exportToJson([{ summary: buildSummary(data), timeline: data.events.filter((e) => !e.undone) }], `${filenameBase}.json`);
  };

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} disabled={busy} type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-xs font-semibold hover:bg-[var(--color-surface-secondary)] sm:text-sm">
        <FileDown size={15} /> {busy?"Preparing…":"Match Report"}
      </button>
      {error&&<p role="alert" className="text-xs text-[var(--color-danger)]">{error}</p>}
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] py-1 shadow-[var(--shadow-lg)]">
          <button onClick={() => { downloadPdf(); setOpen(false); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--color-surface-secondary)]">PDF</button>
          <button onClick={() => { downloadCsv(); setOpen(false); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--color-surface-secondary)]">CSV</button>
          <button onClick={() => { downloadJson(); setOpen(false); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[var(--color-surface-secondary)]">JSON</button>
        </div>
      )}
    </div>
  );
}
