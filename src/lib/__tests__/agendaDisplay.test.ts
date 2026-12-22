import test from "node:test";
import assert from "node:assert/strict";
import { appointmentDay, appointmentTime, isOpenAppointment } from "../agendaDisplay";

test("apenas sessões agendadas ou confirmadas podem ser concluídas", () => {
  for (const s of ["scheduled", "confirmed"]) assert.ok(isOpenAppointment(s));
  for (const s of ["completed", "no_show", "cancelled", ""]) assert.ok(!isOpenAppointment(s));
});

test("a lista abre o mesmo dia civil da agenda na virada de mês", () => {
  const time = "2026-12-01T01:30:00Z";
  const day = appointmentDay(time);
  assert.equal(day.getMonth(), 10);
  assert.equal(day.getDate(), 30);
  assert.equal(appointmentTime(time), "22:30");
});
