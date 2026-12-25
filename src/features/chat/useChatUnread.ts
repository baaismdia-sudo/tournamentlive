import {foregroundPolling} from "../../lib/observability/foregroundPolling";
import {useEffect,useState} from "react";
import {supabase} from "../../lib/supabaseClient";
import {useAuth} from "../../contexts/AuthContext";
export function useChatUnread(admin:boolean) {
  const {user,roleName}=useAuth();
  const [unread,setUnread]=useState(0);
  useEffect(()=>{
    if(!user || roleName!==(admin?"super_admin":"organizer")){setUnread(0);return;}
    let alive=true;
    const load=async()=>{
      let q=supabase.from("organizer_chat_messages").select("id",{head:true,count:"exact"}).eq("sender_role",admin?"organizer":"super_admin").is("read_at",null);
      if(!admin)q=q.eq("organizer_id",user.id);
      const {count,error}=await q;
      if(alive&&!error)setUnread(count??0);
    };
    const channel=supabase.channel("chat-unread-"+user.id).on("postgres_changes",{event:"*",schema:"public",table:"organizer_chat_messages",...(!admin?{filter:"organizer_id=eq."+user.id}:{})},()=>void load()).subscribe();
    const stop=foregroundPolling(load,15000);
    return()=>{alive=false;stop();void supabase.removeChannel(channel);};
  },[user?.id,roleName,admin]);
  return unread;
}
