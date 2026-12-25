begin;
do $$
declare tbl text;
begin
 foreach tbl in array array['public.api_access_logs','public.fitpro_events'] loop
  if has_table_privilege('authenticated',tbl,'INSERT,UPDATE,DELETE,TRUNCATE')
     or has_table_privilege('anon',tbl,'INSERT,UPDATE,DELETE,TRUNCATE')
     or not has_table_privilege('service_role',tbl,'INSERT')
     or not has_table_privilege('authenticated',tbl,'SELECT')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename=split_part(tbl,'.',2) and cmd='SELECT' and qual like '%is_admin%')
  then raise exception 'log access %',tbl; end if;
 end loop;
 if has_table_privilege('authenticated','public.referencias_planejamento','SELECT')
 or has_table_privilege('anon','public.referencias_planejamento','SELECT')
 or not has_table_privilege('service_role','public.referencias_planejamento','SELECT')
 then raise exception 'planning reference access';end if;
end$$;
select true passed;
rollback;
