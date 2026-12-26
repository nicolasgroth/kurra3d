/**
 * @file src/i18n/locales/repair.ts
 * @description Textos de "Reparar malla" en los 6 idiomas: acción, resultado, diagnóstico del panel de
 * análisis y avisos y errores del motor relacionados (cierre de malla, agujeros que quedan, pared no
 * medida, ahuecado sin cavidad, división de modelos pesados). Cada clave lleva [es, en, de, fr, hi, zh].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const REPAIR_TABLE = {
  'repair.action': ['Reparar malla', 'Repair mesh', 'Netz reparieren', 'Réparer le maillage', 'मेश ठीक करें', '修复网格'],
  'repair.actionTip': [
    'Cierra agujeros, quita caras duplicadas o degeneradas y orienta las normales para que la malla sea un sólido imprimible',
    'Closes holes, removes duplicate or degenerate faces and orients normals so the mesh becomes a printable solid',
    'Schließt Löcher, entfernt doppelte oder entartete Flächen und richtet Normalen aus, damit das Netz ein druckbarer Körper wird',
    'Ferme les trous, supprime les faces dupliquées ou dégénérées et oriente les normales pour obtenir un solide imprimable',
    'छेद बंद करता है, दोहरे या खराब फलक हटाता है और नॉर्मल सही करता है ताकि मेश प्रिंट योग्य ठोस बने',
    '封闭孔洞、删除重复或退化面并统一法线方向，使网格成为可打印的实体',
  ],
  // La reparación ya se probó con esta malla y no la cerró: se dice en vez de volver a ofrecerla.
  'repair.leftOpen': [
    'Esta malla no es un sólido cerrado y «Reparar malla» no pudo cerrarla: quedó como estaba. Corrígela en un editor de mallas y vuelve a importarla.',
    'This mesh is not a closed solid and “Repair mesh” could not close it: it was left as it was. Fix it in a mesh editor and import it again.',
    'Dieses Netz ist kein geschlossener Körper und „Netz reparieren“ konnte es nicht schließen: Es blieb unverändert. Korrigiere es in einem Netz-Editor und importiere es erneut.',
    'Ce maillage n’est pas un solide fermé et « Réparer le maillage » n’a pas pu le fermer : il est resté tel quel. Corrigez-le dans un éditeur de maillage, puis réimportez-le.',
    'यह मेश बंद ठोस नहीं है और “मेश ठीक करें” इसे बंद नहीं कर सका: यह जैसा था वैसा ही है। इसे किसी मेश एडिटर में ठीक करके फिर से आयात करें।',
    '该网格不是封闭实体，“修复网格”也无法将其封闭：网格保持原样。请在网格编辑器中修正后重新导入。',
  ],
  // Motivo por el que el motor rechazó una malla: va entre paréntesis en `engineError.MESH_INVALID`.
  'meshCause.open': ['tiene bordes abiertos o aristas mal unidas', 'it has open edges or badly joined edges', 'es hat offene oder falsch verbundene Kanten', 'il a des bords ouverts ou des arêtes mal reliées', 'इसमें खुले या गलत जुड़े किनारे हैं', '存在开放边或连接错误的边'],
  'meshCause.badVertex': ['tiene vértices con coordenadas no válidas', 'it has vertices with invalid coordinates', 'es hat Eckpunkte mit ungültigen Koordinaten', 'il a des sommets aux coordonnées non valides', 'इसमें अमान्य निर्देशांक वाले शीर्ष हैं', '存在坐标无效的顶点'],
  'meshCause.badIndex': ['tiene caras que apuntan a vértices que no existen', 'it has faces pointing to vertices that do not exist', 'es hat Flächen, die auf nicht vorhandene Eckpunkte verweisen', 'il a des faces qui renvoient à des sommets inexistants', 'इसमें ऐसे फलक हैं जो अनुपस्थित शीर्षों की ओर इशारा करते हैं', '存在指向不存在顶点的面'],
  'engineError.MESH_INVALID.tooLarge': [
    'El resultado es demasiado grande para el motor geométrico: simplifica las piezas y vuelve a intentarlo.',
    'The result is too large for the geometry engine: simplify the parts and try again.',
    'Das Ergebnis ist zu groß für die Geometrie-Engine: Vereinfache die Teile und versuche es erneut.',
    'Le résultat est trop volumineux pour le moteur géométrique : simplifiez les pièces et réessayez.',
    'परिणाम ज्यामिति इंजन के लिए बहुत बड़ा है: हिस्सों को सरल करें और फिर से प्रयास करें।',
    '结果对几何引擎来说过大：请简化零件后重试。',
  ],
  // El motor dio otro motivo: se omite, porque viene en inglés.
  'engineError.MESH_INVALID.other': [
    'La malla no es un sólido cerrado válido: usa «Reparar malla».',
    'The mesh is not a valid closed solid: use “Repair mesh”.',
    'Das Netz ist kein gültiger geschlossener Körper: nutze „Netz reparieren“.',
    'Le maillage n’est pas un solide fermé valide : utilisez « Réparer le maillage ».',
    'मेश एक मान्य बंद ठोस नहीं है: “मेश ठीक करें” इस्तेमाल करें।',
    '网格不是有效的封闭实体：请使用“修复网格”。',
  ],
  'toast.repairDone': ['Malla reparada: {summary}', 'Mesh repaired: {summary}', 'Netz repariert: {summary}', 'Maillage réparé : {summary}', 'मेश ठीक हुआ: {summary}', '网格已修复：{summary}'],
  'toast.repairNothing': [
    'La malla ya era un sólido cerrado: no hubo nada que reparar.',
    'The mesh was already a closed solid: nothing to repair.',
    'Das Netz war bereits ein geschlossener Körper: nichts zu reparieren.',
    'Le maillage était déjà un solide fermé : rien à réparer.',
    'मेश पहले से बंद ठोस था: ठीक करने को कुछ नहीं।',
    '网格已是封闭实体：无需修复。',
  ],
  'repair.part.holes': ['{count} {count?agujero cerrado|agujeros cerrados}', '{count} {count?hole|holes} closed', '{count} {count?Loch|Löcher} geschlossen', '{count} {count?trou fermé|trous fermés}', '{count} छेद बंद', '封闭 {count} 个孔'],
  'repair.part.faces': ['{count} {count?cara duplicada o degenerada quitada|caras duplicadas o degeneradas quitadas}', '{count} duplicate or degenerate {count?face|faces} removed', '{count} doppelte oder entartete {count?Fläche|Flächen} entfernt', '{count} {count?face dupliquée ou dégénérée supprimée|faces dupliquées ou dégénérées supprimées}', '{count} दोहरे या खराब फलक हटाए', '删除 {count} 个重复或退化面'],
  'repair.part.looseFaces': ['{count} {count?cara suelta o pegada a su reverso quitada|caras sueltas o pegadas a su reverso quitadas}', '{count} {count?face|faces} removed that {count?was|were} loose or stuck to {count?its|their} reverse', '{count} lose oder mit der Rückseite verklebte {count?Fläche|Flächen} entfernt', '{count} {count?face isolée ou collée à son envers supprimée|faces isolées ou collées à leur envers supprimées}', '{count} अलग पड़े या अपनी उलटी सतह से चिपके फलक हटाए', '删除 {count} 个孤立或与其反面重合的面'],
  'repair.part.flipped': ['{count} {count?cara reorientada|caras reorientadas}', '{count} {count?face|faces} reoriented', '{count} {count?Fläche|Flächen} neu ausgerichtet', '{count} {count?face réorientée|faces réorientées}', '{count} फलक पलटे', '重新定向 {count} 个面'],
  'repair.part.shellsFlipped': ['{count} {count?parte dada vuelta|partes dadas vuelta}', '{count} {count?part|parts} turned right side out', '{count} {count?Teil|Teile} umgedreht', '{count} {count?partie retournée|parties retournées}', '{count} हिस्से पलटे', '翻转 {count} 个部分'],
  'repair.part.unverified': ['{count} {count?parte quedó|partes quedaron} con la orientación sin verificar', '{count} {count?part was|parts were} left with orientation unchecked', '{count} {count?Teil|Teile} mit ungeprüfter Ausrichtung', '{count} {count?partie laissée|parties laissées} sans vérifier l’orientation', '{count} हिस्सों की दिशा जाँची नहीं गई', '{count} 个部分的朝向未检查'],
  'toast.repairNothingUnverified': [
    'La malla ya era un sólido cerrado, pero {count} {count?parte quedó|partes quedaron} con la orientación sin verificar: son demasiadas para revisarlas todas.',
    'The mesh was already a closed solid, but {count} {count?part was|parts were} left with orientation unchecked: too many to check them all.',
    'Das Netz war bereits ein geschlossener Körper, aber bei {count} {count?Teil|Teilen} blieb die Ausrichtung ungeprüft: zu viele, um alle zu prüfen.',
    'Le maillage était déjà un solide fermé, mais l’orientation de {count} {count?partie|parties} n’a pas été vérifiée : trop nombreuses pour toutes les vérifier.',
    'मेश पहले से बंद ठोस था, पर {count} हिस्सों की दिशा नहीं जाँची गई: सब जाँचने के लिए बहुत ज़्यादा हैं।',
    '网格已是封闭实体，但有 {count} 个部分的朝向未检查：数量太多，无法全部检查。',
  ],
  'repair.part.nonManifold': ['{count} {count?arista con más de dos caras resuelta|aristas con más de dos caras resueltas}', '{count} {count?edge|edges} with more than two faces resolved', '{count} {count?Kante|Kanten} mit mehr als zwei Flächen gelöst', '{count} arêtes à plus de deux faces résolues', 'दो से अधिक फलकों वाले {count} किनारे सुलझाए', '处理 {count} 条多于两面的边'],
  'repair.part.splitVertices': ['{count} {count?vértice compartido separado|vértices compartidos separados}', '{count} shared {count?vertex|vertices} separated', '{count} {count?gemeinsamer Eckpunkt|gemeinsame Eckpunkte} getrennt', '{count} {count?sommet partagé séparé|sommets partagés séparés}', '{count} साझा शीर्ष अलग किए गए', '分离 {count} 个共用顶点'],
  'repair.part.droppedFaces': ['{count} {count?cara sobrante quitada|caras sobrantes quitadas}', '{count} surplus {count?face|faces} removed', '{count} {count?überzählige Fläche|überzählige Flächen} entfernt', '{count} {count?face en trop supprimée|faces en trop supprimées}', '{count} अतिरिक्त फलक हटाए गए', '移除 {count} 个多余面'],
  'repair.part.shells': ['{count} {count?astilla quitada|astillas quitadas}', '{count} {count?sliver|slivers} removed', '{count} {count?Splitter|Splitter} entfernt', '{count} {count?éclat supprimé|éclats supprimés}', '{count} छोटे टुकड़े हटाए', '删除 {count} 个碎片'],
  'repair.part.welded': ['vértices sueltos soldados', 'loose vertices welded', 'lose Eckpunkte verschweißt', 'sommets libres soudés', 'ढीले शीर्ष जोड़े', '焊接松散顶点'],
  'repair.part.tinyRemoved': ['{count} {count?cuerpo suelto diminuto quitado|cuerpos sueltos diminutos quitados}', '{count} tiny loose {count?body|bodies} removed', '{count} {count?winziger loser Körper|winzige lose Körper} entfernt', '{count} {count?minuscule corps isolé supprimé|minuscules corps isolés supprimés}', '{count} बहुत छोटे अलग टुकड़े हटाए', '删除 {count} 个微小游离体'],
  'repair.tiny.action': ['Quitar diminutos', 'Remove tiny bodies', 'Winzige entfernen', 'Supprimer les minuscules', 'छोटे टुकड़े हटाएँ', '删除微小体'],
  'repair.tiny.actionTip': [
    'Quita las partes sueltas cuyo lado mayor mide menos del 1 % del de la parte más grande. Se puede deshacer.',
    'Removes loose parts whose largest side is under 1 % of the largest part’s. Can be undone.',
    'Entfernt lose Teile, deren längste Seite unter 1 % der des größten Teils liegt. Lässt sich rückgängig machen.',
    'Supprime les parties isolées dont le plus grand côté mesure moins de 1 % de celui de la plus grande partie. Annulable.',
    'वे अलग हिस्से हटाता है जिनकी सबसे लंबी भुजा सबसे बड़े हिस्से की 1 % से कम है। पूर्ववत किया जा सकता है।',
    '删除最长边小于最大部分最长边 1 % 的游离部分。可撤销。',
  ],
  'repair.diag.title': ['Malla', 'Mesh', 'Netz', 'Maillage', 'मेश', '网格'],
  'repair.diag.closed': ['Sólido cerrado', 'Closed solid', 'Geschlossener Körper', 'Solide fermé', 'बंद ठोस', '封闭实体'],
  'repair.diag.open': [
    '{edges} {edges?borde abierto|bordes abiertos} en {holes} {holes?agujero|agujeros} (el mayor de {sizeMm} mm), resaltados en el visor',
    '{edges} open {edges?edge|edges} in {holes} {holes?hole|holes} (largest {sizeMm} mm), highlighted in the viewport',
    '{edges} {edges?offene Kante|offene Kanten} in {holes} {holes?Loch|Löchern} (größtes {sizeMm} mm), im Ansichtsfenster markiert',
    '{edges} {edges?arête ouverte|arêtes ouvertes} dans {holes} {holes?trou|trous} (le plus grand {sizeMm} mm), surlignées dans la vue',
    '{holes} छेदों में {edges} खुले किनारे (सबसे बड़ा {sizeMm} mm), दृश्य में चिह्नित',
    '{holes} 个孔中有 {edges} 条开放边（最大 {sizeMm} mm），已在视图中高亮',
  ],
  'repair.diag.nonManifold': ['{count} {count?arista con más de dos caras|aristas con más de dos caras}', '{count} {count?edge|edges} with more than two faces', '{count} {count?Kante|Kanten} mit mehr als zwei Flächen', '{count} {count?arête à plus de deux faces|arêtes à plus de deux faces}', 'दो से अधिक फलकों वाले {count} किनारे', '{count} 条多于两面的边'],
  'repair.diag.faces': ['{count} {count?cara duplicada o degenerada|caras duplicadas o degeneradas}', '{count} duplicate or degenerate {count?face|faces}', '{count} doppelte oder entartete {count?Fläche|Flächen}', '{count} {count?face dupliquée ou dégénérée|faces dupliquées ou dégénérées}', '{count} दोहरे या खराब फलक', '{count} 个重复或退化面'],
  'repair.diag.orientation': ['Normales incoherentes o invertidas', 'Inconsistent or inverted normals', 'Uneinheitliche oder umgekehrte Normalen', 'Normales incohérentes ou inversées', 'असंगत या उलटे नॉर्मल', '法线不一致或反向'],
  'repair.diag.unverified': ['Orientación sin verificar en {count} {count?parte|partes}: son demasiadas para revisarlas todas', 'Orientation not checked on {count} {count?part|parts}: too many to check them all', 'Ausrichtung bei {count} {count?Teil|Teilen} nicht geprüft: zu viele, um alle zu prüfen', 'Orientation non vérifiée sur {count} {count?partie|parties} : trop nombreuses pour toutes les vérifier', '{count} हिस्सों की दिशा नहीं जाँची गई: सब जाँचने के लिए बहुत ज़्यादा हैं', '{count} 个部分的朝向未检查：数量太多，无法全部检查'],
  'repair.diag.tiny': ['{count} {count?cuerpo suelto diminuto|cuerpos sueltos diminutos}', '{count} tiny loose {count?body|bodies}', '{count} {count?winziger loser Körper|winzige lose Körper}', '{count} {count?minuscule corps isolé|minuscules corps isolés}', '{count} बहुत छोटे अलग टुकड़े', '{count} 个微小游离体'],

  'engineError.MESH_REPAIR_FAILED': [
    'La reparación no logró un sólido cerrado: {holes?queda|quedan} {holes} {holes?agujero|agujeros} ({boundary} {boundary?borde abierto|bordes abiertos}, el mayor de {sizeMm} mm) y {nonManifold} {nonManifold?arista|aristas} con más de dos caras. Revisa el modelo en tu editor.',
    'Repair could not produce a closed solid: {holes} {holes?hole remains|holes remain} ({boundary} open {boundary?edge|edges}, largest {sizeMm} mm) and {nonManifold} {nonManifold?edge|edges} with more than two faces. Check the model in your editor.',
    'Die Reparatur ergab keinen geschlossenen Körper: {holes} {holes?Loch bleibt|Löcher bleiben} ({boundary} {boundary?offene Kante|offene Kanten}, größtes {sizeMm} mm) und {nonManifold} {nonManifold?Kante|Kanten} mit mehr als zwei Flächen. Prüfe das Modell im Editor.',
    'La réparation n’a pas produit de solide fermé : il reste {holes} {holes?trou|trous} ({boundary} {boundary?arête ouverte|arêtes ouvertes}, le plus grand {sizeMm} mm) et {nonManifold} {nonManifold?arête|arêtes} à plus de deux faces. Vérifiez le modèle dans votre éditeur.',
    'मरम्मत से बंद ठोस नहीं बना: {holes} छेद बचे ({boundary} खुले किनारे, सबसे बड़ा {sizeMm} mm) और दो से अधिक फलकों वाले {nonManifold} किनारे। मॉडल को अपने एडिटर में जाँचें।',
    '修复未能得到封闭实体：仍有 {holes} 个孔（{boundary} 条开放边，最大 {sizeMm} mm）和 {nonManifold} 条多于两面的边。请在编辑器中检查模型。',
  ],
  'engineError.MESH_REPAIR_EMPTY': [
    'Reparar habría quitado todas las partes del modelo (son restos sin volumen o abiertos que no se pueden cerrar): la malla queda como estaba. Revisa el modelo en tu editor.',
    'Repair would have removed every part of the model (they are open or zero-volume leftovers that cannot be closed): the mesh was left as it was. Check the model in your editor.',
    'Die Reparatur hätte alle Teile des Modells entfernt (offene oder volumenlose Reste, die sich nicht schließen lassen): das Netz bleibt unverändert. Prüfe das Modell im Editor.',
    'La réparation aurait supprimé toutes les parties du modèle (des restes ouverts ou sans volume impossibles à fermer) : le maillage reste tel quel. Vérifiez le modèle dans votre éditeur.',
    'मरम्मत मॉडल के सभी हिस्से हटा देती (ये खुले या बिना आयतन वाले टुकड़े हैं जिन्हें बंद नहीं किया जा सकता): मेश जैसा था वैसा ही है। मॉडल को अपने एडिटर में जाँचें।',
    '修复会删除模型的所有部分（它们是无法封闭的开放或零体积残片）：网格保持不变。请在编辑器中检查模型。',
  ],
  'engineError.HOLLOW_NO_CAVITY': [
    'Con una pared de {thickness} mm no queda cavidad interior: la pieza es más delgada que dos paredes en todas partes. Prueba con una pared menor.',
    'A {thickness} mm wall leaves no inner cavity: the part is thinner than two walls everywhere. Try a thinner wall.',
    'Eine Wand von {thickness} mm lässt keinen Innenraum: das Teil ist überall dünner als zwei Wände. Versuche eine dünnere Wand.',
    'Une paroi de {thickness} mm ne laisse aucune cavité intérieure : la pièce est partout plus fine que deux parois. Essayez une paroi plus fine.',
    '{thickness} mm की दीवार से अंदर कोई खाली जगह नहीं बचती: भाग हर जगह दो दीवारों से पतला है। पतली दीवार आज़माएँ।',
    '{thickness} mm 的壁厚不会留下内部空腔：零件各处都比两层壁薄。请尝试更薄的壁厚。',
  ],
  'engineWarning.MESH_WELDED_IMPLICITLY': [
    'La malla tenía {edges} {edges?defecto|defectos} de cierre (bordes abiertos, aristas con más de dos caras o caras colapsadas) que el motor corrigió soldando vértices cercanos (hasta {tol} mm). Usa «Reparar malla» para dejarla corregida.',
    'The mesh had {edges} closure {edges?defect|defects} (open edges, edges with more than two faces or collapsed faces) that the engine fixed by welding nearby vertices (up to {tol} mm). Use “Repair mesh” to keep it fixed.',
    'Das Netz hatte {edges} Schließfehler (offene Kanten, Kanten mit mehr als zwei Flächen oder kollabierte Flächen), {edges?den|die} die Engine durch Verschweißen naher Eckpunkte (bis {tol} mm) behob. Nutze „Netz reparieren“, um es dauerhaft zu korrigieren.',
    'Le maillage avait {edges} {edges?défaut|défauts} de fermeture (arêtes ouvertes, arêtes à plus de deux faces ou faces effondrées) corrigés par le moteur en soudant des sommets proches (jusqu’à {tol} mm). Utilisez « Réparer le maillage » pour le corriger durablement.',
    'मेश में {edges} बंद होने की खामियाँ थीं (खुले किनारे, दो से अधिक फलकों वाले किनारे या ढहे फलक) जिन्हें इंजन ने पास के शीर्ष ({tol} mm तक) जोड़कर ठीक किया। स्थायी रूप से ठीक करने के लिए “मेश ठीक करें” चुनें।',
    '网格有 {edges} 处闭合缺陷（开放边、多于两面的边或塌陷面），引擎已通过焊接邻近顶点（最多 {tol} mm）修正。使用“修复网格”可永久修正。',
  ],
  'engineWarning.REPAIR_HOLES_LEFT': [
    '{count?Quedó|Quedaron} {count} {count?agujero|agujeros} sin cerrar ({count?de|el mayor de} {sizeMm} mm): revisa el modelo.',
    '{count} {count?hole was|holes were} left open ({count?|largest }{sizeMm} mm): check the model.',
    '{count} {count?Loch blieb|Löcher blieben} offen ({count?|größtes }{sizeMm} mm): prüfe das Modell.',
    '{count} {count?trou est resté ouvert|trous sont restés ouverts} ({count?|le plus grand }{sizeMm} mm) : vérifiez le modèle.',
    '{count} छेद खुले रह गए (सबसे बड़ा {sizeMm} mm): मॉडल जाँचें।',
    '仍有 {count} 个孔未封闭（最大 {sizeMm} mm）：请检查模型。',
  ],
  'engineWarning.REPAIR_LARGE_HOLES_FILLED': [
    'Se {count?cerró|cerraron} {count} {count?agujero grande|agujeros grandes} ({count?de|el mayor de} {sizeMm} mm) con una tapa: revisa que la forma sea la esperada.',
    '{count} {count?large hole|large holes} ({count?|largest }{sizeMm} mm) {count?was|were} closed with a cap: check the shape is what you expect.',
    '{count} {count?großes Loch|große Löcher} ({count?|größtes }{sizeMm} mm) {count?wurde|wurden} mit einem Deckel geschlossen: prüfe die Form.',
    '{count} {count?grand trou|grands trous} ({count?|le plus grand }{sizeMm} mm) {count?a été fermé|ont été fermés} par un capuchon : vérifiez la forme.',
    '{count} बड़े छेद (सबसे बड़ा {sizeMm} mm) ढक्कन से बंद किए गए: आकार जाँचें।',
    '已用封盖封闭 {count} 个大孔（最大 {sizeMm} mm）：请检查形状是否符合预期。',
  ],
  'engineWarning.REPAIR_VOLUME_CHANGED': [
    'Reparar cambió el volumen de la malla en {pct} % (de {beforeMm3} a {afterMm3} mm³) aunque ya era un sólido cerrado: revisa que no falten partes.',
    'Repair changed the mesh volume by {pct} % (from {beforeMm3} to {afterMm3} mm³) although it was already a closed solid: check that no parts are missing.',
    'Die Reparatur hat das Volumen um {pct} % geändert (von {beforeMm3} auf {afterMm3} mm³), obwohl das Netz schon geschlossen war: prüfe, ob Teile fehlen.',
    'La réparation a modifié le volume de {pct} % (de {beforeMm3} à {afterMm3} mm³) alors que le maillage était déjà fermé : vérifiez qu’aucune partie ne manque.',
    'मेश पहले से बंद ठोस था, फिर भी मरम्मत ने आयतन {pct} % बदला ({beforeMm3} से {afterMm3} mm³): जाँचें कि कोई हिस्सा गायब न हो।',
    '网格原本已是封闭实体，修复仍使体积变化了 {pct} %（从 {beforeMm3} 到 {afterMm3} mm³）：请检查是否缺少部分。',
  ],
  'engineWarning.SPLIT_PART_REPAIRED': [
    'La pieza {code} quedó con la malla abierta al cortar y se reparó antes de entregarla.',
    'Part {code} had an open mesh after cutting and was repaired before delivery.',
    'Teil {code} hatte nach dem Schneiden ein offenes Netz und wurde vor der Ausgabe repariert.',
    'La pièce {code} avait un maillage ouvert après la découpe et a été réparée avant livraison.',
    'काटने के बाद हिस्सा {code} का मेश खुला था और देने से पहले ठीक किया गया।',
    '零件 {code} 切割后网格开放，交付前已修复。',
  ],
  'printWarning.WALL_NOT_MEASURED': [
    'No se pudo medir la pared porque la malla no está cerrada: repárala con «Reparar malla».',
    'The wall could not be measured because the mesh is not closed: repair it with “Repair mesh”.',
    'Die Wand konnte nicht gemessen werden, weil das Netz nicht geschlossen ist: repariere es mit „Netz reparieren“.',
    'La paroi n’a pas pu être mesurée car le maillage n’est pas fermé : réparez-le avec « Réparer le maillage ».',
    'मेश बंद नहीं है इसलिए दीवार नहीं मापी जा सकी: “मेश ठीक करें” से ठीक करें।',
    '网格未封闭，无法测量壁厚：请使用“修复网格”修复。',
  ],
  'hollow.expectedWall': [
    'Pieza grande: con la precisión disponible la pared puede salir de hasta {maxWall} mm (pedido {thickness} mm).',
    'Large part: at the available precision the wall may come out up to {maxWall} mm (requested {thickness} mm).',
    'Großes Teil: bei der verfügbaren Genauigkeit kann die Wand bis zu {maxWall} mm dick werden (gefordert {thickness} mm).',
    'Grande pièce : avec la précision disponible, la paroi peut atteindre {maxWall} mm (demandé {thickness} mm).',
    'बड़ा भाग: उपलब्ध सटीकता पर दीवार {maxWall} mm तक बन सकती है (माँगी {thickness} mm)।',
    '大型零件：在可用精度下壁厚可能达到 {maxWall} mm（要求 {thickness} mm）。',
  ],
  'engineWarning.SPLIT_HEAVY_MESH': [
    'Modelo de {tris} triángulos: dividirlo puede tardar minutos. Simplifícalo antes para acelerar.',
    '{tris}-triangle model: splitting it may take minutes. Simplify it first to speed up.',
    'Modell mit {tris} Dreiecken: das Teilen kann Minuten dauern. Vereinfache es zuerst.',
    'Modèle de {tris} triangles : la division peut prendre des minutes. Simplifiez-le d’abord.',
    '{tris} त्रिभुज वाला मॉडल: बाँटने में मिनट लग सकते हैं। पहले सरल करें।',
    '{tris} 个三角形的模型：分割可能需要数分钟。请先简化以加快速度。',
  ],
} as const satisfies Record<string, Row>;

type RepairKey = keyof typeof REPAIR_TABLE;

const pick = (index: number): Record<RepairKey, string> =>
  Object.fromEntries(Object.entries(REPAIR_TABLE).map(([key, row]) => [key, row[index]])) as Record<RepairKey, string>;

export const REPAIR_ES = pick(0);
export const REPAIR_EN = pick(1);
export const REPAIR_DE = pick(2);
export const REPAIR_FR = pick(3);
export const REPAIR_HI = pick(4);
export const REPAIR_ZH = pick(5);
