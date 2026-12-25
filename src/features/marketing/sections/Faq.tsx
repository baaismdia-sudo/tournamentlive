import {SectionTitle} from "../components/SectionTitle";
import {FAQAccordion} from "../components/FAQAccordion";
import {FaqSchema} from "../../../components/seo/Seo";
import {usePublicContent} from "../hooks/usePublicContent";
const query=(q:any)=>q.is("tournament_id",null).order("sort_order");
export function Faq(){const {rows}=usePublicContent<{question:string;answer:string}>("faq",query);if(!rows.length)return null;return <section className="px-6 py-24"><FaqSchema items={rows}/><div className="mx-auto max-w-2xl"><SectionTitle eyebrow="FAQ" title="Questions organizers ask us"/><div className="mt-10"><FAQAccordion items={rows}/></div></div></section>;}
