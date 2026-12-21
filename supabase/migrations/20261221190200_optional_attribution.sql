-- Optional attribution. No public table access. No URL, health data, email or phone.
create table private.ads_choices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  accepted boolean not null, version text not null, recorded_at timestamptz not null default now()
);
create index on private.ads_choices(user_id, id desc);
create table private.attribution_context (
  order_id uuid primary key references public.infinitepay_orders(id) on delete cascade,
  choice_id bigint not null references private.ads_choices(id) on delete cascade,
  campaign text not null check(campaign ~ '^[a-z0-9_-]{1,80}$'),
  creative text check(creative ~ '^[a-z0-9_-]{1,80}$'),
  fbc text check(fbc ~ '^fb[.]1[.][0-9]{13}[.][A-Za-z0-9_-]{1,250}$'),
  created_at timestamptz not null default now()
);
create table private.meta_events_outbox (
  event_id text primary key, order_id uuid unique not null references private.attribution_context(order_id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','sending','sent','failed')),
  attempts integer not null default 0, due_at timestamptz not null default now(), created_at timestamptz not null default now()
);
alter table private.ads_choices enable row level security;
alter table private.attribution_context enable row level security;
alter table private.meta_events_outbox enable row level security;
revoke all on private.ads_choices, private.attribution_context, private.meta_events_outbox from public,anon,authenticated;

create function public.fn_ads_choice(p_accept boolean default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'login_required' using errcode='42501'; end if;
  if p_accept is not null then
    perform pg_advisory_xact_lock(hashtextextended(actor::text, 1));
    insert into private.ads_choices(user_id,accepted,version) values(actor,p_accept,'ads-v1');
    if not p_accept then
      delete from private.attribution_context a using private.ads_choices c where a.choice_id=c.id and c.user_id=actor;
    end if;
  end if;
  return (select accepted from private.ads_choices where user_id=actor and version='ads-v1' order by id desc limit 1);
end $$;
revoke all on function public.fn_ads_choice(boolean) from public, anon;
grant execute on function public.fn_ads_choice(boolean) to authenticated;

create function public.fn_attach_ads_context(p_order uuid,p_owner uuid,p_campaign text,p_creative text,p_fbc text)
returns boolean language plpgsql security definer set search_path='' as $$
declare choice private.ads_choices%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 1));
  select * into choice from private.ads_choices where user_id=p_owner order by id desc limit 1;
  if choice.accepted is not true or choice.version<>'ads-v1' then return false; end if;
  if not exists(select 1 from public.infinitepay_orders where id=p_order and user_id=p_owner
    and period in ('basic','annual') and status='pending') then return false; end if;
  insert into private.attribution_context(order_id,choice_id,campaign,creative,fbc)
    values(p_order,choice.id,p_campaign,p_creative,p_fbc) on conflict do nothing;
  return found;
end $$;
revoke all on function public.fn_attach_ads_context(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.fn_attach_ads_context(uuid,uuid,text,text,text) to service_role;

create function private.queue_confirmed_sale() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='paid' and new.verification_state='confirmed' and new.subscription_id is not null and new.paid_at is not null then
    insert into private.meta_events_outbox(event_id,order_id)
      select 'purchase-'||new.id,new.id from private.attribution_context a
      where a.order_id=new.id and a.fbc is not null on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'ads_queue_failed %',SQLSTATE;
  return new;
end $$;
create trigger queue_confirmed_sale after update of status,verification_state,subscription_id,paid_at on public.infinitepay_orders
for each row execute function private.queue_confirmed_sale();

create function public.fn_ads_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  delete from private.attribution_context where created_at<now()-interval '30 days';
  update private.meta_events_outbox set status='failed' where status in ('pending','sending') and due_at<=now()
    and (attempts>=8 or created_at<now()-interval '6 days');
  with candidate as (
    select q.event_id,o.period,o.amount_cents,o.paid_at,a.fbc from private.meta_events_outbox q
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
create function public.fn_ads_finish(p_event text,p_attempt integer,p_sent boolean) returns void
language sql security definer set search_path='' as $$
  update private.meta_events_outbox set status=case when p_sent then 'sent' when attempts>=8 then 'failed' else 'pending' end,
    due_at=now()+interval '1 minute'*power(2,least(attempts,8))
    where event_id=p_event and attempts=p_attempt and status='sending'
$$;
revoke all on function public.fn_ads_claim(), public.fn_ads_finish(text,integer,boolean) from public,anon,authenticated;
grant execute on function public.fn_ads_claim(), public.fn_ads_finish(text,integer,boolean) to service_role;
