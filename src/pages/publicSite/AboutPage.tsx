import { getStudio } from "../../features/publicSite/design";
import { useSiteContext } from "../../features/publicSite/hooks/useSiteContext";
import { SectionHeading } from "../../features/publicSite/components/FadeInSection";

export default function AboutPage() {
  const { tournament, theme } = useSiteContext();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <SectionHeading title={`About ${tournament.name}`} />
      <div className="space-y-4 text-sm leading-relaxed text-[var(--color-text)]">
        <p className="whitespace-pre-wrap">{getStudio(theme).about_body || tournament.description || `${tournament.name} is a ${tournament.sport} tournament${tournament.season ? ` for the ${tournament.season} season` : ""}, organized and run on Scorio.`}</p>
        {tournament.starts_at && (
          <p>
            The tournament {new Date(tournament.starts_at) > new Date() ? "starts" : "started"} on{" "}
            {new Date(tournament.starts_at).toLocaleDateString()}
            {tournament.ends_at && ` and runs through ${new Date(tournament.ends_at).toLocaleDateString()}`}.
          </p>
        )}
      </div>

    </div>
  );
}
