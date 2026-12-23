import { strict as assert } from "node:assert";
import { test } from "node:test";
import { canMarkCompleted, sessionState } from "../professorSessionCompletion";

const today = "2026-12-23";
const session = { id: "dw1", workout_date: "2026-12-22", day_name: "Pernas", workout_type: "hypertrophy" };

test("prescrita sem execução pode ser marcada pelo professor (289/0)", () => {
  assert.equal(sessionState(session, [], today), "prescrita");
  assert.equal(canMarkCompleted("prescrita"), true);
});

test("conclusão válida do aluno e do professor são estados distintos", () => {
  assert.equal(sessionState(session, [{ daily_workout_id: "dw1", workout_date: session.workout_date, status: "completed", completion_valid: true }], today), "concluida");
  assert.equal(sessionState(session, [{ daily_workout_id: "dw1", workout_date: session.workout_date, status: "completed", completion_valid: true, professor_confirmed_at: "2026-12-23T10:00:00Z" }], today), "concluida_professor");
  assert.equal(canMarkCompleted("concluida"), false);
});

test("registro inválido, futura e descanso não viram conclusão", () => {
  assert.equal(sessionState(session, [{ daily_workout_id: "dw1", workout_date: session.workout_date, status: "completed", completion_valid: false }], today), "prescrita");
  assert.equal(sessionState({ ...session, workout_date: "2026-12-24" }, [], today), "futura");
  assert.equal(sessionState({ ...session, workout_type: "rest" }, [], today), "descanso");
  assert.equal(canMarkCompleted("futura"), false);
  assert.equal(canMarkCompleted("descanso"), false);
});
