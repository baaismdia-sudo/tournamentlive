import {FullSchedule} from "../../features/showcase/ShowcasePublic";
import {useSiteContext} from "../../features/publicSite/hooks/useSiteContext";
export default function FixturesPage(){
 const {tournament,theme,entitled=()=>true}=useSiteContext();
 return <div className="space-y-4"><header><h1 className="font-heading text-3xl font-bold">Fixtures</h1><p className="mt-1 text-sm text-[var(--color-muted)]">Matchdays, knockout rounds and results in one place.</p></header><FullSchedule id={tournament.id} name={tournament.name} slug={tournament.slug} downloads={entitled("standard_downloads")} advanced={entitled("advanced_downloads")} primaryColor={theme?.primary_color??undefined}/></div>;
}
