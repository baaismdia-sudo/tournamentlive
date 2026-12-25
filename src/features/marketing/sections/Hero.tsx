import {usePlatformSettings} from "../../../contexts/PlatformSettingsContext";
import {marketingContent} from "../hooks/siteContent";
import { ArrowRight, Play, Code2, Zap, Goal, CircleDot, Gamepad2, Users, Swords, Menu, Shield, Flag } from "lucide-react";
import { Button } from "../components/Button";
import "./Hero.css";

import { useMarketingDemo, type DemoClub as Club, type DemoConfig } from "../hooks/marketingDemo";
function TeamMark({ club }: { club: Club }) {
  return <span className="scorio-hero-crest" style={{ color: club.color }}><Shield aria-hidden="true"/><b>{club.short}</b></span>;
}
function DemoScore({demo}:{demo:DemoConfig}) {
  const m=demo.matches[0], home=demo.clubs[m.home],away=demo.clubs[m.away];
  return <div className="scorio-hero-demo-score">
    <div className="scorio-hero-demo-team"><TeamMark club={home}/><span>{home.name}</span></div>
    <div className="scorio-hero-demo-result"><span className="scorio-hero-live">● DEMO</span><strong>{m.score}</strong><small>{m.detail}</small></div>
    <div className="scorio-hero-demo-team"><TeamMark club={away}/><span>{away.name}</span></div>
  </div>;
}
function DemoHeader({demo,mobile=false}: {demo:DemoConfig;mobile?:boolean}) {
  return <div className="scorio-hero-demo-header"><div><strong>{demo.shortTitle} <span>{demo.season}</span></strong><small>{demo.title}</small></div>{mobile?<Menu size={14}/>:<div className="scorio-hero-demo-nav">Home <span>Fixtures</span><span>Standings</span><span>Teams</span></div>}</div>;
}
function ProductPreview() {
  const demo=useMarketingDemo();
  return <div className="scorio-hero-preview" role="img" aria-label={`Demo tournament website preview: ${demo.title} ${demo.season}. Sample scores and standings.`}>
    <div className="scorio-hero-devices" aria-hidden="true">
      <div className="scorio-hero-laptop"><div className="scorio-hero-laptop-screen"><DemoHeader demo={demo}/><DemoScore demo={demo}/><div className="scorio-hero-demo-panels">
        <div className="scorio-hero-demo-panel"><h3>Fixtures <span>Standings</span></h3>{demo.matches.map((m,i)=><div className="scorio-hero-fixture" key={i}><span>{demo.clubs[m.home].short}</span><strong>{m.score}</strong><span>{demo.clubs[m.away].short}</span></div>)}</div>
        <div className="scorio-hero-demo-panel"><h3>Standings <span>Sample</span></h3><div className="scorio-hero-standing scorio-hero-standing-head"><span>Club</span><span>P</span><span>Pts</span></div>{demo.clubs.map((club,i)=>({club,...demo.standings[i]})).sort((a,b)=>b.points-a.points).slice(0,4).map(({club,played,points},i)=><div className="scorio-hero-standing" key={i}><span>{i+1} {club.short}</span><span>{played}</span><strong>{points}</strong></div>)}</div>
      </div></div><div className="scorio-hero-laptop-base"/></div>
      <div className="scorio-hero-phone"><div className="scorio-hero-phone-screen"><DemoHeader demo={demo} mobile/><DemoScore demo={demo}/><div className="scorio-hero-phone-tabs">Timeline <span>Lineups</span><span>Stats</span></div><div className="scorio-hero-timeline">{demo.matches.map((m,i)=><div key={i}><span>{i+1}</span><i/><p><b>{demo.clubs[m.home].short} · {demo.clubs[m.away].short}</b><small>{m.score} · {m.detail}</small></p></div>)}</div></div></div>
    </div>
    
  </div>;
}
const sports = [{name:"Football",icon:Goal},{name:"Cricket",icon:Flag},{name:"Volleyball",icon:CircleDot},{name:"Kabaddi",icon:Users},{name:"Badminton",icon:Swords},{name:"eFootball",icon:Gamepad2}];
export function Hero() {
  const content=marketingContent(usePlatformSettings().marketing_content);
  return <section className="scorio-hero" aria-labelledby="scorio-hero-title">
    <div className="scorio-hero-inner">
      <div className="scorio-hero-copy">
        <h1 id="scorio-hero-title">{content.headline1}<br/>{content.headline2}<br/><span>{content.headline3}</span></h1>
        <p className="scorio-hero-description">{content.subtitle}</p>
        <div className="scorio-hero-actions"><Button to="/pricing" size="lg">Explore rental plans <ArrowRight size={19}/></Button><Button to="/demo" variant="ghost" size="lg"><Play size={19}/> View live demo</Button></div>
        <div className="scorio-hero-benefits"><span><Code2 size={20}/> No coding required</span><span><Zap size={20}/> Live updates</span></div>
      </div>
      <ProductPreview/>
    </div>
    <div className="scorio-hero-sports" aria-label="Supported sports">{sports.map(({name,icon:Icon})=><span key={name}><Icon size={22} aria-hidden="true"/>{name}</span>)}</div>
  </section>;
}
