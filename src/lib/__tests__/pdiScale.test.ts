import test from "node:test";
import assert from "node:assert/strict";
import { formatPdiScale, isPdiScaleKey } from "../pdiScale";
import { friendlyErrorCode } from "../renderRecovery";

test("escala PDI mostra valor/faixa, âncoras da pergunta e fonte com data", () => {
  assert.equal(
    formatPdiScale("stress_sensitivity", 9, "2026-12-23T15:00:00Z"),
    "9/10 (escala de 1 a 10; 1 = nada me abala, 10 = muito sensível) · autorrelatado em 23/12/2026",
  );
  assert.equal(
    formatPdiScale("volume_tolerance", 2, "2026-12-23T15:00:00Z"),
    "2/10 (escala de 1 a 10; 1 = baixa, 10 = altíssima) · autorrelatado em 23/12/2026",
  );
});

test("horizonte mostra unidade semanas e faixa 1–52", () => {
  assert.equal(
    formatPdiScale("time_horizon", 12, "2026-12-23T15:00:00Z"),
    "12 semanas (faixa de 1 a 52 semanas; horizonte declarado para a meta) · autorrelatado em 23/12/2026",
  );
});

test("sem data registrada não inventa data", () => {
  assert.match(formatPdiScale("stress_sensitivity", 9) ?? "", /autorrelatado, sem data registrada$/);
  assert.match(formatPdiScale("stress_sensitivity", 9, "não-é-data") ?? "", /sem data registrada$/);
});

test("valor fora da faixa é sinalizado, não corrigido em silêncio", () => {
  assert.match(formatPdiScale("volume_tolerance", 0) ?? "", /^0\/10 .*valor fora da faixa de 1 a 10/);
  assert.match(formatPdiScale("volume_tolerance", 11) ?? "", /valor fora da faixa de 1 a 10/);
});

test("campo que não é escala PDI retorna null (exibição atual é mantida)", () => {
  assert.equal(formatPdiScale("goal", "performance"), null);
  assert.equal(formatPdiScale("stress_sensitivity", null), null);
  assert.equal(formatPdiScale("stress_sensitivity", ""), null);
  assert.equal(isPdiScaleKey("goal"), false);
  assert.equal(isPdiScaleKey("stress_sensitivity"), true);
});

test("código amigável do boundary é curto, estável e não expõe o UUID", () => {
  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  const code = friendlyErrorCode(uuid);
  assert.match(code, /^NINE-[0-9A-Z]{6}$/);
  assert.equal(code, friendlyErrorCode(uuid));
  assert.ok(!code.includes(uuid.slice(0, 8)));
  assert.notEqual(code, friendlyErrorCode("6ba7b810-9dad-11d1-80b4-00c04fd430c8"));
});
