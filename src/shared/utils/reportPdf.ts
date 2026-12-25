import type { jsPDF } from "jspdf";
import type { UserOptions } from "jspdf-autotable";

type RGB = [number, number, number];
const ink:RGB=[15,23,42], muted:RGB=[71,85,105], green:RGB=[15,118,80], paper:RGB=[241,245,249], line:RGB=[218,225,234];
type Cell = string | number | null | undefined;
export interface ReportSection {heading?:string; headers:string[]; rows:Cell[][]; numericColumns?:number[]}
export interface ReportOptions {
 title:string; subtitle?:string; brand?:string; logoUrl?:string|null; filename?:string;
 summary?:{label:string;value:string}[]; score?:{home:string;away:string;value:string;status:string}; 
 sections:ReportSection[]; landscape?:boolean; note?:string;
}
export const readableLabel=(s:string)=>s.replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
export function reportDate(value:string|null|undefined,withTime=false){
 if(!value)return "–";const d=new Date(value);if(!Number.isFinite(d.getTime()))return value;
 return new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",...(withTime?{timeStyle:"short"}:{}),timeZone:"Asia/Kolkata"}).format(d);
}
export function reportCell(v:unknown):string{
 if(v==null||v==="")return "—";
 if(typeof v==="boolean")return v?"Yes":"No";
 return typeof v==="object"?JSON.stringify(v):String(v);
}
// jsPDF's standard font uses WinAnsi. Keep common symbols legible even where a
// custom font isn't available, especially monetary values and score punctuation.
function clean(v:unknown){return reportCell(v).replace(/₹/g,"INR ").replace(/[–—]/g,"-").replace(/’/g,"'").replace(/‘/g,"'").replace(/[“”]/g,'"').replace(/…/g,"...");}
async function getLogo(url?:string|null):Promise<string|null>{
 if(!url||typeof document==="undefined")return null;
 try{
  const u=new URL(url,window.location.origin);if(!["http:","https:"].includes(u.protocol))return null;
  const img=new Image();img.crossOrigin="anonymous";
  await new Promise<void>((resolve,reject)=>{const t=setTimeout(()=>reject(new Error("logo timeout")),2500);img.onload=()=>{clearTimeout(t);resolve();};img.onerror=()=>{clearTimeout(t);reject(new Error("logo unavailable"));};img.src=u.href;});
  const c=document.createElement("canvas");c.width=144;c.height=144;const ctx=c.getContext("2d");if(!ctx)return null;
  const scale=Math.min(144/img.naturalWidth,144/img.naturalHeight);const w=img.naturalWidth*scale,h=img.naturalHeight*scale;ctx.drawImage(img,(144-w)/2,(144-h)/2,w,h);
  return c.toDataURL("image/png");
 }catch{return null;}
}
export async function buildReportPdf(options:ReportOptions):Promise<jsPDF>{
 const [{jsPDF:JsPDF},{default:autoTable},logo]=await Promise.all([import("jspdf"),import("jspdf-autotable/es"),getLogo(options.logoUrl)]);
 const wide=options.landscape??options.sections.some(s=>s.headers.length>=7);
 const doc=new JsPDF({orientation:wide?"landscape":"portrait",unit:"mm",format:"a4",compress:true});
 const W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=14,top=42,bottom=19,contentW=W-M*2;
 const generated=reportDate(new Date().toISOString(),true)+" IST";
 doc.setProperties({title:clean(options.title),subject:"Tournament report",author:options.brand||"Scorio"});
 function wrap(str:unknown,width:number,size:number,bold=false){doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(size);return doc.splitTextToSize(clean(str),width) as string[];}
 function fit(str:unknown,x:number,y:number,width:number,size:number,color:RGB,bold=false,lines=2){const all=wrap(str,width,size,bold);const clipped=all.slice(0,lines);if(all.length>lines)clipped[lines-1]=clipped[lines-1].slice(0,-3)+"...";doc.setTextColor(...color);doc.text(clipped,x,y);return clipped.length;}
 let y=top;
 const ensure=(height:number)=>{if(y+height>H-bottom){doc.addPage();y=top;}};
 if(options.score){
  const s=options.score;doc.setFillColor(...paper);doc.roundedRect(M,y,contentW,37,3,3,"F");
  const col=(contentW-50)/2;fit(s.home,M+6,y+12,col-8,13,ink,true,2);fit(s.away,M+col+50,y+12,col-8,13,ink,true,2);
  doc.setTextColor(...green);doc.setFont("helvetica","bold");doc.setFontSize(21);doc.text(clean(s.value),W/2,y+19,{align:"center",maxWidth:47});
  doc.setFontSize(9);doc.setTextColor(...muted);doc.text(clean(s.status),W/2,y+29,{align:"center",maxWidth:49});y+=43;
 }
 if(options.summary?.length){
  const columns=wide?3:2,gap=3,cw=(contentW-(columns-1)*gap)/columns;
  for(let i=0;i<options.summary.length;i+=columns){ensure(23);options.summary.slice(i,i+columns).forEach((item,j)=>{const x=M+j*(cw+gap);doc.setFillColor(...paper);doc.roundedRect(x,y,cw,21,2,2,"F");fit(item.label,x+4,y+6,cw-8,8,muted,true,1);fit(item.value,x+4,y+12,cw-8,10,ink,true,2);});y+=24;}
  y+=3;
 }
 for(const sec of options.sections){
  ensure(26);
  if(sec.heading){fit(sec.heading,M,y+4,contentW,12,ink,true,1);y+=8;}
  const opts:UserOptions={startY:y,margin:{top,bottom,left:M,right:M},head:[sec.headers.map(clean)],body:sec.rows.length?sec.rows.map(row=>row.map(clean)):[[ "No recorded data",...sec.headers.slice(1).map(()=> "")]],theme:"striped",showHead:"everyPage",rowPageBreak:"avoid",styles:{font:"helvetica",fontSize:wide?8:9,cellPadding:3,overflow:"linebreak",textColor:ink,lineColor:line,lineWidth:0.12,valign:"middle"},headStyles:{fillColor:ink,textColor:[255,255,255],fontStyle:"bold",fontSize:wide?8:9},alternateRowStyles:{fillColor:paper},columnStyles:Object.fromEntries((sec.numericColumns??[]).map(i=>[i,{halign:"right"}]))};
  autoTable(doc,opts);y=((doc as jsPDF & {lastAutoTable:{finalY:number}}).lastAutoTable.finalY??y)+9;
 }
 if(options.note){ensure(15);fit(options.note,M,y,contentW,8,muted,false,3);}
 const pages=doc.getNumberOfPages();
 for(let p=1;p<=pages;p++){doc.setPage(p);doc.setFillColor(...ink);doc.rect(0,0,W,4,"F");doc.setFillColor(...green);doc.rect(M,4,23,2,"F");
  const logoOffset=logo?17:0;if(logo)try{doc.addImage(logo,"PNG",M,9,14,14);}catch{/* unavailable logo does not block the report */}
  const titleX=M+logoOffset,titleWidth=contentW-logoOffset;
  fit(options.brand||"Scorio",titleX,13,titleWidth,9,green,true,1);
  fit(options.title,titleX,21,titleWidth,16,ink,true,2);
  fit(options.subtitle||generated,M,35,contentW,8,muted,false,1);
  doc.setDrawColor(...line);doc.line(M,37,W-M,37);doc.line(M,H-14,W-M,H-14);
  fit(generated,M,H-8,contentW-35,8,muted,false,1);doc.setFontSize(8);doc.setTextColor(...muted);doc.text("Page "+p+" of "+pages,W-M,H-8,{align:"right"});
 }
 return doc;
}
export async function saveReportPdf(options:ReportOptions){const doc=await buildReportPdf(options);doc.save(options.filename||"report.pdf");}
