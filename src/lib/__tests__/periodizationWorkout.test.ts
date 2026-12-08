import { strict as assert } from "node:assert";
import { test } from "node:test";
import { confirmedPhaseWorkout, periodizationPhases } from "../periodizationWorkout";

const selection = { planId: "plan", phaseIndex: 2, date: "2026-12-08", revision: "v1" };
const draft = { title: "Treino da fase", exercises: [{
  exercise_id: "fcd77d93-709d-4bff-9834-9eab5fb638aa", sets: 3, reps_range: "8-12", rest_seconds: 60,
}] };

test("fase mantém o índice original mesmo quando há entradas inválidas", () => {
  assert.deepEqual(periodizationPhases(null), []);
  const phases = periodizationPhases([null, "invalid", { name: "Força", sets_range: "3-4" }]);
  assert.equal(phases.length, 1);
  assert.equal(phases[0].index, 2);
  assert.equal(phases[0].label, "Força");
  assert.equal(phases[0].parameters.sets_range, "3-4");
});

test("publicação aceita somente geração vinculada ao plano, fase, data e versão escolhidos", () => {
  assert.deepEqual(confirmedPhaseWorkout({ annual_source: selection, draft }, selection).exercises, [
    { ...draft.exercises[0], notes: undefined },
  ]);
  for (const changed of [{ planId: "other" }, { phaseIndex: 1 }, { date: "2026-12-09" }, { revision: "v2" }]) {
    assert.throws(() => confirmedPhaseWorkout({ annual_source: { ...selection, ...changed }, draft }, selection), /não confirmou/);
  }
  assert.throws(() => confirmedPhaseWorkout({ draft }, selection), /não confirmou/);
});

test("resposta incompleta ou dose inválida nunca segue para publicação", () => {
  assert.throws(() => confirmedPhaseWorkout({ annual_source: selection }, selection), /incompleto/);
  assert.throws(() => confirmedPhaseWorkout({ annual_source: selection, draft: { ...draft, exercises: [] } }, selection));
  assert.throws(() => confirmedPhaseWorkout({ annual_source: selection, draft: {
    ...draft, exercises: [{ ...draft.exercises[0], sets: 0 }],
  } }, selection));
});
