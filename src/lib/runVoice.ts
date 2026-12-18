/**
 * Voz da corrida guiada (síntese do aparelho, pt-BR). Sem rede, sem custo.
 * iOS/Safari só libera áudio depois de um toque do usuário: chame primeVoice() num onClick
 * ("Testar voz" ou "Iniciar corrida guiada") antes da primeira fala automática.
 */

export const voiceSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

function ptBrVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'pt-BR') ?? voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
}

/** Fala uma frase curta. Cancela a anterior para nunca acumular avisos velhos. */
export function speak(text: string, options: { muted?: boolean; rate?: number } = {}): boolean {
  if (!voiceSupported() || options.muted || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pt-BR';
    utterance.rate = options.rate ?? 1;
    const voice = ptBrVoice();
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/** Libera o áudio no iOS e confirma ao aluno que a voz funciona. */
export function primeVoice(testPhrase = 'Voz ativada. Corrida guiada pronta.'): boolean {
  return speak(testPhrase);
}

export function stopSpeaking(): void {
  if (!voiceSupported()) return;
  try { window.speechSynthesis.cancel(); } catch { /* ignora */ }
}
