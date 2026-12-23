/**
 * @file src/i18n/locales/holeScope.ts
 * @description Frases que dicen a qué afecta una resta antes de aplicarla («Restará Cilindro 1 de Texto 3D 1.»), qué
 * negativos no tocan nada, qué solo se sabrá al aplicar y qué piezas quedan fuera de la vista, en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const ROWS = {
  'holeScope.listTwo': { es: '{a} y {b}', en: '{a} and {b}', de: '{a} und {b}', fr: '{a} et {b}', hi: '{a} और {b}', zh: '{a}和{b}' },
  'holeScope.listMore': {
    es: '{a}, {b} y {count} más', en: '{a}, {b} and {count} more', de: '{a}, {b} und {count} weitere',
    fr: '{a}, {b} et {count} de plus', hi: '{a}, {b} और {count} अन्य', zh: '{a}、{b}及另外 {count} 个',
  },
  'holeScope.pair': {
    es: '{holes} de {solids}', en: '{holes} from {solids}', de: '{holes} von {solids}', fr: '{holes} de {solids}',
    hi: '{solids} से {holes}', zh: '从{solids}减去{holes}',
  },
  'holeScope.join': { es: '{a}; {b}', en: '{a}; {b}', de: '{a}; {b}', fr: '{a} ; {b}', hi: '{a}; {b}', zh: '{a}；{b}' },
  'holeScope.will': {
    es: 'Restará {pairs}.', en: 'Will subtract {pairs}.', de: 'Wird abgezogen: {pairs}.', fr: 'Sera soustrait : {pairs}.',
    hi: 'घटाया जाएगा: {pairs}।', zh: '将{pairs}。',
  },
  'holeScope.many': {
    es: 'Restará {holes}, cada uno solo de las piezas que toca ({solids}).',
    en: 'Will subtract {holes}, each only from the parts it touches ({solids}).',
    de: 'Wird abgezogen: {holes}, jeweils nur von den berührten Teilen ({solids}).',
    fr: 'Sera soustrait : {holes}, chacun uniquement des pièces touchées ({solids}).',
    hi: 'घटाया जाएगा: {holes}, हर एक केवल उन भागों से जिन्हें वह छूता है ({solids})।',
    zh: '将减去{holes}，各自只作用于所接触的零件（{solids}）。',
  },
  'holeScope.maybe': {
    es: 'Las cajas de {holes} y {solids} se cruzan: se comprobará al aplicar si hay corte.',
    en: 'The boxes of {holes} and {solids} overlap: whether it cuts is checked when applying.',
    de: 'Die Hüllboxen von {holes} und {solids} überschneiden sich: Ob geschnitten wird, zeigt sich beim Anwenden.',
    fr: 'Les boîtes de {holes} et {solids} se croisent : la coupe sera vérifiée à l’application.',
    hi: '{holes} और {solids} के बॉक्स एक-दूसरे को काटते हैं: कटाव होगा या नहीं, यह लागू करते समय जाँचा जाएगा।',
    zh: '{holes}与{solids}的包围盒相交：应用时会检查是否真正切割。',
  },
  'holeScope.idle.one': {
    es: '{names} no toca ninguna pieza: no restará nada.',
    en: '{names} does not touch any part: it will not subtract anything.',
    de: '{names} berührt kein Teil: Es wird nichts abgezogen.',
    fr: '{names} ne touche aucune pièce : rien ne sera soustrait.',
    hi: '{names} किसी भाग को नहीं छूता: कुछ नहीं घटेगा।',
    zh: '{names}没有接触任何零件：不会减去任何内容。',
  },
  'holeScope.idle.other': {
    es: '{names} no tocan ninguna pieza: no restarán nada.',
    en: '{names} do not touch any part: they will not subtract anything.',
    de: '{names} berühren kein Teil: Es wird nichts abgezogen.',
    fr: '{names} ne touchent aucune pièce : rien ne sera soustrait.',
    hi: '{names} किसी भाग को नहीं छूते: कुछ नहीं घटेगा।',
    zh: '{names}没有接触任何零件：不会减去任何内容。',
  },
  'holeScope.offscreen': {
    es: 'Fuera de la vista: {names}.', en: 'Out of view: {names}.', de: 'Außerhalb der Ansicht: {names}.',
    fr: 'Hors de la vue : {names}.', hi: 'दृश्य से बाहर: {names}।', zh: '不在视野内：{names}。',
  },
  'holeScope.subtract': {
    es: 'Restar quitará {tools} de {base}.', en: 'Subtract will remove {tools} from {base}.',
    de: 'Subtrahieren entfernt {tools} von {base}.', fr: 'Soustraire retirera {tools} de {base}.',
    hi: 'घटाने पर {base} से {tools} हटेगा।', zh: '相减将从{base}中去除{tools}。',
  },
  'holeScope.subtractIdle.one': {
    es: '{names} no toca {base}: no le quitará nada.', en: '{names} does not touch {base}: it will not remove anything.',
    de: '{names} berührt {base} nicht: Es wird nichts entfernt.', fr: '{names} ne touche pas {base} : rien ne sera retiré.',
    hi: '{names} {base} को नहीं छूता: कुछ नहीं हटेगा।', zh: '{names}没有接触{base}：不会去除任何内容。',
  },
  'holeScope.subtractIdle.other': {
    es: '{names} no tocan {base}: no le quitarán nada.', en: '{names} do not touch {base}: they will not remove anything.',
    de: '{names} berühren {base} nicht: Es wird nichts entfernt.', fr: '{names} ne touchent pas {base} : rien ne sera retiré.',
    hi: '{names} {base} को नहीं छूते: कुछ नहीं हटेगा।', zh: '{names}没有接触{base}：不会去除任何内容。',
  },
} as const;

type Lang = 'es' | 'en' | 'de' | 'fr' | 'hi' | 'zh';
type HoleScopeKey = keyof typeof ROWS;

function pick(lang: Lang): Record<HoleScopeKey, string> {
  return Object.fromEntries(Object.entries(ROWS).map(([k, row]) => [k, row[lang]])) as Record<HoleScopeKey, string>;
}

export const HOLE_SCOPE_ES = pick('es');
export const HOLE_SCOPE_EN = pick('en');
export const HOLE_SCOPE_DE = pick('de');
export const HOLE_SCOPE_FR = pick('fr');
export const HOLE_SCOPE_HI = pick('hi');
export const HOLE_SCOPE_ZH = pick('zh');
