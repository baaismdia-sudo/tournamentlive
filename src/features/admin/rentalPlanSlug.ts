// Rental plan IDs stay stable; slugs are unique labels, including disabled plans.
export function normalizeRentalSlug(value:string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80).replace(/-+$/,"");
}
export function availableRentalSlug(value:string,existing:Iterable<string>) {
  const base=normalizeRentalSlug(value)||"plan";
  const taken=new Set([...existing].map(s=>normalizeRentalSlug(s)));
  if(!taken.has(base))return base;
  let suffix=2;
  while(taken.has(base+"-"+suffix))suffix++;
  return base+"-"+suffix;
}
export function isRentalSlugConflict(error:unknown) {
  if(!error||typeof error!=="object")return false;
  const e=error as {code?:string;message?:string;details?:string};
  return e.code==="23505"&&(/rental_plans_slug_key|\(slug\)/i.test((e.message??"")+" "+(e.details??"")));
}
