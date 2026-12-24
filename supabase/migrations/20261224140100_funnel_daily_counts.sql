-- Analytics do funil com denominador (checklist nota 9, Bloco 7):
-- visitas landing -> Diagnóstico -> clique comprar -> checkout -> pago.
--
-- Só contagem agregada diária por etapa/origem. NENHUM identificador:
-- sem user_id, sem sessão, sem IP, sem user-agent, sem UTM/fbclid/_fbp.
-- Atribuição e pixel/CAPI continuam no consentimento de anúncios
-- (ads_choices / PR #201); esta tabela não duplica nem substitui aquilo.
-- Leitura só admin/super_admin via fn_funnel_overview (mesmo padrão de
-- fn_ads_overview). Escrita só via fn_funnel_hit com allowlist fechada.
create table private.funnel_daily_counts (
  day date not null,
  stage text not null check (stage in (
    'landing_view','diagnostico_start','diagnostico_complete','buy_click','checkout_view')),
  source text not null check (source in ('landing','treinar','diagnostico','checkout')),
  hits bigint not null default 0 check (hits >= 0),
  primary key (day, stage, source)
);
alter table private.funnel_daily_counts enable row level security;
revoke all on private.funnel_daily_counts from public, anon, authenticated;

-- Incremento atômico de 1. Anônimo pode chamar (landing é pública), mas só
-- consegue somar 1 numa célula da allowlist — não lê, não escreve outra
-- coisa, não deixa rastro pessoal. Limite conhecido: chamada direta à RPC
-- pode inflar contagem; é número direcional de funil, não faturamento
-- (pago vem de infinitepay_orders confirmado, abaixo).
create function public.fn_funnel_hit(p_stage text, p_source text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_stage not in ('landing_view','diagnostico_start','diagnostico_complete','buy_click','checkout_view')
     or p_source not in ('landing','treinar','diagnostico','checkout') then
    raise exception 'invalid_funnel_event' using errcode='22023';
  end if;
  insert into private.funnel_daily_counts(day, stage, source, hits)
  values ((now() at time zone 'America/Sao_Paulo')::date, p_stage, p_source, 1)
  on conflict (day, stage, source) do update set hits = private.funnel_daily_counts.hits + 1;
end $$;
revoke all on function public.fn_funnel_hit(text,text) from public;
grant execute on function public.fn_funnel_hit(text,text) to anon, authenticated;

-- Painel: etapas do período + pedidos pagos confirmados no mesmo período
-- (todas as origens, igual fn_ads_overview). Sem identificador de aluno.
create function public.fn_funnel_overview(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare rows jsonb; paid bigint;
begin
  if auth.uid() is null or not coalesce(public.has_role(auth.uid(),'admin') or
      public.has_role(auth.uid(),'super_admin'),false)
    then raise exception 'admin_required' using errcode='42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92
    then raise exception 'invalid_range'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'stage', stage, 'source', source, 'hits', hits) order by stage, source), '[]'::jsonb)
    into rows
    from (select stage, source, sum(hits) as hits
            from private.funnel_daily_counts
           where day between p_from and p_to
           group by stage, source) s;
  select count(*) into paid
    from public.infinitepay_orders
   where status='paid' and verification_state='confirmed'
     and period in ('basic','annual') and subscription_id is not null
     and paid_at >= (p_from::timestamp at time zone 'America/Sao_Paulo')
     and paid_at < ((p_to+1)::timestamp at time zone 'America/Sao_Paulo');
  return jsonb_build_object('rows', rows, 'paid', paid);
end $$;
revoke all on function public.fn_funnel_overview(date,date) from public, anon;
grant execute on function public.fn_funnel_overview(date,date) to authenticated;
