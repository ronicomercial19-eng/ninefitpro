import test from "node:test";
import assert from "node:assert/strict";
import {
  journeyMonth,
  mesoWeek,
  microDay,
  periodizacaoUso,
  rescueState,
} from "../periodizacaoUso";

const days = (start: string, count: number, step = 2) =>
  Array.from({ length: count }, (_, i) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i * step);
    return d.toISOString().slice(0, 10);
  });

test("6.2 macro: mês da jornada anda pelo calendário desde o 1º treino, teto 12", () => {
  assert.equal(journeyMonth("2026-01-05", "2026-01-05"), 1);
  assert.equal(journeyMonth("2026-01-05", "2026-02-04"), 1);
  assert.equal(journeyMonth("2026-01-05", "2026-02-05"), 2);
  assert.equal(journeyMonth("2026-01-31", "2026-02-28"), 2);
  assert.equal(journeyMonth("2026-01-05", "2027-06-01"), 12);
  assert.equal(journeyMonth(null, "2026-01-05"), null);
  assert.equal(journeyMonth("2026-02-01", "2026-01-05"), null);
});

test("6.2 trimestre atual nomeado e marco por prova, não por data", () => {
  // 12 sessões no mês 1 = marco atingido; mês 2 em andamento.
  const proven = periodizacaoUso({ today: "2026-02-10", sessionDays: days("2026-01-05", 12) });
  assert.equal(proven.current?.month, 2);
  assert.equal(proven.current?.quarterName, "Fundação e prova");
  assert.equal(proven.months[0].status, "atingido");
  assert.equal(proven.repeatFocus, null);

  // Mês 1 fechou com 3 sessões: marco pendente, foco se repete com ajuste.
  const pending = periodizacaoUso({ today: "2026-02-10", sessionDays: days("2026-01-05", 3) });
  assert.equal(pending.months[0].status, "pendente");
  assert.equal(pending.repeatFocus?.name, "Prova de 30 dias");
  assert.equal(pending.current?.status, "em-andamento");
});

test("6.2 sem sessão registrada não inventa jornada", () => {
  const empty = periodizacaoUso({ today: "2026-02-10", sessionDays: [] });
  assert.equal(empty.started, false);
  assert.equal(empty.current, null);
  assert.equal(empty.journeyDay, null);
  assert.ok(empty.months.every((m) => m.status === "futuro"));
});

test("6.3 meso base→carga→pico→ajuste, 5ª semana é transição", () => {
  assert.equal(mesoWeek("2026-03-01")?.name, "Base");
  assert.equal(mesoWeek("2026-03-08")?.name, "Carga");
  assert.equal(mesoWeek("2026-03-15")?.name, "Pico");
  assert.equal(mesoWeek("2026-03-22")?.name, "Ajuste / deload");
  assert.equal(mesoWeek("2026-03-29")?.name, "Transição / deload");
  assert.equal(mesoWeek("invalida"), null);
});

test("6.3 relatório conta sessões do mês, 30 dias e semana com janela rotulada", () => {
  const state = periodizacaoUso({
    today: "2026-03-25", // quarta, semana de ajuste
    sessionDays: ["2026-02-20", "2026-03-02", "2026-03-10", "2026-03-23", "2026-03-25"],
  });
  assert.equal(state.report.sessionsThisCalendarMonth, 4);
  assert.equal(state.report.sessionsLast30Days, 4); // janela hoje-29..hoje: 20/02 fica fora
  assert.equal(state.report.sessionsThisWeek, 2);
  assert.equal(state.report.totalSessions, 5);
  assert.equal(state.report.isReportWeek, true);
  assert.deepEqual(state.mesoSessions, [1, 1, 0, 2, 0]);
});

test("6.4 micro dia a dia e intradiário Sync→treino→fechamento", () => {
  assert.equal(microDay("2026-03-23")?.type, "Treino A"); // segunda
  assert.equal(microDay("2026-03-29")?.type, "Fechamento"); // domingo

  const noSync = periodizacaoUso({ today: "2026-03-23", sessionDays: ["2026-03-20"] });
  assert.match(noSync.nextStep, /Sync de hoje/);
  assert.equal(noSync.intra[0].moment, "Acordar");

  const synced = periodizacaoUso({
    today: "2026-03-23",
    sessionDays: ["2026-03-20"],
    checkinDays: ["2026-03-23"],
  });
  assert.match(synced.nextStep, /Treino A de hoje/);

  const done = periodizacaoUso({
    today: "2026-03-23",
    sessionDays: ["2026-03-23"],
    checkinDays: ["2026-03-23"],
  });
  assert.match(done.nextStep, /Fechamento do dia/);
  assert.equal(done.weekDays[0].done, true);
  assert.equal(done.weekDays[0].isToday, true);
});

test("6.5 resgate 1/2/3/7/14 dias sem pressão e sem oferta", () => {
  assert.equal(rescueState(null).level, 0);
  assert.equal(rescueState(0).level, 0);
  assert.equal(rescueState(1).level, 1);
  assert.equal(rescueState(2).level, 2);
  assert.equal(rescueState(3).level, 3);
  assert.equal(rescueState(6).level, 3);
  assert.equal(rescueState(7).level, 7);
  assert.equal(rescueState(13).level, 7);
  assert.equal(rescueState(14).level, 14);
  assert.equal(rescueState(60).level, 14);
  for (const away of [1, 2, 3, 7, 14]) {
    assert.doesNotMatch(rescueState(away).message, /anual|compr|oferta de|desconto/i);
  }
});

test("6.5 dias sumido contam da última atividade (treino ou check-in)", () => {
  const state = periodizacaoUso({
    today: "2026-03-20",
    sessionDays: ["2026-03-01"],
    checkinDays: ["2026-03-13"],
  });
  assert.equal(state.rescue.daysAway, 7);
  assert.equal(state.rescue.level, 7);
});
