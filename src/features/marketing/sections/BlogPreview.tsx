import {SectionTitle} from "../components/SectionTitle";
import {BlogCard} from "../components/BlogCard";
import {Button} from "../components/Button";
import {usePublicContent} from "../hooks/usePublicContent";
const query=(q:any)=>q.is("tournament_id",null).is("deleted_at",null).eq("is_published",true).order("published_at",{ascending:false});
export type PublicPost={slug:string;title:string;content:string;excerpt:string;tags:string[];cover_image_url:string;published_at:string};
export function BlogPreview(){const {rows}=usePublicContent<PublicPost>("blog_posts",query);if(!rows.length)return null;return <section className="bg-[var(--color-surface-secondary)] px-6 py-24"><div className="mx-auto max-w-6xl"><SectionTitle eyebrow="From the blog" title="Guides for running a better tournament"/><div className="mt-14 grid gap-5 sm:grid-cols-3">{rows.map((p,i)=><BlogCard key={p.slug} index={i} post={{slug:p.slug,title:p.title,category:p.tags?.[0]||"Guide",date:p.published_at?new Date(p.published_at).toLocaleDateString("en-IN"):"",imageEmoji:"🏆",imageUrl:p.cover_image_url}}/>)}</div><div className="mt-10 text-center"><Button to="/blog" variant="ghost">Read all posts</Button></div></div></section>;}
