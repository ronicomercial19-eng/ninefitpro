import {useEffect,useState} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {useAuth} from '@/contexts/AuthContext';
import {readWorkoutOffline,resumableWorkout} from '@/lib/workoutOffline';
import {syncWorkoutOffline} from '@/services/workoutOfflineSync';
export function OfflineWorkoutSync(){
 const {user}=useAuth();const location=useLocation();const navigate=useNavigate();const [pending,setPending]=useState(0);const [error,setError]=useState(false);
 useEffect(()=>{
  if(!user)return;
  const refresh=()=>setPending(readWorkoutOffline(user.id).operations.length);
  const sync=()=>{refresh();void syncWorkoutOffline(user.id).then(()=>setError(false)).catch(()=>setError(true)).finally(refresh);};
  if(navigator.onLine)void import('@/pages/9fit/OfflineWorkout');
  refresh();sync();const timer=setInterval(sync,30000);
  window.addEventListener('online',sync);window.addEventListener('9fit:offline-queue',refresh);
  return()=>{clearInterval(timer);window.removeEventListener('online',sync);window.removeEventListener('9fit:offline-queue',refresh);};
 },[user?.id]);
 useEffect(()=>{if(user&&!navigator.onLine&&location.pathname.startsWith('/9fit')&&location.pathname!=='/9fit/treino-offline'&&resumableWorkout(user.id))navigate('/9fit/treino-offline',{replace:true});},[user?.id,location.pathname,navigate]);
 return pending>0?<div role="status" className="fixed left-2 right-2 top-1 z-[10000] rounded-lg border border-primary/30 bg-background p-2 text-center text-xs">{pending} registro(s) salvo(s) neste aparelho, aguardando sincronização. {error?'Conecte-se e tente novamente.':''}<button className="ml-2 underline" onClick={()=>user&&void syncWorkoutOffline(user.id).catch(()=>setError(true))}>Sincronizar</button></div>:null;
}
