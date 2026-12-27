import {livePlatformPolling} from "../../../lib/observability/livePlatformPolling";
import {useEffect,useState} from "react";
import {supabase} from "../../../lib/supabaseClient";
export function usePublicContent<T>(table:string,filter:(q:any)=>any, initial:T[]=[]){
 const [rows,setRows]=useState<T[]>(initial),[error,setError]=useState("");
 useEffect(()=>{let active=true;const load=async()=>{const {data,error}=await filter(supabase.from(table).select("*"));if(active){if(error)setError(error.message);else {setRows(data??[]);setError("");}}};const stop=livePlatformPolling(table,load,15000);return()=>{active=false;stop();};},[table,filter]);
 return {rows,error};
}
