// Run from the repo root with @electric-sql/pglite 0.6.3 installed beside this script in an isolated test folder. No remote DB is used.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
const migration = name => readFileSync("supabase/migrations/" + name + ".sql","utf8");
const user = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
await db.exec(`
  create role authenticated; create role anon; create schema auth; create schema private;
  create function auth.uid() returns uuid language sql as $$ select '${user}'::uuid $$;
  create function public.fn_current_athlete_id() returns uuid language sql as $$ select auth.uid() $$;
  create function public.fn_assert_athlete_owner(uuid) returns void language plpgsql as $$begin if $1<>auth.uid() then raise exception 'denied';end if;end$$;
  create function public.has_role(uuid,text) returns boolean language sql as $$ select $2=current_setting('test.role') $$;
  create table athletes(id uuid primary key);
  insert into athletes values('${user}'),('${other}');
  create table athlete_credits(athlete_id uuid primary key, credits_total integer, credits_used integer,
    credits_remaining integer generated always as (credits_total-credits_used) stored, plan_type text,reset_at timestamptz,updated_at timestamptz);
  create table credit_transactions(athlete_id uuid,amount integer,reason text,metadata jsonb);
  create table infinitepay_orders(id uuid primary key default gen_random_uuid(), user_id uuid, status text, verification_state text, period text, subscription_id uuid, paid_at timestamptz,amount_cents integer);
`);
const sql = migration("20261005184700_macro01_remaining_rpc_guards");
await db.exec(sql.match(/CREATE OR REPLACE FUNCTION public.fn_consume_credit[\s\S]*?\$function\$;/)[0]);
await db.exec(migration("20261221190000_ron_reply_receipts"));
await db.exec(migration("20261221190100_ads_overview"));
const charge = async (id, request) => (await db.query("select fn_ron_charge_reply($1,$2) as r",[id,request])).rows[0].r;
const report = async entry => (await db.query("select fn_ads_overview('2026-01-02',$1) as r",[entry ? JSON.stringify(entry) : null])).rows[0].r;
await db.exec("set role authenticated; set test.role='student'");
await assert.rejects(charge(other,user), /access_denied/);
assert.equal((await charge(user,user)).remaining,11);
assert.equal((await charge(user,user)).error,"duplicate_request");
await db.exec("reset role; update athlete_credits set credits_used=12; set role authenticated");
assert.equal((await charge(user,other)).error,"insufficient_credits");
await db.exec("reset role; update athlete_credits set reset_at=now()-interval '1 day'; set role authenticated");
assert.equal((await charge(user,other)).remaining,11);
await db.exec("reset role");
assert.equal((await db.query("select sum(amount)::int as n from credit_transactions")).rows[0].n,-2);
console.log("RON OK: ownership, debit, duplicate, insufficient, reset, ledger");
await db.exec(`insert into infinitepay_orders(status,verification_state,period,subscription_id,paid_at,amount_cents) values
 ('paid','confirmed','basic',gen_random_uuid(),'2026-01-03T02:59:59Z',9700),
 ('paid','confirmed','basic',gen_random_uuid(),'2026-01-03T03:00:00Z',9700),
 ('paid','confirmed','core_monthly',gen_random_uuid(),'2026-01-02T12:00:00Z',11900),
 ('paid','unconfirmed','basic',gen_random_uuid(),'2026-01-02T12:00:00Z',9700);
 set role authenticated;`);
await assert.rejects(report(),/admin_required/);
await db.exec("set test.role='professor'");
await assert.rejects(report(),/admin_required/);
await db.exec("set test.role='admin'");
assert.deepEqual((await report()).orders,{paid:1,revenue_cents:9700});
const entry={campaign:"fitpro",spend_cents:123,impressions:100,clicks:2,checkouts:1,purchases:0};
await assert.rejects(report({...entry,spend_cents:-1}));
assert.equal((await report(entry)).entries.length,1);
await assert.rejects(report(entry),/duplicate key/);
await db.exec("set test.role='super_admin'");
assert.equal((await report()).entries[0].purchases,0);
await db.exec("set role anon");
await assert.rejects(report(),/permission denied/);
console.log("Ads OK: roles, confirmed orders, Brazil timezone, product isolation, validation, duplicate, zero");
await db.close();
