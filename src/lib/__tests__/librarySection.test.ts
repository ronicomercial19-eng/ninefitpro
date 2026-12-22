import test from "node:test";
import assert from "node:assert/strict";
import { librarySection } from "../librarySection";

test("acervo lê seção direta ou encapsulada; seção ausente é aba vazia, falha explícita é erro", () => {
  const result = { sections: { videos: { items: [{ title: "Aula" }] } }, student: { tier: "base" } };
  assert.deepEqual(librarySection(result, "videos"), librarySection({ data: result }, "videos"));
  assert.deepEqual(librarySection({ data: { items: [] } }, "videos").items, []);
  // Proxy que só devolve uma seção não derruba as outras abas.
  assert.deepEqual(librarySection(result, "apps").items, []);
  // Item inválido é descartado, não derruba o acervo inteiro.
  assert.deepEqual(librarySection({ items: [null, { title: "Aula" }] }, "videos").items, [{ title: "Aula" }]);
  for (const invalid of [null, { success: false, items: [] }, { error: "x", items: [] }])
    assert.throws(() => librarySection(invalid, "apps"));
});
