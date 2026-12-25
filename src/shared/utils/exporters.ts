import {readableLabel,reportCell,saveReportPdf,type ReportOptions} from "./reportPdf";
function downloadBlob(blob: Blob, filename: string) {
 const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const headersFor=(rows:Record<string,unknown>[])=>Array.from(new Set(rows.flatMap(Object.keys)));
const plain=(v:unknown)=>v==null?"":typeof v==="object"?JSON.stringify(v):String(v);
const csvCell=(v:unknown)=>{let s=plain(v);if(typeof v==="string"&&/^\s*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function exportToCsv(rows:Record<string,unknown>[],filename:string){if(!rows.length)return;const headers=headersFor(rows);downloadBlob(new Blob(["\ufeff"+[headers.map(h=>csvCell(readableLabel(h))).join(","),...rows.map(row=>headers.map(h=>csvCell(row[h])).join(","))].join("\r\n")],{type:"text/csv;charset=utf-8"}),filename);}
export function exportToJson(rows:Record<string,unknown>[],filename:string){downloadBlob(new Blob([JSON.stringify(rows,null,2)],{type:"application/json"}),filename);}
export async function exportToExcel(rows:Record<string,unknown>[],filename:string,sheetName="Report"){
 if(!rows.length)return;const XLSX=await import("xlsx");const headers=headersFor(rows);
 const worksheet=XLSX.utils.aoa_to_sheet([headers.map(readableLabel),...rows.map(row=>headers.map(h=>typeof row[h]==="number"||typeof row[h]==="boolean"?row[h]:plain(row[h])))]);
 worksheet["!cols"]=headers.map(h=>({wch:Math.min(48,Math.max(12,readableLabel(h).length+2,...rows.slice(0,200).map(r=>plain(r[h]).length+2)))}));
 worksheet["!autofilter"]={ref:worksheet["!ref"]!};
 const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,worksheet,sheetName.slice(0,31).replace(/[\\/?*\[\]:]/g," ")||"Report");XLSX.writeFile(workbook,filename);
}
export async function exportToPdf(rows:Record<string,unknown>[],filename:string,title:string,details?:Pick<ReportOptions,"brand"|"logoUrl"|"subtitle">){
 if(!rows.length)return;const headers=headersFor(rows);await saveReportPdf({title,filename,...details,sections:[{headers:headers.map(readableLabel),rows:rows.map(r=>headers.map(h=>reportCell(r[h]))),numericColumns:headers.map((h,i)=>rows.some(r=>typeof r[h]==="number")?i:-1).filter(i=>i>=0)}]});
}
