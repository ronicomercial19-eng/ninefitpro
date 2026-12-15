import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '@/integrations/supabase/client';
import {withTimeout} from '@/lib/withTimeout';
import {Button} from '@/components/ui/button';

export default function ResetPassword(){
 const [state,setState]=useState<'loading'|'ready'|'invalid'|'saved'>('loading');
 const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),owner=useRef<string|null>(null);
 useEffect(()=>{let active=true;
  if(new URLSearchParams(window.location.search).has('recovery_error')){setState('invalid');return;}
  void withTimeout(supabase.auth.getUser()).then(result=>{if(!active)return;owner.current=result.error?null:result.data.user?.id||null;setState(owner.current?'ready':'invalid');}).catch(()=>{if(active)setState('invalid');});
  return()=>{active=false;};
 },[]);
 async function save(event:FormEvent){event.preventDefault();if(lock.current||state!=='ready')return;setError('');
  if(password.length<6){setError('Use uma senha com pelo menos 6 caracteres.');return;}
  if(password!==confirmation){setError('As senhas não coincidem.');return;}
  lock.current=true;setBusy(true);
  try{
   const verified=await withTimeout(supabase.auth.getUser());if(verified.error||!owner.current||verified.data.user?.id!==owner.current){setState('invalid');return;}
   const result=await withTimeout(supabase.auth.updateUser({password}));if(result.error)throw result.error;
   setPassword('');setConfirmation('');setState('saved');
  }catch{setError('Não foi possível salvar a nova senha. Tente novamente ou solicite outro link.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <main className="fitpro-orange flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground"><section className="w-full max-w-md space-y-5 rounded-2xl border bg-card p-6">
  <p className="text-xs font-semibold uppercase tracking-widest text-primary">9FIT PRO · Sua conta</p><h1 className="text-2xl font-bold">Redefinir senha</h1>
  {state==='loading'?<p role="status">Validando seu link…</p>:state==='invalid'?<div role="alert" className="space-y-3"><p>Este link expirou ou não possui uma sessão válida.</p><Link className="block text-primary underline" to="/forgot-password">Solicitar novo link de recuperação</Link></div>:state==='saved'?<div role="status" className="space-y-3"><p>Sua nova senha foi salva.</p><Link className="block text-primary underline" to="/auth">Continuar para minha conta</Link></div>:<form onSubmit={save} className="space-y-4">
   <label className="block text-sm">Nova senha<input type="password" autoComplete="new-password" minLength={6} maxLength={128} required disabled={busy} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border bg-background p-3"/></label>
   <label className="block text-sm">Confirmar nova senha<input type="password" autoComplete="new-password" minLength={6} maxLength={128} required disabled={busy} value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border bg-background p-3"/></label>
   {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" disabled={busy} className="w-full">{busy?'Salvando…':'Salvar nova senha'}</Button>
  </form>}
  <Link className="block text-sm text-muted-foreground underline" to="/login">Voltar ao login</Link>
 </section></main>;
}
