import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync("supabase/functions/sync-exercise-library/index.ts", "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
}).outputText.replace(/^import .*;$/gm, "");

for (const role of ["student", "anonymous", "lookup error", "admin"]) {
  test("exercise catalog authorization: " + role, async () => {
    let handle!: (r: Request) => Promise<Response>;
    let calls = 0;
    vm.runInNewContext(code, {
      Request, Response, console, Deno: { env: { get: () => "mock" } },
      serve: (handler: typeof handle) => { handle = handler; },
      createClient: () => {
        if (++calls > 1) throw new Error("privileged client reached");
        return {
          auth: { getUser: async () => ({ data: { user: { id: "caller", is_anonymous: role === "anonymous" } } }) },
          rpc: async (name: string, args: {check_user_id: string}) => {
            assert.equal(name, "is_admin");
            assert.equal(args.check_user_id, "caller");
            return { data: role !== "student", error: role === "lookup error" };
          }
        };
      }
    });
    const response = handle(new Request("https://local.invalid", { headers: { Authorization: "Bearer test" } }));
    if (role === "admin") await assert.rejects(response, /privileged client reached/);
    else {
      assert.equal((await response).status, 403);
      assert.equal(calls, 1);
    }
  });
}
