import test from "node:test";
import assert from "node:assert/strict";
import { campaignFromSearch, mergeAttribution, saleEvent } from "../../../supabase/functions/_shared/adsContract";

const search = "?utm_source=meta&utm_medium=paid_social&utm_campaign=fitpro&utm_content=feed&utm_term=aluno&fbclid=click_1&phone=123&sleep=4";
test("recusa ignora toda atribuição e não aceita campanhas com parâmetros livres", () => {
  assert.equal(campaignFromSearch(false,search,1700000000000), null);
  assert.equal(campaignFromSearch(true,search.replace("fitpro","test%40example.com"),1700000000000)?.campaign,null);
  assert.deepEqual(campaignFromSearch(true,search,1700000000000), {
    utm_source:"meta",utm_medium:"paid_social",campaign:"fitpro",creative:"feed",utm_term:"aluno",
    fbc:"fb.1.1700000000000.click_1",fbp:null,
  });
});
test("UTM orgânico e _fbp/_fbc de cookie entram; sem nada, não anexa", () => {
  assert.deepEqual(
    campaignFromSearch(true,"?utm_source=Instagram&utm_medium=bio",1700000000000,
      {fbp:"fb.1.1700000000000.abc123",fbc:"fb.1.1699999999999.click_0"}),
    {utm_source:"instagram",utm_medium:"bio",campaign:null,creative:null,utm_term:null,
     fbc:"fb.1.1699999999999.click_0",fbp:"fb.1.1700000000000.abc123"});
  assert.equal(campaignFromSearch(true,"?phone=123",1700000000000),null);
  assert.equal(campaignFromSearch(true,"",1700000000000,{fbp:"lixo",fbc:"lixo"}),null);
});
test("persistência: captura nova vence, _fbp guardado sobrevive", () => {
  const stored = campaignFromSearch(true,search,1700000000000,{fbp:"fb.1.1700000000000.abc123"});
  const fresh = campaignFromSearch(true,"?utm_source=whatsapp&utm_medium=grupo",1700000001000);
  assert.deepEqual(mergeAttribution(stored,fresh),{
    utm_source:"whatsapp",utm_medium:"grupo",campaign:"fitpro",creative:"feed",utm_term:"aluno",
    fbc:"fb.1.1700000000000.click_1",fbp:"fb.1.1700000000000.abc123"});
  assert.equal(mergeAttribution(null,null),null);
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
test("CAPI aceita só _fbp e origem própria configurada, recusa origem inválida", () => {
  const row = {
    event_id:"purchase-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",period:"basic",amount_cents:9700,
    paid_at:"2026-12-01T12:00:00Z",fbc:null,fbp:"fb.1.1700000000000.abc123",
    event_origin:"https://exemplo.com.br",
  };
  const event = saleEvent(row);
  assert.deepEqual(event.user_data,{fbp:row.fbp});
  assert.equal(event.event_source_url,"https://exemplo.com.br/9fit/checkout/basic");
  assert.throws(()=>saleEvent({...row,event_origin:"http://exemplo.com.br"}));
  assert.throws(()=>saleEvent({...row,event_origin:"https://exemplo.com.br/caminho"}));
  assert.throws(()=>saleEvent({...row,fbp:null}));
});

import { pixelHostnameAllowed, pixelRequest } from "../metaPixel";
test("Pixel não gera requisição sem consentimento e exclui dados da página", () => {
  assert.equal(pixelRequest("123456",false,"PageView","page-1"),null);
  assert.equal(pixelRequest("123456",true,"Purchase","purchase-1"),null);
  const url = new URL(pixelRequest("123456",true,"Purchase","purchase-1","annual")!);
  assert.equal(url.searchParams.get("cd[value]"),"997");
  assert.equal(url.searchParams.get("cd[currency]"),"BRL");
  assert.equal(url.searchParams.get("eid"),"purchase-1");
  assert.deepEqual([...url.searchParams.keys()],["id","ev","eid","noscript","cd[content_ids]","cd[value]","cd[currency]"]);
});
test("trava de hostname é por configuração, sem domínio novo no código", () => {
  assert.equal(pixelHostnameAllowed("ninefitpro.lovable.app",""),true);
  assert.equal(pixelHostnameAllowed("exemplo.com.br",""),false);
  assert.equal(pixelHostnameAllowed("exemplo.com.br","ninefitpro.lovable.app, exemplo.com.br"),true);
  assert.equal(pixelHostnameAllowed("preview.exemplo.com.br","exemplo.com.br"),false);
  assert.equal(pixelHostnameAllowed("EXEMPLO.com.br","https://exemplo.com.br/"),true);
});
