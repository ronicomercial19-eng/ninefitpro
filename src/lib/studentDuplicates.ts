/**
 * Agrupamento visual de cadastros de aluno que parecem ser a mesma pessoa.
 *
 * Regra do item 8.3: nenhum cadastro é apagado, mesclado ou escondido.
 * Duplicados aparecem agrupados, com aviso e relatório, e a contagem é
 * única e rotulada: ativos + bloqueados = cadastros; pessoas prováveis
 * + cadastros extras em duplicidade = cadastros. Mesclar/apagar cadastro
 * real é decisão do Roni, nunca deste agrupamento.
 */
export interface StudentIdentity {
  id: string;
  name?: string | null;
  email?: string | null;
  userId?: string | null;
  active?: boolean | null;
}

export type DuplicateBasis = "conta" | "e-mail" | "nome" | "cadastro";

export interface StudentGroup<T extends StudentIdentity> {
  key: string;
  basis: DuplicateBasis;
  /** Nome exibido do grupo (primeiro cadastro com nome). */
  label: string;
  members: T[];
  isDuplicate: boolean;
}

export interface StudentCounts {
  /** Cadastros distintos (ids únicos). É o denominador de toda contagem. */
  cadastros: number;
  ativos: number;
  bloqueados: number;
  /** Grupos: quantas pessoas os cadastros provavelmente representam. */
  pessoasProvaveis: number;
  gruposDuplicados: number;
  cadastrosEmDuplicidade: number;
  /** cadastros - pessoasProvaveis: o que explica um 39 × 41. */
  extras: number;
}

export function normalizeIdentityText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim()
    .replace(/\s+/g, " ");
}

function identityKey(row: StudentIdentity): { key: string; basis: DuplicateBasis } {
  const userId = (row.userId ?? "").trim();
  if (userId) return { key: `u:${userId}`, basis: "conta" };
  const email = normalizeIdentityText(row.email);
  if (email) return { key: `e:${email}`, basis: "e-mail" };
  const name = normalizeIdentityText(row.name);
  if (name) return { key: `n:${name}`, basis: "nome" };
  // Sem conta, e-mail nem nome: nunca juntar desconhecidos entre si.
  return { key: `id:${row.id}`, basis: "cadastro" };
}

export const duplicateBasisLabel: Record<DuplicateBasis, string> = {
  conta: "mesma conta vinculada",
  "e-mail": "mesmo e-mail",
  nome: "mesmo nome — conferir se é a mesma pessoa ou homônimo",
  cadastro: "cadastro sem nome/e-mail para comparar",
};

/**
 * Agrupa por identidade provável preservando a ordem de primeira aparição.
 * O mesmo id repetido (ex.: busca que devolve a linha duas vezes) entra
 * uma vez só; ids diferentes nunca somem, mesmo em duplicidade.
 */
export function groupStudentDuplicates<T extends StudentIdentity>(
  rows: readonly T[],
): StudentGroup<T>[] {
  const seenIds = new Set<string>();
  const groups = new Map<string, StudentGroup<T>>();
  for (const row of rows) {
    if (!row || !row.id || seenIds.has(row.id)) continue;
    seenIds.add(row.id);
    const { key, basis } = identityKey(row);
    const existing = groups.get(key);
    if (existing) {
      existing.members.push(row);
      existing.isDuplicate = true;
      if (!existing.label && row.name?.trim()) existing.label = row.name.trim();
    } else {
      groups.set(key, {
        key,
        basis,
        label: row.name?.trim() || "Aluno sem nome",
        members: [row],
        isDuplicate: false,
      });
    }
  }
  return [...groups.values()];
}

export function countStudents<T extends StudentIdentity>(
  rows: readonly T[],
): StudentCounts {
  const groups = groupStudentDuplicates(rows);
  const members = groups.flatMap((group) => group.members);
  const ativos = members.filter((row) => row.active).length;
  const duplicateGroups = groups.filter((group) => group.isDuplicate);
  return {
    cadastros: members.length,
    ativos,
    bloqueados: members.length - ativos,
    pessoasProvaveis: groups.length,
    gruposDuplicados: duplicateGroups.length,
    cadastrosEmDuplicidade: duplicateGroups.reduce(
      (total, group) => total + group.members.length,
      0,
    ),
    extras: members.length - groups.length,
  };
}

/** Uma linha por cadastro em duplicidade, para o relatório (tela/CSV). */
export function duplicateReportRows<T extends StudentIdentity>(
  groups: readonly StudentGroup<T>[],
): Array<Record<string, string>> {
  return groups
    .filter((group) => group.isDuplicate)
    .flatMap((group) =>
      group.members.map((member) => ({
        Grupo: group.label,
        Base_do_agrupamento: duplicateBasisLabel[group.basis],
        Nome_no_cadastro: member.name?.trim() || "Aluno sem nome",
        Email: member.email?.trim() || "Não informado",
        Situacao: member.active ? "Ativo" : "Bloqueado",
        Codigo_do_cadastro: member.id.slice(0, 8),
        Id_do_cadastro: member.id,
        Acao: "Nenhuma automática — conferir e decidir; nada foi apagado ou mesclado",
      })),
    );
}
