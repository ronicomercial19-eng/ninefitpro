export type StudentImportRow = { name: string; email: string; phone: string; goal: string; level: string };
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export function parseStudentCsv(text: string): { rows: StudentImportRow[]; errors: string[] } {
  if (text.length > 2_000_000) throw new Error("O CSV deve ter até 2 MB.");
  const input = text.replace(/^\uFEFF/, ""); const firstLine = input.split(/\r?\n/, 1)[0];
  const delimiter = (firstLine.match(/;/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? ";" : ",";
  const records: string[][] = []; let record: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') { if (quoted && input[i + 1] === '"') { cell += '"'; i++; } else if (!cell || quoted) quoted = !quoted; else throw new Error("Aspas inválidas no CSV."); }
    else if (char === delimiter && !quoted) { record.push(cell.trim()); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) { if (char === "\r" && input[i + 1] === "\n") i++; record.push(cell.trim()); if (record.some(Boolean)) records.push(record); record = []; cell = ""; }
    else cell += char;
  }
  if (quoted) throw new Error("Uma célula ficou com aspas abertas.");
  record.push(cell.trim()); if (record.some(Boolean)) records.push(record);
  const headers = (records.shift() || []).map(normalize);
  const find = (...names: string[]) => headers.findIndex(header => names.includes(header));
  const positions = { name: find("nome", "name", "nome completo"), email: find("email", "e-mail"), phone: find("telefone", "phone", "whatsapp"), goal: find("objetivo", "goal"), level: find("nivel", "level", "experiencia") };
  if (positions.name < 0 || positions.email < 0) throw new Error("Inclua as colunas nome e email no cabeçalho.");
  if (!records.length || records.length > 500) throw new Error("Importe de 1 a 500 alunos por arquivo.");
  const errors: string[] = [], seen = new Set<string>();
  const rows = records.map((values, index) => {
    const row = Object.fromEntries(Object.entries(positions).map(([key, position]) => [key, position < 0 ? "" : values[position] || ""])) as StudentImportRow;
    row.email = row.email.toLowerCase(); row.level = normalize(row.level);
    if (row.name.length < 2 || row.name.length > 160) errors.push(`Linha ${index + 2}: confira o nome.`);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email) || row.email.length > 254) errors.push(`Linha ${index + 2}: email inválido.`);
    if (seen.has(row.email)) errors.push(`Linha ${index + 2}: email repetido no arquivo.`); seen.add(row.email);
    if (row.phone.length > 40 || row.goal.length > 200) errors.push(`Linha ${index + 2}: telefone ou objetivo muito longo.`);
    if (row.level && !["iniciante", "intermediario", "avancado", "beginner", "intermediate", "advanced"].includes(row.level)) errors.push(`Linha ${index + 2}: nível inválido.`);
    return row;
  });
  return { rows, errors };
}
