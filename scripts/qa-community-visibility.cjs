const { PGlite } = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const fs = require('node:fs');
async function main() {
  const db = new PGlite();
  const migration = fs.readFileSync('supabase/migrations/20261223102424_fix_community_visibility_recursion.sql', 'utf8');
  const source = fs.readFileSync('supabase/migrations/20261121232748_restrict_community_and_catalog_reads.sql','utf8');
  const reads = source.slice(source.indexOf('ALTER POLICY "cp read all"'),source.indexOf('ALTER POLICY "cc read all"'));
  const fv = source.split('\n').find(line=>line.startsWith('ALTER POLICY "fv read"'));
  await db.exec(`
    create role anon; create role authenticated; create schema auth; create schema private;
    create function auth.uid() returns int language sql as $$ select current_setting('test.uid')::int $$;
    create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('is_anonymous',current_setting('test.anon')::boolean) $$;
    create function private.fitpro_actor_role() returns text language sql as $$select current_setting('test.actor')$$;
    grant usage on schema auth,private to authenticated;
    create table community_posts(id uuid primary key,user_id int);
    create table feed_visibility(post_id uuid primary key references community_posts,visibility text);
    insert into community_posts values ('00000000-0000-0000-0000-000000000001',1),('00000000-0000-0000-0000-000000000002',2),('00000000-0000-0000-0000-000000000003',2),('00000000-0000-0000-0000-000000000004',2),('00000000-0000-0000-0000-000000000005',2);
    insert into feed_visibility values ('00000000-0000-0000-0000-000000000002','private'),('00000000-0000-0000-0000-000000000003','instructor_only'),('00000000-0000-0000-0000-000000000004','free');
    grant select on community_posts to authenticated;
    grant select,insert,update,delete on feed_visibility to authenticated;
    alter table community_posts enable row level security;
    alter table feed_visibility enable row level security;
    create policy "cp read all" on community_posts for select using(true);
    create policy "fv read" on feed_visibility for select using(true);
    ${reads}
    ${fv}
    create policy "fv write author" on feed_visibility for all to authenticated
      using(exists(select 1 from community_posts p where p.id=post_id and p.user_id=auth.uid()));
    set role authenticated;set test.uid='1';set test.anon='false';set test.actor='student';`);
  const ids = async()=> (await db.query('select right(id::text,1)::int as id from community_posts order by id')).rows.map(x=>x.id);
  await assert.rejects(ids(), {code:'42P17'});
  await db.exec('reset role;'+migration+'set role authenticated;');
  assert.deepEqual(await ids(),[1,4,5]);
  await db.exec("insert into feed_visibility values('00000000-0000-0000-0000-000000000001','private')");
  assert.deepEqual(await ids(),[1,4,5]);
  await assert.rejects(db.exec("insert into feed_visibility values('00000000-0000-0000-0000-000000000005','free')"),{code:'42501'});
  await assert.rejects(db.exec("update feed_visibility set post_id='00000000-0000-0000-0000-000000000005' where post_id='00000000-0000-0000-0000-000000000001'"),{code:'42501'});
  assert.equal((await db.query("update feed_visibility set visibility='free' where post_id='00000000-0000-0000-0000-000000000002' returning *")).rows.length,0);
  assert.equal((await db.query("delete from feed_visibility where post_id='00000000-0000-0000-0000-000000000004' returning *")).rows.length,0);
  assert.equal((await db.query("update feed_visibility set visibility='free' where post_id='00000000-0000-0000-0000-000000000001' returning *")).rows.length,1);
  assert.equal((await db.query("delete from feed_visibility where post_id='00000000-0000-0000-0000-000000000001' returning *")).rows.length,1);
  await db.exec("set test.actor='professor'");
  assert.deepEqual(await ids(),[1,3,4,5]);
  await db.exec("set test.actor='admin'");
  assert.deepEqual(await ids(),[1,2,3,4,5]);
  await db.exec("set test.anon='true'");
  assert.deepEqual(await ids(),[]);
  await assert.rejects(db.exec("insert into feed_visibility values('00000000-0000-0000-0000-000000000001','free')"),{code:'42501'});
  await db.close();
  console.log('PASS: 13 checks for recursion, visibility and authorship');
}
main().catch(e=>{console.error(e.message,e.code);process.exit(1)});
