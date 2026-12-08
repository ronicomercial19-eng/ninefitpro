// Run with an installed @electric-sql/pglite package, or pass its dist/index.js path.
// The fixture stubs the canonical writer; it exercises the actual migration in PostgreSQL.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
import { test, before, beforeEach, after } from 'node:test';
const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '@electric-sql/pglite');
const db = new PGlite();
const coach = '11111111-1111-4111-8111-111111111111';
const athlete = '22222222-2222-4222-8222-222222222222';
const plan = '33333333-3333-4333-8333-333333333333';
const revision = '2026-12-08T10:00:00Z';
const start = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const day = i => new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10);
const request = '44444444-4444-4444-8444-444444444444';
let record;
before(async () => {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE SCHEMA auth; CREATE SCHEMA private;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"is_anonymous":false}'::jsonb $$;
    CREATE TABLE public.athletes(id uuid PRIMARY KEY);
    CREATE TABLE public.periodization_annual_plans(id uuid PRIMARY KEY,athlete_id uuid,status text,updated_at timestamptz,mesocycles jsonb);
    CREATE TABLE public.smart_treino_protocols(id text PRIMARY KEY,protocol_name text);
    CREATE TABLE public.workout_models(id uuid PRIMARY KEY,name text);
    CREATE TABLE public.ninefit_template_library(id uuid PRIMARY KEY,name text,status text,source_html text);
    CREATE TABLE public.daily_workouts(id uuid PRIMARY KEY,athlete_id uuid,workout_date date,changes_json jsonb,UNIQUE(athlete_id,workout_date));
    CREATE TABLE private.professor_delivery_receipts(request_id uuid PRIMARY KEY,actor_id uuid,athlete_id uuid,fingerprint text,result jsonb);
    CREATE FUNCTION private.fitpro_can_manage_athlete(id uuid) RETURNS boolean LANGUAGE sql AS $$
      SELECT auth.uid()='${coach}'::uuid AND id='${athlete}'::uuid $$;
    CREATE FUNCTION public.fn_professor_publish_workout(a uuid,d date,t text,e jsonb,r uuid,v timestamptz) RETURNS jsonb LANGUAGE plpgsql AS $$
    DECLARE wid uuid := gen_random_uuid();
    BEGIN
      IF EXISTS(SELECT 1 FROM public.daily_workouts WHERE athlete_id=a AND workout_date=d) THEN RAISE EXCEPTION 'prescription_changed_reload'; END IF;
      INSERT INTO public.daily_workouts VALUES(wid,a,d,'{}');
      RETURN jsonb_build_object('saved',true,'athlete_id',a,'daily_workout_id',wid);
    END $$;
  `);
  const migration = await readFile(new URL('../supabase/migrations/20261208105535_professor_base_workout_batch.sql', import.meta.url), 'utf8');
  await db.exec(migration);
});
beforeEach(async () => {
  await db.exec(`TRUNCATE public.daily_workouts,private.professor_delivery_receipts,public.periodization_annual_plans,public.smart_treino_protocols,public.ninefit_template_library;
    INSERT INTO public.periodization_annual_plans VALUES('${plan}','${athlete}','active','${revision}','[{"name":"Base"}]');
    INSERT INTO public.smart_treino_protocols VALUES('1.1.1','VMAX');
    SELECT set_config('test.actor','${coach}',false);`);
  record = (await db.query("SELECT to_jsonb(m) AS record FROM public.smart_treino_protocols m")).rows[0].record;
});
after(async () => { await db.close(); });
function sessions(count) { return Array.from({ length: count }, (_, i) => ({ date: day(i), phase_index: 0, title: 'Adaptado', exercises: [{ sets: 3 }], base_source: { kind: 'protocol', id: '1.1.1', record } })); }
async function assign(items, window = 7, extra = {}) {
  return (await db.query('SELECT public.fn_professor_assign_base_workouts($1,$2,$3,$4,$5,$6,$7::jsonb) AS result',
    [athlete, request, start, window, plan, extra.revision || revision, JSON.stringify(items)])).rows[0].result;
}
async function count() { return Number((await db.query('SELECT count(*) AS n FROM public.daily_workouts')).rows[0].n); }
test('sete sessões publicadas com origem e plano', async () => {
  assert.equal((await assign(sessions(7))).count, 7);
  assert.equal(await count(), 7);
  const stored = (await db.query('SELECT changes_json FROM public.daily_workouts LIMIT 1')).rows[0].changes_json.base_catalog;
  assert.equal(stored.id, '1.1.1'); assert.equal(stored.plan_id, plan);
});
test('trinta sessões mensais aceitas', async () => { assert.equal((await assign(sessions(30), 30)).count, 30); });
test('retry da mesma entrega não duplica', async () => { await assign(sessions(2)); assert.equal((await assign(sessions(2))).already_published, true); assert.equal(await count(), 2); });
test('request_id não pode ser reutilizado com outro lote', async () => { await assign(sessions(1)); await assert.rejects(assign(sessions(2)), /request_conflict/); });
test('limites 7 e 30 aplicados no servidor', async () => { await assert.rejects(assign(sessions(8)), /invalid_base_schedule/); await assert.rejects(assign(sessions(31), 30), /invalid_base_schedule/); });
test('datas duplicadas recusadas', async () => { const s=sessions(2);s[1].date=s[0].date; await assert.rejects(assign(s), /duplicate_schedule_date/); });
test('data fora do período e fase inexistente recusadas', async () => { const s=sessions(1);s[0].date=day(7);await assert.rejects(assign(s), /invalid_base_schedule/);s[0].date=day(0);s[0].phase_index=1;await assert.rejects(assign(s), /invalid_base_schedule/); });
test('versão de periodização divergente recusada', async () => { await assert.rejects(assign(sessions(1),7,{revision:'2026-12-07T10:00:00Z'}), /annual_plan_changed/); });
test('alteração no modelo invalida o lote', async () => { const s=sessions(1);await db.exec("UPDATE smart_treino_protocols SET protocol_name='Alterado'");await assert.rejects(assign(s), /base_model_changed/); });
test('conflito na última data desfaz as sessões anteriores do lote', async () => {
  await db.query('INSERT INTO daily_workouts VALUES(gen_random_uuid(),$1,$2,$3)',[athlete,day(1),{}]);
  await assert.rejects(assign(sessions(2)), /prescription_changed_reload/);
  assert.equal(await count(), 1);
  assert.equal(Number((await db.query('SELECT count(*) AS n FROM private.professor_delivery_receipts')).rows[0].n),0);
});
test('aluno fora do vínculo é recusado', async () => { await db.exec("SELECT set_config('test.actor','55555555-5555-4555-8555-555555555555',false)");await assert.rejects(assign(sessions(1)), /athlete_access_denied/); });
test('sessão anônima sem usuário é recusada', async () => { await db.exec("SELECT set_config('test.actor','',false)");await assert.rejects(assign(sessions(1)), /athlete_access_denied/); });
test('HTML do template é conferido por hash sem repetir o documento no lote', async () => {
  const id='77777777-7777-4777-8777-777777777777';
  await db.query("INSERT INTO ninefit_template_library VALUES($1,'Template','approved','<h1>Modelo</h1>')",[id]);
  const record=(await db.query("SELECT (to_jsonb(m)-'source_html') || jsonb_build_object('source_html_sha256',encode(sha256(convert_to(source_html,'UTF8')),'hex')) AS record FROM ninefit_template_library m")).rows[0].record;
  const items=sessions(1);items[0].base_source={kind:'template',id,record};
  assert.equal((await assign(items)).count,1);
  await db.exec("TRUNCATE daily_workouts,private.professor_delivery_receipts; UPDATE ninefit_template_library SET source_html='Modificado'");
  await assert.rejects(assign(items),/base_model_changed/);
});
test('assinatura da função permite authenticated e recusa anon', async () => {
  const result=(await db.query("SELECT has_function_privilege('anon','public.fn_professor_assign_base_workouts(uuid,uuid,date,integer,uuid,timestamptz,jsonb)','EXECUTE') AS anon, has_function_privilege('authenticated','public.fn_professor_assign_base_workouts(uuid,uuid,date,integer,uuid,timestamptz,jsonb)','EXECUTE') AS authenticated")).rows[0];
  assert.equal(result.anon,false);assert.equal(result.authenticated,true);
});
