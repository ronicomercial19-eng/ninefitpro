import test from "node:test";
import assert from "node:assert/strict";
import {
  countStudents,
  duplicateReportRows,
  groupStudentDuplicates,
  type StudentIdentity,
} from "../studentDuplicates";

const row = (id: string, patch: Partial<StudentIdentity> = {}): StudentIdentity => ({
  id,
  name: id,
  email: null,
  userId: null,
  active: true,
  ...patch,
});

test("41 cadastros com 2 duplicidades = 39 pessoas prováveis, contagem fecha", () => {
  const rows: StudentIdentity[] = [
    ...Array.from({ length: 37 }, (_, i) =>
      row(`aluno-${i}`, { name: `Aluno ${i}`, email: `aluno${i}@exemplo.com`, active: i % 5 !== 0 }),
    ),
    row("dup-a1", { name: "Maria Silva", email: "maria@exemplo.com" }),
    row("dup-a2", { name: "Maria  Silva", email: " MARIA@exemplo.com ", active: false }),
    row("dup-b1", { name: "José Santos", email: null }),
    row("dup-b2", { name: "jose santos", email: null }),
  ];
  const counts = countStudents(rows);
  assert.equal(counts.cadastros, 41);
  assert.equal(counts.pessoasProvaveis, 39);
  assert.equal(counts.extras, 2);
  assert.equal(counts.gruposDuplicados, 2);
  assert.equal(counts.cadastrosEmDuplicidade, 4);
  assert.equal(counts.ativos + counts.bloqueados, counts.cadastros);
  assert.equal(counts.pessoasProvaveis + counts.extras, counts.cadastros);
});

test("agrupa por conta antes de e-mail e por e-mail antes de nome", () => {
  const groups = groupStudentDuplicates([
    row("1", { name: "Ana", email: "ana@exemplo.com", userId: "u-1" }),
    row("2", { name: "Ana Souza", email: "outra@exemplo.com", userId: "u-1" }),
    row("3", { name: "Bia", email: "bia@exemplo.com" }),
    row("4", { name: "Beatriz", email: "BIA@exemplo.com" }),
    row("5", { name: "Caio" }),
    row("6", { name: "Caio" }),
  ]);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups.map((g) => g.basis), ["conta", "e-mail", "nome"]);
  assert.ok(groups.every((g) => g.isDuplicate && g.members.length === 2));
});

test("busca não repete o mesmo cadastro e nenhum id diferente some", () => {
  const groups = groupStudentDuplicates([
    row("1", { name: "Ana", email: "ana@exemplo.com" }),
    row("1", { name: "Ana", email: "ana@exemplo.com" }),
    row("2", { name: "Ana", email: "ana@exemplo.com" }),
  ]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].members.map((m) => m.id), ["1", "2"]);
});

test("sem nome/e-mail/conta nunca junta desconhecidos; homônimo é só aviso", () => {
  const groups = groupStudentDuplicates([
    row("1", { name: "" }),
    row("2", { name: null }),
    row("3", { name: "João Pedro" }),
    row("4", { name: "Joao Pedro" }),
  ]);
  assert.equal(groups.length, 3);
  const report = duplicateReportRows(groups);
  assert.equal(report.length, 2);
  assert.match(report[0].Base_do_agrupamento, /homônimo/);
  assert.match(report[0].Acao, /nada foi apagado ou mesclado/);
});

test("lista vazia conta zero em tudo, sem inventar pessoa", () => {
  assert.deepEqual(countStudents([]), {
    cadastros: 0,
    ativos: 0,
    bloqueados: 0,
    pessoasProvaveis: 0,
    gruposDuplicados: 0,
    cadastrosEmDuplicidade: 0,
    extras: 0,
  });
});
