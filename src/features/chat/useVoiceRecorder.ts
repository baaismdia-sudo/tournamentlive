import {useEffect,useRef,useState} from "react";

const formats = [["audio/webm;codecs=opus","webm"],["audio/mp4","m4a"],["audio/ogg;codecs=opus","ogg"],["audio/webm","webm"]] as const;
export function useVoiceRecorder(onFile:(file:File)=>void,onError:(message:string)=>void){
  const [recording,setRecording]=useState(false),[starting,setStarting]=useState(false),[seconds,setSeconds]=useState(0);
  const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),generation=useRef(0),timer=useRef<ReturnType<typeof setInterval>|null>(null),discard=useRef(false);
  function release(){if(timer.current)clearInterval(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;}
  function stop(cancel=false){discard.current=cancel;++generation.current;if(recorder.current&&recorder.current.state!=="inactive")recorder.current.stop();else release();setStarting(false);setRecording(false);}
  async function start(){
    if(recording||starting||recorder.current)return;
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){onError("Voice recording is unavailable in this browser. Attach an audio file instead.");return;}
    setStarting(true);const id=++generation.current;
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:true});
      if(id!==generation.current){input.getTracks().forEach(t=>t.stop());return;}
      stream.current=input;discard.current=false;
      const format=formats.find(([type])=>MediaRecorder.isTypeSupported(type));
      const r=new MediaRecorder(input,format?{mimeType:format[0]}:undefined);recorder.current=r;
      const chunks:Blob[]=[];let bytes=0;const started=Date.now();
      r.ondataavailable=e=>{if(e.data.size){chunks.push(e.data);bytes+=e.data.size;}if(bytes>19*1024*1024&&r.state!=="inactive")r.stop();};
      r.onerror=()=>{discard.current=true;onError("Could not record audio. Please try again.");if(r.state!=="inactive")r.stop();else release();};
      r.onstop=()=>{const mime=(r.mimeType||format?.[0]||"").split(";")[0];const ext:Record<string,string>={"audio/webm":"webm","audio/mp4":"m4a","audio/ogg":"ogg","audio/wav":"wav","audio/mpeg":"mp3","audio/aac":"aac"};
        if(!discard.current&&chunks.length&&ext[mime])onFile(new File(chunks,"voice-"+Date.now()+"."+ext[mime],{type:mime}));else if(!discard.current)onError("No supported audio was recorded.");
        recorder.current=null;release();setRecording(false);setStarting(false);
      };
      r.start(1000);setSeconds(0);setRecording(true);timer.current=setInterval(()=>{const elapsed=Math.floor((Date.now()-started)/1000);setSeconds(elapsed);if(elapsed>=300&&r.state!=="inactive")r.stop();},1000);
    }catch{if(id===generation.current){release();recorder.current=null;onError("Microphone access failed. Allow microphone permission and try again.");}}finally{if(id===generation.current)setStarting(false);}
  }
  useEffect(()=>()=>{discard.current=true;++generation.current;if(recorder.current?.state!=="inactive")recorder.current?.stop();release();},[]);
  return {recording,starting,seconds,start,stop};
}
