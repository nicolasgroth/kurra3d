/**
 * @file src/i18n/locales/paramsLoss.ts
 * @description Textos del aviso antes de perder los parámetros de una pieza (cuadro de la interfaz) y del aviso
 * `PARAMETERS_LOST` de la respuesta del bus y del MCP, en los 6 idiomas. `{operation}` es el nombre que la interfaz ya
 * usa para la operación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const ROWS = {
  'paramsLoss.title': {
    es: '{operation} quita los parámetros',
    en: '{operation}: parameters will be lost',
    de: '{operation}: Parameter gehen verloren',
    fr: '{operation} : les paramètres seront perdus',
    hi: '{operation}: पैरामीटर हट जाएँगे',
    zh: '{operation}：将失去参数',
  },
  'paramsLoss.titleMaybe': {
    es: '{operation} puede quitar los parámetros',
    en: '{operation}: parameters may be lost',
    de: '{operation}: Parameter können verloren gehen',
    fr: '{operation} : les paramètres peuvent être perdus',
    hi: '{operation}: पैरामीटर हट सकते हैं',
    zh: '{operation}：可能失去参数',
  },
  'paramsLoss.pieces.one': { es: '«{a}»', en: '“{a}”', de: '„{a}“', fr: '« {a} »', hi: '«{a}»', zh: '“{a}”' },
  'paramsLoss.pieces.two': {
    es: '«{a}» y «{b}»', en: '“{a}” and “{b}”', de: '„{a}“ und „{b}“', fr: '« {a} » et « {b} »', hi: '«{a}» और «{b}»', zh: '“{a}”和“{b}”',
  },
  'paramsLoss.pieces.more': {
    es: '«{a}», «{b}» y {count} más',
    en: '“{a}”, “{b}” and {count} more',
    de: '„{a}“, „{b}“ und {count} weitere',
    fr: '« {a} », « {b} » et {count} de plus',
    hi: '«{a}», «{b}» और {count} अन्य',
    zh: '“{a}”、“{b}”及另外 {count} 个',
  },
  'paramsLoss.message.one': {
    es: '{pieces} dejará de editarse por parámetros (medidas, segmentos). Puedes deshacerlo.',
    en: '{pieces} will no longer be editable by parameters (sizes, segments). You can undo it.',
    de: '{pieces} ist danach nicht mehr über Parameter (Maße, Segmente) bearbeitbar. Du kannst es rückgängig machen.',
    fr: '{pieces} ne sera plus modifiable par paramètres (dimensions, segments). Vous pouvez l’annuler.',
    hi: '{pieces} को अब पैरामीटर (माप, खंड) से संपादित नहीं किया जा सकेगा। आप इसे पूर्ववत कर सकते हैं।',
    zh: '{pieces}将不能再通过参数（尺寸、分段）编辑。可以撤销。',
  },
  'paramsLoss.message.other': {
    es: '{pieces} dejarán de editarse por parámetros (medidas, segmentos). Puedes deshacerlo.',
    en: '{pieces} will no longer be editable by parameters (sizes, segments). You can undo it.',
    de: '{pieces} sind danach nicht mehr über Parameter (Maße, Segmente) bearbeitbar. Du kannst es rückgängig machen.',
    fr: '{pieces} ne seront plus modifiables par paramètres (dimensions, segments). Vous pouvez l’annuler.',
    hi: '{pieces} को अब पैरामीटर (माप, खंड) से संपादित नहीं किया जा सकेगा। आप इसे पूर्ववत कर सकते हैं।',
    zh: '{pieces}将不能再通过参数（尺寸、分段）编辑。可以撤销。',
  },
  'paramsLoss.maybe.one': {
    es: 'Si la malla cambia, {pieces} dejará de editarse por parámetros (medidas, segmentos). Puedes deshacerlo.',
    en: 'If the mesh changes, {pieces} will no longer be editable by parameters (sizes, segments). You can undo it.',
    de: 'Wenn sich das Netz ändert, ist {pieces} danach nicht mehr über Parameter (Maße, Segmente) bearbeitbar. Du kannst es rückgängig machen.',
    fr: 'Si le maillage change, {pieces} ne sera plus modifiable par paramètres (dimensions, segments). Vous pouvez l’annuler.',
    hi: 'यदि मेश बदलता है, तो {pieces} को पैरामीटर (माप, खंड) से संपादित नहीं किया जा सकेगा। आप इसे पूर्ववत कर सकते हैं।',
    zh: '如果网格发生变化，{pieces}将不能再通过参数（尺寸、分段）编辑。可以撤销。',
  },
  'paramsLoss.maybe.other': {
    es: 'Si la malla cambia, {pieces} dejarán de editarse por parámetros (medidas, segmentos). Puedes deshacerlo.',
    en: 'If the mesh changes, {pieces} will no longer be editable by parameters (sizes, segments). You can undo it.',
    de: 'Wenn sich das Netz ändert, sind {pieces} danach nicht mehr über Parameter (Maße, Segmente) bearbeitbar. Du kannst es rückgängig machen.',
    fr: 'Si le maillage change, {pieces} ne seront plus modifiables par paramètres (dimensions, segments). Vous pouvez l’annuler.',
    hi: 'यदि मेश बदलता है, तो {pieces} को पैरामीटर (माप, खंड) से संपादित नहीं किया जा सकेगा। आप इसे पूर्ववत कर सकते हैं।',
    zh: '如果网格发生变化，{pieces}将不能再通过参数（尺寸、分段）编辑。可以撤销。',
  },
  'paramsLoss.go': {
    es: '{operation} igual', en: '{operation} anyway', de: 'Trotzdem: {operation}', fr: '{operation} quand même', hi: 'फिर भी {operation}', zh: '仍然{operation}',
  },
  'paramsLoss.goAlways': {
    es: '{operation} igual y no volver a preguntar',
    en: '{operation} anyway and do not ask again',
    de: 'Trotzdem: {operation}, nicht mehr fragen',
    fr: '{operation} quand même et ne plus demander',
    hi: 'फिर भी {operation} और दोबारा न पूछें',
    zh: '仍然{operation}且不再询问',
  },
  'engineWarning.PARAMETERS_LOST': {
    es: '{count} {count?pieza dejó|piezas dejaron} de editarse por parámetros: {names}.',
    en: '{count} {count?part is|parts are} no longer editable by parameters: {names}.',
    de: '{count} {count?Teil ist|Teile sind} nicht mehr über Parameter bearbeitbar: {names}.',
    fr: '{count} {count?pièce n’est|pièces ne sont} plus {count?modifiable|modifiables} par paramètres : {names}.',
    hi: '{count} भाग अब पैरामीटर से संपादित नहीं हो सकते: {names}.',
    zh: '{count} 个零件不能再通过参数编辑：{names}。',
  },
} as const;

type Lang = 'es' | 'en' | 'de' | 'fr' | 'hi' | 'zh';
type ParamsLossKey = keyof typeof ROWS;

function pick(lang: Lang): Record<ParamsLossKey, string> {
  return Object.fromEntries(Object.entries(ROWS).map(([k, row]) => [k, row[lang]])) as Record<ParamsLossKey, string>;
}

export const PARAMS_LOSS_ES = pick('es');
export const PARAMS_LOSS_EN = pick('en');
export const PARAMS_LOSS_DE = pick('de');
export const PARAMS_LOSS_FR = pick('fr');
export const PARAMS_LOSS_HI = pick('hi');
export const PARAMS_LOSS_ZH = pick('zh');
