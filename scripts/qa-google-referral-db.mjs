import {readFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {test,before,after} from 'node:test';
const modulePath=process.argv[2]||process.env.PGLITE_MODULE;const{PGlite}=await import(modulePath?pathToFileURL(modulePath.replace(/\/$/,'')+(modulePath.endsWith('.js')?'':'/dist/index.js')).href:'@electric-sql/pglite');const db=new PGlite();
const inviter='11111111-1111-4111-8111-111111111111',old='22222222-2222-4222-8222-222222222222';let counter=10,code;
const uid=()=>`00000000-0000-4000-8000-${String(++counter).padStart(12,'0')}`;
async function actor(id){await db.query("select set_config('test.uid',$1,false)",[id]);}
async function prepare(){return(await db.query('select fn_prepare_google_referral($1) result',[code])).rows[0].result.token;}
async function fresh(token,{confirmed=true,google=true}={}){const id=uid();await db.query("update private.google_referral_intents set created_at=now()-interval '10 seconds' where token=$1",[token]);await db.query('insert into auth.users(id,email_confirmed_at)values($1,case when $2 then now() else null end)',[id,confirmed]);if(google)await db.query("insert into auth.identities(user_id,provider)values($1,'google')",[id]);await actor(id);return id;}
async function complete(token){return(await db.query('select fn_complete_google_referral($1) result',[token])).rows[0].result;}
async function balance(){return(await db.query('select coalesce(sum(balance),0)::int balance from private.ron_referral_credits where user_id=$1',[inviter])).rows[0].balance;}
before(async()=>{
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE SCHEMA private;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now(),email_confirmed_at timestamptz,is_anonymous boolean DEFAULT false,raw_user_meta_data jsonb DEFAULT '{}');
 CREATE TABLE auth.identities(user_id uuid REFERENCES auth.users(id),provider text);
 CREATE FUNCTION auth.uid()RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
 CREATE FUNCTION auth.jwt()RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('is_anonymous',coalesce(nullif(current_setting('test.anonymous',true),''),'false')::boolean)$$;
 CREATE FUNCTION public.fn_fitpro_claim_api_request(uuid,text)RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('allowed',true)$$;
 INSERT INTO auth.users(id,created_at,email_confirmed_at)VALUES('${inviter}',now()-interval '1 day',now()),('${old}',now()-interval '1 day',now());INSERT INTO auth.identities VALUES('${old}','google');`);
 for(const file of ['20261208214238_referral_ron_credits.sql','20261215195855_google_referral_completion.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'));
 await actor(inviter);code=(await db.query('select fn_my_referrals() result')).rows[0].result.code;
});after(()=>db.close());
test('nonce nasce antes do Google, sem conceder acesso ao saldo ou expor dados pessoais',async()=>{
 const token=await prepare();assert.match(token,/^[a-f0-9-]{36}$/);assert.equal(await balance(),0);
 assert.equal((await db.query("select has_table_privilege('anon','private.google_referral_intents','select') allowed")).rows[0].allowed,false);
 assert.equal((await db.query("select has_function_privilege('anon','fn_complete_google_referral(uuid)','execute') allowed")).rows[0].allowed,false);
});
test('conta Google nova e confirmada libera exatamente cinco mensagens, inclusive no replay',async()=>{
 const token=await prepare(),id=await fresh(token);assert.equal((await complete(token)).applied,true);assert.equal(await balance(),5);assert.equal((await complete(token)).applied,true);assert.equal(await balance(),5);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[id]);assert.equal(await balance(),5);
 await actor(old);assert.equal((await complete(token)).reason,'used_invite');assert.equal(await balance(),5);
});
test('conta existente, token expirado e sessão anônima não geram bônus',async()=>{
 let token=await prepare();await actor(old);assert.equal((await complete(token)).reason,'existing_account');
 token=await prepare();await fresh(token);await db.query("update private.google_referral_intents set expires_at=now()-interval '1 second' where token=$1",[token]);assert.equal((await complete(token)).reason,'expired_invite');
 await db.exec("select set_config('test.anonymous','true',false)");await assert.rejects(complete(token));await db.exec("select set_config('test.anonymous','false',false)");assert.equal(await balance(),5);
});
test('confirmação pendente pode retomar; outro provedor não consome um convite Google',async()=>{
 let token=await prepare(),id=await fresh(token,{confirmed:false});assert.equal((await complete(token)).reason,'confirmation_pending');assert.equal(await balance(),5);
 await db.query('update auth.users set email_confirmed_at=now() where id=$1',[id]);assert.equal((await complete(token)).applied,true);assert.equal(await balance(),10);
 token=await prepare();await fresh(token,{google:false});assert.equal((await complete(token)).reason,'provider_mismatch');assert.equal(await balance(),10);
});
test('primeira atribuição é preservada e preparação pública possui limite',async()=>{
 const token=await prepare(),id=await fresh(token);await db.query('insert into private.referrals(referred_user_id,inviter_id)values($1,$2)',[id,old]);assert.equal((await complete(token)).reason,'already_attributed');assert.equal(await balance(),10);
 await assert.rejects(db.query("select fn_prepare_google_referral('not-a-code')"));
 const other=uid();await db.query("insert into auth.users(id,created_at)values($1,now()-interval '1 day')",[other]);await actor(other);const otherCode=(await db.query('select fn_my_referrals() result')).rows[0].result.code;
 for(let i=0;i<20;i++)await db.query('select fn_prepare_google_referral($1)',[otherCode]);await assert.rejects(db.query('select fn_prepare_google_referral($1)',[otherCode]));
});
