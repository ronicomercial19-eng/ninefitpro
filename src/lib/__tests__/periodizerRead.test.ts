import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  confirmedRead,
  modelCatalogAfterRead,
  periodizerListEmpty,
  periodizerRecordMissing,
} from "../periodizerRead";

const plan = { plan_id: "p1", plan_name: "Base" };
const model = { id: "m1", title: "Força" };

describe("leitura do SmartPeriodizer no painel do professor", () => {
  it("enquanto a primeira leitura não volta, não confirma lista vazia", () => {
    const view = confirmedRead(undefined, true, false);
    assert.equal(view.state, "loading");
    assert.equal(periodizerListEmpty(view), false);
  });

  it("a primeira falha não vira periodização vazia nem plano ausente", () => {
    const list = confirmedRead(undefined, false, true);
    const record = confirmedRead<typeof plan | null>(undefined, false, true);
    assert.equal(list.state, "unread");
    assert.equal(record.state, "unread");
    assert.equal(periodizerListEmpty(list), false);
    assert.equal(periodizerRecordMissing(record), false);
  });

  it("lista e plano vazios continuam vazios só depois da confirmação", () => {
    const list = confirmedRead([], false, false);
    const record = confirmedRead<typeof plan | null>(null, false, false);
    assert.equal(list.state, "ready");
    assert.equal(record.state, "ready");
    assert.equal(periodizerListEmpty(list), true);
    assert.equal(periodizerRecordMissing(record), true);
  });

  it("um refresh que falha mantém a última lista e o último plano", () => {
    const list = confirmedRead([plan], false, true);
    const record = confirmedRead(plan, false, true);
    assert.deepEqual(list, { state: "stale", value: [plan] });
    assert.deepEqual(record, { state: "stale", value: plan });
    assert.equal(periodizerListEmpty(list), false);
    assert.equal(periodizerRecordMissing(record), false);
  });

  it("ausência já confirmada não vira falha de leitura quando o refresh falha", () => {
    const list = confirmedRead([], false, true);
    const record = confirmedRead<typeof plan | null>(null, false, true);
    assert.equal(list.state, "stale");
    assert.equal(record.state, "stale");
    assert.equal(periodizerListEmpty(list), true);
    assert.equal(periodizerRecordMissing(record), true);
  });

  it("falha do catálogo de modelos não diz que não há modelo", () => {
    const read = modelCatalogAfterRead(null, true, null);
    assert.equal(read.unread, true);
    assert.equal(read.models, null);
    assert.equal(read.stale, false);
  });

  it("catálogo vazio confirmado continua vazio", () => {
    const read = modelCatalogAfterRead(null, false, []);
    assert.equal(read.unread, false);
    assert.deepEqual(read.models, []);
  });

  it("um refresh do catálogo que falha mantém os modelos já lidos", () => {
    const read = modelCatalogAfterRead([model], true, null);
    assert.equal(read.stale, true);
    assert.equal(read.unread, false);
    assert.deepEqual(read.models, [model]);
  });
});
