import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  funnelDedupeKey, funnelSummary, funnelRate, isFunnelSource, isFunnelStage,
} from "../funnelAnalytics";

describe("funil com denominador (Bloco 7)", () => {
  it("allowlist fechada de etapa/origem", () => {
    assert.equal(isFunnelStage("landing_view"), true);
    assert.equal(isFunnelStage("purchase"), false); // Purchase é do pixel consentido
    assert.equal(isFunnelSource("diagnostico"), true);
    assert.equal(isFunnelSource("utm_source=meta"), false); // UTM é do #201, não daqui
  });

  it("dedupe por sessão é por etapa+origem", () => {
    assert.equal(funnelDedupeKey("landing_view", "landing"), "9fit:funnel:landing_view:landing");
    assert.notEqual(funnelDedupeKey("buy_click", "landing"), funnelDedupeKey("buy_click", "diagnostico"));
  });

  it("conversão por etapa e sobre a landing, somando origens", () => {
    const summary = funnelSummary([
      { stage: "landing_view", source: "landing", hits: 80 },
      { stage: "landing_view", source: "treinar", hits: 20 },
      { stage: "diagnostico_complete", source: "diagnostico", hits: 25 },
      { stage: "buy_click", source: "diagnostico", hits: 10 },
      { stage: "checkout_view", source: "diagnostico", hits: 8 },
      { stage: "desconhecido", source: "landing", hits: 999 },
    ]);
    const byStage = Object.fromEntries(summary.map((s) => [s.stage, s]));
    assert.equal(byStage.landing_view.hits, 100);
    assert.equal(byStage.diagnostico_start.hits, 0);
    assert.equal(byStage.buy_click.fromPreviousPct, 40);
    assert.equal(byStage.checkout_view.fromLandingPct, 8);
  });

  it("sem denominador, taxa é null — nunca inventa número", () => {
    const summary = funnelSummary([]);
    assert.ok(summary.every((s) => s.hits === 0 && s.fromPreviousPct === null && s.fromLandingPct === null));
  });
});

it("independent totals never report 200% conversion or clamp invalid data to 100%",()=>{assert.equal(funnelRate(2,1),null);assert.equal(funnelRate(1,0),null);assert.equal(funnelRate(-1,10),null);assert.equal(funnelRate(5,10),50);assert.equal(funnelRate(Infinity,10),null);const rows=funnelSummary([{stage:"landing_view",source:"landing",hits:1},{stage:"buy_click",source:"landing",hits:2}]);assert.equal(rows.find(r=>r.stage==="buy_click")?.fromLandingPct,null);assert.equal(rows.find(r=>r.stage==="buy_click")?.hits,2);});
