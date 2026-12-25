import { UserPlus, Trophy, Palette, Radio } from "lucide-react";
const steps = [
  { title: "Register & choose a rental", description: "Create an organizer account and select a suitable rental period.", icon: UserPlus },
  { title: "Create your tournament", description: "Choose a sport, competition format and add your teams and fixtures.", icon: Trophy },
  { title: "Customize your website", description: "Set your branding, pages, sponsors and layout without coding.", icon: Palette },
  { title: "Publish & share live scores", description: "Once your rental is active, score matches and share your tournament link.", icon: Radio },
];
export function HowItWorks() {
  return <section className="bg-[var(--color-background)] px-4 py-12 sm:px-6 sm:py-16" aria-labelledby="how-it-works-title">
    <div className="mx-auto max-w-[1312px]">
      <h2 id="how-it-works-title" className="text-center font-display text-3xl font-bold text-[var(--color-heading)] sm:text-4xl">From setup to match day in four steps.</h2>
      <ol className="mt-7 grid gap-3 min-[340px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {steps.map(({title,description,icon:Icon},i)=><li key={title} className="min-w-0 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6"><div className="mb-4 flex items-center justify-between"><Icon size={24} className="text-[var(--color-primary-ink)]" aria-hidden="true"/><span className="font-display text-lg font-bold text-[var(--color-muted)]">{i+1}</span></div><h3 className="font-display text-sm font-bold text-[var(--color-heading)] sm:text-base">{title}</h3><p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)] sm:text-sm">{description}</p></li>)}
      </ol>
    </div>
  </section>;
}
