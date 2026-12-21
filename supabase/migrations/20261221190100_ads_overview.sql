-- Daily totals in São Paulo time. No student identifiers are returned.
create table private.ads_snapshots (
  day date not null,
  campaign text not null check (campaign ~ '^[a-zA-Z0-9_-]{1,80}$'),
  spend_cents integer not null check(spend_cents >= 0),
  impressions integer not null check(impressions >= 0),
  clicks integer not null check(clicks >= 0),
  checkouts integer not null check(checkouts >= 0),
  purchases integer not null check(purchases >= 0),
  created_by uuid not null,
  primary key(day, campaign)
);
alter table private.ads_snapshots enable row level security;
revoke all on private.ads_snapshots from public, anon, authenticated;

create function public.fn_ads_overview(p_day date, p_entry jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare summary jsonb; orders jsonb;
begin
  if auth.uid() is null or not coalesce(public.has_role(auth.uid(),'admin') or
      public.has_role(auth.uid(),'super_admin'),false)
    then raise exception 'admin_required' using errcode='42501'; end if;
  if p_day is null or p_day > (now() at time zone 'America/Sao_Paulo')::date
    then raise exception 'invalid_day'; end if;
  if p_entry is not null then
    insert into private.ads_snapshots(day,campaign,spend_cents,impressions,clicks,checkouts,purchases,created_by)
    values(p_day,p_entry->>'campaign',(p_entry->>'spend_cents')::integer,
      (p_entry->>'impressions')::integer,(p_entry->>'clicks')::integer,
      (p_entry->>'checkouts')::integer,(p_entry->>'purchases')::integer,auth.uid());
  end if;
  select coalesce(jsonb_agg(to_jsonb(s)-'created_by' order by campaign),'[]'::jsonb)
    into summary from private.ads_snapshots s where day=p_day;
  select jsonb_build_object('paid', count(*), 'revenue_cents',coalesce(sum(amount_cents),0))
    into orders from public.infinitepay_orders where status='paid' and verification_state='confirmed'
    and period in ('basic','annual') and subscription_id is not null
    and paid_at >= (p_day::timestamp at time zone 'America/Sao_Paulo')
    and paid_at < ((p_day+1)::timestamp at time zone 'America/Sao_Paulo');
  return jsonb_build_object('entries',summary,'orders',orders);
end $$;
revoke all on function public.fn_ads_overview(date,jsonb) from public,anon;
grant execute on function public.fn_ads_overview(date,jsonb) to authenticated;
