import { strict as assert } from "node:assert";
import { test } from "node:test";
import { cycleWeek, cycleDayRevision, cycleDayApproved, cycleWeekApproved, type CycleDraft } from "../cycleReview";
const start = "2026-12-08";
const draft: CycleDraft = { id: "draft", title: "Treino A", workout_date: start, updated_at: "v1", exercises: [{ sets: 3 }] };

test("semana cruza mês e ano mantendo os sete dias e os dias da semana", () => {
  const days = cycleWeek("2026-12-29");
  assert.equal(days.length, 7); assert.equal(days[6].date, "2027-01-04");
  assert.deepEqual(days.map(day => day.weekday), [2,3,4,5,6,7,1]);
});
test("dias sem treino exigem aprovação explícita do descanso", () => {
  assert.equal(cycleDayApproved(start, [], {}), false);
  assert.equal(cycleDayApproved(start, [], { [start]: "rest" }), true);
  assert.equal(cycleDayApproved(start, [draft], { [start]: "rest" }), false);
});
test("autorização exige revisão de todos os sete dias e da versão exata do treino", () => {
  const approvals = Object.fromEntries(cycleWeek(start).map(day => [day.date, "rest"]));
  assert.equal(cycleWeekApproved(start, [draft], approvals), false);
  approvals[start] = cycleDayRevision(draft);
  assert.equal(cycleWeekApproved(start, [draft], approvals), true);
  assert.equal(cycleWeekApproved(start, [{ ...draft, updated_at: "v2" }], approvals), false);
  assert.equal(cycleWeekApproved(start, [{ ...draft, exercises: [{ sets: 4 }] }], approvals), false);
  assert.equal(cycleWeekApproved(start, [{ ...draft, title: "Alterado" }], approvals), false);
});
test("adicionar ou remover um treino invalida o descanso ou a aprovação anterior", () => {
  assert.equal(cycleDayApproved(start, [], { [start]: cycleDayRevision(draft) }), false);
  assert.equal(cycleDayApproved(start, [draft], { [start]: "rest" }), false);
});
