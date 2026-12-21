import test from "node:test";
import assert from "node:assert/strict";
import { facetLabels, matchesCatalog } from "../../services/catalogFilters";

test("filtros traduzidos agrupam variantes sem perder aulas", () => {
  assert.deepEqual(facetLabels(["strength", "FORÇA", "Forca ", "__unknown", ""]), ["Força"]);
  const filters = { search: "", category: "Força", level: "Iniciante", duration: "", objective: "", equipment: "Peso corporal" };
  const item = { title: "Treino", category: "strength", level: "beginner", equipment: ["bodyweight"] };
  assert.ok(matchesCatalog(item, filters));
  assert.ok(!matchesCatalog(item, { ...filters, level: "__unknown" }));
  assert.ok(matchesCatalog({ ...item, level: null }, { ...filters, level: "__unknown" }));
});
