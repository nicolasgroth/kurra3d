/**
 * @file src/i18n/locales/zonas.ts
 * @description Textos del módulo «Dividir por zonas» (`kura.split-zones`, lote 1: detección, edición y plan de solo
 * lectura por comandos y MCP) en los 6 idiomas: nombre y descripción en Ajustes › Módulos y los errores del motor
 * (`engineError.ZONES_*`). `modulos.ts` los mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

export const ZONAS = {
  'modules.splitZones.name': { es: 'Dividir por zonas', en: 'Split by zones', de: 'Nach Zonen teilen', fr: 'Diviser par zones', hi: 'ज़ोन के अनुसार बाँटें', zh: '按区域分割' },
  'modules.splitZones.description': {
    es: 'Propone zonas para dividir una figura (cabeza, brazos, piernas) o una pieza por sus costuras, permite unirlas, volver a dividirlas o cortarlas a mano, y revisa si cada frontera se puede cortar limpio y si cada pieza cabe en la cama. Todavía no corta: comando y herramienta MCP.',
    en: 'Suggests zones to split a figure (head, arms, legs) or a part along its seams, lets you merge, re-split or cut them by hand, and checks whether each boundary can be cut cleanly and each piece fits the bed. It does not cut yet: command and MCP tool.',
    de: 'Schlägt Zonen vor, um eine Figur (Kopf, Arme, Beine) oder ein Teil an seinen Nähten zu teilen, lässt sie zusammenführen, erneut teilen oder von Hand schneiden und prüft, ob jede Grenze sauber geschnitten werden kann und jedes Stück aufs Druckbett passt. Schneidet noch nicht: Befehl und MCP-Werkzeug.',
    fr: 'Propose des zones pour diviser une figurine (tête, bras, jambes) ou une pièce selon ses jointures, permet de les fusionner, de les rediviser ou de les couper à la main, et vérifie si chaque frontière se coupe proprement et si chaque pièce tient sur le plateau. Ne coupe pas encore : commande et outil MCP.',
    hi: 'किसी आकृति (सिर, बाँहें, पैर) या पुर्ज़े को उसके जोड़ों से बाँटने के लिए ज़ोन सुझाता है, उन्हें जोड़ने, फिर से बाँटने या हाथ से काटने देता है, और जाँचता है कि हर सीमा साफ़ कट सकती है या नहीं और हर टुकड़ा बेड पर आता है या नहीं। अभी काटता नहीं: कमांड और MCP टूल।',
    zh: '为人物(头、手臂、腿)或零件按接缝建议分割区域,可合并、再次分割或手动切割,并检查每条边界能否干净地切开、每块是否放得进打印床。暂不切割:命令和 MCP 工具。',
  },
  'engineError.ZONES_STALE': {
    es: 'Las zonas eran de otra versión del objeto {objectId}: cambió o se movió. Vuelve a detectarlas.',
    en: 'The zones were for another version of object {objectId}: it changed or moved. Detect them again.',
    de: 'Die Zonen gehörten zu einer anderen Version von Objekt {objectId}: Es wurde geändert oder verschoben. Erkenne sie erneut.',
    fr: 'Les zones concernaient une autre version de l’objet {objectId} : il a changé ou a été déplacé. Détecte-les de nouveau.',
    hi: 'ज़ोन ऑब्जेक्ट {objectId} के किसी दूसरे संस्करण के थे: वह बदल गया या हिल गया। उन्हें फिर से पहचानें।',
    zh: '这些区域属于对象 {objectId} 的另一个版本:它已更改或移动。请重新检测。',
  },
  'engineError.ZONES_UNKNOWN_ZONE': {
    es: 'No existe la zona «{zone}» (edición {edit}).',
    en: 'Zone “{zone}” does not exist (edit {edit}).',
    de: 'Die Zone „{zone}“ existiert nicht (Bearbeitung {edit}).',
    fr: 'La zone « {zone} » n’existe pas (modification {edit}).',
    hi: 'ज़ोन “{zone}” मौजूद नहीं है (संपादन {edit})।',
    zh: '区域“{zone}”不存在(编辑 {edit})。',
  },
  'engineError.ZONES_NOT_ADJACENT': {
    es: 'Solo se pueden unir zonas que se tocan: {zones} (edición {edit}).',
    en: 'Only touching zones can be merged: {zones} (edit {edit}).',
    de: 'Nur aneinandergrenzende Zonen können zusammengeführt werden: {zones} (Bearbeitung {edit}).',
    fr: 'Seules des zones qui se touchent peuvent être fusionnées : {zones} (modification {edit}).',
    hi: 'सिर्फ़ एक-दूसरे को छूने वाले ज़ोन जोड़े जा सकते हैं: {zones} (संपादन {edit})।',
    zh: '只能合并相邻的区域:{zones}(编辑 {edit})。',
  },
  'engineError.ZONES_MERGE_REPEATED': {
    es: 'La zona «{zone}» está repetida en la unión: cada zona va una sola vez (edición {edit}).',
    en: 'Zone “{zone}” is repeated in the merge: list each zone only once (edit {edit}).',
    de: 'Die Zone „{zone}“ kommt in der Zusammenführung doppelt vor: Jede Zone nur einmal angeben (Bearbeitung {edit}).',
    fr: 'La zone « {zone} » est répétée dans la fusion : chaque zone ne doit figurer qu’une fois (modification {edit}).',
    hi: 'ज़ोन “{zone}” जोड़ने में दोहराया गया है: हर ज़ोन सिर्फ़ एक बार दें (संपादन {edit})।',
    zh: '区域“{zone}”在合并中重复:每个区域只能出现一次(编辑 {edit})。',
  },
  'engineError.ZONES_CUT_OUTSIDE': {
    es: 'El corte no parte la zona «{zone}»: queda entera de un lado (edición {edit}).',
    en: 'The cut does not split zone “{zone}”: it stays whole on one side (edit {edit}).',
    de: 'Der Schnitt teilt die Zone „{zone}“ nicht: Sie bleibt ganz auf einer Seite (Bearbeitung {edit}).',
    fr: 'La coupe ne divise pas la zone « {zone} » : elle reste entière d’un côté (modification {edit}).',
    hi: 'कट ज़ोन “{zone}” को नहीं बाँटता: वह पूरा एक ही तरफ़ रहता है (संपादन {edit})।',
    zh: '切割没有分开区域“{zone}”:它完整地留在一侧(编辑 {edit})。',
  },
  'engineError.ZONES_UNKNOWN_NAMED_ZONE': {
    es: 'No existe la zona «{zone}» a la que se le da un nombre.',
    en: 'Zone “{zone}”, which is given a name, does not exist.',
    de: 'Die Zone „{zone}“, die einen Namen erhalten soll, existiert nicht.',
    fr: 'La zone « {zone} », à laquelle un nom est donné, n’existe pas.',
    hi: 'ज़ोन “{zone}”, जिसे नाम दिया जा रहा है, मौजूद नहीं है।',
    zh: '要命名的区域“{zone}”不存在。',
  },
  'engineError.ZONES_CUT_TOO_SMALL': {
    es: 'El corte deja de un lado de la zona «{zone}» menos del 1 % del área: no la divide en dos zonas (edición {edit}).',
    en: 'The cut leaves less than 1% of the area on one side of zone “{zone}”: it does not split it into two zones (edit {edit}).',
    de: 'Der Schnitt lässt auf einer Seite der Zone „{zone}“ weniger als 1 % der Fläche: Er teilt sie nicht in zwei Zonen (Bearbeitung {edit}).',
    fr: 'La coupe laisse moins de 1 % de l’aire d’un côté de la zone « {zone} » : elle ne la divise pas en deux zones (modification {edit}).',
    hi: 'कट ज़ोन “{zone}” की एक तरफ़ 1% से कम क्षेत्रफल छोड़ता है: वह उसे दो ज़ोन में नहीं बाँटता (संपादन {edit})।',
    zh: '切割在区域“{zone}”的一侧留下不到 1% 的面积:无法将其分成两个区域(编辑 {edit})。',
  },
  'engineError.ZONES_CLEANUP_FAILED': {
    es: 'No se pudieron dejar las zonas conexas y sobre el 1 % del área tras {passes} pasadas. Prueba otra sensibilidad.',
    en: 'The zones could not be made connected and above 1% of the area after {passes} passes. Try another sensitivity.',
    de: 'Die Zonen ließen sich nach {passes} Durchläufen nicht zusammenhängend und über 1 % der Fläche machen. Versuche eine andere Empfindlichkeit.',
    fr: 'Les zones n’ont pas pu être rendues connexes et au-dessus de 1 % de l’aire après {passes} passes. Essaie une autre sensibilité.',
    hi: '{passes} बार के बाद भी ज़ोन जुड़े हुए और क्षेत्रफल के 1% से ऊपर नहीं किए जा सके। कोई दूसरी संवेदनशीलता आज़माएँ।',
    zh: '经过 {passes} 轮后仍无法使区域连通且面积高于 1%。请尝试其他灵敏度。',
  },
} as const satisfies Record<string, Row>;
