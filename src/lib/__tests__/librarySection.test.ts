import test from "node:test";
import assert from "node:assert/strict";
import { librarySection } from "../librarySection";

test("acervo lê seção direta ou encapsulada e não trata falha como lista vazia", () => {
  const result = { sections: { videos: { items: [{ title: "Aula" }] } }, student: { tier: "base" } };
  assert.deepEqual(librarySection(result, "videos"), librarySection({ data: result }, "videos"));
  assert.deepEqual(librarySection({ data: { items: [] } }, "videos").items, []);
  for (const invalid of [null, result, { items: [null] }, { success: false, items: [] }])
    assert.throws(() => librarySection(invalid, "apps"));
});
