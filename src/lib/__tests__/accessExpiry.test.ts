import test from "node:test";
import assert from "node:assert/strict";
import { accessExpiry } from "../accessExpiry";

test("lembretes nos dias 25, 28 e 30 usam a validade real", () => {
  const expiration = "2026-12-31T02:00:00Z";
  for (const elapsed of [24,25,28,30,31]) {
    const result = accessExpiry(expiration, Date.parse(expiration) - (30-elapsed)*86400000);
    assert.equal(result?.daysLeft, Math.max(0,30-elapsed));
    assert.equal(result?.label,"30/12/2026");
    assert.equal(result?.showNotice,elapsed>=25);
  }
});
test("data ausente ou inválida não indica vencimento", () => {
  for (const value of [null,undefined,"","invalida"]) assert.equal(accessExpiry(value),null);
});
