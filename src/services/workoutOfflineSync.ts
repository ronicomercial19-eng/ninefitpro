import { supabase } from '@/integrations/supabase/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { acknowledgeWorkout,readWorkoutOffline } from '@/lib/workoutOffline';
const active=new Map<string,Promise<void>>();
export function syncWorkoutOffline(userId:string):Promise<void>{
 const running=active.get(userId);if(running)return running;
 const run=async()=>{
  if(!navigator.onLine)return;
  const verified=await supabase.auth.getUser();if(verified.error||verified.data.user?.id!==userId)return;
  for(let count=0;count<2000&&navigator.onLine;count++){
   const {data}=await supabase.auth.getSession();if(data.session?.user.id!==userId)return;
   const operation=readWorkoutOffline(userId).operations[0];if(!operation)return;
   const result=await (supabase as SupabaseClient).rpc(operation.rpc,operation.params);
   if(result.error)throw result.error;
   if(operation.rpc!=='fn_save_workout_set'&&result.data?.ok!==true)throw Error('O servidor ainda não confirmou a operação pendente.');
   acknowledgeWorkout(userId,operation);
   if(operation.rpc==='fn_complete_workout_execution'){
    window.dispatchEvent(new Event('9fit:workout-updated'));window.dispatchEvent(new Event('9fit:sync_updated'));
    if(result.data?.completion_valid!==false)window.dispatchEvent(new Event('9fit:xp_awarded'));
   }
  }
 };
 const job=(async()=>{if(navigator.locks)await navigator.locks.request('9fit-workout-sync:'+userId,run);else await run();})().finally(()=>active.delete(userId));active.set(userId,job);return job;
}
