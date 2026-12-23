import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAccessToken } from "../../services/googleAuth";

// Auditoria 23/dez: o RON não abria logado porque a abertura estava
// plugada em tudo — inclusive o Firebase, inicializado no import de
// googleAuth. Importar o módulo (como o sheet faz ao abrir) não pode
// inicializar nada nem lançar; a conexão com a agenda é sob demanda.
describe("abertura do RON", () => {
  it("importar googleAuth não inicializa o Firebase nem lança", () => {
    assert.equal(getAccessToken(), null);
  });
});
