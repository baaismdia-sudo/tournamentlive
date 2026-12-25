type Team={name:string;logo_url?:string|null};
export type PosterMatch={id:string;home:Team|null;away:Team|null;round?:string|null;scheduled_at?:string|null;venue?:string|null;status?:string;home_score?:number;away_score?:number};
export async function downloadFixturePoster(brand:string,matches:PosterMatch[],filename:string,accent="#b8f638"){
 if(!matches.length)throw new Error("No matches to export");
 const canvas=document.createElement("canvas"),width=1080, rowHeight=190;
 canvas.width=width;canvas.height=350+Math.min(matches.length,12)*rowHeight;
 const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Image export unavailable");
 const grad=ctx.createLinearGradient(0,0,width,canvas.height);grad.addColorStop(0,"#182631");grad.addColorStop(1,"#080d17");ctx.fillStyle=grad;ctx.fillRect(0,0,width,canvas.height);
 const color=/^#[0-9a-f]{6}$/i.test(accent)?accent:"#b8f638";
 ctx.fillStyle=color;ctx.fillRect(0,0,width,12);ctx.textAlign="left";
 const write=(s:string,x:number,y:number,size:number,max:number,c="#fff",weight="700")=>{ctx.font=weight+" "+size+"px Arial";ctx.fillStyle=c;ctx.fillText(s,x,y,max);};
 write(brand.toUpperCase(),64,97,39,950,color);write("MATCH FIXTURES",64,178,67,950);write("Competition schedule",64,228,26,950,"#a7b5c9","400");
 const logo=async(t:Team|null,x:number,y:number)=>{if(t?.logo_url&&/^https?:\/\//.test(t.logo_url)){try{const im=new Image();im.crossOrigin="anonymous";await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("timeout")),3000);im.onload=()=>{clearTimeout(timer);resolve();};im.onerror=()=>{clearTimeout(timer);reject(new Error("image"));};im.src=t.logo_url!;});const scale=Math.min(70/im.width,70/im.height);ctx.drawImage(im,x+(70-im.width*scale)/2,y+(70-im.height*scale)/2,im.width*scale,im.height*scale);return;}catch{/* initials fallback */}}write((t?.name??"TBD").split(/\s+/).slice(0,2).map(n=>n[0]).join("").toUpperCase(),x+8,y+48,29,65,color);};
 for(let i=0;i<Math.min(matches.length,12);i++){const m=matches[i],y=260+i*rowHeight;ctx.fillStyle="#ffffff0c";ctx.fillRect(50,y,980,168);ctx.fillStyle=color;ctx.fillRect(50,y,5,168);
 const date=m.scheduled_at?new Date(m.scheduled_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"})+" IST":"Date TBC";
 write((m.round??"Match")+"  •  "+date,80,y+36,23,920,"#a7b5c9");await Promise.all([logo(m.home,80,y+59),logo(m.away,545,y+59)]);write(m.home?.name??"TBD",160,y+108,35,300);write(m.away?.name??"TBD",625,y+108,35,330);write("VS",478,y+108,23,60,color);write(m.venue??"Venue TBC",80,y+151,21,920,"#a7b5c9","400");}
 write("Fixtures subject to change",64,canvas.height-28,22,950,"#a7b5c9","400");
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));if(!blob)throw new Error("Could not generate poster");const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=filename+".png";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
