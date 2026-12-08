import { strict as assert } from "node:assert";
import { test } from "node:test";
import { addWorkoutDays, baseWorkoutRef, assertBaseWorkoutDose, compactBaseWorkoutSource, validateBaseSchedule } from "../../../supabase/functions/_shared/baseWorkoutContract";

test("limites semanais e mensais contam sessões, inclusive repetições do mesmo modelo", () => {
  const sessions = (count: number) => Array.from({ length: count }, (_, i) => ({ date: addWorkoutDays("2026-12-08", i) }));
  assert.equal(validateBaseSchedule(sessions(7), 7, "2026-12-08", "2026-12-08").length, 7);
  assert.equal(validateBaseSchedule(sessions(30), 30, "2026-12-08", "2026-12-08").length, 30);
  assert.throws(() => validateBaseSchedule(sessions(8), 7, "2026-12-08", "2026-12-08"));
  assert.throws(() => validateBaseSchedule(sessions(31), 30, "2026-12-08", "2026-12-08"));
});

test("calendário rejeita datas repetidas, inválidas, passadas ou fora da janela", () => {
  for (const dates of [["2026-12-08", "2026-12-08"], ["2026-12-15"], ["2026-02-30"], ["invalid"]]) {
    assert.throws(() => validateBaseSchedule(dates.map(date => ({ date })), 7, "2026-12-08", "2026-12-08"));
  }
  assert.throws(() => validateBaseSchedule([{ date: "2026-12-07" }], 7, "2026-12-07", "2026-12-08"));
  assert.equal(addWorkoutDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addWorkoutDays("2028-02-28", 1), "2028-02-29");
});

test("referências aceitam somente as três fontes conhecidas", () => {
  assert.deepEqual(baseWorkoutRef({ kind: "protocol", id: "1.1.1" }), { kind: "protocol", id: "1.1.1" });
  for (const ref of [null, {}, { kind: "users", id: "id" }, { kind: "protocol", id: "" }]) assert.throws(() => baseWorkoutRef(ref));
});

test("adaptação preserva unidades dos protocolos de duração e distância", () => {
  const protocol = (dose_type: string) => ({ kind: "protocol" as const, id: "1.1.1", record: { block_9_template: { dose_type } } });
  assert.throws(() => assertBaseWorkoutDose(protocol("duration"), [{ reps_range: "8-12" }]));
  assert.throws(() => assertBaseWorkoutDose(protocol("distance"), [{ reps_range: "8-12" }]));
  assert.throws(() => assertBaseWorkoutDose(protocol("duration"), [{ reps_range: "8 min", notes: "Aquecimento" }, { reps_range: "8-12", notes: "Principal" }]));
  assertBaseWorkoutDose(protocol("duration"), [{ reps_range: "8 min", notes: "Principal" }]);
  assertBaseWorkoutDose(protocol("distance"), [{ reps_range: "400 m", notes: "Bloco 9" }]);
});

test("lote mantém a versão do HTML por hash sem repetir o documento em cada sessão", async () => {
  const input = { kind: "template" as const, id: "template", record: { name: "Modelo", source_html: "<h1>Modelo</h1>" } };
  const compact = await compactBaseWorkoutSource(input);
  assert.equal(compact.record.source_html, undefined);
  assert.equal(String(compact.record.source_html_sha256).length, 64);
  const changed = await compactBaseWorkoutSource({ ...input, record: { ...input.record, source_html: "Outro HTML" } });
  assert.notEqual(compact.record.source_html_sha256, changed.record.source_html_sha256);
});
