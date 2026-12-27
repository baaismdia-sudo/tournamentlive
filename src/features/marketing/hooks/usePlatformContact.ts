import {livePlatformPolling} from "../../../lib/observability/livePlatformPolling";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

import { CONTACT_DEFAULTS, contactDetails } from "./platformContact";

export function usePlatformContact(){
  const [contact,setContact]=useState(CONTACT_DEFAULTS);
  useEffect(()=>{
    let active=true;
    const load=()=>supabase.from("system_settings").select("key,value").in("key",["contact_email","contact_phone","whatsapp_number","social_links"]).then(({data,error})=>{if(active&&!error&&data)setContact(contactDetails(data));});
    const stop=livePlatformPolling("settings",load,30000);
    return()=>{active=false;stop();};
  },[]);
  return contact;
}
