/**
 * @file src/store/toastSummary.ts
 * @description Resumen de los avisos largos: un aviso con varias líneas o de más de `TOAST_SUMMARY_MAX` caracteres sale
 * a la vista como su primera línea (o frase), recortada, y el texto completo queda en el centro de mensajes
 * («Ver detalle»). Así un aviso largo no tapa un diálogo ni los botones del panel activo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Largo máximo de un aviso a la vista antes de resumirlo. */
export const TOAST_SUMMARY_MAX = 160;

/** Texto a la vista de un aviso: el mismo si es corto; si no, su primera línea o frase, recortada. */
export function summarizeToastText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.includes('\n') && trimmed.length <= TOAST_SUMMARY_MAX) return text;
  const firstLine = trimmed.split('\n')[0].trim();
  // Se toman frases enteras de la primera línea mientras quepan: así un error corto («No se pudo guardar.») conserva su motivo.
  const sentences = firstLine.match(/\S.*?(?:[.!?](?=\s|$)|$)/g) ?? [firstLine];
  let sentence = '';
  for (const part of sentences) {
    const next = sentence ? `${sentence} ${part.trim()}` : part.trim();
    if (sentence && next.length > TOAST_SUMMARY_MAX) break;
    sentence = next;
  }
  const base = sentence.length > 0 && sentence.length <= TOAST_SUMMARY_MAX ? sentence : firstLine;
  if (base.length <= TOAST_SUMMARY_MAX) return base === trimmed ? text : `${base} …`;
  const cut = base.slice(0, TOAST_SUMMARY_MAX - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > TOAST_SUMMARY_MAX / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
