import test from "node:test";
import assert from "node:assert/strict";
import { campaignFromSearch, saleEvent } from "../../../supabase/functions/_shared/adsContract";

const search = "?utm_source=meta&utm_medium=paid_social&utm_campaign=fitpro&utm_content=feed&fbclid=click_1&phone=123&sleep=4";
test("recusa ignora toda atribuição e não aceita campanhas com parâmetros livres", () => {
  assert.equal(campaignFromSearch(false,search,1700000000000), null);
  assert.equal(campaignFromSearch(true,search.replace("fitpro","test%40example.com"),1700000000000),null);
  assert.deepEqual(campaignFromSearch(true,search,1700000000000), {
    campaign:"fitpro",creative:"feed",fbc:"fb.1.1700000000000.click_1",
  });
});
test("conversão usa o total anual e exclui dados extras", () => {
  const row = {
    event_id:"purchase-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",period:"annual",amount_cents:99700,
    paid_at:"2026-12-01T12:00:00Z",fbc:"fb.1.1700000000000.click_1",email:"private",weight:70,
  };
  const event = saleEvent(row);
  assert.deepEqual(event.custom_data,{currency:"BRL",value:997,content_ids:["annual"]});
  assert.deepEqual(event.user_data,{fbc:row.fbc});
  assert.doesNotMatch(JSON.stringify(event),/private|weight|email/);
  assert.throws(()=>saleEvent({...row,period:"core_monthly"}));
  assert.throws(()=>saleEvent({...row,fbc:""}));
});

import { pixelRequest } from "../metaPixel";
test("Pixel não gera requisição sem consentimento e exclui dados da página", () => {
  assert.equal(pixelRequest("123456",false,"PageView","page-1"),null);
  assert.equal(pixelRequest("123456",true,"Purchase","purchase-1"),null);
  const url = new URL(pixelRequest("123456",true,"Purchase","purchase-1","annual")!);
  assert.equal(url.searchParams.get("cd[value]"),"997");
  assert.equal(url.searchParams.get("cd[currency]"),"BRL");
  assert.equal(url.searchParams.get("eid"),"purchase-1");
  assert.deepEqual([...url.searchParams.keys()],["id","ev","eid","noscript","cd[content_ids]","cd[value]","cd[currency]"]);
});
