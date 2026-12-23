import { test } from "node:test";
import assert from "node:assert/strict";
import { frequencyLabel, durationLabel, startState, isExecutableToday, shouldMaterialize, weekStartOf, weekdayKeyOf } from "../todayPrescription";

const saturdayOnly = [{training_day:"sabado"},{training_day:"sabado"}];
test("1.5: 4x declarado x só sábado não vira fato", () => {
  assert.match(frequencyLabel(4, saturdayOnly)!, /4x\/sem declarado · 1 dia com exercícios \(sábado\)/);
  assert.equal(frequencyLabel(1, saturdayOnly), "1x/sem (sábado)");
});
test("1.7: 30 declarado x 45 estimado rotula as duas fontes", () => {
  assert.equal(durationLabel({requestedMin:30, estimatedMin:45}), "30 min declarados por você · ~45 min estimados da prescrição");
  assert.equal(durationLabel({estimatedMin:45}), "~45 min estimados da prescrição");
  assert.equal(durationLabel({}), null);
});
test("3.5: dia sem exercícios no protocolo é descanso, sem iniciar", () => {
  const s = startState({exercises:saturdayOnly, todayKey:"quarta", executable:true});
  assert.equal(s.canStart, false); assert.equal(s.isRestDay, true);
  assert.equal(startState({exercises:saturdayOnly, todayKey:"sabado", executable:true}).canStart, true);
  assert.equal(isExecutableToday({training_data:{exercises:saturdayOnly}}, "quarta"), false);
  assert.equal(isExecutableToday({training_data:{exercises:[{}]}}, "quarta"), true);
});
test("4.2: materializa uma vez, só futuro/hoje com periodização ativa", () => {
  const base = {hasDaily:false, date:"2026-12-23", today:"2026-12-23", hasActivePeriodization:true, attemptedDates:new Set<string>()};
  assert.equal(shouldMaterialize(base), true);
  assert.equal(shouldMaterialize({...base, attemptedDates:new Set(["2026-12-23"])}), false);
  assert.equal(shouldMaterialize({...base, hasDaily:true}), false);
  assert.equal(shouldMaterialize({...base, date:"2026-12-22"}), false);
  assert.equal(shouldMaterialize({...base, hasActivePeriodization:false}), false);
});
test("semana começa na segunda", () => {
  assert.equal(weekdayKeyOf("2026-12-23"), "quarta");
  assert.equal(weekStartOf("2026-12-23"), "2026-12-21");
  assert.equal(weekStartOf("2026-12-27"), "2026-12-21");
});
