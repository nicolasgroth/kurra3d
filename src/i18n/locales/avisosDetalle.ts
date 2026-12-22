/**
 * @file src/i18n/locales/avisosDetalle.ts
 * @description Textos de los avisos («Ver detalle» de un aviso resumido, Deshecho/Rehecho y salto del historial, motivo
 * de una opción apagada, aviso corto de la vista de sección) en los 6 idiomas. Cada clave se escribe una
 * vez con sus 6 idiomas; `AVISOS_DETALLE_<IDIOMA>` se mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };
type Lang = keyof Row;

const AVISOS_DETALLE = {
  'toastDetail.button': { es: 'Ver detalle', en: 'View details', de: 'Details anzeigen', fr: 'Voir le détail', hi: 'विवरण देखें', zh: '查看详情' },
  'toastDetail.tip': {
    es: 'Abre Mensajes con el texto completo del aviso',
    en: 'Opens Messages with the full text of the notice',
    de: 'Öffnet Mitteilungen mit dem vollständigen Text der Meldung',
    fr: 'Ouvre Messages avec le texte complet de l’avis',
    hi: 'सूचना का पूरा पाठ संदेशों में खोलता है',
    zh: '在消息中打开该提示的完整内容',
  },
  'historyMove.undone': { es: 'Deshecho: {step}', en: 'Undone: {step}', de: 'Rückgängig: {step}', fr: 'Annulé : {step}', hi: 'पूर्ववत: {step}', zh: '已撤销:{step}' },
  'historyMove.redone': { es: 'Rehecho: {step}', en: 'Redone: {step}', de: 'Wiederholt: {step}', fr: 'Rétabli : {step}', hi: 'फिर से किया: {step}', zh: '已重做:{step}' },
  'historyMove.jumped': { es: 'Historial en: {step}', en: 'History at: {step}', de: 'Verlauf bei: {step}', fr: 'Historique à : {step}', hi: 'इतिहास यहाँ: {step}', zh: '历史位置:{step}' },
  'disabledReason.noPaint': {
    es: 'Pinta primero alguna zona con la herramienta Pintar',
    en: 'Paint some area with the Paint tool first',
    de: 'Male zuerst einen Bereich mit dem Malwerkzeug an',
    fr: 'Peins d’abord une zone avec l’outil Peindre',
    hi: 'पहले पेंट टूल से कोई हिस्सा रंगें',
    zh: '请先用“涂色”工具涂出一个区域',
  },
  'disabledReason.unitApply': {
    es: 'Escribe un tamaño mayor que cero para aplicar',
    en: 'Enter a size greater than zero to apply',
    de: 'Gib eine Größe über null ein, um anzuwenden',
    fr: 'Saisis une taille supérieure à zéro pour appliquer',
    hi: 'लागू करने के लिए शून्य से बड़ा आकार लिखें',
    zh: '请输入大于零的尺寸后再应用',
  },
  'disabledReason.fitApply': {
    es: 'Elige una de las opciones para ajustar',
    en: 'Choose one of the options to fit',
    de: 'Wähle eine der Optionen zum Anpassen',
    fr: 'Choisis une des options pour ajuster',
    hi: 'समायोजित करने के लिए कोई विकल्प चुनें',
    zh: '请先选择一个调整方案',
  },
  'sectionNotice.short': {
    es: 'Vista de sección activa',
    en: 'Section view on',
    de: 'Schnittansicht aktiv',
    fr: 'Vue en coupe active',
    hi: 'सेक्शन दृश्य चालू',
    zh: '剖切视图已开启',
  },
} satisfies Record<string, Row>;

type Dict = { [K in keyof typeof AVISOS_DETALLE]: string };

function pick(lang: Lang): Dict {
  return Object.fromEntries(Object.entries(AVISOS_DETALLE).map(([key, row]) => [key, row[lang]])) as Dict;
}

export const AVISOS_DETALLE_ES = pick('es');
export const AVISOS_DETALLE_EN = pick('en');
export const AVISOS_DETALLE_DE = pick('de');
export const AVISOS_DETALLE_FR = pick('fr');
export const AVISOS_DETALLE_HI = pick('hi');
export const AVISOS_DETALLE_ZH = pick('zh');
