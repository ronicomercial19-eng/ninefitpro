/** Prefer a declared name. Brand placeholders and email addresses are not names. */
export function studentFirstName(...names: Array<string | null | undefined>): string {
  for (const raw of names) {
    const name = raw?.trim().replace(/\s+/g, " ");
    if (!name || name.includes("@") || /^(?:(?:nine|9fit|fitpro)(?:[ _-]*(?:pro|core))?|atleta|aluno|usuário|null|undefined)$/i.test(name)) continue;
    return name.split(" ")[0];
  }
  return "";
}
