import { Link } from "react-router-dom";
import { Radio } from "lucide-react";
import "../premium.css";
interface MatchCardTeam {name:string; logo_url:string|null}
interface Match {id:string; status:string; scheduled_at:string|null; home_score:number; away_score:number; home:MatchCardTeam|null; away:MatchCardTeam|null}
export function MatchCard({match}:{match:Match}) {
  const isLive=["live","half_time","extra_time","penalty_shootout","warm_up"].includes(match.status);
  const isScheduled=["scheduled","pending","postponed","cancelled"].includes(match.status);
  return <Link to={`/live/${match.id}`} className="sp-match"><div className="sp-match-meta">{isLive?<span className="sp-match-live"><Radio size={13}/> LIVE · {match.status==="live"?"In play":match.status.replaceAll("_"," ")}</span>:<span className="capitalize">{match.status.replaceAll("_"," ")}</span>}{match.scheduled_at&&<span>{new Date(match.scheduled_at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span>}</div><div className="sp-match-score"><Team team={match.home}/><strong className="sp-score">{isScheduled?"VS":`${match.home_score} – ${match.away_score}`}</strong><Team team={match.away}/></div></Link>
}
function Team({team}:{team:MatchCardTeam|null}) {
  const initials=team?.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()??"—";
  return <div className="sp-match-team"><span className="sp-team-emblem">{team?.logo_url?<img src={team.logo_url} alt="" loading="lazy"/>:initials}</span><span>{team?.name??"TBD"}</span></div>;
}
