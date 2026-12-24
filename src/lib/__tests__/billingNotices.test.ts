import assert from 'node:assert/strict';import {test} from 'node:test';
import {billingNoticeEmail,createBillingNoticesHandler} from '../../../supabase/functions/_shared/billingNotices';

const jobReq=()=>new Request('https://test.invalid',{method:'POST',headers:{'x-job-token':'a'.repeat(72)}});
const receiptRow={id:'10000000-0000-4000-8000-000000000001',kind:'receipt_welcome' as const,dedupe_key:'receipt:x',email:'aluno@example.com',amount_cents:9700,period:'basic',paid_at:'2026-12-24T12:00:00Z',expires_at:'2027-01-24T12:00:00Z'};

test('cron secret is checked before enqueueing any notice',async()=>{
 let enqueues=0;const handler=createBillingNoticesHandler({db:{rpc:async(name:string)=>{if(name==='fn_fitpro_check_job_token')return {data:false};enqueues++;return {data:{}}}},fetcher:fetch,resendApiKey:'k',fromEmail:'a@b.c'});
 assert.equal((await handler(new Request('https://test.invalid',{method:'POST'}))).status,401);
 assert.equal((await handler(jobReq())).status,401);assert.equal(enqueues,0);
});

test('without Resend secrets it enqueues inbox/push but never claims email',async()=>{
 const calls:string[]=[];const handler=createBillingNoticesHandler({db:{rpc:async(name:string)=>{calls.push(name);if(name==='fn_fitpro_check_job_token')return {data:true};return {data:{receipts:1}}}} ,fetcher:fetch});
 const response=await handler(jobReq());
 assert.deepEqual(await response.json(),{job:'fitpro-billing-notices',enqueued:{receipts:1},email_configured:false,claimed:0,sent:0,failed:0,skipped:0});
 assert.deepEqual(calls,['fn_fitpro_check_job_token','fn_billing_notices_enqueue']);
});

test('receipt email carries amount, period and expiry from the real order',()=>{
 const {subject,text}=billingNoticeEmail(receiptRow);
 assert.match(subject,/Pagamento confirmado/);
 assert.match(text,/R\$\s?97,00/);assert.match(text,/1 mês de acesso/);
 assert.match(text,/24\/01\/2027/);assert.doesNotMatch(text,/sem renovação automática/i);
});

test('expiry emails warn before and after, without inventing a price',()=>{
 const soon=billingNoticeEmail({...receiptRow,kind:'expiry_1d',amount_cents:null,period:null,paid_at:null});
 assert.match(soon.subject,/vence em até 24 horas/);assert.doesNotMatch(soon.text,/R\$/);
 const gone=billingNoticeEmail({...receiptRow,kind:'expired',amount_cents:null,period:null,paid_at:null});
 assert.match(gone.subject,/venceu/);assert.match(gone.text,/24\/01\/2027/);
});

test('sends once with a stable Resend idempotency key and finishes the claim',async()=>{
 const finishes:any[]=[];const sentHeaders:any[]=[];
 const db={rpc:async(name:string,args:any)=>{
  if(name==='fn_fitpro_check_job_token')return {data:true};
  if(name==='fn_billing_notices_enqueue')return {data:{receipts:0}};
  if(name==='fn_billing_notices_claim')return {data:[receiptRow]};
  finishes.push(args);return {data:true};
 }};
 const fetcher=(async(_url:string,init:any)=>{sentHeaders.push(init.headers);return new Response('{}',{status:200})}) as typeof fetch;
 const handler=createBillingNoticesHandler({db,fetcher,resendApiKey:'k',fromEmail:'a@b.c'});
 const response=await handler(jobReq());
 assert.deepEqual(await response.json(),{job:'fitpro-billing-notices',enqueued:{receipts:0},email_configured:true,claimed:1,sent:1,failed:0,skipped:0});
 assert.equal(sentHeaders[0]['Idempotency-Key'],`billing-notice-${receiptRow.id}`);
 assert.deepEqual(finishes,[{p_id:receiptRow.id,p_status:'sent',p_error:null}]);
});

test('Resend failure is recorded as failed for retry, never as sent',async()=>{
 const finishes:any[]=[];
 const db={rpc:async(name:string,args:any)=>{
  if(name==='fn_fitpro_check_job_token')return {data:true};
  if(name==='fn_billing_notices_enqueue')return {data:{}};
  if(name==='fn_billing_notices_claim')return {data:[receiptRow]};
  finishes.push(args);return {data:true};
 }};
 const fetcher=(async()=>new Response('no',{status:500})) as typeof fetch;
 const handler=createBillingNoticesHandler({db,fetcher,resendApiKey:'k',fromEmail:'a@b.c'});
 const body=await (await handler(jobReq())).json();
 assert.equal(body.sent,0);assert.equal(body.failed,1);
 assert.deepEqual(finishes,[{p_id:receiptRow.id,p_status:'failed',p_error:'resend_http_500'}]);
});

test("authenticated dry run never enqueues or sends",async()=>{
 const req=jobReq();
 req.headers.set("x-dry-run","1");
 const handler=createBillingNoticesHandler({
   db:{rpc:async(name:string)=>{assert.equal(name,"fn_fitpro_check_job_token");return {data:true}}},
   fetcher:async()=>{throw Error("unexpected delivery")}
 });
 const result=await (await handler(req)).json();
 assert.equal(result.dry_run,true);
 assert.equal(result.email_configured,false);
});
