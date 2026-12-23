import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const os = readFileSync(new URL("../../components/9fit/OSDashboard.tsx", import.meta.url), "utf8");
const community = readFileSync(new URL("../../pages/9fit/Community.tsx", import.meta.url), "utf8");

test("Início abre a comunidade nativa, sem embed externo", () => {
  assert.match(os, /to="\/9fit\/community"/);
  assert.doesNotMatch(os, /EcoEmbed|COMMUNITY_URL/);
});

test("Tela da comunidade não manda o aluno pro app sem SSO", () => {
  assert.doesNotMatch(community, /COMMUNITY_URL|ninefitcommunity|ninecomunidade/);
});
