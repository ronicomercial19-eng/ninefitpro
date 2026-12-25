import { test } from "node:test";
import assert from "node:assert/strict";
import { trainingText, trustedPushEndpoint } from "../../../supabase/functions/_shared/deliverySafety";
import { readFileSync } from "node:fs";
import { z } from "zod";
import ts from "typescript";
import vm from "node:vm";

test("training variables stay text including nested items", () => {
  assert.equal(trainingText(0), "0");
  assert.equal(trainingText("<&>"), "&lt;&amp;&gt;");
  assert.doesNotMatch(trainingText({ title: '{{item}}<b>"' }), /[<>"{}]/);
});
test("only browser push providers on TLS are accepted", () => {
  for (const host of ["fcm.googleapis.com","web.push.apple.com","updates.push.services.mozilla.com"])
    assert.ok(trustedPushEndpoint("https://" + host + "/sample"));
  for (const url of ["http://fcm.googleapis.com","https://example.invalid","https://web.push.apple.com:444",""])
    assert.equal(trustedPushEndpoint(url), false);
});
test("assessment PATCH accepts measurements only", async () => {
  let handler: (r: Request) => Promise<Response>;
  let writes = 0;
  const source = readFileSync("supabase/functions/api-assessments/index.ts","utf8").replace(/^import .*$/gm,"");
  const js = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(js, {z,URL,Response,Deno:{serve:(h:typeof handler)=>handler=h,env:{get:()=>""}},
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id:"qa"}}})},
      from:()=>({update:()=>({eq:()=>{writes++;return {error:null};}})})})});
  const patch = (body:object) => handler!(new Request("https://example.invalid/?id=00000000-0000-4000-8000-000000000001",
    {method:"PATCH",headers:{authorization:"Bearer qa"},body:JSON.stringify(body)}));
  for(const body of [{},{peso:-1},{origem:"api"},{aluno_id:"other"},{avaliador_nome:"other"},{peso:72,unknown:1}])
    assert.equal((await patch(body)).status,400);
  assert.equal((await patch({peso:72})).status,200);
  assert.equal(writes,1);
});
