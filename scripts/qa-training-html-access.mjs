import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source = fs.readFileSync('supabase/functions/generate-training-html/index.ts','utf8');
const code = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^import .*;$/gm,'');
for(const role of ['owner','assigned','unlinked','guest','lookup error']){
  test('training HTML '+role,async()=>{
    let calls=0, handle;
    vm.runInNewContext(code,{
      Request,Response,console,Deno:{serve:fn=>{handle=fn},env:{get:()=> 'test'}},serve:fn=>{handle=fn},withPaidAccess:fn=>fn,
      createClient:()=>{
        if(++calls>1) { const query={select:()=>query,eq:()=>query,single:async()=>({data:null})}; return {from:()=>query}; }
        return {
          auth:{getUser:async()=>({data:{user:{id:'user',is_anonymous:role==='guest'}}})},
          rpc:async(name,args)=>{
            if(name==='fn_current_athlete_id')return {data:role==='owner'?'target':null};
            assert.equal(name,'fn_fitpro_can_prescribe');
            assert.equal(args.p_target,'target');
            return {data:!['owner','unlinked'].includes(role),error:role==='lookup error'};
          }
        };
      }
    });
    const r=await handle(new Request('https://local.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({athlete_id:'target',template_slug:'test'})}));
    const allowed=role==='assigned';
    assert.equal(r.status,allowed?404:403);
    assert.equal(calls,allowed?2:1);
  });
}
