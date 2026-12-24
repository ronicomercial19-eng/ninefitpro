-- Pixel/CAPI com consentimento (nota 9, bloco 7): captura _fbp/_fbc e UTM
-- completo, persistência no pedido e cron do ads-dispatch.
-- Pré-requisito: 20261221190200_optional_attribution.sql aplicada.
-- Nenhum valor de secret aqui: só nomes de env/Vault. O cron nasce INATIVO
-- (mesmo padrão do fitpro-core-weekly-checkin) e só é ativado depois de
-- env/secrets conferidos e evento de teste aprovado pelo responsável.

-- 1. Atribuição completa: UTM source/medium/term e _fbp; campaign deixa de
--    ser obrigatória (origem orgânica/WhatsApp com UTM ou só _fbp também
--    anexa ao pedido, sempre com consentimento registrado).
alter table private.attribution_context
  alter column campaign drop not null,
  add column if not exists utm_source text check(utm_source ~ '^[a-z0-9_-]{1,80}$'),
  add column if not exists utm_medium text check(utm_medium ~ '^[a-z0-9_-]{1,80}$'),
  add column if not exists utm_term text check(utm_term ~ '^[a-z0-9_-]{1,80}$'),
  add column if not exists fbp text check(fbp ~ '^fb[.]1[.][0-9]{13}[.][A-Za-z0-9_-]{1,64}$');

-- 2. Consentimento v2: o aviso passa a cobrir UTM persistido e _fbp, então
--    aceite antigo (ads-v1) não autoriza a captura nova; a pessoa reaceita
--    no banner de Planos/checkout. Recusa continua apagando a atribuição.
create or replace function public.fn_ads_choice(p_accept boolean default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'login_required' using errcode='42501'; end if;
  if p_accept is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor::text, 1));
    insert into private.ads_choices(user_id,accepted,version) values(actor,p_accept,'ads-v2');
    if not p_accept then
      delete from private.attribution_context a using private.ads_choices c where a.choice_id=c.id and c.user_id=actor;
    end if;
  end if;
  return (select accepted from private.ads_choices where user_id=actor and version='ads-v2' order by id desc limit 1);
end $$;
revoke all on function public.fn_ads_choice(boolean) from public, anon;
grant execute on function public.fn_ads_choice(boolean) to authenticated;

-- 3. Anexar atribuição v2 ao pedido pendente, só com consentimento v2.
--    A função v1 permanece para rollout; o checkout só cai nela se a v2
--    ainda não existir (erro), nunca após recusa registrada.
create function public.fn_attach_ads_context_v2(
  p_order uuid, p_owner uuid, p_utm_source text, p_utm_medium text,
  p_campaign text, p_creative text, p_utm_term text, p_fbc text, p_fbp text)
returns boolean language plpgsql security definer set search_path='' as $$
declare choice private.ads_choices%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 1));
  select * into choice from private.ads_choices where user_id=p_owner order by id desc limit 1;
  if choice.accepted is not true or choice.version<>'ads-v2' then return false; end if;
  if p_utm_source is null and p_utm_medium is null and p_campaign is null
     and p_creative is null and p_utm_term is null and p_fbc is null and p_fbp is null
  then return false; end if;
  if not exists(select 1 from public.infinitepay_orders where id=p_order and user_id=p_owner
    and period in ('basic','annual') and status='pending') then return false; end if;
  insert into private.attribution_context(order_id,choice_id,utm_source,utm_medium,campaign,creative,utm_term,fbc,fbp)
    values(p_order,choice.id,p_utm_source,p_utm_medium,p_campaign,p_creative,p_utm_term,p_fbc,p_fbp)
    on conflict do nothing;
  return found;
end $$;
revoke all on function public.fn_attach_ads_context_v2(uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.fn_attach_ads_context_v2(uuid,uuid,text,text,text,text,text,text,text) to service_role;

-- 4. Fila CAPI: venda confirmada entra com _fbc OU _fbp (antes só _fbc,
--    então compra consentida sem clique de anúncio nunca media no servidor).
create or replace function private.queue_confirmed_sale() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='paid' and new.verification_state='confirmed' and new.subscription_id is not null and new.paid_at is not null then
    insert into private.meta_events_outbox(event_id,order_id)
      select 'purchase-'||new.id,new.id from private.attribution_context a
      where a.order_id=new.id and (a.fbc is not null or a.fbp is not null) on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'ads_queue_failed %',SQLSTATE;
  return new;
end $$;

-- 5. Claim devolve também o _fbp para o user_data do CAPI.
create or replace function public.fn_ads_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  delete from private.attribution_context where created_at<now()-interval '30 days';
  update private.meta_events_outbox set status='failed' where status in ('pending','sending') and due_at<=now()
    and (attempts>=8 or created_at<now()-interval '6 days');
  with candidate as (
    select q.event_id,o.period,o.amount_cents,o.paid_at,a.fbc,a.fbp from private.meta_events_outbox q
    join private.attribution_context a on a.order_id=q.order_id
    join public.infinitepay_orders o on o.id=q.order_id
    where q.status in ('pending','sending') and q.due_at<=now() and o.status='paid' and o.verification_state='confirmed'
      and o.paid_at>=now()-interval '6 days' and o.subscription_id is not null and o.period in ('basic','annual')
    order by q.created_at limit 1 for update of q skip locked
  ), claimed as (
    update private.meta_events_outbox q set status='sending',attempts=q.attempts+1,due_at=now()+interval '5 minutes'
    from candidate c where c.event_id=q.event_id returning c.*,q.attempts
  ) select to_jsonb(claimed) into result from claimed;
  return result;
end $$;
revoke all on function public.fn_ads_claim(), public.fn_ads_finish(text,integer,boolean) from public,anon,authenticated;
grant execute on function public.fn_ads_claim(), public.fn_ads_finish(text,integer,boolean) to service_role;

-- 6. Cron CAPI no padrão do repo (pg_cron + pg_net + secret no Vault, igual
--    ao fitpro-core-integration), criado INATIVO: sem relógio o evento
--    apodrece (>6 dias vira failed no claim), mas ligar é decisão separada.
--    Antes de ativar: criar no Vault um secret chamado ADS_DISPATCH_SECRET
--    com o MESMO valor do secret da Edge ads-dispatch, conferir as env da
--    Edge (ADS_MEASUREMENT, ADS_DISPATCH, META_DATASET_ID,
--    META_GRAPH_VERSION, META_CAPI_TOKEN, META_EVENT_SOURCE_ORIGIN) e só
--    então rodar:
--      select cron.alter_job((select jobid from cron.job
--        where jobname='fitpro-ads-dispatch'), active:=true);
--    Cada chamada processa 1 evento; 1/min acompanha o volume atual e o
--    backoff do fn_ads_finish. Revisar a frequência antes de tráfego pago.
select cron.schedule('fitpro-ads-dispatch','* * * * *',$job$
 select net.http_post(url:='https://mfrydtrzjxscbkaiwfnw.supabase.co/functions/v1/ads-dispatch',
 headers:=jsonb_build_object('Content-Type','application/json','x-dispatch-secret',(select decrypted_secret from vault.decrypted_secrets where name='ADS_DISPATCH_SECRET' limit 1)),
 body:='{}'::jsonb,timeout_milliseconds:=30000);
$job$);
select cron.alter_job((select jobid from cron.job where jobname='fitpro-ads-dispatch'),active:=false);

notify pgrst,'reload schema';
