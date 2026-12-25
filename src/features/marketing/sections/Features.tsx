import { Activity, Trophy, PanelsTopLeft, ChartNoAxesCombined, Image, CalendarClock, ArrowRight } from "lucide-react";
import { Button } from "../components/Button";

const groups = [
  { icon: Activity, title: "Live scores & commentary", description: "Update scores and match events from your phone. Fans follow the action in real time." },
  { icon: Trophy, title: "Tournament management", description: "Manage teams, players, fixtures and competition formats in one place." },
  { icon: PanelsTopLeft, title: "Your own tournament website", description: "Customize your logo, themes, navigation and pages without writing code." },
  { icon: ChartNoAxesCombined, title: "Standings & statistics", description: "Display results, points tables and player performance as matches progress." },
  { icon: Image, title: "Sponsors & content", description: "Showcase sponsors, photos, match reports, news and live streams." },
  { icon: CalendarClock, title: "Flexible rental & access", description: "Choose a rental period and give your organizers, managers and scorekeepers the right access." },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="scorio-features-title" className="px-4 py-12 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1312px]">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4 sm:mb-9">
          <div className="max-w-2xl">
            <h2 id="scorio-features-title" className="font-display text-3xl font-bold leading-tight tracking-tight text-[var(--color-heading)] sm:text-4xl">Everything you need to run a tournament.</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">One platform for organizing, scoring and sharing your competition.</p>
          </div>
          <Button to="/register" size="md">Create my tournament <ArrowRight size={16} aria-hidden="true"/></Button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {groups.map(({ icon: Icon, title, description }) => (
            <article key={title} className="group min-w-0 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 transition-colors hover:border-[color:color-mix(in_srgb,var(--color-primary)_55%,var(--color-border))] sm:p-6">
              <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-[color:color-mix(in_srgb,var(--color-primary)_12%,transparent)] text-[var(--color-primary-ink)] sm:h-12 sm:w-12"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></div>
              <h3 className="font-display text-sm font-bold leading-snug text-[var(--color-heading)] sm:text-lg">{title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)] sm:text-sm">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
