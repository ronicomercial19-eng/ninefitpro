/** Porta do Diagnóstico (item 7.1): compra primeiro, WhatsApp secundário, sem promessa de resultado. */
export const DIAGNOSTICO_CHECKOUT_PATH = "/9fit/checkout/basic";
export const DIAGNOSTICO_WHATSAPP_TEXT =
  "Fiz o Diagnóstico e quero tirar uma dúvida sobre o 9FIT PRO antes de comprar.";

/**
 * Monta o link do WhatsApp só com número real configurado.
 * Sem número, placeholder (ex.: 99999-9999) ou formato inválido → null,
 * e a tela mostra o suporte em vez de um botão morto.
 */
export function whatsappUrlWithText(
  raw: string | undefined | null,
  text: string,
): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length < 12 || digits.length > 13) return null; // 55 + DDD + 8/9 dígitos
  if (!digits.startsWith("55")) return null;
  const subscriber = digits.slice(4);
  if (/^(\d)\1+$/.test(subscriber)) return null; // placeholder repetido
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function diagnosticoWhatsappUrl(raw: string | undefined | null): string | null {
  return whatsappUrlWithText(raw, DIAGNOSTICO_WHATSAPP_TEXT);
}
