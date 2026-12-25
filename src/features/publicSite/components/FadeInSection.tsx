import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useOutletContext, useLocation } from "react-router-dom";
import { getStudio } from "../design";
import type { SiteTheme, SiteTournament } from "../hooks/useTournamentSite";

export function FadeInSection({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5 }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

export function SectionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  const context=useOutletContext<{theme?:SiteTheme;tournament?:SiteTournament}|null>();
  const {pathname}=useLocation();
  const base=context?.tournament?"/tournament/"+context.tournament.slug+"/":"";
  const key=base&&pathname.startsWith(base)?pathname.slice(base.length):"";
  const page=key&&!key.includes("/")?getStudio(context?.theme).pages?.[key]:undefined;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-heading text-xl font-bold text-[var(--color-heading)] sm:text-2xl">{page?.title||title}</h2>
        {(page?.intro||subtitle) && <p className="mt-1 text-sm text-[var(--color-muted)]">{page?.intro||subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
