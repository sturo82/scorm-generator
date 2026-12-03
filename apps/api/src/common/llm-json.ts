import type { GenerateInput, LLMProvider, LLMResult } from '@scorm/domain';

/** Risposta dell'AI rimasta a metà (limite di lunghezza) anche dopo un secondo tentativo. */
export class IncompleteAiResponseError extends Error {
  constructor() {
    super('La risposta dell’AI è risultata incompleta. Riprova; se si ripete, riduci il testo o i documenti usati.');
    this.name = 'IncompleteAiResponseError';
  }
}

/**
 * Chiede all'AI una risposta strutturata (JSON). Se la risposta è troncata dal limite di lunghezza o non è JSON
 * valido, fa un secondo tentativo con più spazio per la risposta e meno creatività. `onDiscarded` riceve la
 * risposta scartata (per registrarne comunque il consumo). Dopo il secondo fallimento lancia un errore chiaro.
 */
export async function generateJson(
  llm: LLMProvider,
  input: GenerateInput,
  onDiscarded?: (result: LLMResult) => void | Promise<void>,
): Promise<LLMResult> {
  let maxTokens = input.maxTokens;
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await llm.generate({
      ...input,
      ...(maxTokens !== undefined ? { maxTokens } : {}),
      ...(attempt > 0 && input.temperature !== undefined ? { temperature: Math.min(input.temperature, 0.3) } : {}),
    });
    let valid = result.finishReason !== 'max_tokens';
    if (valid) {
      try {
        JSON.parse(result.text);
      } catch {
        valid = false;
      }
    }
    if (valid) return result;
    await onDiscarded?.(result);
    if (attempt === 1) break;
    maxTokens = Math.min(Math.ceil((maxTokens ?? 4_000) * 1.6), 32_000);
  }
  throw new IncompleteAiResponseError();
}
