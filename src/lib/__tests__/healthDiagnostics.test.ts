import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// Medical inputs and AI responses must never become diagnostic arguments.
function diagnostics(source: string) {
  const file = ts.createSourceFile("edge.ts", source, ts.ScriptTarget.Latest, true);
  const rejected: number[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && node.expression.getText(file).startsWith("console.")) {
      const safe = node.arguments.every(arg =>
        ts.isStringLiteralLike(arg) || ["response.status", "logged.error.code"].includes(arg.getText(file))
      );
      if (!safe) rejected.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return rejected;
}

test("rejects raw plan content, exception text and interpolated diagnostic data", () => {
  assert.deepEqual(diagnostics("console.error(content); console.warn(error.message); console.log(`value ${input}`);"), [1,1,1]);
});

for (const name of ["generate-workout","generate-full-plan","generate-workouts","generate-smart-treino","ai-coach-chat","ai-coach","training-ai-adjust","analyze-periodization"]) {
  test(name + " emits only fixed diagnostic labels and allowed status codes", () => {
    const source = readFileSync("supabase/functions/" + name + "/index.ts", "utf8");
    const result = ts.transpileModule(source, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022 } });
    assert.equal(result.diagnostics?.length, 0);
    assert.deepEqual(diagnostics(source), []);
  });
}
