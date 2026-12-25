import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../../contexts/AuthContext";
import { supabase } from "../../../lib/supabaseClient";

export interface TournamentOption {
  id: string;
  name: string;
  slug: string;
  sport: string;
  status: string;
  logo_url: string | null;
  is_public: boolean;
  rental_ends_at: string | null;
  subscription_id: string | null;
}

export function useOrganizerTournaments() {
  const [tournaments, setTournaments] = useState<TournamentOption[]>([]);
  const [localId, setLocalId] = useState<string>("");
  const [params, setParams] = useSearchParams();
  const requestedId = params.get("tournament");
  const selectedId = tournaments.some(t => t.id === requestedId) ? requestedId! : localId;
  const setSelectedId = (id: string) => { setLocalId(id); if (requestedId) setParams(p => { const next = new URLSearchParams(p); next.set("tournament",id); return next; },{replace:true}); };
  const [revision,setRevision]=useState(0);
  const [error,setError] = useState<string|null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const {profile,roleName,isLoading:authLoading}=useAuth();
  useEffect(() => {
    if(authLoading) return;
    let active=true;
    setIsLoading(true); setTournaments([]); setLocalId(""); setError(null);
    async function load(){
      if(!profile) return;
      let query=supabase.from("tournaments").select("id, name, slug, sport, status, logo_url, is_public, rental_ends_at, subscription_id").is("deleted_at",null).order("created_at",{ascending:false});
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
      if(active){setTournaments(data??[]);setLocalId(data?.[0]?.id??"");}
    }
    load().catch((err)=>{if(active){setTournaments([]);setLocalId("");setError(err?.message??"Unable to load tournaments");}}).finally(()=>{if(active)setIsLoading(false);});
    return ()=>{active=false;};
  }, [profile?.id,profile?.organizer_id,roleName,authLoading,revision]);

  return { tournaments, selectedId, setSelectedId, isLoading, error, refresh:()=>setRevision(n=>n+1) };
}
