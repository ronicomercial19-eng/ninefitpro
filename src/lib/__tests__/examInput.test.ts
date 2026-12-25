import { test } from "node:test";
import assert from "node:assert/strict";
import { examMarkers, validExamImage } from "../../../supabase/functions/_shared/examInput";

test("exam accepts 6 MiB after encoding and rejects an extra byte", () => {
  const prefix = "data:image/jpeg;base64,";
  const full = Buffer.alloc(6 * 1024 * 1024).toString("base64");
  assert.ok(validExamImage(prefix + full));
  assert.equal(validExamImage(prefix + full + "AA=="), false);
  for (const invalid of ["", "AA=A", "AA", "====", "A A="]) {
    assert.equal(validExamImage(prefix + invalid), false);
  }
  assert.equal(validExamImage("data:text/html;base64,AAAA"), false);
});

test("exam keeps zero, skips missing values and requires printed reference", () => {
  const result = examMarkers([null, {}, {name:"A",value:null}, {name:"A",value:0,status:"abaixo"},
    {name:"B",value:"<2",reference:"1–3",status:"dentro",unit:{}}]);
  assert.equal(result.length, 2);
  assert.equal(result[0].value, 0);
  assert.equal(result[0].status, "sem_referencia");
  assert.equal(result[1].status, "dentro");
  assert.equal(result[1].unit, "");
});
