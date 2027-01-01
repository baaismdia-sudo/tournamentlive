import {sizes,type Poster} from "./model";
function loadImage(url:string):Promise<HTMLImageElement|null>{
 if(!url)return Promise.resolve(null);
 return new Promise((resolve,reject)=>{const image=new Image();image.crossOrigin="anonymous";const t=setTimeout(()=>reject(new Error("Image could not be loaded. Upload it instead of using an external URL.")),5000);image.onload=()=>{clearTimeout(t);resolve(image)};image.onerror=()=>{clearTimeout(t);reject(new Error("Image could not be loaded. Upload it instead of using an external URL."))};image.src=url;});
}
export async function renderPoster(canvas:HTMLCanvasElement,p:Poster,brand:string){
 const [w,h]=sizes[p.size]??sizes.portrait;canvas.width=w;canvas.height=h;const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable");
 const [photo,logo,sponsor,bg]=await Promise.all([p.photo,p.logo,p.sponsor,p.backgroundImage].map(loadImage));
 const c=ctx,accent=p.accent,ink=p.style===4?"#16201d":"#ffffff";
 c.fillStyle=p.background;c.fillRect(0,0,w,h);
 const cover=(im:HTMLImageElement,x:number,y:number,bw:number,bh:number,zoom=1)=>{const scale=Math.max(bw/im.width,bh/im.height)*zoom;c.save();c.beginPath();c.rect(x,y,bw,bh);c.clip();c.drawImage(im,x+(bw-im.width*scale)/2,y+(bh-im.height*scale)/2,im.width*scale,im.height*scale);c.restore()};
 if(bg){cover(bg,0,0,w,h);c.fillStyle="#0008";c.fillRect(0,0,w,h);}
 c.save();c.globalAlpha=.18;c.fillStyle=accent;
 switch(p.style){
 case 0: for(let i=0;i<4;i++){c.beginPath();c.moveTo(w*.65+i*70,0);c.lineTo(w*.85+i*70,0);c.lineTo(w*.2+i*70,h);c.lineTo(i*70,h);c.fill();}break;
 case 1: c.beginPath();c.arc(w*.5,h*.43,w*.45,0,Math.PI*2);c.fill();break;
 case 2: for(let i=0;i<6;i++){c.strokeStyle=accent;c.lineWidth=4;c.strokeRect(w*.025+i*12,h*.13+i*10,w*.95-i*24,h*.66-i*20);}break;
 case 3: c.beginPath();c.moveTo(0,h*.65);c.lineTo(w,h*.1);c.lineTo(w,h*.55);c.lineTo(0,h*.95);c.fill();break;
 case 4: c.fillRect(w*.045,h*.14,w*.91,h*.62);break;
 case 5: for(let i=0;i<7;i++){c.fillRect(i*w/7,0,w*.045,h);}break;
 case 6: c.fillRect(0,h*.13,w*.24,h*.68);c.fillRect(w*.76,h*.13,w*.24,h*.68);break;
 default: {const glow=c.createRadialGradient(w*.5,h*.32,0,w*.5,h*.32,w*.7);glow.addColorStop(0,accent);glow.addColorStop(1,"transparent");c.fillStyle=glow;c.fillRect(0,0,w,h);}
 }
 c.restore();
 const write=(s:string,x:number,y:number,size:number,max:number,color=ink,weight=700)=>{c.font=weight+" "+size+"px "+p.font;c.fillStyle=color;c.textAlign="center";c.textBaseline="middle";c.fillText(s,x,y,max);};
 const contain=(im:HTMLImageElement,x:number,y:number,bw:number,bh:number)=>{const s=Math.min(bw/im.width,bh/im.height);c.drawImage(im,x+(bw-im.width*s)/2,y+(bh-im.height*s)/2,im.width*s,im.height*s)};
 c.fillStyle=accent;c.fillRect(0,0,w,12);c.fillRect(w*.07,h*.11,w*.86,3);
 if(logo)contain(logo,w*.07,h*.025,w*.1,h*.075);
 write(brand.toUpperCase(),w*.5,h*.065,w*.034,w*.67,accent);
 const bw=w*.86,bh=h*.48,x=(w-bw)*p.photoX/100,y=(h-bh)*p.photoY/100;
 if(photo){cover(photo,x,y,bw,bh,p.photoScale/100);c.strokeStyle=accent;c.lineWidth=4;c.strokeRect(x,y,bw,bh);}
 else {c.strokeStyle=accent;c.lineWidth=3;c.strokeRect(x,y,bw,bh);write(p.subtitle||"★",w*.5,y+bh*.5,w*.10,bw*.85,accent);}
 const lines=p.detail.split("\n").filter(Boolean).slice(0,10);const ty=h*Math.min(p.titleY/100,.88-.115-lines.length*.025);
 write(p.title.toUpperCase(),w*.5,ty,w*.083*p.titleSize/100,w*.9,accent,900);
 write(p.subtitle,w*.5,ty+h*.065,w*.045,w*.9);
 lines.forEach((s,i)=>write(s,w*.5,ty+h*.115+i*h*.025,w*.022,w*.88,ink,500));
 if(sponsor)contain(sponsor,w*.07,h*.91,w*.15,h*.065);
 if(p.watermark)write("Powered by SCORIO",w*.76,h*.97,w*.017,w*.4,ink,400);
}
export async function canvasBlob(canvas:HTMLCanvasElement,type="image/png"){return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Unable to export")),type,.94));}
export async function exportPoster(canvas:HTMLCanvasElement,name:string,format:string){
 if(format==="pdf"){const {jsPDF}=await import("jspdf");const pdf=new jsPDF({orientation:canvas.width>canvas.height?"landscape":"portrait",unit:"px",format:[canvas.width,canvas.height]});pdf.addImage(canvas.toDataURL("image/png"),"PNG",0,0,pdf.internal.pageSize.getWidth(),pdf.internal.pageSize.getHeight());pdf.save(name+".pdf");return;}
 const blob=await canvasBlob(canvas,format==="jpg"?"image/jpeg":"image/png");const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
