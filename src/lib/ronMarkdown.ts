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
        text = raw.replace(/\\n/g, "\n").replace(/\\["]/g, '"').replace(/\\\\/g, "\\");
      }
    }
  }
  if (!text || !text.trim()) return prefix || content;
  return prefix ? `${prefix}\n\n${text}` : text;
}

/** Códigos internos nunca aparecem na tela do aluno (ron_chat, safety: review_required, snake_case solto). */
export function stripRonInternalCodes(content: string): string {
  return content
    .replace(/\bsafety:\s*review_required\b/gi, "revisão de segurança")
    .replace(/\bron_chat\b/gi, "Conversa com o RON")
    .replace(/\binsufficient_credits\b/gi, "fichas insuficientes")
    .replace(/\bnot_collected\b/gi, "ainda não registrado hoje")
    .replace(/\binsufficient_daily_signals\b/gi, "poucos sinais de hoje para calibrar");
}

export function normalizeRonMarkdown(content: string): string {
  if (typeof content !== "string") return "";
  return stripRonInternalCodes(stripRonJsonEnvelope(content))
    .replace(/\\{1,2}([*#_`\-])/g, '$1')
    .replace(/^\s*•\s+/gm, '- ')
    // Marcadores internos do serviço nunca são texto para o professor/aluno.
    .split("\n")
    .filter((line) => !/^\s*(safety|ron_chat|review_required)\b/i.test(line) && !/\bsafety:\s*review_required\b/i.test(line))
    .join("\n")
    .trim();
}

/** Resposta legada pode vir em HTML ou Markdown; HTML de verdade tem tags de bloco. */
export function ronContentIsHtml(content: string): boolean {
  return typeof content === "string" && /<(p|ul|ol|li|h[1-6]|strong|em|table|blockquote)[\s>]/i.test(content);
}

export const RON_MARKDOWN_CLASS = "break-words space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_a]:text-primary [&_a]:underline [&_pre]:overflow-x-auto";
