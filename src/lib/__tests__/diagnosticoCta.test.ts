import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DIAGNOSTICO_CHECKOUT_PATH, diagnosticoWhatsappUrl, whatsappUrlWithText } from "../diagnosticoCta";

describe("porta Diagnóstico (7.1)", () => {
  it("CTA de compra aponta para o checkout existente", () => {
    assert.equal(DIAGNOSTICO_CHECKOUT_PATH, "/9fit/checkout/basic");
  });
  it("sem número configurado não inventa WhatsApp", () => {
    assert.equal(diagnosticoWhatsappUrl(undefined), null);
    assert.equal(diagnosticoWhatsappUrl(""), null);
  });
  it("placeholder 99999-9999 não vira botão", () => {
    assert.equal(diagnosticoWhatsappUrl("+55 (11) 99999-9999"), null);
  });
  it("número real vira wa.me com texto sem promessa", () => {
    const url = diagnosticoWhatsappUrl("+55 (11) 98765-4321");
    assert.ok(url?.startsWith("https://wa.me/5511987654321?text="));
    assert.doesNotMatch(decodeURIComponent(url ?? ""), /resultado garantido|emagrec/i);
  });
  it("9Zap: texto próprio só com número configurado válido", () => {
    assert.equal(whatsappUrlWithText(undefined, "Olá!"), null);
    assert.equal(whatsappUrlWithText("+55 (11) 99999-9999", "Olá!"), null);
    assert.equal(whatsappUrlWithText("11987654321", "Olá!"), null); // sem DDI
    assert.ok(whatsappUrlWithText("+55 (11) 98765-4321", "Olá!")?.startsWith("https://wa.me/5511987654321?text="));
  });
});
