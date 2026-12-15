import type {SupabaseClient} from '@supabase/supabase-js';
import {supabase} from '@/integrations/supabase/client';
import {withTimeout} from '@/lib/withTimeout';
type Pending={token:string;expires_at:string};
const key='9fit:google-referral',jobs=new Map<string,Promise<'done'|'pending'>>();
function read(storageKey:string):Pending|null{
 try{const value=JSON.parse(localStorage.getItem(storageKey)||'null');if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value?.token||'')||!Number.isFinite(Date.parse(value.expires_at)))return null;if(Date.parse(value.expires_at)<=Date.now()){localStorage.removeItem(storageKey);return null;}return value;}catch{return null;}
}
export function hasPendingGoogleReferral(userId:string){return !!(read(key+':'+userId)||read(key));}
export async function prepareGoogleReferral(code:string){
 const {data,error}=await withTimeout((supabase as SupabaseClient).rpc('fn_prepare_google_referral',{p_code:code}),10000);
 if(error||typeof data?.token!=='string'||!Number.isFinite(Date.parse(data.expires_at)))throw Error('Não foi possível preparar o convite para o Google. Tente novamente ou cadastre-se com e-mail.');
 try{localStorage.setItem(key,JSON.stringify(data));}catch{throw Error('Não foi possível guardar o convite neste aparelho. Cadastre-se com e-mail para preservar o benefício.');}
}
export function discardPreparedGoogleReferral(){try{localStorage.removeItem(key);}catch{/* Optional storage. */}}
export function completeGoogleReferral(userId:string):Promise<'done'|'pending'>{
 const active=jobs.get(userId);if(active)return active;
 const run=async():Promise<'done'|'pending'>=>{
  const own=key+':'+userId,pending=read(own)||read(key);if(!pending)return 'done';
  try{
   const verified=await withTimeout(supabase.auth.getUser(),8000);if(verified.error||verified.data.user?.id!==userId)return 'pending';
   localStorage.setItem(own,JSON.stringify(pending));if(read(key)?.token===pending.token)localStorage.removeItem(key);
   const {data,error}=await withTimeout((supabase as SupabaseClient).rpc('fn_complete_google_referral',{p_token:pending.token}),10000);
   if(error||typeof data?.applied!=='boolean'||data.reason==='confirmation_pending')return 'pending';
   localStorage.removeItem(own);window.dispatchEvent(new Event('9fit:referral-updated'));return 'done';
  }catch{return 'pending';}
 };
 const job=run().finally(()=>jobs.delete(userId));jobs.set(userId,job);return job;
}
