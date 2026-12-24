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
  // Cortos a propósito: un aviso de más de 160 caracteres se ve recortado (`toastSummary.ts`) y se perdería cómo enderezar.
  'import.objAxisAssumed': [
    'OBJ leído con Y hacia arriba. ¿Quedó acostada? Rotar (R) −90° en X y Apoyar en la cama.',
    'OBJ read with Y up. Lying down? Rotate (R) −90° around X, then Drop to bed.',
    'OBJ mit Y nach oben gelesen. Liegt es? Drehen (R) −90° um X, dann Aufs Bett legen.',
    'OBJ lu avec Y vers le haut. Couchée ? Pivoter (R) −90° sur X, puis Poser sur le plateau.',
    'OBJ को Y ऊपर मानकर पढ़ा गया। लेटा है? घुमाएं (R): X पर −90°, फिर बेड पर रखें।',
    'OBJ 按 Y 朝上读取。躺倒了？旋转 (R)：绕 X 轴 −90°，再放到打印床上。',
  ],
  'import.objAxisAssumedSet': [
    'OBJ leído con Y hacia arriba. ¿Quedó acostado? Rotar (R): gira todo −90° en X con el manipulador.',
    'OBJ read with Y up. Lying down? Rotate (R): turn it all −90° around X with the manipulator.',
    'OBJ mit Y nach oben gelesen. Liegt es? Drehen (R): alles mit dem Manipulator −90° um X drehen.',
    'OBJ lu avec Y vers le haut. Couché ? Pivoter (R) : tournez tout de −90° sur X au manipulateur.',
    'OBJ को Y ऊपर मानकर पढ़ा गया। लेटा है? घुमाएं (R): मैनिपुलेटर से सब कुछ X पर −90° घुमाएँ।',
    'OBJ 按 Y 朝上读取。躺倒了？旋转 (R)：用操纵器将全部对象绕 X 轴旋转 −90°。',
  ],
  'import.objAxisAssumedMany': [
    '{names}: {count?leído|leídos} con Y hacia arriba. ¿Algo quedó acostado? Rotar (R) −90° en X.',
    '{names}: read with Y up. Anything lying down? Rotate (R) −90° around X.',
    '{names}: mit Y nach oben gelesen. Liegt etwas? Drehen (R) −90° um X.',
    '{names} : {count?lu|lus} avec Y vers le haut. Un élément couché ? Pivoter (R) −90° sur X.',
    '{names}: Y ऊपर मानकर पढ़ा गया। कुछ लेटा है? घुमाएं (R): X पर −90°।',
    '{names}：按 Y 朝上读取。有零件躺倒？旋转 (R)：绕 X 轴 −90°。',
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
