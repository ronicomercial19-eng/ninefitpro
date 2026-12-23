const {PGlite}=require('@electric-sql/pglite');
const fs=require('fs'), assert=require('assert/strict');
(async()=>{
const db=new PGlite();
const sql=fs.readFileSync('supabase/migrations/20261223172509_professor_mark_session_completed.sql','utf8');
const guard=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION private.fitpro_completion_guard'),sql.indexOf('REVOKE ALL ON FUNCTION private.fitpro_completion_guard'));
await db.exec("create schema auth;create schema private;create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;create function private.fitpro_can_manage_athlete(uuid) returns boolean language sql as $$select current_setting('test.manage')::boolean$$;create table public.workout_exercise_sets(execution_id uuid,completed boolean);create table test_execution(id uuid,athlete_id uuid,professor_confirmed_by uuid,status text,completion_valid boolean,completion_validation_reason text,started_at timestamptz,completed_at timestamptz);");
await db.exec(guard+"create trigger guard before insert or update on test_execution for each row execute function private.fitpro_completion_guard();set test.manage='false';");
const insert="insert into test_execution(athlete_id,professor_confirmed_by,status) values('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','completed')";
await assert.rejects(db.exec(insert),{code:'42501'});
await db.exec("set test.manage='true';");
await db.exec(insert);
assert.equal((await db.query('select completion_valid from test_execution')).rows[0].completion_valid,true);
await assert.rejects(db.exec(insert.replace("000000000001","000000000003")),{code:'42501'});
await db.close();console.log('PASS: denied student forgery, valid assigned professor, denied false author');
})().catch(e=>{console.error(e.message);process.exit(1)});
