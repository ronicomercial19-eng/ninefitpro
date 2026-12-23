import test from "node:test";
import assert from "node:assert/strict";
import { studentFirstName } from "../studentGreeting";

test("usa o primeiro nome da ficha e conserva acentos", () => {
  assert.equal(studentFirstName("  João   Luís ", "Maria"), "João");
});
test("substitui marcas pelo nome do perfil sem expor email", () => {
  for (const value of ["NINE", "Nine Pro", "9FITPRO", "Atleta", "", null]) {
    assert.equal(studentFirstName(value, "Ana Lima"), "Ana");
  }
  assert.equal(studentFirstName("NINE PRO", "teste@example.com"), "");
  assert.equal(studentFirstName(undefined, null), "");
});
