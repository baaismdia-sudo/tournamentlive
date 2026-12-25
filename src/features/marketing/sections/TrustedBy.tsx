import { Trophy, GraduationCap, Building2, UsersRound, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

// These are intended use cases, not customer endorsements.
const audiences = [
  { title: "Local clubs", description: "Community cups & weekend leagues", icon: Trophy },
  { title: "Schools & colleges", description: "Campus sports & inter-school meets", icon: GraduationCap },
  { title: "Corporate leagues", description: "Workplace tournaments & team events", icon: Building2 },
  { title: "Academies & associations", description: "Season-long competitions", icon: UsersRound },
];

export function TrustedBy() {
  return (
    <section aria-labelledby="scorio-audiences" className="bg-[var(--color-background)] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-[1312px] rounded-[24px] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-8 lg:p-10">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
          <div>
            <h2 id="scorio-audiences" className="font-display text-2xl font-bold tracking-tight text-[var(--color-heading)] sm:text-3xl">Every tournament deserves its own website.</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">From local match days to full-season leagues, bring your competition online with Scorio.</p>
          </div>
          <Link to="/demo" className="inline-flex min-h-11 items-center gap-2 font-semibold text-sm text-[var(--color-primary-ink)] hover:underline underline-offset-4">
            Explore the demo <ArrowUpRight size={16} aria-hidden="true"/>
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {audiences.map(({title,description,icon:Icon})=>(
            <div key={title} className="flex min-w-0 items-start gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-background)] p-4 sm:flex-col sm:gap-4 sm:p-5">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[color:color-mix(in_srgb,var(--color-primary)_12%,transparent)] text-[var(--color-primary-ink)]"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-[var(--color-heading)]">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted)] sm:text-sm">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
