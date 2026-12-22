/**
 * @file src/i18n/locales/loteM.ts
 * @description Textos del lote M (avisos que no tapan, Deshecho/Rehecho) en los 6 idiomas. Cada clave se escribe una
 * vez con sus 6 idiomas; `LOTE_M_<IDIOMA>` se mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };
type Lang = keyof Row;

const LOTE_M = {
  'loteM.toast.detail': { es: 'Ver detalle', en: 'View details', de: 'Details anzeigen', fr: 'Voir le détail', hi: 'विवरण देखें', zh: '查看详情' },
  'loteM.toast.detailTip': {
    es: 'Abre Mensajes con el texto completo del aviso',
    en: 'Opens Messages with the full text of the notice',
    de: 'Öffnet Mitteilungen mit dem vollständigen Text der Meldung',
    fr: 'Ouvre Messages avec le texte complet de l’avis',
    hi: 'सूचना का पूरा पाठ संदेशों में खोलता है',
    zh: '在消息中打开该提示的完整内容',
  },
  'loteM.history.undone': { es: 'Deshecho: {step}', en: 'Undone: {step}', de: 'Rückgängig: {step}', fr: 'Annulé : {step}', hi: 'पूर्ववत: {step}', zh: '已撤销:{step}' },
  'loteM.history.redone': { es: 'Rehecho: {step}', en: 'Redone: {step}', de: 'Wiederholt: {step}', fr: 'Rétabli : {step}', hi: 'फिर से किया: {step}', zh: '已重做:{step}' },
  'loteM.history.jumped': { es: 'Historial en: {step}', en: 'History at: {step}', de: 'Verlauf bei: {step}', fr: 'Historique à : {step}', hi: 'इतिहास यहाँ: {step}', zh: '历史位置:{step}' },
  'loteM.reason.noPaint': {
    es: 'Pinta primero alguna zona con la herramienta Pintar',
    en: 'Paint some area with the Paint tool first',
    de: 'Male zuerst einen Bereich mit dem Malwerkzeug an',
    fr: 'Peins d’abord une zone avec l’outil Peindre',
    hi: 'पहले पेंट टूल से कोई हिस्सा रंगें',
    zh: '请先用“涂色”工具涂出一个区域',
  },
  'loteM.section.short': {
    es: 'Vista de sección activa',
    en: 'Section view on',
    de: 'Schnittansicht aktiv',
    fr: 'Vue en coupe active',
    hi: 'सेक्शन दृश्य चालू',
    zh: '剖切视图已开启',
  },
} satisfies Record<string, Row>;

type Dict = { [K in keyof typeof LOTE_M]: string };

function pick(lang: Lang): Dict {
  return Object.fromEntries(Object.entries(LOTE_M).map(([key, row]) => [key, row[lang]])) as Dict;
}

export const LOTE_M_ES = pick('es');
export const LOTE_M_EN = pick('en');
export const LOTE_M_DE = pick('de');
export const LOTE_M_FR = pick('fr');
export const LOTE_M_HI = pick('hi');
export const LOTE_M_ZH = pick('zh');
