import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DIET_PLAN_ANCHOR_ID,
  DIET_PLAN_ROUTE,
  MISSING_GOAL_LINE,
  dietPlanAction,
  dietPlanName,
  dietPlanSourceLine,
  nutritionGoalLine,
  nutritionHeadline,
  nutritionKcalText,
  nutritionRead,
  nutritionReviewFacts,
} from "../../components/9fit/nutritionTodayCopy";

describe("alimentação de hoje no Hub", () => {
  it("não chama ausência enquanto a leitura não voltou", () => {
    assert.equal(nutritionRead(true, false, false), "loading");
    assert.equal(nutritionRead(false, true, false), "unread");
    assert.equal(nutritionHeadline("loading", null), "Lendo a alimentação de hoje");
    assert.equal(nutritionHeadline("unread", null), "Alimentação de hoje não confirmada");
    assert.equal(nutritionGoalLine("loading", null), "Lendo a meta");
    assert.equal(nutritionGoalLine("unread", 0), "Meta não confirmada");
    assert.equal(nutritionKcalText("loading", 0), "—");
    assert.equal(nutritionKcalText("unread", 0), "—");
  });

  it("com a leitura pronta, vazio continua vazio", () => {
    assert.equal(nutritionRead(false, false, true), "ready");
    assert.equal(nutritionHeadline("ready", null), "Sem plano alimentar ativo");
    assert.equal(nutritionHeadline("ready", "Cutting"), "Cutting");
    assert.equal(nutritionGoalLine("ready", null), "meta não prescrita — falar com profissional");
    assert.equal(nutritionGoalLine("ready", 1800), "de 1800 kcal");
    assert.equal(nutritionKcalText("ready", 420.4), "420 kcal");
  });

  it("um refresh que falha não apaga o dia já lido", () => {
    assert.equal(nutritionRead(false, true, true), "stale");
    assert.equal(nutritionRead(true, true, true), "stale");
    assert.equal(nutritionHeadline("stale", "Cutting"), "Cutting · atualização não confirmada");
    assert.equal(nutritionGoalLine("stale", 1800), "de 1800 kcal");
    assert.equal(nutritionKcalText("stale", 420), "420 kcal");
    assert.match(nutritionReviewFacts("unread", { dietName: null, meals: 0, calories: 0, protein: 0, waterMl: 0, goals: {} }), /não foi confirmada/);
    assert.match(nutritionReviewFacts("stale", { dietName: "Cutting", meals: 2, calories: 900, protein: 40, waterMl: 500, goals: { calories: 1800 } }), /Cutting/);
    assert.doesNotMatch(nutritionReviewFacts("unread", { dietName: null, meals: 0, calories: 0, protein: 0, waterMl: 0, goals: {} }), /0 refeições/);
  });

  it("nome do plano capitaliza a inicial e nomeia a fonte, sem reescrever o resto", () => {
    assert.equal(dietPlanName("marcela"), "Marcela");
    assert.equal(dietPlanName("  cutting 9FIT "), "Cutting 9FIT");
    assert.equal(dietPlanName(""), null);
    assert.equal(dietPlanName(null), null);
    assert.equal(nutritionHeadline("ready", "marcela"), "Marcela");
    assert.equal(dietPlanSourceLine("marcela"), "Plano atribuído pelo seu profissional");
    assert.equal(dietPlanSourceLine(null), "Nenhum plano atribuído pelo profissional");
  });

  it("meta ausente é estado honesto com próximo passo, nunca número inventado", () => {
    assert.equal(MISSING_GOAL_LINE, "Meta não prescrita — falar com profissional");
    assert.doesNotMatch(MISSING_GOAL_LINE, /\d/);
  });

  it("diário da Dieta: loading/erro sem leitura confirmada não é zero nem dia vazio", () => {
    // mesmo contrato usado em Dieta.tsx (logsRead) e no resumo
    assert.equal(nutritionRead(true, false, false), "loading");
    assert.equal(nutritionRead(false, true, false), "unread");
    assert.equal(nutritionKcalText(nutritionRead(true, false, false), 0), "—");
    assert.equal(nutritionKcalText(nutritionRead(false, true, false), 0), "—");
    // refresh que falha depois de ler mantém o número confirmado
    assert.equal(nutritionKcalText(nutritionRead(false, true, true), 640), "640 kcal");
  });

  it("\"Ver meu plano\" sem a seção na página navega para a Dieta na âncora do plano", () => {
    // Foods e o diálogo do Início reusam o resumo sem #plano-alimentar:
    // rolar para âncora ausente era o botão sem efeito visível.
    assert.deepEqual(dietPlanAction(false), { kind: "navigate", to: "/9fit/dieta#plano-alimentar" });
    assert.equal(DIET_PLAN_ROUTE, `/9fit/dieta#${DIET_PLAN_ANCHOR_ID}`);
  });

  it("\"Ver meu plano\" na Dieta rola até a seção do plano", () => {
    assert.deepEqual(dietPlanAction(true), { kind: "scroll", anchorId: "plano-alimentar" });
  });
});
