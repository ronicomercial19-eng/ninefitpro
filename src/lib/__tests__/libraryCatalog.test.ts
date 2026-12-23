import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLibraryItems, usableLibraryUrl } from "../libraryCatalog";

test("mesmo vídeo sob aliases legados vira um card só, com a linha mais completa", () => {
  const items = normalizeLibraryItems([
    { id: "1", external_id: "a", type: "video", name: "Treino A", player_url: "https://player.example/a", thumbnail_url: null },
    { id: "2", external_id: "a2", type: "videos", name: "Treino A", category: "Força", player_url: "https://player.example/a/", thumbnail_url: "https://cdn.example/a.jpg" },
    { id: "3", external_id: "b", type: "streaming", name: "Treino B", player_url: "https://player.example/b" },
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].thumbnail, "https://cdn.example/a.jpg");
  assert.equal(items[0].category, "Força");
  assert.equal(items[0].type, "videos");
});

test("miniatura/link inutilizáveis viram ausência honesta, payload é fallback", () => {
  const [broken, fromPayload, hidden] = normalizeLibraryItems([
    { id: "1", type: "videos", name: "Quebrado", thumbnail_url: "  ", player_url: "treino-sem-https" },
    { id: "2", type: "videos", name: "Payload", payload: { thumbnailUrl: "https://cdn.example/p.jpg", playerUrl: "https://player.example/p" } },
    { id: "3", type: "videos", name: "Oculto", payload: { fitpro_hidden: true } },
  ]);
  assert.equal(hidden, undefined);
  assert.equal(broken.thumbnail, null);
  assert.equal(broken.playerUrl, null);
  assert.equal(broken.external, false);
  assert.equal(fromPayload.thumbnail, "https://cdn.example/p.jpg");
  assert.equal(fromPayload.external, true);
});

test("rota interna vale, http e protocol-relative não", () => {
  assert.equal(usableLibraryUrl("/9fit/protocols/x/1"), "/9fit/protocols/x/1");
  assert.equal(usableLibraryUrl("http://player.example/a"), null);
  assert.equal(usableLibraryUrl("//player.example/a"), null);
  assert.equal(usableLibraryUrl(""), null);
});
