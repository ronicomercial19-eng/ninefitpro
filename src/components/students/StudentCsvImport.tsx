import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { parseStudentCsv, type StudentImportRow } from "@/lib/studentCsv";
import { toast } from "sonner";

export function StudentCsvImport({ onImported }: { onImported: () => void }) {
  const [open, setOpen] = useState(false), [rows, setRows] = useState<StudentImportRow[]>([]), [errors, setErrors] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState(false), [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null);
  const attempt = useRef(crypto.randomUUID()); const lock = useRef(false);
  async function read(file?: File) {
    setRows([]); setErrors([]); setReviewed(false); setResult(null); attempt.current = crypto.randomUUID();
    if (!file) return;
    try { if (file.size > 2_000_000) throw Error("O CSV deve ter até 2 MB."); const parsed = parseStudentCsv(await file.text()); setRows(parsed.rows); setErrors(parsed.errors); }
    catch (error) { setErrors([(error as Error).message]); }
  }
  async function submit() {
    if (lock.current || !reviewed || errors.length || !rows.length || result) return;
    lock.current = true; setBusy(true);
    try { const { data, error } = await supabase.rpc("fn_import_coach_students" as never, { p_rows: rows, p_request_id: attempt.current } as never);
      if (error) throw error; const saved = data as { saved?: boolean; created: number; skipped: number };
      if (!saved?.saved || saved.created + saved.skipped !== rows.length) throw Error("A importação não foi confirmada. Tente novamente com a mesma lista.");
      setResult(saved); onImported(); toast.success(`${saved.created} alunos cadastrados; ${saved.skipped} emails já existentes preservados.`);
    } catch (error) { toast.error((error as Error).message || "Não foi possível importar."); } finally { lock.current = false; setBusy(false); }
  }
  return <><Button variant="outline" onClick={() => setOpen(true)}>Importar alunos (CSV)</Button><Dialog open={open} onOpenChange={value => { if (!lock.current) setOpen(value); }}><DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto" onPointerDownOutside={event => { if (busy) event.preventDefault(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}>
    <DialogTitle>Importar alunos da planilha</DialogTitle><DialogDescription>Envie um CSV UTF-8 com nome e email. Colunas opcionais: telefone, objetivo e nivel. Até 500 alunos por arquivo.</DialogDescription>
    <input aria-label="Planilha CSV de alunos" type="file" accept=".csv,text/csv" disabled={busy} onChange={event => void read(event.target.files?.[0])} />
    <p className="text-xs text-muted-foreground">A importação cria as fichas. Libere o acesso ao app pela ficha de cada aluno. Emails já cadastrados são preservados.</p>
    {!!errors.length && <ul role="alert" className="text-sm text-destructive">{errors.slice(0, 12).map((error, index) => <li key={index}>{error}</li>)}{errors.length > 12 && <li>Mais {errors.length - 12} erros no arquivo.</li>}</ul>}
    {!!rows.length && <><p className="text-sm font-semibold">Confira {rows.length} alunos antes de cadastrar</p><div className="max-h-72 overflow-auto rounded border"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Nome</th><th className="p-2">Email</th><th className="p-2">Objetivo</th><th className="p-2">Nível</th></tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t"><td className="p-2">{row.name}</td><td className="p-2">{row.email}</td><td className="p-2">{row.goal || "Não informado"}</td><td className="p-2">{row.level || "Não informado"}</td></tr>)}</tbody></table></div><label className="flex gap-2 text-sm"><input type="checkbox" checked={reviewed} disabled={busy || !!result || !!errors.length} onChange={event => setReviewed(event.target.checked)} />Revisei a lista e autorizo o cadastro dessas fichas.</label><Button disabled={busy || !reviewed || !!errors.length || !!result} onClick={() => void submit()}>{busy ? "Cadastrando…" : "Cadastrar todos os alunos da lista"}</Button></>}
    {result && <p role="status" className="text-sm">Importação concluída: {result.created} cadastrados e {result.skipped} já existentes.</p>}
  </DialogContent></Dialog></>;
}
