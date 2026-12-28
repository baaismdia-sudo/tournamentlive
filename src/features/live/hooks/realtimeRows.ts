/** Merge authorized rows idempotently; protect against WAL messages older than a recent HTTP snapshot. */
export function newerRow<T extends {id:string;updated_at?:string}>(old:T|null,next:T):T{
 if(old?.id===next.id&&old.updated_at&&next.updated_at&&Date.parse(old.updated_at)>Date.parse(next.updated_at))return old;
 return next;
}
export function upsertTimeline<T extends {id:string;created_at:string;updated_at?:string}>(rows:T[],next:T,ascending:boolean):T[]{
 const old=rows.find(row=>row.id===next.id);
 const merged=newerRow(old??null,next);
 if(old===merged)return rows;
 return [...rows.filter(row=>row.id!==next.id),merged].sort((a,b)=>(ascending?1:-1)*(a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)));
}
