import { useState } from "react";
import { Radio, Shield, Zap } from "lucide-react";

const WIDGETS = {
  Football: { home: "Kerala Blasters FC", away: "Mohun Bagan SG", homeScore: "2", awayScore: "1", detail: "67′ · Second half", extra: ["Goal · 34′", "Yellow card · 52′"], colors: ["#FFD43B","#24B67A"] },
  Cricket: { home: "Cochin XI", away: "Malabar CC", homeScore: "142/4", awayScore: "179/6", detail: "16.3 overs · Need 38 off 21", extra: ["4 wickets", "Run rate · 8.61"], colors: ["#4DA3FF","#FFB020"] },
  Volleyball: { home: "Kannur Smashers", away: "Kollam Spikers", homeScore: "2", awayScore: "1", detail: "Set 4 · 18–15", extra: ["Sets won · 2", "Aces · 6"], colors: ["#FFB020","#4DA3FF"] },
  Kabaddi: { home: "Malabar Raiders", away: "Coastal Warriors", homeScore: "28", awayScore: "24", detail: "Second half", extra: ["Raid points · 17", "Tackle points · 8"], colors: ["#00E575","#4DA3FF"] },
  Badminton: { home: "Player A", away: "Player B", homeScore: "1", awayScore: "1", detail: "Game 3 · 16–13", extra: ["Game 1 · 21–18", "Game 2 · 17–21"], colors: ["#FFD43B","#4DA3FF"] },
  eFootball: { home: "Team A", away: "Team B", homeScore: "3", awayScore: "2", detail: "78′ · Second half", extra: ["Shots · 7", "Possession · 54%"], colors: ["#00E575","#FF8D48"] },
  Basketball: { home: "Calicut Hawks", away: "Trivandrum Titans", homeScore: "78", awayScore: "74", detail: "Q4 · 2:14 remaining", extra: ["Fouls · 3", "Timeouts · 1"], colors: ["#FF8D48","#4DA3FF"] },
} as const;

type SportKey = keyof typeof WIDGETS;
export function LiveScoreShowcase() {
  const [sport, setSport] = useState<SportKey>("Football");
  const widget = WIDGETS[sport];
  return (
    <section className="px-4 py-12 sm:px-6 sm:py-16" aria-labelledby="score-engine-title">
      <div className="mx-auto grid max-w-[1312px] items-center gap-7 rounded-[24px] border border-[var(--color-border)] bg-[var(--color-surface-secondary)] p-5 sm:p-8 lg:grid-cols-[0.85fr_1.15fr] lg:p-12">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[var(--color-primary-ink)]"><Zap size={16}/> Live score engine</div>
          <h2 id="score-engine-title" className="font-display text-3xl font-bold leading-tight text-[var(--color-heading)] sm:text-4xl">One scoreboard, every sport.</h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">Choose a sport to see how its scoring format appears for your audience.</p>
          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Sample scoreboard sport">
            {(Object.keys(WIDGETS) as SportKey[]).map(s=>(
              <button type="button" key={s} aria-pressed={sport===s} onClick={()=>setSport(s)} className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${sport===s?"border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]":"border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)]"}`}>{s}</button>
            ))}
          </div>
        </div>
        <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#101a27] text-white shadow-lg" aria-live="polite">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-xs"><span className="font-semibold">{sport}</span><span className="flex items-center gap-1.5 text-emerald-300"><Radio size={14}/> Sample scoreboard</span></div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-3 py-6 sm:px-6 sm:py-8">
            {[widget.home,widget.away].map((name,i)=><div key={i} className={`row-start-1 flex min-w-0 flex-col items-center gap-2 text-center ${i===0?"col-start-1":"col-start-3"}`}><div className="grid h-12 w-12 place-items-center rounded-xl bg-white/5 sm:h-16 sm:w-16" style={{color:widget.colors[i]}}><Shield size={30}/></div><span className="max-w-full break-words text-xs font-semibold leading-tight sm:text-sm">{name}</span></div>)}
            <div className="col-start-2 row-start-1 text-center"><strong className={`whitespace-nowrap font-display font-bold leading-none text-[#00E575] tabular-nums ${sport==="Cricket"?"text-lg sm:text-3xl":"text-3xl sm:text-5xl"}`}>{widget.homeScore} <span className="text-white/40">–</span> {widget.awayScore}</strong><p className="mt-2 max-w-[150px] text-[10px] leading-snug text-white/70 sm:max-w-none sm:text-xs">{widget.detail}</p></div>
          </div>
          <div className="flex flex-wrap justify-center gap-2 border-t border-white/10 p-3">{widget.extra.map(e=><span key={e} className="rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-white/75">{e}</span>)}</div>
        </div>
      </div>
    </section>
  );
}
