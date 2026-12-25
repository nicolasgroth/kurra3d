/**
 * @file src/i18n/locales/cascarasCruzadas.ts
 * @description Avisos de Dividir cuando el modelo tiene cáscaras que se cruzan (`split/splitShellUnion.ts`): se unieron
 * antes de dividir, o no se unieron (con variantes por motivo: el tope impidió comprobarlo o la unión falló), y partes
 * al revés que no entraron en las piezas, y huecos interiores que se cruzan (`cavityAssignment.ts`). También el volumen real del inspector, de Medir y de Separar
 * (`measure/realVolume.ts`, `docs/diseno/VOLUMEN_REAL_INSPECTOR.md`). Seis idiomas.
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
  'engineWarning.SPLIT_SHELLS_NOT_UNITED.failed': {
    es: 'El modelo se cruza consigo mismo ({count} partes) y la unión previa falló: se dividió sin unir y el volumen de las piezas puede salir mayor que el real.',
    en: 'The model intersects itself ({count} parts) and the prior join failed: it was split without joining and the piece volumes may come out larger than the real one.',
    de: 'Das Modell durchdringt sich selbst ({count} Teile) und die vorherige Vereinigung ist fehlgeschlagen: Es wurde ohne Vereinigung geteilt, und das Volumen der Teile kann größer ausfallen als das tatsächliche.',
    fr: 'Le modèle s’auto-intersecte ({count} parties) et la réunion préalable a échoué : il a été découpé sans réunion et le volume des pièces peut être supérieur au volume réel.',
    hi: 'मॉडल खुद को काटता है ({count} हिस्से) और पहले जोड़ना विफल रहा: इसे बिना जोड़े बाँटा गया और भागों का आयतन असली से ज़्यादा आ सकता है।',
    zh: '模型自相交（{count} 个部分），且分割前的合并失败：已在未合并的情况下分割，零件体积可能大于实际体积。',
  },
  'engineWarning.SPLIT_SHELLS_INVERTED': {
    es: '{count} {count?parte del modelo está al revés|partes del modelo están al revés} (con las caras hacia dentro) y no se {count?incluyó|incluyeron} en las piezas. Repara la malla y vuelve a dividir.',
    en: '{count} {count?part of the model is|parts of the model are} inside out (faces pointing inward) and {count?was|were} not included in the pieces. Repair the mesh and split again.',
    de: '{count} {count?Teil des Modells ist|Teile des Modells sind} umgestülpt (Flächen nach innen) und {count?wurde|wurden} nicht in die Teile übernommen. Repariere das Netz und teile erneut.',
    fr: '{count} {count?partie du modèle est à l’envers|parties du modèle sont à l’envers} (faces vers l’intérieur) et n’{count?a pas été incluse|ont pas été incluses} dans les pièces. Répare le maillage et découpe à nouveau.',
    hi: 'मॉडल के {count} हिस्से उल्टे हैं (सतहें अंदर की ओर) और भागों में शामिल नहीं किए गए। मेश ठीक करें और फिर से बाँटें।',
    zh: '模型中有 {count} 个部分内外颠倒（面朝内），未包含在零件中。请修复网格后重新分割。',
  },
  'engineWarning.CAVITIES_CROSSED': {
    es: '{count} {count?hueco interior del modelo se cruza con otro o no se alcanzó|huecos interiores del modelo se cruzan entre sí o no se alcanzaron} a comprobar: el volumen que se informa es aproximado. Revisa la vista de corte antes de imprimir.',
    en: '{count} inner {count?cavity of the model intersects another or was|cavities of the model intersect each other or were} too heavy to check: the reported volume is approximate. Check the section view before printing.',
    de: '{count} {count?innerer Hohlraum des Modells durchdringt einen anderen oder war|innere Hohlräume des Modells durchdringen sich oder waren} zu aufwendig zu prüfen: Das angegebene Volumen ist ungefähr. Prüfe die Schnittansicht vor dem Druck.',
    fr: '{count} {count?cavité intérieure du modèle en croise une autre ou était trop lourde|cavités intérieures du modèle se croisent ou étaient trop lourdes} à vérifier : le volume indiqué est approximatif. Vérifiez la vue en coupe avant d’imprimer.',
    hi: 'मॉडल की {count} भीतरी गुहाएँ आपस में घुसी हुई हैं या जाँचने के लिए बहुत भारी थीं: बताया गया आयतन अनुमानित है। प्रिंट से पहले सेक्शन देखें।',
    zh: '模型中有 {count} 个内部空腔相互穿插，或因过于复杂未能检查：所报告的体积为近似值。打印前请检查剖面视图。',
  },
  'engineWarning.PARTS_OVERLAP': {
    es: '{count} partes se cruzan: juntas suman {extra} más que el modelo.',
    en: '{count} parts intersect: together they add up to {extra} more than the model.',
    de: '{count} Teile durchdringen sich: Zusammen ergeben sie {extra} mehr als das Modell.',
    fr: '{count} parties se croisent : ensemble, elles totalisent {extra} de plus que le modèle.',
    hi: '{count} हिस्से आपस में घुसे हुए हैं: साथ मिलकर वे मॉडल से {extra} ज़्यादा होते हैं।',
    zh: '有 {count} 个部分相互穿插：它们合计比模型多 {extra}。',
  },
  'realVolume.united': {
    es: 'Las partes de este modelo se cruzan; sumadas por separado darían {sum}',
    en: 'The parts of this model intersect; summed separately they would give {sum}',
    de: 'Die Teile dieses Modells durchdringen sich; einzeln addiert ergäben sie {sum}',
    fr: 'Les parties de ce modèle se croisent ; additionnées séparément, elles donneraient {sum}',
    hi: 'इस मॉडल के हिस्से आपस में घुसे हुए हैं; अलग-अलग जोड़ने पर {sum} होता',
    zh: '此模型的各部分相互穿插；分别相加将得到 {sum}',
  },
  'realVolume.failed': {
    es: 'Volumen aproximado: las partes de este modelo se cruzan',
    en: 'Approximate volume: the parts of this model intersect',
    de: 'Ungefähres Volumen: Die Teile dieses Modells durchdringen sich',
    fr: 'Volume approximatif : les parties de ce modèle se croisent',
    hi: 'अनुमानित आयतन: इस मॉडल के हिस्से आपस में घुसे हुए हैं',
    zh: '近似体积：此模型的各部分相互穿插',
  },
  // Sobre el tope no se comprobó el cruce (regla del tope de Dividir: solo con cajas que se tocan).
  'realVolume.limit': {
    es: 'Volumen aproximado: las partes de este modelo podrían cruzarse',
    en: 'Approximate volume: the parts of this model may intersect',
    de: 'Ungefähres Volumen: Die Teile dieses Modells könnten sich durchdringen',
    fr: 'Volume approximatif : les parties de ce modèle pourraient se croiser',
    hi: 'अनुमानित आयतन: इस मॉडल के हिस्से आपस में घुसे हो सकते हैं',
    zh: '近似体积：此模型的各部分可能相互穿插',
  },
  /** Los huecos interiores no se pueden repartir entre las partes (`CAVITIES_CROSSED`). */
  'realVolume.cavities': {
    es: 'Volumen aproximado: este modelo tiene huecos interiores que se cruzan o que no se alcanzaron a comprobar',
    en: 'Approximate volume: this model has inner cavities that intersect or were too heavy to check',
    de: 'Ungefähres Volumen: Dieses Modell hat innere Hohlräume, die sich durchdringen oder zu aufwendig zu prüfen waren',
    fr: 'Volume approximatif : ce modèle a des cavités intérieures qui se croisent ou trop lourdes à vérifier',
    hi: 'अनुमानित आयतन: इस मॉडल में भीतरी गुहाएँ हैं जो आपस में घुसी हुई हैं या जाँचने के लिए बहुत भारी थीं',
    zh: '近似体积：此模型有相互穿插或因过于复杂未能检查的内部空腔',
  },
  /** El cálculo no terminó: no se sabe si hay cruce y no se afirma. */
  'realVolume.unverified': {
    es: 'Volumen aproximado: no se pudo comprobar si este modelo tiene partes que se cruzan',
    en: 'Approximate volume: could not check whether this model has parts that intersect',
    de: 'Ungefähres Volumen: Es konnte nicht geprüft werden, ob dieses Modell Teile hat, die sich durchdringen',
    fr: 'Volume approximatif : impossible de vérifier si ce modèle a des parties qui se croisent',
    hi: 'अनुमानित आयतन: यह जाँचा नहीं जा सका कि इस मॉडल में आपस में घुसे हुए हिस्से हैं या नहीं',
    zh: '近似体积：无法检查此模型是否有相互穿插的部分',
  },
  'realVolume.approx': {
    es: 'aproximado',
    en: 'approximate',
    de: 'ungefähr',
    fr: 'approximatif',
    hi: 'अनुमानित',
    zh: '近似',
  },
  'realVolume.pending': {
    es: 'Calculando el volumen real: las partes de este modelo podrían cruzarse',
    en: 'Computing the real volume: the parts of this model may intersect',
    de: 'Das tatsächliche Volumen wird berechnet: Die Teile dieses Modells könnten sich durchdringen',
    fr: 'Calcul du volume réel : les parties de ce modèle pourraient se croiser',
    hi: 'असली आयतन गिना जा रहा है: इस मॉडल के हिस्से आपस में घुसे हो सकते हैं',
    zh: '正在计算实际体积：此模型的各部分可能相互穿插',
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
