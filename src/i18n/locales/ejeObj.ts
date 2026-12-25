/**
 * @file src/i18n/locales/ejeObj.ts
 * @description Textos del OBJ en los 6 idiomas: elección del eje hacia arriba en el diálogo de exportar, avisos de
 * que el archivo importado no dice qué eje va hacia arriba (con «Enderezar») y de que vino sin su archivo de materiales.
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
  // Cortos a propósito: un aviso de más de 160 caracteres se ve recortado (`toastSummary.ts`) y se perdería la pregunta.
  'import.objAxisAssumed': [
    'OBJ leído con Y hacia arriba. ¿Quedó acostado? Enderezar lo gira −90° en X y lo apoya en la cama.',
    'OBJ read with Y up. Lying down? Straighten turns it −90° around X and drops it to the bed.',
    'OBJ mit Y nach oben gelesen. Liegt es? Aufrichten dreht es −90° um X und legt es aufs Bett.',
    'OBJ lu avec Y vers le haut. Couché ? Redresser le tourne de −90° sur X et le pose sur le plateau.',
    'OBJ को Y ऊपर मानकर पढ़ा गया। लेटा है? «सीधा करें» इसे X पर −90° घुमाकर बेड पर रखता है।',
    'OBJ 按 Y 朝上读取。躺倒了？「扶正」会将其绕 X 轴旋转 −90° 并放到打印床上。',
  ],
  'import.objAxisAssumedMany': [
    '{count} OBJ {count?leído|leídos} con Y hacia arriba. ¿{count?Quedó acostado|Quedaron acostados}? Enderezar {count?lo|los} gira −90° en X.',
    '{count} OBJ read with Y up. Lying down? Straighten turns {count?it|them} −90° around X.',
    '{count} OBJ mit Y nach oben gelesen. {count?Liegt es|Liegen sie}? Aufrichten dreht {count?es|sie} −90° um X.',
    '{count} OBJ {count?lu|lus} avec Y vers le haut. {count?Couché|Couchés} ? Redresser {count?le|les} tourne de −90° sur X.',
    '{count} OBJ को Y ऊपर मानकर पढ़ा गया। लेटा है? «सीधा करें» X पर −90° घुमाता है।',
    '{count} 个 OBJ 按 Y 朝上读取。躺倒了？「扶正」会绕 X 轴旋转 −90°。',
  ],
  // Al agregarla como módulo, al reemplazar una geometría o fuera de la vista Imprimir, donde el botón no corresponde.
  // Va en su propio aviso, no pegado al resumen: con el nombre del archivo por delante no cabrían los dos.
  'import.objAxisAssumedManual': [
    '{names}: {count?leído|leídos} con Y hacia arriba. ¿{count?Quedó acostado|Quedaron acostados}? Aquí no hay botón Enderezar: {count?gíralo|gíralos} −90° en X con Rotar (R).',
    '{names}: read with Y up. Lying down? There is no Straighten button here: turn {count?it|them} −90° around X with Rotate (R).',
    '{names}: mit Y nach oben gelesen. {count?Liegt es|Liegen sie}? Hier gibt es kein Aufrichten: Mit Drehen (R) −90° um X drehen.',
    '{names} : {count?lu|lus} avec Y vers le haut. {count?Couché|Couchés} ? Pas de bouton Redresser ici : {count?tournez-le|tournez-les} de −90° sur X avec Pivoter (R).',
    '{names}: Y ऊपर मानकर पढ़ा गया। लेटा है? यहाँ «सीधा करें» बटन नहीं है: घुमाएं (R) से X पर −90° घुमाएँ।',
    '{names}：按 Y 朝上读取。躺倒了？此处没有「扶正」按钮：请用旋转 (R) 绕 X 轴旋转 −90°。',
  ],
  'import.straighten': ['Enderezar', 'Straighten', 'Aufrichten', 'Redresser', 'सीधा करें', '扶正'],
  'import.straightened': [
    'Enderezado: girado −90° en X y apoyado en la cama.',
    'Straightened: turned −90° around X and dropped to the bed.',
    'Aufgerichtet: −90° um X gedreht und aufs Bett gelegt.',
    'Redressé : tourné de −90° sur X et posé sur le plateau.',
    'सीधा किया गया: X पर −90° घुमाकर बेड पर रखा गया।',
    '已扶正：绕 X 轴旋转 −90° 并放到打印床上。',
  ],
  'engineWarning.IMPORT_MATERIALS_MISSING': [
    '{name}: no venía su archivo de materiales ({file}), así que los colores no se cargaron. Importa los dos juntos para verlos.',
    '{name}: its materials file ({file}) was not included, so the colors were not loaded. Import both together to see them.',
    '{name}: Die Materialdatei ({file}) war nicht dabei, daher wurden die Farben nicht geladen. Importiere beide zusammen, um sie zu sehen.',
    '{name} : son fichier de matériaux ({file}) manquait, les couleurs n’ont donc pas été chargées. Importez les deux ensemble pour les voir.',
    '{name}: इसकी मटीरियल फ़ाइल ({file}) साथ नहीं थी, इसलिए रंग लोड नहीं हुए। उन्हें देखने के लिए दोनों को साथ इम्पोर्ट करें।',
    '{name}：缺少其材质文件（{file}），因此未加载颜色。请同时导入两个文件以查看颜色。',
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
