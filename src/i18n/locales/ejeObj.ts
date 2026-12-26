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
    '{count?Enderezado: girado|Enderezados: girados} −90° en X y {count?apoyado|apoyados} en la cama.',
    'Straightened: turned −90° around X and dropped to the bed.',
    'Aufgerichtet: −90° um X gedreht und aufs Bett gelegt.',
    '{count?Redressé : tourné|Redressés : tournés} de −90° sur X et {count?posé|posés} sur le plateau.',
    '{count?सीधा किया गया|सीधे किए गए}: X पर −90° घुमाकर बेड पर {count?रखा गया|रखे गए}।',
    '已扶正：绕 X 轴旋转 −90° 并放到打印床上。',
  ],
  'import.straightenedRest': [
    'Lo que ya giraste a mano quedó igual.',
    'What you had already turned by hand was left as is.',
    'Was du schon von Hand gedreht hast, blieb unverändert.',
    'Ce que vous aviez déjà tourné à la main reste tel quel.',
    'जो आप पहले ही हाथ से घुमा चुके थे, वह वैसा ही रहा।',
    '您已手动旋转的部分保持不变。',
  ],
  'import.straightenNothing': [
    'Nada que enderezar: lo importado ya se giró a mano o se borró.',
    'Nothing to straighten: what was imported was already turned by hand or deleted.',
    'Nichts aufzurichten: Das Importierte wurde schon von Hand gedreht oder gelöscht.',
    'Rien à redresser : les pièces importées ont déjà été tournées à la main ou supprimées.',
    'सीधा करने को कुछ नहीं: आयातित हिस्से पहले ही हाथ से घुमाए या हटाए जा चुके हैं।',
    '没有需要扶正的内容：导入的零件已手动旋转或删除。',
  ],
  'engineWarning.IMPORT_MATERIALS_MISSING': [
    '{name}: no {count?venía su archivo|venían sus archivos} de materiales ({file}) y los colores no se cargaron.',
    '{name}: its materials {count?file|files} ({file}) {count?was|were} not included and the colors were not loaded.',
    '{name}: Die {count?Materialdatei|Materialdateien} ({file}) {count?war|waren} nicht dabei und die Farben wurden nicht geladen.',
    '{name} : {count?son fichier|ses fichiers} de matériaux ({file}) {count?manquait|manquaient} et les couleurs n’ont pas été chargées.',
    '{name}: इसकी मटीरियल {count?फ़ाइल|फ़ाइलें} ({file}) साथ नहीं {count?थी|थीं} और रंग लोड नहीं हुए।',
    '{name}：缺少其材质文件（{file}），颜色未加载。',
  ],
  // Otros archivos de materiales sí vinieron (o hay colores por vértice): solo una parte quedó sin color.
  'engineWarning.IMPORT_MATERIALS_MISSING.partial': [
    '{name}: no {count?venía|venían} {file} y una parte de los colores no se cargó.',
    '{name}: {file} {count?was|were} not included and some of the colors were not loaded.',
    '{name}: {file} {count?war|waren} nicht dabei und ein Teil der Farben wurde nicht geladen.',
    '{name} : {file} {count?manquait|manquaient} et une partie des couleurs n’a pas été chargée.',
    '{name}: {file} साथ नहीं {count?थी|थीं} और कुछ रंग लोड नहीं हुए।',
    '{name}：缺少 {file}，部分颜色未加载。',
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
