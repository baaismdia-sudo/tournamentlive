import { ArrowRight, Play, Code2, Zap, Goal, CircleDot, Gamepad2, Users, Swords, Menu, Shield, Flag } from "lucide-react";
import { Button } from "../components/Button";
import "./Hero.css";

// An illustrative product mock-up, not a live ISL score feed.
const SEASON = "2026–27";
const clubs = {
  kbfc: { name: "Kerala Blasters FC", short: "KBFC", color: "#FFD43B" },
  mbsg: { name: "Mohun Bagan SG", short: "MBSG", color: "#24B67A" },
  bfc: { name: "Bengaluru FC", short: "BFC", color: "#4DA3FF" },
  mcfc: { name: "Mumbai City FC", short: "MCFC", color: "#72C7F1" },
  fcg: { name: "FC Goa", short: "FCG", color: "#FF8D48" },
  ebfc: { name: "East Bengal FC", short: "EBFC", color: "#F96E60" },
};
type Club = (typeof clubs)[keyof typeof clubs];
function TeamMark({ club }: { club: Club }) {
  return <span className="scorio-hero-crest" style={{ color: club.color }}><Shield aria-hidden="true"/><b>{club.short}</b></span>;
}
function DemoScore() {
  return <div className="scorio-hero-demo-score">
    <div className="scorio-hero-demo-team"><TeamMark club={clubs.kbfc}/><span>{clubs.kbfc.name}</span></div>
    <div className="scorio-hero-demo-result"><span className="scorio-hero-live">● DEMO LIVE</span><strong>2 – 1</strong><small>Second half · 67′</small></div>
    <div className="scorio-hero-demo-team"><TeamMark club={clubs.mbsg}/><span>{clubs.mbsg.name}</span></div>
  </div>;
}
function DemoHeader({mobile=false}: {mobile?:boolean}) {
  return <div className="scorio-hero-demo-header"><div><strong>ISL <span>{SEASON}</span></strong><small>Indian Super League</small></div>{mobile?<Menu size={14}/>:<div className="scorio-hero-demo-nav">Home <span>Fixtures</span><span>Standings</span><span>Teams</span></div>}</div>;
}
function ProductPreview() {
  return <div className="scorio-hero-preview" role="img" aria-label="Illustrative Scorio tournament website preview featuring Indian Super League 2026–27 teams Kerala Blasters FC and Mohun Bagan SG. Sample scores, fixtures and standings, not actual match data.">
    <div className="scorio-hero-devices" aria-hidden="true">
      <div className="scorio-hero-laptop"><div className="scorio-hero-laptop-screen"><DemoHeader/><DemoScore/><div className="scorio-hero-demo-panels">
        <div className="scorio-hero-demo-panel"><h3>Fixtures <span>Standings</span></h3>{[[clubs.kbfc,clubs.mbsg,"2 : 1"],[clubs.bfc,clubs.mcfc,"17:30"],[clubs.fcg,clubs.ebfc,"19:30"]].map(([home,away,score],i)=><div className="scorio-hero-fixture" key={i}><span>{(home as Club).short}</span><strong>{score as string}</strong><span>{(away as Club).short}</span></div>)}</div>
        <div className="scorio-hero-demo-panel"><h3>Standings <span>Sample</span></h3><div className="scorio-hero-standing scorio-hero-standing-head"><span>Club</span><span>P</span><span>Pts</span></div>{[[clubs.kbfc,3,7],[clubs.mbsg,3,6],[clubs.bfc,3,4],[clubs.fcg,3,3]].map(([club,p,pts],i)=><div className="scorio-hero-standing" key={i}><span>{i+1} {(club as Club).short}</span><span>{p as number}</span><strong>{pts as number}</strong></div>)}</div>
      </div></div><div className="scorio-hero-laptop-base"/></div>
      <div className="scorio-hero-phone"><div className="scorio-hero-phone-screen"><DemoHeader mobile/><DemoScore/><div className="scorio-hero-phone-tabs">Timeline <span>Lineups</span><span>Stats</span></div><div className="scorio-hero-timeline">{[["67′","Goal","KBFC"],["58′","Yellow card","MBSG"],["41′","Goal","MBSG"],["23′","Goal","KBFC"]].map(([time,event,team])=><div key={time}><span>{time}</span><i className={event==="Yellow card"?"yellow":""}/><p><b>{event}</b><small>{team}</small></p></div>)}</div></div></div>
    </div>
    <p className="scorio-hero-demo-caption">Illustrative demo · Scores and fixtures are sample data, not official ISL coverage.</p>
  </div>;
}
const sports = [{name:"Football",icon:Goal},{name:"Cricket",icon:Flag},{name:"Volleyball",icon:CircleDot},{name:"Kabaddi",icon:Users},{name:"Badminton",icon:Swords},{name:"eFootball",icon:Gamepad2}];
export function Hero() {
  return <section className="scorio-hero" aria-labelledby="scorio-hero-title">
    <div className="scorio-hero-inner">
      <div className="scorio-hero-copy">
        <h1 id="scorio-hero-title">Your tournament.<br/>Your website.<br/><span>Live in minutes.</span></h1>
        <p className="scorio-hero-description">Rent your own branded tournament website with live scores, fixtures and standings. Create, manage and share — all in one place.</p>
        <div className="scorio-hero-actions"><Button to="/pricing" size="lg">Explore rental plans <ArrowRight size={19}/></Button><Button to="/demo" variant="ghost" size="lg"><Play size={19}/> View live demo</Button></div>
        <div className="scorio-hero-benefits"><span><Code2 size={20}/> No coding required</span><span><Zap size={20}/> Live updates</span></div>
      </div>
      <ProductPreview/>
    </div>
    <div className="scorio-hero-sports" aria-label="Supported sports">{sports.map(({name,icon:Icon})=><span key={name}><Icon size={22} aria-hidden="true"/>{name}</span>)}</div>
  </section>;
}
