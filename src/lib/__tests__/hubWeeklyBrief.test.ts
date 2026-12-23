import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { consoleWeekLine, describeHubWeek, homeWeekMetrics, hubFactLabel, radarCoverage, weekRead, weekSessionSuffix } from "../../components/9fit/hubWeeklyBrief";

describe("brief semanal do Hub", () => {
  it("não transforma leitura pendente em zero treinos ou zero refeições", () => {
    const copy = describeHubWeek(null, "loading");
    assert.equal(copy.trainStatus, "Lendo treinos da semana");
    assert.equal(copy.dietStatus, "Lendo registros de alimentação");
    assert.equal(copy.sessionsLabel, "lendo");
    assert.equal(copy.barPercent, null);
    assert.equal(copy.guidance, null);
    assert.equal(copy.nutriBadge, "Lendo");
    assert.doesNotMatch(copy.trainStatus, /Sem treino/);
    assert.doesNotMatch(copy.dietStatus, /Sem refeições/);
  });

  it("não confirma ausência quando a leitura falha antes do snapshot", () => {
    const copy = describeHubWeek(null, "unavailable");
    assert.equal(copy.trainStatus, "Treinos da semana não confirmados");
    assert.equal(copy.dietStatus, "Alimentação da semana não confirmada");
    assert.equal(copy.sessionsLabel, "—");
    assert.equal(copy.nutriBadge, "Não confirmado");
    assert.equal(copy.trainBadge, "Semana não confirmada");
  });

  it("com snapshot, zero continua sendo zero de verdade", () => {
    const copy = describeHubWeek({ treinos: 0, nutri: 0, minutos: 0 }, "ready");
    assert.equal(copy.trainStatus, "Sem treino registrado esta semana");
    assert.equal(copy.dietStatus, "Sem refeições registradas esta semana");
    assert.equal(copy.sessionsLabel, "0/5");
    assert.equal(copy.barPercent, 0);
    assert.match(copy.guidance ?? "", /Consistência vem antes/);
    assert.equal(copy.nutriBadge, "Sem registro");
  });

  it("mantém o ritmo quando a semana já foi lida", () => {
    const copy = describeHubWeek({ treinos: 2, nutri: 1, minutos: 40 }, "ready");
    assert.equal(copy.trainStatus, "Ritmo inicial");
    assert.equal(copy.dietStatus, "1 refeição registrada na semana");
    assert.equal(copy.guidance, "Faltam 3 sessões para a meta da semana. Agende a próxima agora.");
    assert.equal(copy.barPercent, 40);
  });

  it("não deixa um refresh apagar um snapshot já confirmado", () => {
    assert.equal(weekRead(true, "loading"), "ready");
    assert.equal(weekRead(true, "error"), "ready");
    assert.equal(weekRead(false, "loading"), "loading");
    assert.equal(weekRead(false, "error"), "unavailable");
    assert.equal(weekRead(false, "offline"), "unavailable");
  });

  it("não chama peso ou sequência de não registrados enquanto o snapshot não chega", () => {
    assert.equal(hubFactLabel(false, "loading", null, "Não registrado"), "Lendo");
    assert.equal(hubFactLabel(false, "error", null, "Não registrado"), "Não confirmado");
    assert.equal(hubFactLabel(true, "available", null, "Não registrado"), "Não registrado");
    assert.equal(hubFactLabel(true, "available", "72 kg", "Não registrado"), "72 kg");
    assert.equal(hubFactLabel(true, "stale", "0 dias", "Sem leitura"), "0 dias");
  });

  it("não acrescenta N/5 nem pede barra preenchida antes do snapshot", () => {
    const pending = describeHubWeek(null, "loading");
    const failed = describeHubWeek(null, "unavailable");
    const zero = describeHubWeek({ treinos: 0, nutri: 0, minutos: 0 }, "ready");
    assert.equal(weekSessionSuffix(null, pending.barPercent), "");
    assert.equal(weekSessionSuffix({ treinos: 0, nutri: 0, minutos: 0 }, failed.barPercent), "");
    assert.equal(weekSessionSuffix({ treinos: 0, nutri: 0, minutos: 0 }, zero.barPercent), " · 0/5 sessões");
    assert.equal(pending.barPercent, null);
    assert.equal(zero.barPercent, 0);
  });

  it("não usa o SYNC para decidir a semana do snapshot no console", () => {
    assert.deepEqual(consoleWeekLine(null, "loading"), { kind: "pending", label: "Lendo a semana…" });
    assert.deepEqual(consoleWeekLine(null, "available"), { kind: "pending", label: "Semana não confirmada" });
    assert.deepEqual(consoleWeekLine(null, "error"), { kind: "pending", label: "Semana não confirmada" });
    assert.deepEqual(consoleWeekLine({ treinos: 0, nutri: 0, minutos: 0 }, "error"), {
      kind: "ready",
      treinos: 0,
      minutos: 0,
    });
    assert.deepEqual(consoleWeekLine({ treinos: 2, nutri: 1, minutos: 40 }, "loading"), {
      kind: "ready",
      treinos: 2,
      minutos: 40,
    });
  });

  it("não pede para registrar os cinco eixos enquanto a cobertura não foi lida", () => {
    assert.deepEqual(radarCoverage(false, "loading"), {
      kind: "pending",
      label: "Lendo a cobertura da semana",
    });
    for (const status of ["error", "offline", "calibrating", "available", "stale"] as const) {
      const copy = radarCoverage(false, status);
      assert.equal(copy.kind, "pending");
      if (copy.kind === "pending") {
        assert.equal(copy.label, "Cobertura da semana não confirmada");
        assert.doesNotMatch(copy.label, /Registre/);
      }
    }
    assert.deepEqual(radarCoverage(true, "error"), { kind: "chart" });
    assert.deepEqual(radarCoverage(true, "stale"), { kind: "chart" });
    assert.deepEqual(radarCoverage(true, "available"), { kind: "chart" });
  });

  it("Início: sessão em andamento não lê Treinos 0 / Minutos 0", () => {
    const metrics = homeWeekMetrics({ treinos: 0, nutri: 0, minutos: 0 }, true);
    assert.deepEqual(metrics.treinos, { value: "1", suffix: "em andamento" });
    assert.deepEqual(metrics.minutos, { value: "—", suffix: "sessão em andamento" });
    assert.match(metrics.note ?? "", /minutos entram quando você concluir/);
  });

  it("Início: concluídos da semana somam com a sessão em andamento nomeada", () => {
    const metrics = homeWeekMetrics({ treinos: 2, nutri: 3, minutos: 80 }, true);
    assert.deepEqual(metrics.treinos, { value: "3", suffix: "na semana · 1 em andamento" });
    assert.deepEqual(metrics.minutos, { value: "80", suffix: "concluídos · sessão em andamento" });
  });

  it("Início: sem sessão em andamento, zero é concluído de verdade e rotulado", () => {
    const metrics = homeWeekMetrics({ treinos: 0, nutri: 0, minutos: 0 }, false);
    assert.deepEqual(metrics.treinos, { value: "0", suffix: "concluídos na semana" });
    assert.deepEqual(metrics.minutos, { value: "0", suffix: "concluídos na semana" });
    assert.equal(metrics.note, null);
  });
});
