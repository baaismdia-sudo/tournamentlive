// Supabase owns the token lifecycle; this adapter only chooses the storage scope.
const KEY="tournamentlive-auth", MODE=KEY+"-session-only";
const onlySession=()=>window.sessionStorage.getItem(MODE)==="1"||(!window.localStorage.getItem(KEY)&&!!window.sessionStorage.getItem(KEY));
export const authStorage={
 getItem(key:string){try{return onlySession()?window.sessionStorage.getItem(key):window.localStorage.getItem(key);}catch{return null;}},
 setItem(key:string,value:string){try{if(onlySession()){window.sessionStorage.setItem(key,value);window.localStorage.removeItem(key);}else{window.localStorage.setItem(key,value);window.sessionStorage.removeItem(key);}}catch{/* Storage unavailable. */}},
 removeItem(key:string){try{window.localStorage.removeItem(key);window.sessionStorage.removeItem(key);}catch{/* Storage unavailable. */}},
};
export function setRememberMe(remember:boolean){
 try{const raw=authStorage.getItem(KEY);if(remember){window.sessionStorage.removeItem(MODE);window.sessionStorage.removeItem(KEY);if(raw)window.localStorage.setItem(KEY,raw);}else{window.sessionStorage.setItem(MODE,"1");if(raw){window.sessionStorage.setItem(KEY,raw);window.localStorage.removeItem(KEY);}}}catch{/* Keep the authenticated in-memory session if storage is unavailable. */}
}
