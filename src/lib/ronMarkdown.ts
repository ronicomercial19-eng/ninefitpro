/** Legacy replies sometimes escaped Markdown punctuation before persistence. */
const ENVELOPE_START = /\{\s*"content"\s*:/;

/**
 * O modelo às vezes devolve o envelope ({"content": "...", "actions": [...]}) no meio do texto,
 * não só no começo. O histórico salvo também guarda assim. Aqui sai só o texto da resposta,
 * com o que veio antes do JSON preservado. As ações viram botões pelo campo próprio.
 */
export function stripRonJsonEnvelope(content: string): string {
  const start = content.search(ENVELOPE_START);
  if (start < 0) return content;
  const prefix = content.slice(0, start).replace(/```(?:json)?\s*$/i, "").trim();
  const candidate = content.slice(start).replace(/\s*```\s*$/, "").trim();
  let text: string | null = null;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed.content === "string") text = parsed.content;
  } catch {
    // JSON cortado ou com texto depois: extrai só o campo content.
    const m = candidate.match(/"content"\s*:\s*"((?:\\.|[^"\\])*)/);
    if (m) {
      let raw = m[1];
      if (raw.endsWith("\\") && !raw.endsWith("\\\\")) raw = raw.slice(0, -1);
      try {
        text = JSON.parse(`"${raw}"`);
      } catch {
        text = raw.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      }
    }
  }
  if (!text || !text.trim()) return prefix || content;
  return prefix ? `${prefix}\n\n${text}` : text;
}

export function normalizeRonMarkdown(content: string): string {
  return stripRonJsonEnvelope(content).replace(/\\{1,2}([*#_`])/g, '$1');
}
