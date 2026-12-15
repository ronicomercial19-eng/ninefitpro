import {useEffect,useState} from 'react';
import {useAuth} from '@/contexts/AuthContext';
import {completeGoogleReferral,hasPendingGoogleReferral} from '@/services/googleReferral';
export function GoogleReferralSync(){
 const {user}=useAuth(),userId=user?.id;const [pending,setPending]=useState(false);
 useEffect(()=>{if(!userId){setPending(false);return;}let active=true;
  const sync=()=>{if(!hasPendingGoogleReferral(userId)){if(active)setPending(false);return;}if(active)setPending(true);if(navigator.onLine)void completeGoogleReferral(userId).then(result=>{if(active)setPending(result==='pending');});};
  sync();const timer=setInterval(sync,30000);window.addEventListener('online',sync);window.addEventListener('storage',sync);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('online',sync);window.removeEventListener('storage',sync);};
 },[userId]);
 return pending&&userId?<aside role="status" className="fixed left-3 right-3 top-2 z-[10001] rounded-xl border bg-background p-3 text-center text-sm text-foreground">Seu convite está aguardando confirmação. <button className="text-primary underline" onClick={()=>void completeGoogleReferral(userId).then(result=>setPending(result==='pending'))}>Tentar confirmar convite</button></aside>:null;
}
