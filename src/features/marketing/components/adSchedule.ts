// Date-only campaign controls use the platform's India calendar. Old saves
// stored a date as UTC midnight, which made same-day adverts expire at 05:30.
const dayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"});
export function campaignDay(value:string|null|undefined):string {
 if(!value)return "";
 if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";
 const parts=Object.fromEntries(dayFormat.formatToParts(d).map(p=>[p.type,p.value]));return parts.year+"-"+parts.month+"-"+parts.day;
}
export function campaignDate(day:string,end=false){return day?new Date(day+(end?"T23:59:59.999+05:30":"T00:00:00+05:30")).toISOString():null;}
export function isCampaignVisible(start:string|null,end:string|null,now=new Date()){
 const today=campaignDay(now.toISOString()),first=campaignDay(start),last=campaignDay(end);
 return (!start||!!first&&first<=today)&&(!end||!!last&&last>=today);
}
