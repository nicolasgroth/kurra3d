/**
 * @file src/i18n/locales/ejeObj.ts
 * @description Textos del eje hacia arriba de un OBJ (lote T) en los 6 idiomas: elección en el diálogo de exportar y
 * aviso, en el resumen de la importación, de que el archivo no dice qué eje va hacia arriba y cómo enderezar la pieza.
 * Cada clave lleva [es, en, de, fr, hi, zh].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const OBJ_AXIS_TABLE = {
  'dialog.export.objAxis.legend': [
    'Eje hacia arriba',
    'Up axis',
    'Achse nach oben',
    'Axe vers le haut',
    'ऊपर की ओर अक्ष',
    '朝上的轴',
  ],
  'dialog.export.objAxis.z': ['Z hacia arriba', 'Z up', 'Z nach oben', 'Z vers le haut', 'Z ऊपर', 'Z 朝上'],
  'dialog.export.objAxis.z.hint': [
    'Para impresión 3D y laminadores.',
    'For 3D printing and slicers.',
    'Für 3D-Druck und Slicer.',
    'Pour l’impression 3D et les trancheurs.',
    '3D प्रिंटिंग और स्लाइसर के लिए।',
    '用于 3D 打印和切片软件。',
  ],
  'dialog.export.objAxis.y': ['Y hacia arriba', 'Y up', 'Y nach oben', 'Y vers le haut', 'Y ऊपर', 'Y 朝上'],
  'dialog.export.objAxis.y.hint': [
    'Para programas de modelado y animación. En un laminador la pieza llega acostada.',
    'For modeling and animation programs. In a slicer the part arrives lying down.',
    'Für Modellierungs- und Animationsprogramme. In einem Slicer kommt das Teil liegend an.',
    'Pour les logiciels de modélisation et d’animation. Dans un trancheur, la pièce arrive couchée.',
    'मॉडलिंग और एनिमेशन प्रोग्राम के लिए। स्लाइसर में हिस्सा लेटा हुआ आता है।',
    '用于建模和动画软件。在切片软件中零件会是躺倒的。',
  ],
  'import.objAxisAssumed': [
    'El OBJ no dice qué eje va hacia arriba y se leyó con Y. Si la pieza quedó acostada, gírala −90° en X con Rotar (R).',
    'The OBJ does not say which axis is up, so it was read with Y up. If the part is lying down, rotate it −90° around X with Rotate (R).',
    'Die OBJ-Datei gibt keine Achse nach oben an und wurde mit Y nach oben gelesen. Liegt das Teil, drehe es mit Drehen (R) um −90° um X.',
    'L’OBJ n’indique pas l’axe vers le haut et a été lu avec Y vers le haut. Si la pièce est couchée, faites-la pivoter de −90° autour de X avec Pivoter (R).',
    'OBJ यह नहीं बताता कि कौन-सा अक्ष ऊपर है, इसलिए इसे Y ऊपर मानकर पढ़ा गया। अगर हिस्सा लेटा हुआ है, तो घुमाएं (R) से उसे X पर −90° घुमाएँ।',
    '该 OBJ 未说明哪个轴朝上，已按 Y 朝上读取。如果零件躺倒，请用“旋转 (R)”绕 X 轴旋转 −90°。',
  ],
  'import.objAxisAssumedMany': [
    '{names}: no {count?dice|dicen} qué eje va hacia arriba y se {count?leyó|leyeron} con Y. Si una pieza quedó acostada, gírala −90° en X con Rotar (R).',
    '{names}: {count?it does|they do} not say which axis is up, so {count?it was|they were} read with Y up. If a part is lying down, rotate it −90° around X with Rotate (R).',
    '{names}: Ohne Angabe der Achse nach oben, daher mit Y nach oben gelesen. Liegt ein Teil, drehe es mit Drehen (R) um −90° um X.',
    '{names} : l’axe vers le haut n’est pas indiqué, lecture avec Y vers le haut. Si une pièce est couchée, faites-la pivoter de −90° autour de X avec Pivoter (R).',
    '{names}: ऊपर वाला अक्ष नहीं बताया गया, इसलिए Y ऊपर मानकर पढ़ा गया। अगर कोई हिस्सा लेटा हुआ है, तो घुमाएं (R) से उसे X पर −90° घुमाएँ।',
    '{names}：未说明哪个轴朝上，已按 Y 朝上读取。如果有零件躺倒，请用“旋转 (R)”绕 X 轴旋转 −90°。',
  ],
} as const satisfies Record<string, Row>;

type ObjAxisKey = keyof typeof OBJ_AXIS_TABLE;

const pick = (index: number): Record<ObjAxisKey, string> =>
  Object.fromEntries(Object.entries(OBJ_AXIS_TABLE).map(([key, row]) => [key, row[index]])) as Record<ObjAxisKey, string>;

export const OBJ_AXIS_ES = pick(0);
export const OBJ_AXIS_EN = pick(1);
export const OBJ_AXIS_DE = pick(2);
export const OBJ_AXIS_FR = pick(3);
export const OBJ_AXIS_HI = pick(4);
export const OBJ_AXIS_ZH = pick(5);
