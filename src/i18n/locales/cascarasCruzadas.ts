/**
 * @file src/i18n/locales/cascarasCruzadas.ts
 * @description Avisos de Dividir cuando el modelo tiene cáscaras que se cruzan (`split/splitShellUnion.ts`): se unieron
 * antes de dividir, o no se unieron (con variantes por motivo: el tope impidió comprobarlo, la pintura por cara, que
 * Dividir no conserva, o la unión falló). Seis idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

const CASCARAS_CRUZADAS = {
  'engineWarning.SPLIT_SHELLS_UNITED': {
    es: '{count} partes del modelo se cruzaban entre sí y se unieron antes de dividir: el volumen de las piezas es el del sólido unido.',
    en: '{count} parts of the model intersected each other and were joined before splitting: the piece volumes are those of the joined solid.',
    de: '{count} Teile des Modells durchdrangen sich und wurden vor dem Teilen vereinigt: Das Volumen der Teile ist das des vereinigten Körpers.',
    fr: '{count} parties du modèle se croisaient et ont été réunies avant la découpe : le volume des pièces est celui du solide réuni.',
    hi: 'मॉडल के {count} हिस्से आपस में घुसे हुए थे और बाँटने से पहले जोड़ दिए गए: भागों का आयतन जोड़े गए ठोस का है।',
    zh: '模型中有 {count} 个部分相互穿插，已在分割前合并：零件体积为合并后实体的体积。',
  },
  'engineWarning.SPLIT_SHELLS_NOT_UNITED': {
    es: 'El modelo se cruza consigo mismo ({count} partes) y no se unió antes de dividir: el volumen de las piezas puede salir mayor que el real.',
    en: 'The model intersects itself ({count} parts) and was not joined before splitting: the piece volumes may come out larger than the real one.',
    de: 'Das Modell durchdringt sich selbst ({count} Teile) und wurde vor dem Teilen nicht vereinigt: Das Volumen der Teile kann größer ausfallen als das tatsächliche.',
    fr: 'Le modèle s’auto-intersecte ({count} parties) et n’a pas été réuni avant la découpe : le volume des pièces peut être supérieur au volume réel.',
    hi: 'मॉडल खुद को काटता है ({count} हिस्से) और बाँटने से पहले जोड़ा नहीं गया: भागों का आयतन असली से ज़्यादा आ सकता है।',
    zh: '模型自相交（{count} 个部分），分割前未合并：零件体积可能大于实际体积。',
  },
  'engineWarning.SPLIT_SHELLS_NOT_UNITED.limit': {
    es: 'El modelo tiene {count} partes que podrían cruzarse y es demasiado grande para comprobarlo antes de dividir: si se cruzan, el volumen de las piezas puede salir mayor que el real.',
    en: 'The model has {count} parts that may intersect and is too large to check before splitting: if they do, the piece volumes may come out larger than the real one.',
    de: 'Das Modell hat {count} Teile, die sich durchdringen könnten, und ist zu groß, um es vor dem Teilen zu prüfen: Falls ja, kann das Volumen der Teile größer ausfallen als das tatsächliche.',
    fr: 'Le modèle a {count} parties qui pourraient se croiser et il est trop grand pour le vérifier avant la découpe : si c’est le cas, le volume des pièces peut être supérieur au volume réel.',
    hi: 'मॉडल में {count} हिस्से हैं जो आपस में घुसे हो सकते हैं, और यह बाँटने से पहले जाँचने के लिए बहुत बड़ा है: अगर घुसे हैं, तो भागों का आयतन असली से ज़्यादा आ सकता है।',
    zh: '模型有 {count} 个可能相互穿插的部分，太大，无法在分割前检查：若确有穿插，零件体积可能大于实际体积。',
  },
  'engineWarning.SPLIT_SHELLS_NOT_UNITED.paint': {
    es: 'El modelo tiene pintura por cara y {count} partes que se cruzan: no se unió antes de dividir y el volumen de las piezas puede salir mayor que el real. Además, Dividir no conserva la pintura por cara: las piezas salen con el color base del objeto.',
    en: 'The model has per-face paint and {count} intersecting parts: it was not joined before splitting and the piece volumes may come out larger than the real one. Also, Split does not keep per-face paint: the pieces come out in the object’s base color.',
    de: 'Das Modell hat flächenweise Bemalung und {count} Teile, die sich durchdringen: Es wurde vor dem Teilen nicht vereinigt, und das Volumen der Teile kann größer ausfallen als das tatsächliche. Außerdem behält Teilen die flächenweise Bemalung nicht: Die Teile haben die Grundfarbe des Objekts.',
    fr: 'Le modèle a une peinture par face et {count} parties qui se croisent : il n’a pas été réuni avant la découpe et le volume des pièces peut être supérieur au volume réel. De plus, Diviser ne conserve pas la peinture par face : les pièces prennent la couleur de base de l’objet.',
    hi: 'मॉडल पर फ़ेस-वार रंग है और इसके {count} हिस्से आपस में घुसे हुए हैं: बाँटने से पहले इसे जोड़ा नहीं गया और भागों का आयतन असली से ज़्यादा आ सकता है। साथ ही, बाँटना फ़ेस-वार रंग नहीं रखता: भाग ऑब्जेक्ट के मूल रंग में बनते हैं।',
    zh: '模型带有逐面涂色，且有 {count} 个相互穿插的部分：分割前未合并，零件体积可能大于实际体积。此外，分割不保留逐面涂色：零件将使用对象的基础颜色。',
  },
  'engineWarning.SPLIT_SHELLS_NOT_UNITED.failed': {
    es: 'El modelo se cruza consigo mismo ({count} partes) y la unión previa falló: se dividió sin unir y el volumen de las piezas puede salir mayor que el real.',
    en: 'The model intersects itself ({count} parts) and the prior join failed: it was split without joining and the piece volumes may come out larger than the real one.',
    de: 'Das Modell durchdringt sich selbst ({count} Teile) und die vorherige Vereinigung ist fehlgeschlagen: Es wurde ohne Vereinigung geteilt, und das Volumen der Teile kann größer ausfallen als das tatsächliche.',
    fr: 'Le modèle s’auto-intersecte ({count} parties) et la réunion préalable a échoué : il a été découpé sans réunion et le volume des pièces peut être supérieur au volume réel.',
    hi: 'मॉडल खुद को काटता है ({count} हिस्से) और पहले जोड़ना विफल रहा: इसे बिना जोड़े बाँटा गया और भागों का आयतन असली से ज़्यादा आ सकता है।',
    zh: '模型自相交（{count} 个部分），且分割前的合并失败：已在未合并的情况下分割，零件体积可能大于实际体积。',
  },
} as const satisfies Record<string, Row>;

type Lang = keyof Row;
type Dict = { [K in keyof typeof CASCARAS_CRUZADAS]: string };

function pick(lang: Lang): Dict {
  return Object.fromEntries(Object.entries(CASCARAS_CRUZADAS).map(([key, row]) => [key, row[lang]])) as Dict;
}

export const CASCARAS_CRUZADAS_ES = pick('es');
export const CASCARAS_CRUZADAS_EN = pick('en');
export const CASCARAS_CRUZADAS_DE = pick('de');
export const CASCARAS_CRUZADAS_FR = pick('fr');
export const CASCARAS_CRUZADAS_HI = pick('hi');
export const CASCARAS_CRUZADAS_ZH = pick('zh');
