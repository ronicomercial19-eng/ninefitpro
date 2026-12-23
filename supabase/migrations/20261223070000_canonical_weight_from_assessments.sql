-- Fonte única de verdade do peso atual.
--
-- Causa provada da divergência Perfil x Progresso: o Progresso lê a
-- última linha de avaliacoes_unificadas, mas o Perfil/Hub leem
-- athletes.peso_kg. fn_registrar_peso_avulso (e outros escritores de
-- avaliação) inseriam a medição sem atualizar athletes.peso_kg —
-- ex.: 100 kg no Progresso contra 85 kg no Perfil, IMC coerente só
-- com o lado do Progresso.
--
-- Correção na fonte, para todos os escritores presentes e futuros:
-- toda medição de peso gravada em avaliacoes_unificadas que seja a
-- mais recente atualiza athletes.peso_kg (o trigger existente
-- tg_log_athlete_weight registra a mudança em athlete_weight_history).
-- Medição retroativa (data anterior à última medição ou a uma edição
-- de peso mais nova no perfil) NÃO sobrescreve o peso atual.

create or replace function public.trg_sync_athlete_weight_from_assessment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.athlete_id is null
     or new.peso is null
     or new.peso <= 0
     or new.peso > 700 then
    return new;
  end if;

  -- Existe medição de peso mais nova que esta? Então ela é histórico.
  if exists (
    select 1
    from public.avaliacoes_unificadas a
    where a.athlete_id = new.athlete_id
      and a.id <> new.id
      and a.peso is not null
      and a.peso > 0
      and (
        a.data_avaliacao > new.data_avaliacao
        or (a.data_avaliacao = new.data_avaliacao and a.created_at > new.created_at)
      )
  ) then
    return new;
  end if;

  -- Edição de peso no perfil mais nova que a data da medição vence.
  if exists (
    select 1
    from public.athlete_weight_history h
    where h.athlete_id = new.athlete_id
      and h.source <> 'baseline'
      and h.created_at::date > new.data_avaliacao
  ) then
    return new;
  end if;

  update public.athletes
     set peso_kg = new.peso
   where id = new.athlete_id
     and peso_kg is distinct from new.peso;

  return new;
end;
$$;

drop trigger if exists tg_sync_athlete_weight_from_assessment
  on public.avaliacoes_unificadas;
create trigger tg_sync_athlete_weight_from_assessment
  after insert or update of peso, data_avaliacao, athlete_id
  on public.avaliacoes_unificadas
  for each row
  execute function public.trg_sync_athlete_weight_from_assessment();

-- Origem legível no histórico quando a mudança vem de uma avaliação.
create or replace function public.trg_log_athlete_weight()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_src text; v_q text := lower(coalesce(current_query(), ''));
begin
  if new.peso_kg is distinct from old.peso_kg then
    v_src := case
      when v_q like '%fn_salvar_avaliacao_guiada%' then 'avaliacao_guiada'
      when v_q like '%fn_atualizar_perfil_completo%' then 'perfil'
      when v_q like '%avaliacoes_unificadas%'
        or v_q like '%fn_registrar_peso_avulso%' then 'avaliacao'
      else 'atualizacao_direta' end;
    insert into public.athlete_weight_history (athlete_id, old_kg, new_kg, source, actor_user_id)
    values (new.id, old.peso_kg, new.peso_kg, v_src, (select auth.uid()));
  end if;
  return new;
end $$;

-- Reconciliação única do que já divergiu: peso atual passa a ser a
-- medição mais recente, salvo edição de perfil ainda mais nova.
update public.athletes at
   set peso_kg = latest.peso
  from (
    select distinct on (a.athlete_id)
           a.athlete_id, a.peso, a.data_avaliacao
      from public.avaliacoes_unificadas a
     where a.athlete_id is not null
       and a.peso is not null
       and a.peso > 0
       and a.peso <= 700
     order by a.athlete_id, a.data_avaliacao desc, a.created_at desc
  ) latest
 where at.id = latest.athlete_id
   and at.peso_kg is distinct from latest.peso
   and not exists (
     select 1
       from public.athlete_weight_history h
      where h.athlete_id = at.id
        and h.source <> 'baseline'
        and h.created_at::date > latest.data_avaliacao
   );

notify pgrst, 'reload schema';
