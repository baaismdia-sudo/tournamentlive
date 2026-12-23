import { useEffect, useState } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import { supabase } from "../../../lib/supabaseClient";

export interface TournamentOption {
  id: string;
  name: string;
  slug: string;
}

export function useOrganizerTournaments() {
  const [tournaments, setTournaments] = useState<TournamentOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  const {profile,roleName,isLoading:authLoading}=useAuth();
  useEffect(() => {
    if(authLoading) return;
    let active=true;
    setIsLoading(true); setTournaments([]); setSelectedId("");
    async function load(){
      if(!profile) return;
      let query=supabase.from("tournaments").select("id, name, slug").is("deleted_at",null).order("created_at",{ascending:false});
      if(roleName==="manager"){
        const {data,error}=await supabase.from("tournament_staff_assignments").select("tournament_id").eq("profile_id",profile.id).eq("role_in_tournament","manager");
        if(error) throw error;
        const ids=(data??[]).map(row=>row.tournament_id);
        if(!ids.length) return;
        query=query.eq("organizer_id", profile.organizer_id ?? profile.id).in("id",ids);
      } else if(roleName==="organizer") query=query.eq("organizer_id", profile.id);
      else if(roleName!=="super_admin") return;
      const {data,error}=await query;
      if(error) throw error;
      if(active){setTournaments(data??[]);setSelectedId(data?.[0]?.id??"");}
    }
    load().catch(()=>{if(active){setTournaments([]);setSelectedId("");}}).finally(()=>{if(active)setIsLoading(false);});
    return ()=>{active=false;};
  }, [profile?.id,profile?.organizer_id,roleName,authLoading]);

  return { tournaments, selectedId, setSelectedId, isLoading };
}
