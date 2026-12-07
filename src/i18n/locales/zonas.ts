/**
 * @file src/i18n/locales/zonas.ts
 * @description Textos del módulo «Dividir por zonas» (`kura.split-zones`: detección, edición y plan, lote 1; corte local
 * y uniones, lote 2; por comandos y MCP) en los 6 idiomas: nombre y descripción en Ajustes › Módulos, los errores y
 * avisos del motor (`engineError.ZONES_*`, `engineWarning.ZONES_*`, también los de piezas reparadas o con pellizcos) y
 * el nombre «Zona N» de las piezas. `modulos.ts`
 * los mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

export const ZONAS = {
  'modules.splitZones.name': { es: 'Dividir por zonas', en: 'Split by zones', de: 'Nach Zonen teilen', fr: 'Diviser par zones', hi: 'ज़ोन के अनुसार बाँटें', zh: '按区域分割' },
  'modules.splitZones.description': {
    es: 'Propone zonas para dividir una figura (cabeza, brazos, piernas) o una pieza por sus costuras, permite unirlas, volver a dividirlas o cortarlas a mano, y revisa si cada frontera se puede cortar limpio y si cada pieza cabe en la cama. Corta cada frontera con un plano local y arma las uniones: con panel en Dividir (forma «Por zonas»), comandos y herramientas MCP.',
    en: 'Suggests zones to split a figure (head, arms, legs) or a part along its seams, lets you merge, re-split or cut them by hand, and checks whether each boundary can be cut cleanly and each piece fits the bed. It cuts each boundary with a local plane and builds the joints: with a panel in Split (the “By zones” form), commands and MCP tools.',
    de: 'Schlägt Zonen vor, um eine Figur (Kopf, Arme, Beine) oder ein Teil an seinen Nähten zu teilen, lässt sie zusammenführen, erneut teilen oder von Hand schneiden und prüft, ob jede Grenze sauber geschnitten werden kann und jedes Stück aufs Druckbett passt. Schneidet jede Grenze mit einer lokalen Ebene und baut die Verbindungen: mit Panel in „Teilen“ (Form „Nach Zonen“), Befehlen und MCP-Werkzeugen.',
    fr: 'Propose des zones pour diviser une figurine (tête, bras, jambes) ou une pièce selon ses jointures, permet de les fusionner, de les rediviser ou de les couper à la main, et vérifie si chaque frontière se coupe proprement et si chaque pièce tient sur le plateau. Coupe chaque frontière avec un plan local et crée les jonctions : avec un panneau dans Diviser (forme « Par zones »), commandes et outils MCP.',
    hi: 'किसी आकृति (सिर, बाँहें, पैर) या पुर्ज़े को उसके जोड़ों से बाँटने के लिए ज़ोन सुझाता है, उन्हें जोड़ने, फिर से बाँटने या हाथ से काटने देता है, और जाँचता है कि हर सीमा साफ़ कट सकती है या नहीं और हर टुकड़ा बेड पर आता है या नहीं। हर सीमा को एक स्थानीय समतल से काटता है और जोड़ बनाता है: बाँटें में पैनल (“ज़ोन के अनुसार” रूप), कमांड और MCP टूल के साथ।',
    zh: '为人物(头、手臂、腿)或零件按接缝建议分割区域,可合并、再次分割或手动切割,并检查每条边界能否干净地切开、每块是否放得进打印床。用局部平面切割每条边界并生成连接:在“分割”中带面板(“按区域”形式),并提供命令和 MCP 工具。',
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
  'engineError.ZONES_CYCLE': {
    es: 'Las zonas {zones} forman un ciclo (se tocan por más de un lado): un corte plano no las separa. Une una de ellas con su vecina o córtala a mano.',
    en: 'Zones {zones} form a cycle (they touch on more than one side): a flat cut cannot separate them. Merge one with its neighbor or cut it by hand.',
    de: 'Die Zonen {zones} bilden einen Kreis (sie berühren sich an mehr als einer Stelle): Ein ebener Schnitt trennt sie nicht. Führe eine mit ihrer Nachbarin zusammen oder schneide sie von Hand.',
    fr: 'Les zones {zones} forment un cycle (elles se touchent en plus d’un endroit) : une coupe plane ne les sépare pas. Fusionne l’une avec sa voisine ou coupe-la à la main.',
    hi: 'ज़ोन {zones} एक चक्र बनाते हैं (वे एक से ज़्यादा जगह छूते हैं): समतल कट उन्हें अलग नहीं कर सकता। किसी एक को उसके पड़ोसी से जोड़ें या हाथ से काटें।',
    zh: '区域 {zones} 形成环(在不止一处相接):平面切割无法将其分开。请将其中一个与相邻区域合并,或手动切割。',
  },
  'engineError.ZONES_SINGLE': {
    es: 'Hay una sola zona: no hay nada que cortar. Baja la sensibilidad o haz un corte propio.',
    en: 'There is only one zone: there is nothing to cut. Lower the sensitivity or add your own cut.',
    de: 'Es gibt nur eine Zone: Es gibt nichts zu schneiden. Senke die Empfindlichkeit oder setze einen eigenen Schnitt.',
    fr: 'Il n’y a qu’une seule zone : rien à couper. Baisse la sensibilité ou ajoute ta propre coupe.',
    hi: 'सिर्फ़ एक ज़ोन है: काटने को कुछ नहीं। संवेदनशीलता घटाएँ या अपना कट जोड़ें।',
    zh: '只有一个区域:没有可切割的内容。请降低灵敏度或添加自定义切割。',
  },
  'engineError.ZONES_CUT_FAILED': {
    es: 'El corte por zonas falló en {zones}: la escena no cambió. Repara la malla o cambia las zonas.',
    en: 'The zone split failed at {zones}: the scene did not change. Repair the mesh or change the zones.',
    de: 'Das Teilen nach Zonen ist bei {zones} fehlgeschlagen: Die Szene wurde nicht geändert. Repariere das Netz oder ändere die Zonen.',
    fr: 'Le découpage par zones a échoué en {zones} : la scène n’a pas changé. Répare le maillage ou modifie les zones.',
    hi: 'ज़ोन से विभाजन {zones} पर विफल रहा: दृश्य नहीं बदला। मेश ठीक करें या ज़ोन बदलें।',
    zh: '按区域分割在 {zones} 处失败:场景未更改。请修复网格或更改区域。',
  },
  'engineError.ZONES_CUT_FAILED.status': {
    es: 'El corte de la frontera {zones} no dio sólidos cerrados (la malla tiene caras que se cruzan o huecos): la escena no cambió. Repara la malla o cambia las zonas.',
    en: 'The cut at boundary {zones} did not give closed solids (the mesh has crossing faces or holes): the scene did not change. Repair the mesh or change the zones.',
    de: 'Der Schnitt an der Grenze {zones} ergab keine geschlossenen Körper (das Netz hat sich kreuzende Flächen oder Löcher): Die Szene wurde nicht geändert. Repariere das Netz oder ändere die Zonen.',
    fr: 'La coupe de la frontière {zones} n’a pas donné de solides fermés (le maillage a des faces qui se croisent ou des trous) : la scène n’a pas changé. Répare le maillage ou modifie les zones.',
    hi: 'सीमा {zones} पर कट से बंद ठोस नहीं बने (मेश में एक-दूसरे को काटते फलक या छेद हैं): दृश्य नहीं बदला। मेश ठीक करें या ज़ोन बदलें।',
    zh: '边界 {zones} 的切割没有得到封闭实体(网格有相交的面或孔洞):场景未更改。请修复网格或更改区域。',
  },
  'engineError.ZONES_CUT_FAILED.volume': {
    es: 'El corte de la frontera {zones} cambió el volumen (las partes no suman lo que había): la escena no cambió. Repara la malla o cambia las zonas.',
    en: 'The cut at boundary {zones} changed the volume (the parts do not add up to what was there): the scene did not change. Repair the mesh or change the zones.',
    de: 'Der Schnitt an der Grenze {zones} hat das Volumen verändert (die Teile ergeben nicht das Vorherige): Die Szene wurde nicht geändert. Repariere das Netz oder ändere die Zonen.',
    fr: 'La coupe de la frontière {zones} a changé le volume (les parties ne font pas le total d’avant) : la scène n’a pas changé. Répare le maillage ou modifie les zones.',
    hi: 'सीमा {zones} पर कट ने आयतन बदल दिया (भागों का योग पहले जितना नहीं): दृश्य नहीं बदला। मेश ठीक करें या ज़ोन बदलें।',
    zh: '边界 {zones} 的切割改变了体积(各部分之和与原来不符):场景未更改。请修复网格或更改区域。',
  },
  'engineError.ZONES_CUT_FAILED.empty': {
    es: 'Al cortar, la zona {zones} quedó sin cuerpo propio (el plano no la separa): la escena no cambió. Únela con su vecina o cambia las zonas.',
    en: 'When cutting, zone {zones} was left without a body of its own (the plane does not separate it): the scene did not change. Merge it with its neighbor or change the zones.',
    de: 'Beim Schneiden blieb die Zone {zones} ohne eigenen Körper (die Ebene trennt sie nicht ab): Die Szene wurde nicht geändert. Vereine sie mit ihrer Nachbarzone oder ändere die Zonen.',
    fr: 'À la coupe, la zone {zones} est restée sans corps propre (le plan ne la sépare pas) : la scène n’a pas changé. Fusionne-la avec sa voisine ou modifie les zones.',
    hi: 'काटते समय ज़ोन {zones} का अपना कोई हिस्सा नहीं बना (तल उसे अलग नहीं करता): दृश्य नहीं बदला। उसे पड़ोसी ज़ोन से मिलाएँ या ज़ोन बदलें।',
    zh: '切割时区域 {zones} 没有得到自己的实体(平面无法将其分开):场景未更改。请将其与相邻区域合并或更改区域。',
  },
  'engineError.ZONES_CUT_FAILED.total': {
    es: 'Las piezas cortadas no suman el volumen del objeto original: la escena no cambió. Repara la malla (puede tener caras que se cruzan) y vuelve a dividir.',
    en: 'The cut pieces do not add up to the volume of the original object: the scene did not change. Repair the mesh (it may have crossing faces) and split again.',
    de: 'Die geschnittenen Teile ergeben nicht das Volumen des ursprünglichen Objekts: Die Szene wurde nicht geändert. Repariere das Netz (es kann sich kreuzende Flächen haben) und teile erneut.',
    fr: 'Les pièces coupées ne font pas le volume de l’objet d’origine : la scène n’a pas changé. Répare le maillage (il peut avoir des faces qui se croisent) et redivise.',
    hi: 'कटे हुए टुकड़ों का आयतन मूल वस्तु के बराबर नहीं: दृश्य नहीं बदला। मेश ठीक करें (उसमें एक-दूसरे को काटते फलक हो सकते हैं) और फिर से बाँटें।',
    zh: '切出的零件体积之和与原对象不符:场景未更改。请修复网格(可能有相交的面)后重新分割。',
  },
  'engineError.ZONES_CUT_FAILED.open': {
    es: 'La pieza de la zona {zones} salió abierta (tiene aristas sin pareja): la escena no cambió. Repara la malla o cambia las zonas.',
    en: 'The piece of zone {zones} came out open (it has unpaired edges): the scene did not change. Repair the mesh or change the zones.',
    de: 'Das Teil der Zone {zones} ist offen (es hat Kanten ohne Gegenstück): Die Szene wurde nicht geändert. Repariere das Netz oder ändere die Zonen.',
    fr: 'La pièce de la zone {zones} est sortie ouverte (elle a des arêtes sans paire) : la scène n’a pas changé. Répare le maillage ou modifie les zones.',
    hi: 'ज़ोन {zones} का टुकड़ा खुला निकला (उसमें बिना जोड़ी वाले किनारे हैं): दृश्य नहीं बदला। मेश ठीक करें या ज़ोन बदलें।',
    zh: '区域 {zones} 的零件不封闭(有未配对的边):场景未更改。请修复网格或更改区域。',
  },
  'engineError.ZONES_CUT_FAILED.unexpected': {
    es: 'El corte por zonas se detuvo por un error inesperado del motor: la escena no cambió. Repara la malla o cambia las zonas y vuelve a intentarlo.',
    en: 'The zone split stopped on an unexpected engine error: the scene did not change. Repair the mesh or change the zones and try again.',
    de: 'Das Teilen nach Zonen wurde durch einen unerwarteten Fehler der Engine abgebrochen: Die Szene wurde nicht geändert. Repariere das Netz oder ändere die Zonen und versuche es erneut.',
    fr: 'Le découpage par zones s’est arrêté sur une erreur inattendue du moteur : la scène n’a pas changé. Répare le maillage ou modifie les zones et réessaie.',
    hi: 'ज़ोन से विभाजन इंजन की एक अनपेक्षित त्रुटि से रुक गया: दृश्य नहीं बदला। मेश ठीक करें या ज़ोन बदलें और फिर से कोशिश करें।',
    zh: '按区域分割因引擎的意外错误而停止:场景未更改。请修复网格或更改区域后重试。',
  },
  'engineWarning.ZONES_PIECE_MERGED': {
    es: 'La pieza de la zona «{zone}» quedaba bajo {minFragmentMm3} mm³: no se separó y va con la zona «{into}».',
    en: 'The piece of zone “{zone}” was below {minFragmentMm3} mm³: it was not separated and stays with zone “{into}”.',
    de: 'Das Stück der Zone „{zone}“ lag unter {minFragmentMm3} mm³: Es wurde nicht abgetrennt und bleibt bei der Zone „{into}“.',
    fr: 'La pièce de la zone « {zone} » était sous {minFragmentMm3} mm³ : elle n’a pas été séparée et reste avec la zone « {into} ».',
    hi: 'ज़ोन “{zone}” का टुकड़ा {minFragmentMm3} mm³ से छोटा था: उसे अलग नहीं किया गया और वह ज़ोन “{into}” के साथ रहता है।',
    zh: '区域“{zone}”的部件小于 {minFragmentMm3} mm³:未被分离,留在区域“{into}”中。',
  },
  'engineWarning.ZONES_PIECES_REPAIRED': {
    es: 'Piezas reparadas tras el corte: {count} (zonas {zones}). Salieron con pellizcos o abiertas; ahora están cerradas y su volumen cambió menos de 1 %.',
    en: 'Pieces repaired after the cut: {count} (zones {zones}). They came out pinched or open; they are now closed and their volume changed by less than 1%.',
    de: 'Nach dem Schnitt reparierte Teile: {count} (Zonen {zones}). Sie waren eingeklemmt oder offen; jetzt sind sie geschlossen und ihr Volumen hat sich um weniger als 1 % geändert.',
    fr: 'Pièces réparées après la coupe : {count} (zones {zones}). Elles étaient pincées ou ouvertes ; elles sont maintenant fermées et leur volume a changé de moins de 1 %.',
    hi: 'कट के बाद ठीक किए गए टुकड़े: {count} (ज़ोन {zones})। वे चिपके किनारों वाले या खुले निकले थे; अब वे बंद हैं और उनका आयतन 1% से कम बदला।',
    zh: '切割后已修复的零件:{count} 个(区域 {zones})。它们切出时有挤压边或不封闭;现在已封闭,体积变化小于 1%。',
  },
  'engineWarning.ZONES_PIECE_PINCHED': {
    es: 'La pieza de la zona «{zone}» cierra, pero conserva pellizcos que no se pudieron reparar (aristas donde se tocan dos superficies: {edges}). Revísala con «Reparar malla» antes de imprimir.',
    en: 'The piece of zone “{zone}” is closed but keeps pinches that could not be repaired (edges where two surfaces touch: {edges}). Check it with “Repair mesh” before printing.',
    de: 'Das Teil der Zone „{zone}“ ist geschlossen, hat aber Einklemmungen, die nicht repariert werden konnten (Kanten, an denen sich zwei Flächen berühren: {edges}). Prüfe es vor dem Drucken mit „Netz reparieren“.',
    fr: 'La pièce de la zone « {zone} » est fermée mais garde des pincements qui n’ont pas pu être réparés (arêtes où deux surfaces se touchent : {edges}). Vérifie-la avec « Réparer le maillage » avant d’imprimer.',
    hi: 'ज़ोन “{zone}” का टुकड़ा बंद है, पर उसमें चिपके किनारे बचे हैं जिन्हें ठीक नहीं किया जा सका (किनारे जहाँ दो सतहें छूती हैं: {edges})। छापने से पहले “मेश ठीक करें” से जाँचें।',
    zh: '区域“{zone}”的零件已封闭,但仍有无法修复的挤压边(两个表面相接的边:{edges})。打印前请用“修复网格”检查。',
  },
  'object.name.zone': { es: 'Zona {n}', en: 'Zone {n}', de: 'Zone {n}', fr: 'Zone {n}', hi: 'ज़ोन {n}', zh: '区域 {n}' },
} as const satisfies Record<string, Row>;
