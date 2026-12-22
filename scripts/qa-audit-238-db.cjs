const {PGlite}=require('@electric-sql/pglite')
const fs=require('node:fs'), assert=require('node:assert/strict')
;(async()=>{
const db=new PGlite()
const a='00000000-0000-4000-8000-000000000001', b=a.slice(0,-1)+'2'
await db.exec(`create role authenticated;create role anon;create schema auth;create schema private;
create table auth.users(id uuid primary key);insert into auth.users values ('${a}'),('${b}');
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('is_anonymous',current_setting('test.anon')::boolean)$$;
create function private.fitpro_actor_role() returns text language sql as $$select 'student'::text$$;
create function private.fitpro_can_read_student(uuid) returns boolean language sql as $$select false$$;
create table public.community_posts(id uuid primary key,user_id uuid);
insert into community_posts values ('${a}','${a}'),('${b}','${b}');
alter table community_posts enable row level security;
create policy parent_visibility on community_posts for select using(user_id=auth.uid());
grant usage on schema auth to authenticated;grant select on community_posts to authenticated;
create table postura_scans(id uuid primary key,user_id uuid,athlete_id uuid,status text,result jsonb,updated_at timestamptz, front_url text default 'a',back_url text default 'b',left_url text default 'c',right_url text default 'd');
insert into postura_scans(id,user_id,status) values ('${a}','${a}','pending'),('${b}','${b}','pending');`)
for(const name of ['20261222123826_postura_local_result','20261222123828_community_comments'])await db.exec(fs.readFileSync('supabase/migrations/'+name+'.sql','utf8'))
await db.exec(`set role authenticated;set test.uid='${a}';set test.anon='false'`)
const payload={source:'local_client_fallback',status:'success',macro_diagnosis:'teste',score:88,segments:Object.fromEntries(['cervical','shoulders','pelvis'].map(k=>[k,{finding:'teste'}]))}
const save=async(id,p=payload)=>(await db.query('select public.fn_postura_save_local_result($1,$2) as r',[id,JSON.stringify(p)])).rows[0].r.saved
const comment=(id,msg)=>db.query('insert into community_comments(post_id,content) values($1,$2)',[id,msg])
await assert.rejects(save(b),/scan_access_denied/)
await assert.rejects(save(a,{...payload,segments:null}),/invalid_local_result/)
await assert.rejects(save(a,{...payload,score:200}),/invalid_local_result/)
await assert.rejects(comment(b,'x'),/row-level security/)
await assert.rejects(comment(a,'  '),/check constraint/)
await assert.rejects(db.exec(`insert into community_comments(post_id,user_id,content) values('${a}','${b}','x')`),/permission denied/)
await comment(a,'ok')
assert.equal((await db.query('select user_id from community_comments')).rows[0].user_id,a)
await db.exec("set test.anon='true'")
await assert.rejects(save(a),/authentication_required/)
await assert.rejects(comment(a,'ok'),/row-level security/)
await db.exec(`set test.anon='false';set test.uid='${b}'`)
assert.equal((await db.query('select * from community_comments')).rows.length,0)
await db.exec(`set test.uid='${a}'; reset role;update postura_scans set athlete_id='${b}' where id='${a}'; set role authenticated`)
await assert.rejects(save(a),/scan_access_denied/)
await db.exec(`reset role;update postura_scans set athlete_id=null,front_url=null;set role authenticated`)
await assert.rejects(save(a),/missing_photos/)
await db.exec(`reset role;update postura_scans set front_url='test';set role authenticated`)
assert.equal(await save(a),true)
assert.equal(await save(a),false)
await db.exec(`reset role;update postura_scans set result='{"source":"provider","status":"success"}';set role authenticated`)
assert.equal(await save(a),false)
await db.close()
console.log('PASS SQL - 15 assertions')
})().catch(e=>{console.error(e.message,e.detail);process.exit(1)})
