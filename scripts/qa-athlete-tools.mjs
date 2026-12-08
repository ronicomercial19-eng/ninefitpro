import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {test,before,after} from 'node:test';
const modulePath=process.argv[2]||process.env.PGLITE_MODULE;
const {PGlite}=await import(modulePath?pathToFileURL(modulePath.replace(/\/$/,'')+(modulePath.endsWith('.js')?'':'/dist/index.js')).href:'@electric-sql/pglite');const db=new PGlite();
const coach='11111111-1111-4111-8111-111111111111',friend='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
before(async()=>{
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE SCHEMA private;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz,is_anonymous boolean DEFAULT false,raw_user_meta_data jsonb DEFAULT '{}');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('is_anonymous',false)$$;
 CREATE TABLE public.profiles(user_id uuid,role text,is_active boolean DEFAULT true);
 CREATE TABLE public.athletes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),coach_id uuid NOT NULL,name text NOT NULL,email text,phone text,primary_goal text,experience_level text,activated boolean,password_changed boolean,metadata jsonb);
 CREATE FUNCTION private.fitpro_current_access() RETURNS boolean LANGUAGE sql AS $$SELECT coalesce(current_setting('test.paid',true),'true')<>'false'$$;
 CREATE FUNCTION private.fitpro_can_manage_athlete(p uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM public.athletes WHERE id=p AND coach_id=auth.uid())$$;
 GRANT USAGE ON SCHEMA private,auth TO authenticated;GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private,auth TO authenticated;
 CREATE FUNCTION public.fn_coach_student_context(p_athlete_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$DECLARE v_context jsonb:='{}';BEGIN RETURN jsonb_build_object('daily_context',v_context,'athlete',p_athlete_id);END$$;
 CREATE FUNCTION public.fn_fitpro_claim_api_request(p_user_id uuid,p_bucket text) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('allowed',current_setting('test.normal_allowed',true)='true')$$;
 INSERT INTO auth.users(id)VALUES('${coach}'),('${other}');INSERT INTO profiles VALUES('${coach}','professor',true),('${other}','student',true);
 SELECT set_config('test.uid','${coach}',false);`);
 for(const name of ['20261208214236_coach_notes_and_csv_import.sql','20261208214238_referral_ron_credits.sql','20261208214327_explicit_coach_notes_session.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
});
after(()=>db.close());
test('importação é atômica e idempotente e não toma aluno de outro professor',async()=>{
 const rows=[{name:'Ana',email:'ana@example.com',phone:'',goal:'',level:''}];const request='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const first=(await db.query('select fn_import_coach_students($1,$2) result',[JSON.stringify(rows),request])).rows[0].result;
 assert.equal(first.created,1);assert.deepEqual((await db.query('select fn_import_coach_students($1,$2) result',[JSON.stringify(rows),request])).rows[0].result,first);
 assert.equal((await db.query('select count(*)::int count from athletes')).rows[0].count,1);
 await assert.rejects(db.query('select fn_import_coach_students($1,$2)',[JSON.stringify([...rows,{name:'B',email:'bad'}]),'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']));
 assert.equal((await db.query('select count(*)::int count from athletes')).rows[0].count,1);
 const skipped=(await db.query('select fn_import_coach_students($1,$2) result',[JSON.stringify(rows),'cccccccc-cccc-4ccc-8ccc-cccccccccccc'])).rows[0].result;assert.equal(skipped.skipped,1);
});
test('importação recusa aluno, acesso inativo e payload alterado em replay',async()=>{
 await db.exec(`SELECT set_config('test.uid','${other}',false)`);await assert.rejects(db.query("select fn_import_coach_students('[{}]','dddddddd-dddd-4ddd-8ddd-dddddddddddd')"));
 await db.exec(`SELECT set_config('test.uid','${coach}',false);SELECT set_config('test.paid','false',false)`);await assert.rejects(db.query("select fn_import_coach_students('[{}]','dddddddd-dddd-4ddd-8ddd-dddddddddddd')"));await db.exec("SELECT set_config('test.paid','true',false)");
 await assert.rejects(db.query("select fn_import_coach_students('[{}]','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')"));
});
test('notas têm data, entram no contexto e RLS impede outro usuário',async()=>{
 const athlete=(await db.query('select id from athletes limit 1')).rows[0].id;
 await db.exec('SET ROLE authenticated');await db.query('insert into coach_student_notes(athlete_id,author_id,body)values($1,$2,$3)',[athlete,coach,'Dormiu mal']);
 assert.ok((await db.query('select created_at from coach_student_notes')).rows[0].created_at);await db.exec('RESET ROLE');
 assert.equal((await db.query('select fn_coach_student_context($1) result',[athlete])).rows[0].result.coach_notes[0].body,'Dormiu mal');
 await db.exec(`SELECT set_config('test.uid','${other}',false);SET ROLE authenticated`);assert.equal((await db.query('select * from coach_student_notes')).rows.length,0);await assert.rejects(db.query('insert into coach_student_notes(athlete_id,author_id,body)values($1,$2,$3)',[athlete,other,'Não autorizado']));await db.exec(`RESET ROLE;SELECT set_config('test.uid','${coach}',false)`);
});
test('amigo só gera 5 mensagens após confirmação e não duplica bônus',async()=>{
 const referral=(await db.query('select fn_my_referrals() result')).rows[0].result;
 await db.query('insert into auth.users(id,raw_user_meta_data)values($1,$2)',[friend,JSON.stringify({referral_code:referral.code,full_name:'Amigo'})]);
 assert.equal((await db.query('select fn_my_referrals() result')).rows[0].result.bonus_balance,0);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[friend]);await db.query('update auth.users set email_confirmed_at=now() where id=$1',[friend]);
 const result=(await db.query('select fn_my_referrals() result')).rows[0].result;assert.equal(result.bonus_balance,5);assert.equal(result.friends.length,1);assert.equal(result.friends[0].bonus_awarded,true);
 await db.query('update auth.users set raw_user_meta_data=$1,email_confirmed_at=now() where id=$2',[JSON.stringify({referral_code:referral.code}),other]);
 assert.equal((await db.query('select fn_my_referrals() result')).rows[0].result.bonus_balance,5);
});
test('bônus só é gasto ao atingir limite normal e saldo não fica negativo',async()=>{
 await db.exec("SELECT set_config('test.normal_allowed','true',false)");await db.query('select fn_fitpro_claim_ron_request($1)',[coach]);assert.equal((await db.query('select balance from private.ron_referral_credits')).rows[0].balance,5);
 await db.exec("SELECT set_config('test.normal_allowed','false',false)");for(let n=0;n<5;n++)assert.equal((await db.query('select fn_fitpro_claim_ron_request($1) result',[coach])).rows[0].result.allowed,true);
 assert.equal((await db.query('select fn_fitpro_claim_ron_request($1) result',[coach])).rows[0].result.allowed,false);
 assert.equal((await db.query("select has_function_privilege('authenticated','fn_fitpro_claim_ron_request(uuid)','execute') allowed")).rows[0].allowed,false);
});
