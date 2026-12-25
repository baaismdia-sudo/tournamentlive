export const CONTACT_DEFAULTS = { email: "abdulbaaisna@gmail.com", phone: "+91 8075350630", whatsapp: "+91 8075350630", instagram: "" };
export function instagramUrl(value:unknown):string {
  if(typeof value!=="string")return "";
  const raw=value.trim();
  if(!raw)return "";
  let handle=raw.replace(/^@/,"");
  if(/^https?:\/\//i.test(raw)) {
    try {const url=new URL(raw);if(!["instagram.com","www.instagram.com"].includes(url.hostname.toLowerCase()))return "";handle=url.pathname.replace(/^\/+|\/+$/g,"");} catch{return "";}
  }
  return /^[a-zA-Z0-9._]{1,30}$/.test(handle)&&!["p","reel","stories","explore","accounts","direct"].includes(handle.toLowerCase()) ? `https://www.instagram.com/${handle}/` : "";
}
export function contactDetails(rows:{key:string;value:unknown}[]) {
  const map=Object.fromEntries(rows.map(r=>[r.key,r.value]));
  const text=(key:string,fallback:string)=>typeof map[key]==="string"&&map[key].trim()?map[key].trim():fallback;
  const email=text("contact_email",CONTACT_DEFAULTS.email);
  const phone=text("contact_phone",CONTACT_DEFAULTS.phone),whatsapp=text("whatsapp_number",CONTACT_DEFAULTS.whatsapp);
  const social=map.social_links&&typeof map.social_links==="object"?map.social_links as Record<string,unknown>:{};
  return {email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:CONTACT_DEFAULTS.email,phone:/^\+?[\d\s()-]{7,22}$/.test(phone)?phone:CONTACT_DEFAULTS.phone,whatsapp:/^\+?[\d\s()-]{7,22}$/.test(whatsapp)?whatsapp:CONTACT_DEFAULTS.whatsapp,instagram:instagramUrl(social.instagram)};
}
