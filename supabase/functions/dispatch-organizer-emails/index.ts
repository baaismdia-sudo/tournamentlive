import { createClient } from "npm:@supabase/supabase-js@2.45.0";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
const env=(key:string)=>Deno.env.get(key)||"";
const base64=(s:string)=>btoa(Array.from(new TextEncoder().encode(s),c=>String.fromCharCode(c)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const validAddress=(s:string)=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);
Deno.serve(async req=>{
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const secret=env("SCORIO_EMAIL_DISPATCH_SECRET");
 if(!secret||secret.length<32||req.headers.get("x-scorio-dispatch-secret")!==secret)return json({error:"Unauthorized"},401);
 const db=createClient(env("SUPABASE_URL"),env("SUPABASE_SERVICE_ROLE_KEY"),{auth:{persistSession:false}});
 const {data:settings,error:settingsError}=await db.from("system_settings").select("key,value").in("key",["organizer_email_from","organizer_email_enabled"]);
 if(settingsError)return json({error:"Settings unavailable"},503);
 const config=Object.fromEntries((settings??[]).map(r=>[r.key,r.value]));
 if(config.organizer_email_enabled!==true)return json({status:"disabled"});
 const from=String(config.organizer_email_from??"").trim();
 const account=env("SCORIO_GMAIL_ACCOUNT").trim();
 if(!validAddress(from)||from.toLowerCase()!==account.toLowerCase()||!env("SCORIO_GMAIL_CLIENT_ID")||!env("SCORIO_GMAIL_CLIENT_SECRET")||!env("SCORIO_GMAIL_REFRESH_TOKEN"))return json({error:"Authenticated sender not configured or From address does not match"},503);
 const tokenRes=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env("SCORIO_GMAIL_CLIENT_ID"),client_secret:env("SCORIO_GMAIL_CLIENT_SECRET"),refresh_token:env("SCORIO_GMAIL_REFRESH_TOKEN"),grant_type:"refresh_token"})});
 if(!tokenRes.ok)return json({error:"Gmail authentication failed"},503);
 const token=(await tokenRes.json()).access_token;
 if(!token)return json({error:"No Gmail access token"},503);
 const {data:jobs,error}=await db.rpc("claim_organizer_email_jobs",{p_limit:10});
 if(error)return json({error:"Queue unavailable"},503);
 let sent=0,failed=0;
 for(const job of jobs??[]){
  let reason="";
  try{
   if(!validAddress(job.recipient))throw new Error("Invalid recipient");
   const subject=String(job.subject).replace(/[\r\n]/g," ").slice(0,200);
   const raw=base64(["From: "+from,"To: "+job.recipient,"Subject: "+subject,"MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: 8bit","",String(job.body??""),"","Scorio"].join("\r\n"));
   const response=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({raw})});
   if(!response.ok)throw new Error("Gmail returned HTTP "+response.status);
   const result=await db.from("organizer_email_outbox").update({status:"sent",sent_at:new Date().toISOString(),last_error:null}).eq("id",job.id).eq("status","sending");
   if(result.error)continue; // leave uncertain jobs marked 'sending' to prevent duplicates
   sent++;
  }catch(err){reason=err instanceof Error?err.message:"Delivery failed";await db.from("organizer_email_outbox").update({status:"failed",last_error:reason.slice(0,200)}).eq("id",job.id).eq("status","sending");failed++;}
 }
 return json({sent,failed});
});
