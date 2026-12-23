import { accessExpiry } from "../../lib/accessExpiry";
import { Crown } from 'lucide-react';
import { usePrimeState } from '@/hooks/usePrimeState';
import {usePaidAccess} from '@/hooks/usePaidAccess';

export function AssinaturaStatus() {
  const query = usePrimeState();
  const access=usePaidAccess();
  const grantedExpiry = accessExpiry(access.access?.expires_at);
  if(access.allowed&&['legacy_consultoria','manual','professional'].includes(access.access?.source||''))return <section className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/10 px-4 py-3"><Crown className="h-4 w-4 shrink-0 text-primary" /><h2 className="text-sm font-semibold">{access.access?.source==='professional'?'Acesso profissional':'Acesso concedido pela equipe'}</h2><p className="text-xs text-muted-foreground">Este acesso não representa uma assinatura paga do app.</p>{grantedExpiry&&<p className="text-xs text-muted-foreground">Validade: {grantedExpiry.label}</p>}</section>;
  if (query.isPending) return <p className="p-4 text-sm">Verificando assinatura…</p>;
  if (query.isError) return <div role="alert" className="p-4"><p>Não foi possível confirmar sua assinatura.</p><button onClick={() => void query.refetch()} className="text-primary">Tentar novamente</button></div>;
  const prime = query.data;
  const subscription = prime?.subscription;
  const expiry = accessExpiry(subscription?.expires_at || access.access?.expires_at);
  const labels = { active: 'Assinatura ativa', trial: 'Acesso em período de teste', expired: 'Assinatura encerrada ou expirada', unknown: 'Nenhuma assinatura confirmada' };
  return <section className="rounded-2xl border border-white/10 p-6 space-y-3">
    <div className="flex items-center gap-3"><Crown className="text-primary" /><h2 className="font-semibold">{labels[prime?.entitlement || 'unknown']}</h2></div>
    {subscription?.plan_id && <p className="text-sm">Plano registrado: {subscription.plan_id === 'ninefitpro' ? '9FIT PRO' : subscription.plan_id}</p>}
    {subscription?.plan_id === 'ninefitpro' && <p className="text-sm">Pagamento único. Renovação manual, sem cobranças automáticas.</p>}
    {expiry && <p className="text-sm">Validade do acesso: {expiry.label}</p>}
    {!expiry && prime?.entitlement === "active" && <p className="text-sm">Data de vencimento não confirmada.</p>}
    {(() => {
      if (!expiry?.showNotice) return null;
      const { daysLeft } = expiry;
      return <div role="status" className="border-l-2 border-champagne py-1 pl-4 text-sm">
        {daysLeft > 0 && <p className="font-serif italic text-5xl leading-none text-foreground">{daysLeft}<span className="ml-2 text-sm not-italic font-sans text-muted-foreground">{daysLeft === 1 ? "dia restante" : "dias restantes"}</span></p>}
        <p className="mt-2">{daysLeft <= 0 ? 'Seu período de acesso terminou. Recompre para continuar treinando; seu histórico permanece na conta.' : daysLeft <= 2 ? `Faltam ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'} para o fim do seu acesso. A recompra é manual, sem cobrança automática.` : `Seu acesso termina em ${daysLeft} dias. A recompra é manual, sem cobrança automática; seu histórico permanece na conta.`}</p>
        {daysLeft <= 0 && <a href="/9fit/checkout/basic" className="mt-2 inline-block min-h-11 py-2 font-semibold text-primary underline">Recomprar 9FIT PRO — R$ 97</a>}
      </div>;
    })()}
    <p className="text-xs text-muted-foreground">Validade do acesso e data de cobrança são informações diferentes. Consulte o provedor para conferir renovação, cobrança e benefícios contratados.</p>
    <a href="https://infinitepay.io/login" target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-primary">Consultar pagamentos no provedor</a>
  </section>;
}
