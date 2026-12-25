export const DEFAULT_MARKETING_CONTENT={
 headline1:"Your tournament.",headline2:"Your website.",headline3:"Live in minutes.",
 subtitle:"Rent your own branded tournament website with live scores, fixtures and standings. Create, manage and share — all in one place.",
 footer:"Live scores & tournament management. Fixtures, ball-by-ball scoring, standings, and a branded tournament website — all in one place.",
 nav:["/features","/pricing","/demo","/sports","/templates","/blog","/contact"],
 sections:["features","demo","steps","sports","why","scores","pricing","testimonials","faq","blog","cta"],
 newsletter:true
};
export const marketingContent=(value:unknown)=>{const d=value&&typeof value==="object"?value as Partial<typeof DEFAULT_MARKETING_CONTENT>:{};return {...DEFAULT_MARKETING_CONTENT,...d,nav:Array.isArray(d.nav)?d.nav:DEFAULT_MARKETING_CONTENT.nav,sections:Array.isArray(d.sections)?d.sections:DEFAULT_MARKETING_CONTENT.sections};};
