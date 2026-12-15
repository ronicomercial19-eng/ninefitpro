import { useQuery } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
type Referrals = {code:string;bonus_balance:number;bonus_per_friend:number;friends:{id:string;name:string;joined_at:string;confirmed_at:string|null;bonus_awarded:boolean}[]};
export function ReferralCard() {
 const {user}=useAuth();
 const query=useQuery({queryKey:['my-referrals',user?.id],enabled:!!user,queryFn:async()=>{
  const {data,error}=await (supabase as SupabaseClient).rpc('fn_my_referrals');
  if(error||!data?.code)throw Error('Não foi possível carregar seus convites.');return data as Referrals;
 }});
 const link=query.data?`${window.location.origin}/register?ref=${query.data.code}`:'';
 return <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
  <h2 className="font-bold">Convide amigos com seu link 9FIT</h2>
  <Button size="sm" variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'Atualizando convites…':'Atualizar convites e saldo'}</Button>
  <p className="text-sm text-muted-foreground">Ganhe 5 mensagens extras do RON por amigo que criar e confirmar a conta. Use o bônus quando atingir o limite de mensagens do seu acesso.</p>
  {query.isPending?<p role="status">Carregando convites…</p>:query.isError?<Button variant="outline" onClick={()=>void query.refetch()}>Tentar carregar convites novamente</Button>:query.data&&<>
   <p className="text-sm">Saldo: <strong>{query.data.bonus_balance} mensagens extras</strong></p>
   <div className="flex flex-wrap gap-2"><input aria-label="Seu link de convite" readOnly value={link} className="min-w-0 flex-1 rounded border border-border bg-background p-2 text-sm"/><Button onClick={async()=>{try{await navigator.clipboard.writeText(link);toast.success('Link copiado');}catch{toast.error('Selecione e copie o link acima.');}}}>Copiar link</Button></div>
   <h3 className="text-sm font-semibold">Amigos convidados</h3>
   {query.data.friends.length===0?<p className="text-sm text-muted-foreground">Seus amigos aparecerão aqui quando criarem a conta pelo link.</p>:<ul className="space-y-2">{query.data.friends.map(friend=><li key={friend.id} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-sm"><span>{friend.name} · {new Date(friend.joined_at).toLocaleDateString('pt-BR')}</span><span>{friend.bonus_awarded?'Confirmado · +5 mensagens':'Aguardando confirmação'}</span></li>)}</ul>}
  </>}
 </section>;
}
