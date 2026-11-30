/**
 * @file src/i18n/locales/vistaCorte.ts
 * @description Textos del panel de la Vista de corte (módulo `kura.section-view`) en los 6 idiomas: orientación,
 * posición, inclinación, giro, invertir lado, centrar, rellenar y el resumen de la sección de cada pieza (contornos,
 * área y si cierra, con el aviso de malla abierta y el de cuerpos solapados). Cada clave se escribe una vez con sus 6 idiomas y se mezcla en
 * los diccionarios por `modulos.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

export const VISTA_CORTE = {
  'sectionView.panel.label': { es: 'Opciones de la vista de corte', en: 'Section view options', de: 'Optionen der Schnittansicht', fr: 'Options de la vue en coupe', hi: 'सेक्शन व्यू के विकल्प', zh: '剖切视图选项' },
  'sectionView.panel.toggle': { es: 'Mostrar u ocultar las opciones del corte', en: 'Show or hide the section options', de: 'Schnittoptionen ein- oder ausblenden', fr: 'Afficher ou masquer les options de coupe', hi: 'कट के विकल्प दिखाएँ या छिपाएँ', zh: '显示或隐藏剖切选项' },
  'sectionView.orientation': { es: 'Orientación', en: 'Orientation', de: 'Ausrichtung', fr: 'Orientation', hi: 'दिशा', zh: '方向' },
  'sectionView.orientation.horizontal': { es: 'Horizontal', en: 'Horizontal', de: 'Horizontal', fr: 'Horizontal', hi: 'क्षैतिज', zh: '水平' },
  'sectionView.orientation.front': { es: 'Vertical de frente', en: 'Vertical, front', de: 'Senkrecht, von vorn', fr: 'Vertical, de face', hi: 'ऊर्ध्वाधर, सामने से', zh: '竖直(正面)' },
  'sectionView.orientation.side': { es: 'Vertical de lado', en: 'Vertical, side', de: 'Senkrecht, von der Seite', fr: 'Vertical, de côté', hi: 'ऊर्ध्वाधर, बगल से', zh: '竖直(侧面)' },
  'sectionView.orientation.tilted': { es: 'Inclinado', en: 'Tilted', de: 'Geneigt', fr: 'Incliné', hi: 'झुका हुआ', zh: '倾斜' },
  'sectionView.position': { es: 'Posición ({axis})', en: 'Position ({axis})', de: 'Position ({axis})', fr: 'Position ({axis})', hi: 'स्थिति ({axis})', zh: '位置({axis})' },
  'sectionView.axis.normal': { es: 'normal', en: 'normal', de: 'Normale', fr: 'normale', hi: 'नॉर्मल', zh: '法向' },
  'sectionView.tilt': { es: 'Inclinación', en: 'Tilt', de: 'Neigung', fr: 'Inclinaison', hi: 'झुकाव', zh: '倾角' },
  'sectionView.turn': { es: 'Giro', en: 'Turn', de: 'Drehung', fr: 'Rotation', hi: 'घुमाव', zh: '旋转' },
  'sectionView.flip': { es: 'Invertir lado', en: 'Flip side', de: 'Seite umkehren', fr: 'Inverser le côté', hi: 'पक्ष उलटें', zh: '翻转方向' },
  'sectionView.center': { es: 'Centrar en la selección', en: 'Center on selection', de: 'Auf Auswahl zentrieren', fr: 'Centrer sur la sélection', hi: 'चयन पर केंद्रित करें', zh: '对准所选' },
  'sectionView.fill': { es: 'Rellenar la sección', en: 'Fill the section', de: 'Schnitt füllen', fr: 'Remplir la coupe', hi: 'सेक्शन भरें', zh: '填充剖面' },
  'sectionView.summary.title': { es: 'Sección', en: 'Section', de: 'Schnitt', fr: 'Coupe', hi: 'सेक्शन', zh: '剖面' },
  'sectionView.contours.one': { es: '{count} contorno', en: '{count} contour', de: '{count} Kontur', fr: '{count} contour', hi: '{count} कंटूर', zh: '{count} 个轮廓' },
  'sectionView.contours.other': { es: '{count} contornos', en: '{count} contours', de: '{count} Konturen', fr: '{count} contours', hi: '{count} कंटूर', zh: '{count} 个轮廓' },
  'sectionView.closed': { es: 'cerrada', en: 'closed', de: 'geschlossen', fr: 'fermée', hi: 'बंद', zh: '闭合' },
  'sectionView.notClosed': { es: 'no cierra', en: 'not closed', de: 'nicht geschlossen', fr: 'non fermée', hi: 'बंद नहीं', zh: '未闭合' },
  'sectionView.openWarning': {
    es: 'La sección de «{name}» no cierra (malla abierta): se dibuja solo su contorno y el área cuenta solo los lazos cerrados.',
    en: 'The section of “{name}” is not closed (open mesh): only its outline is drawn and the area counts closed loops only.',
    de: 'Der Schnitt von „{name}“ ist nicht geschlossen (offenes Netz): Nur die Kontur wird gezeichnet, die Fläche zählt nur geschlossene Schleifen.',
    fr: 'La coupe de « {name} » n’est pas fermée (maillage ouvert) : seul son contour est dessiné et l’aire ne compte que les boucles fermées.',
    hi: '“{name}” का सेक्शन बंद नहीं है (खुला मेश): सिर्फ़ उसकी रूपरेखा दिखाई जाती है और क्षेत्रफल में केवल बंद लूप गिने जाते हैं।',
    zh: '“{name}”的剖面未闭合(网格开放):只绘制其轮廓,面积只计算闭合的环。',
  },
  'sectionView.overlapWarning': {
    es: 'La malla de «{name}» tiene cuerpos que se solapan: el área cuenta dos veces la parte común. Unir sus partes la corrige.',
    en: 'The mesh of “{name}” has overlapping bodies: the area counts the shared part twice. Merging its parts fixes it.',
    de: 'Das Netz von „{name}“ hat sich überlappende Körper: Die Fläche zählt den gemeinsamen Teil doppelt. Das Vereinigen der Teile behebt es.',
    fr: 'Le maillage de « {name} » a des corps qui se chevauchent : l’aire compte deux fois la partie commune. Unir ses parties corrige cela.',
    hi: '“{name}” के मेश में एक-दूसरे पर चढ़े हिस्से हैं: साझा भाग का क्षेत्रफल दो बार गिना जाता है। हिस्सों को जोड़ने से यह ठीक हो जाता है।',
    zh: '“{name}”的网格有相互重叠的实体:共有部分的面积被计算了两次。合并其各部分即可修正。',
  },
  'sectionView.none': { es: 'El plano no corta ninguna pieza visible.', en: 'The plane does not cut any visible part.', de: 'Die Ebene schneidet kein sichtbares Teil.', fr: 'Le plan ne coupe aucune pièce visible.', hi: 'तल किसी दिखाई देने वाले हिस्से को नहीं काटता।', zh: '该平面未剖切任何可见零件。' },
  'sectionView.computing': { es: 'Calculando la sección…', en: 'Computing the section…', de: 'Schnitt wird berechnet…', fr: 'Calcul de la coupe…', hi: 'सेक्शन की गणना हो रही है…', zh: '正在计算剖面…' },
} as const satisfies Record<string, Row>;
