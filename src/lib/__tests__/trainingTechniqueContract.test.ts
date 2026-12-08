import { strict as assert } from "node:assert";
import { test } from "node:test";
import { selectedTechniqueIds, confirmTechniqueReferences } from "../../../supabase/functions/_shared/trainingTechniqueContract";

test("modo automático mantém seleção vazia; seleção explícita só aceita IDs únicos", () => {
  assert.deepEqual(selectedTechniqueIds(undefined), []);
  assert.deepEqual(selectedTechniqueIds(["drop-set", "rest-pause"]), ["drop-set", "rest-pause"]);
  for (const value of [null, "drop-set", ["drop-set", "drop-set"], ["<script>"], Array(11).fill("id")]) {
    assert.throws(() => selectedTechniqueIds(value));
  }
});

test("técnica selecionada precisa estar confirmada pelo servidor antes da entrega", () => {
  confirmTechniqueReferences([], undefined);
  confirmTechniqueReferences(["drop-set"], [{ id: "drop-set" }]);
  assert.throws(() => confirmTechniqueReferences(["drop-set"], undefined));
  assert.throws(() => confirmTechniqueReferences(["drop-set", "rest-pause"], [{ id: "drop-set" }]));
});
