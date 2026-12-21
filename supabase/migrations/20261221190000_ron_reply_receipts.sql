-- One debit per generated reply. No message or health data in the receipt.
create table private.ron_reply_receipts (
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (athlete_id, request_id)
);
alter table private.ron_reply_receipts enable row level security;
revoke all on private.ron_reply_receipts from public, anon, authenticated;

create function public.fn_ron_charge_reply(p_athlete_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or p_athlete_id is null or p_request_id is null
     or public.fn_current_athlete_id() is distinct from p_athlete_id
  then raise exception 'access_denied' using errcode='42501'; end if;
  insert into private.ron_reply_receipts(athlete_id, request_id)
    values(p_athlete_id, p_request_id) on conflict do nothing;
  if not found then return jsonb_build_object('ok',false,'error','duplicate_request'); end if;
  result := public.fn_consume_credit(p_athlete_id, 1, 'ron_chat');
  if (result->>'ok')::boolean is not true then
    delete from private.ron_reply_receipts where athlete_id=p_athlete_id and request_id=p_request_id;
  end if;
  return result;
end $$;
revoke all on function public.fn_ron_charge_reply(uuid,uuid) from public,anon;
grant execute on function public.fn_ron_charge_reply(uuid,uuid) to authenticated;
