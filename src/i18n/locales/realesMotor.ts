/**
 * @file src/i18n/locales/realesMotor.ts
 * @description Textos del lote de modelos reales (motor): escena restaurada desde un 3MF de la app,
 * aviso de unidades dudosas con su reescalado, malla abierta compartida por varias piezas y resultado
 * de simplificar (triángulos y volumen). Cada clave lleva [es, en, de, fr, hi, zh].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const REALES_MOTOR_TABLE = {
  'realesMotor.sceneRestored': [
    'Escena restaurada tal como se exportó desde «{name}»: {count} {count?objeto|objetos} y {groups} {groups?grupo|grupos}.',
    'Scene restored exactly as exported from “{name}”: {count} {count?object|objects} and {groups} {groups?group|groups}.',
    'Szene genau wie aus „{name}“ exportiert wiederhergestellt: {count} {count?Objekt|Objekte} und {groups} {groups?Gruppe|Gruppen}.',
    'Scène restaurée telle qu’exportée depuis « {name} » : {count} {count?objet|objets} et {groups} {groups?groupe|groupes}.',
    '«{name}» से निर्यात की गई दृश्य जैसा था वैसा बहाल: {count} वस्तुएँ और {groups} समूह।',
    '已按「{name}」导出时的原样恢复场景:{count} 个对象、{groups} 个组。',
  ],
  'realesMotor.openMeshShared': [
    'La malla «{name}», usada en {count} {count?pieza|piezas}, está abierta ({edges} {edges?borde suelto|bordes sueltos}).',
    'The mesh “{name}”, used in {count} {count?part|parts}, is open ({edges} loose {edges?edge|edges}).',
    'Das Netz „{name}“, verwendet in {count} {count?Teil|Teilen}, ist offen ({edges} {edges?lose Kante|lose Kanten}).',
    'Le maillage « {name} », utilisé dans {count} {count?pièce|pièces}, est ouvert ({edges} {edges?arête libre|arêtes libres}).',
    'मेश «{name}», जो {count} भागों में उपयोग हुई है, खुली है ({edges} खुले किनारे)।',
    '网格「{name}」被 {count} 个零件使用,且未封闭({edges} 条开放边)。',
  ],
  'engineError.HOLLOW_INEFFECTIVE': [
    'El ahuecado no dejó una cavidad coherente con la pared de {thickness} mm (pared media medida {measured} mm, volumen quitado {removedPct} %), así que la pieza no se modificó. Suele pasar con mallas que se cruzan a sí mismas: prueba «Separar cuerpos» o «Reparar malla» y vuelve a ahuecar, o usa una pared mayor.',
    'Hollowing did not leave a cavity consistent with the {thickness} mm wall (measured mean wall {measured} mm, volume removed {removedPct} %), so the part was not changed. This usually happens with self-intersecting meshes: try “Separate bodies” or “Repair mesh” and hollow again, or use a thicker wall.',
    'Das Aushöhlen ergab keinen zur Wand von {thickness} mm passenden Hohlraum (gemessene mittlere Wand {measured} mm, entferntes Volumen {removedPct} %), daher wurde das Teil nicht verändert. Das passiert meist bei sich selbst schneidenden Netzen: versuche „Körper trennen“ oder „Netz reparieren“ und höhle erneut aus, oder nimm eine dickere Wand.',
    'L’évidement n’a pas laissé de cavité cohérente avec la paroi de {thickness} mm (paroi moyenne mesurée {measured} mm, volume retiré {removedPct} %) ; la pièce n’a donc pas été modifiée. Cela arrive surtout avec des maillages qui s’auto-intersectent : essayez « Séparer les corps » ou « Réparer le maillage » puis évidez à nouveau, ou utilisez une paroi plus épaisse.',
    'खोखला करने से {thickness} mm दीवार के अनुरूप गुहा नहीं बनी (मापी गई औसत दीवार {measured} mm, हटाया गया आयतन {removedPct} %), इसलिए भाग नहीं बदला गया। यह अक्सर ख़ुद को काटती मेश में होता है: «बॉडी अलग करें» या «मेश ठीक करें» आज़माएँ और फिर खोखला करें, या मोटी दीवार लें।',
    '抽壳未形成与 {thickness} mm 壁厚相符的空腔(实测平均壁厚 {measured} mm,去除体积 {removedPct} %),因此零件未被修改。这通常发生在自相交的网格上:请尝试「分离实体」或「修复网格」后再抽壳,或使用更厚的壁。',
  ],
  'engineWarning.HOLLOW_SELF_INTERSECTING': [
    'La malla se cruza a sí misma; la cavidad se calculó sobre la unión de lo que encierra. Revisa la sección antes de imprimir.',
    'The mesh intersects itself; the cavity was computed on the union of what it encloses. Check the section view before printing.',
    'Das Netz schneidet sich selbst; der Hohlraum wurde über die Vereinigung des Umschlossenen berechnet. Prüfe die Schnittansicht vor dem Druck.',
    'Le maillage s’auto-intersecte ; la cavité a été calculée sur l’union de ce qu’il enferme. Vérifiez la vue en coupe avant d’imprimer.',
    'मेश ख़ुद को काटती है; गुहा उसके घेरे हुए हिस्से के संघ पर गणना की गई। प्रिंट से पहले सेक्शन देखें।',
    '网格存在自相交;空腔按其包围区域的并集计算。打印前请检查剖面视图。',
  ],
  'realesMotor.repairAllDone': [
    'Se repararon y cerraron {closed} {closed?malla|mallas} (las usan {pieces} {pieces?pieza|piezas}).',
    '{closed} {closed?mesh was|meshes were} repaired and closed (used by {pieces} {pieces?part|parts}).',
    '{closed} {closed?Netz wurde|Netze wurden} repariert und geschlossen (genutzt von {pieces} {pieces?Teil|Teilen}).',
    '{closed} {closed?maillage réparé et fermé|maillages réparés et fermés} (utilisés par {pieces} {pieces?pièce|pièces}).',
    '{closed} मेश सुधारी और बंद की गईं ({pieces} भाग इन्हें उपयोग करते हैं)।',
    '已修复并封闭 {closed} 个网格({pieces} 个零件使用它们)。',
  ],
  'realesMotor.repairAllPartial': [
    'Se repararon y cerraron {closed} de {total} mallas (las usan {pieces} {pieces?pieza|piezas}). No se pudieron cerrar: {list}; revísalas en el inspector.',
    '{closed} of {total} meshes were repaired and closed (used by {pieces} {pieces?part|parts}). Could not be closed: {list}; check them in the inspector.',
    '{closed} von {total} Netzen wurden repariert und geschlossen (genutzt von {pieces} {pieces?Teil|Teilen}). Nicht schließbar: {list}; prüfe sie im Inspektor.',
    '{closed} maillages sur {total} réparés et fermés (utilisés par {pieces} {pieces?pièce|pièces}). Impossible à fermer : {list} ; vérifiez-les dans l’inspecteur.',
    '{total} में से {closed} मेश सुधारी और बंद की गईं ({pieces} भाग इन्हें उपयोग करते हैं)। बंद नहीं हो सकीं: {list}; इंस्पेक्टर में देखें।',
    '已修复并封闭 {closed}/{total} 个网格({pieces} 个零件使用它们)。无法封闭:{list};请在检查器中查看。',
  ],
  'realesMotor.recoveryPending': [
    'Borrador pendiente: operación en curso',
    'Draft pending: operation in progress',
    'Entwurf ausstehend: Vorgang läuft',
    'Brouillon en attente : opération en cours',
    'ड्राफ़्ट बाकी: कार्य चल रहा है',
    '草稿待保存:操作进行中',
  ],
  'realesMotor.repairAll': ['Reparar todas', 'Repair all', 'Alle reparieren', 'Tout réparer', 'सभी सुधारें', '全部修复'],
  'realesMotor.unitDoubt': [
    '«{name}» mide {size} mm en su lado mayor: puede que el archivo esté en otra unidad.',
    '“{name}” measures {size} mm on its longest side: the file may use another unit.',
    '„{name}“ misst an der längsten Seite {size} mm: Die Datei nutzt vielleicht eine andere Einheit.',
    '« {name} » mesure {size} mm sur son plus grand côté : le fichier utilise peut-être une autre unité.',
    '«{name}» की सबसे लंबी भुजा {size} mm है: फ़ाइल शायद किसी और इकाई में है।',
    '「{name}」最长边为 {size} mm:文件可能使用了其他单位。',
  ],
  'realesMotor.unitScale': ['Escalar ×{factor}', 'Scale ×{factor}', 'Skalieren ×{factor}', 'Mettre à l’échelle ×{factor}', '×{factor} स्केल करें', '缩放 ×{factor}'],
  'realesMotor.unitFit': ['Ajustar a {mm} mm', 'Fit to {mm} mm', 'Auf {mm} mm anpassen', 'Ajuster à {mm} mm', '{mm} mm पर फ़िट करें', '调整为 {mm} mm'],
  'realesMotor.unitRescaled': [
    '«{name}» escalado ×{factor}: ahora mide {size} mm en su lado mayor.',
    '“{name}” scaled ×{factor}: its longest side is now {size} mm.',
    '„{name}“ ×{factor} skaliert: Die längste Seite misst jetzt {size} mm.',
    '« {name} » mis à l’échelle ×{factor} : son plus grand côté mesure maintenant {size} mm.',
    '«{name}» को ×{factor} स्केल किया: अब सबसे लंबी भुजा {size} mm है।',
    '「{name}」已缩放 ×{factor}:最长边现为 {size} mm。',
  ],
  'engineWarning.HOLLOW_SHELLS_MERGED': [
    'La malla traía {count} cáscaras que se solapan sin unir; se unieron antes de ahuecar para que la cavidad quede bien.',
    'The mesh had {count} overlapping shells that were not joined; they were merged before hollowing so the cavity comes out right.',
    'Das Netz hatte {count} sich überlappende, nicht verbundene Hüllen; sie wurden vor dem Aushöhlen vereinigt, damit der Hohlraum stimmt.',
    'Le maillage avait {count} coques qui se chevauchent sans être unies ; elles ont été fusionnées avant l’évidement pour que la cavité soit correcte.',
    'मेश में {count} ओवरलैप होती खोलें थीं जो जुड़ी नहीं थीं; खोखला करने से पहले उन्हें जोड़ा गया ताकि गुहा सही बने।',
    '网格中有 {count} 个相互重叠但未合并的外壳;已在抽壳前合并,以确保空腔正确。',
  ],
  'engineWarning.HOLLOW_POCKETS_FILLED': [
    '{count?Se dejó maciza|Se dejaron macizas} {count} {count?bolsa diminuta|bolsas diminutas} del interior (sin drenaje propio): no alivianan la pieza.',
    '{count} tiny inner {count?pocket was|pockets were} left solid (no drain hole of their own): they would not make the part lighter.',
    '{count} winzige innere {count?Tasche wurde|Taschen wurden} massiv gelassen (ohne eigene Ablauföffnung): sie machen das Teil nicht leichter.',
    '{count} {count?minuscule poche intérieure a été laissée pleine|minuscules poches intérieures ont été laissées pleines} (sans trou de vidange propre) : elles n’allégeraient pas la pièce.',
    'भीतर की {count} बहुत छोटी जेबें ठोस छोड़ी गईं (अपना निकास छेद नहीं): इनसे हिस्सा हल्का नहीं होता।',
    '内部 {count} 个微小空腔已保留为实心(不单独开排液孔):它们不会减轻零件重量。',
  ],
  'engineWarning.HOLLOW_DRAIN_MOVED': [
    '{count} {count?orificio de drenaje se corrió|orificios de drenaje se corrieron} al lado del punto más bajo del hueco, porque ahí cortaría una pata, una columna, un tallo, un cuello o la punta de la pieza: puede quedar un poco de resina en ese punto.',
    '{count} drain {count?hole was|holes were} moved beside the lowest point of the cavity, because there it would cut a leg, column, stem, neck or the tip of the part: a little resin may stay at that point.',
    '{count} {count?Ablauföffnung wurde|Ablauföffnungen wurden} neben den tiefsten Punkt des Hohlraums verschoben, weil sie dort ein Bein, eine Säule, einen Stiel, einen Hals oder die Spitze des Objekts abgetrennt hätte: An dieser Stelle kann etwas Harz zurückbleiben.',
    '{count} {count?trou de vidange a été décalé|trous de vidange ont été décalés} à côté du point le plus bas de la cavité, car il y couperait un pied, une colonne, une tige, un col ou la pointe de la pièce : un peu de résine peut rester à cet endroit.',
    '{count} निकास छेद गुहा के सबसे निचले बिंदु के बगल में रखे गए, क्योंकि वहाँ वे किसी पैर, खंभे, डंडी, गर्दन या भाग की नोक को काट देते: उस बिंदु पर थोड़ा रेज़िन रह सकता है।',
    '{count} 个排液孔已移到空腔最低点旁边,因为在最低点会切断支脚、立柱、杆、颈部或零件的尖端:该处可能残留少量树脂。',
  ],
  'engineWarning.HOLLOW_DRAIN_ABOVE': [
    '{count} {count?orificio de drenaje quedó|orificios de drenaje quedaron} más arriba, hasta {height} mm sobre el punto más bajo del hueco, porque abajo cortaría una pata, una columna, un tallo, un cuello o la punta de la pieza: lo que queda bajo el orificio no se vacía.',
    '{count} drain {count?hole was|holes were} made higher up, up to {height} mm above the lowest point of the cavity, because lower down it would cut a leg, column, stem, neck or the tip of the part: whatever is below the hole does not drain.',
    '{count} {count?Ablauföffnung liegt|Ablauföffnungen liegen} weiter oben, bis zu {height} mm über dem tiefsten Punkt des Hohlraums, weil sie unten ein Bein, eine Säule, einen Stiel, einen Hals oder die Spitze des Objekts abgetrennt hätte: Was unter der Öffnung liegt, läuft nicht ab.',
    '{count} {count?trou de vidange a été placé|trous de vidange ont été placés} plus haut, jusqu’à {height} mm au-dessus du point le plus bas de la cavité, car plus bas il couperait un pied, une colonne, une tige, un col ou la pointe de la pièce : ce qui se trouve sous le trou ne se vide pas.',
    '{count} निकास छेद ऊपर रखे गए, गुहा के सबसे निचले बिंदु से {height} mm तक ऊपर, क्योंकि नीचे वे किसी पैर, खंभे, डंडी, गर्दन या भाग की नोक को काट देते: छेद के नीचे का हिस्सा खाली नहीं होता।',
    '{count} 个排液孔开在较高处,最多高出空腔最低点 {height} mm,因为在更低处会切断支脚、立柱、杆、颈部或零件的尖端:孔以下的部分无法排空。',
  ],
  'engineWarning.HOLLOW_DRAIN_ABOVE.smaller': [
    '{count} {count?orificio de drenaje quedó|orificios de drenaje quedaron} más arriba, hasta {height} mm sobre el punto más bajo del hueco, porque abajo cortaría una pata, una columna, un tallo, un cuello o la punta de la pieza: lo que queda bajo el orificio no se vacía. Para que vaya más abajo, deshaz y prueba con un radio de {maxRadius} mm.',
    '{count} drain {count?hole was|holes were} made higher up, up to {height} mm above the lowest point of the cavity, because lower down it would cut a leg, column, stem, neck or the tip of the part: whatever is below the hole does not drain. To place it lower, undo and try a radius of {maxRadius} mm.',
    '{count} {count?Ablauföffnung liegt|Ablauföffnungen liegen} weiter oben, bis zu {height} mm über dem tiefsten Punkt des Hohlraums, weil sie unten ein Bein, eine Säule, einen Stiel, einen Hals oder die Spitze des Objekts abgetrennt hätte: Was unter der Öffnung liegt, läuft nicht ab. Damit sie tiefer liegt, mach es rückgängig und versuche einen Radius von {maxRadius} mm.',
    '{count} {count?trou de vidange a été placé|trous de vidange ont été placés} plus haut, jusqu’à {height} mm au-dessus du point le plus bas de la cavité, car plus bas il couperait un pied, une colonne, une tige, un col ou la pointe de la pièce : ce qui se trouve sous le trou ne se vide pas. Pour le placer plus bas, annulez et essayez un rayon de {maxRadius} mm.',
    '{count} निकास छेद ऊपर रखे गए, गुहा के सबसे निचले बिंदु से {height} mm तक ऊपर, क्योंकि नीचे वे किसी पैर, खंभे, डंडी, गर्दन या भाग की नोक को काट देते: छेद के नीचे का हिस्सा खाली नहीं होता। उसे और नीचे रखने के लिए पूर्ववत करें और {maxRadius} mm की त्रिज्या आज़माएँ।',
    '{count} 个排液孔开在较高处,最多高出空腔最低点 {height} mm,因为在更低处会切断支脚、立柱、杆、颈部或零件的尖端:孔以下的部分无法排空。要开得更低,请撤销后尝试 {maxRadius} mm 的半径。',
  ],
  'engineWarning.HOLLOW_DRAIN_ABOVE.none': [
    '{count} {count?orificio de drenaje quedó|orificios de drenaje quedaron} más arriba, hasta {height} mm sobre el punto más bajo del hueco, porque abajo cortaría una pata, una columna, un tallo, un cuello o la punta de la pieza: lo que queda bajo el orificio no se vacía. Con un radio menor, desde {minRadius} mm, tampoco cabe más abajo.',
    '{count} drain {count?hole was|holes were} made higher up, up to {height} mm above the lowest point of the cavity, because lower down it would cut a leg, column, stem, neck or the tip of the part: whatever is below the hole does not drain. A smaller radius, down to {minRadius} mm, does not fit lower down either.',
    '{count} {count?Ablauföffnung liegt|Ablauföffnungen liegen} weiter oben, bis zu {height} mm über dem tiefsten Punkt des Hohlraums, weil sie unten ein Bein, eine Säule, einen Stiel, einen Hals oder die Spitze des Objekts abgetrennt hätte: Was unter der Öffnung liegt, läuft nicht ab. Auch mit kleinerem Radius, bis hinab zu {minRadius} mm, passt sie weiter unten nicht.',
    '{count} {count?trou de vidange a été placé|trous de vidange ont été placés} plus haut, jusqu’à {height} mm au-dessus du point le plus bas de la cavité, car plus bas il couperait un pied, une colonne, une tige, un col ou la pointe de la pièce : ce qui se trouve sous le trou ne se vide pas. Un rayon plus petit, jusqu’à {minRadius} mm, ne tient pas plus bas non plus.',
    '{count} निकास छेद ऊपर रखे गए, गुहा के सबसे निचले बिंदु से {height} mm तक ऊपर, क्योंकि नीचे वे किसी पैर, खंभे, डंडी, गर्दन या भाग की नोक को काट देते: छेद के नीचे का हिस्सा खाली नहीं होता। {minRadius} mm तक की छोटी त्रिज्या भी नीचे नहीं समाती।',
    '{count} 个排液孔开在较高处,最多高出空腔最低点 {height} mm,因为在更低处会切断支脚、立柱、杆、颈部或零件的尖端:孔以下的部分无法排空。半径减小到 {minRadius} mm 也无法开在更低处。',
  ],
  'engineWarning.HOLLOW_DRAIN_SKIPPED': [
    '{count} {count?hueco quedó|huecos quedaron} sin orificio de drenaje: no se encontró un lugar donde hacerlo sin cortar la pieza.',
    '{count} {count?cavity was|cavities were} left without a drain hole: no place was found to make it without cutting the part.',
    '{count} {count?Hohlraum blieb|Hohlräume blieben} ohne Ablauföffnung: Es wurde keine Stelle gefunden, an der sie das Objekt nicht beschädigt.',
    '{count} {count?cavité est restée|cavités sont restées} sans trou de vidange : aucun endroit n’a été trouvé pour le percer sans couper la pièce.',
    '{count} गुहाओं में निकास छेद नहीं बनाया गया: भाग को काटे बिना उसे बनाने की जगह नहीं मिली।',
    '{count} 个空腔未开排液孔:没有找到不切断零件的开孔位置。',
  ],
  'engineWarning.HOLLOW_DRAIN_SKIPPED.smaller': [
    '{count} {count?hueco quedó|huecos quedaron} sin orificio de drenaje: con radio {radius} mm cortaría una parte de la pieza (una pata, una columna, un tallo, un cuello o su punta), no solo la pared. Deshaz y prueba con un radio de {maxRadius} mm.',
    '{count} {count?cavity was|cavities were} left without a drain hole: with a {radius} mm radius it would cut off a piece of the part (a leg, column, stem, neck or its tip), not just the wall. Undo and try a radius of {maxRadius} mm.',
    '{count} {count?Hohlraum blieb|Hohlräume blieben} ohne Ablauföffnung: Mit Radius {radius} mm würde sie einen Teil des Objekts (Bein, Säule, Stiel, Hals oder die Spitze) abtrennen, nicht nur die Wand durchbohren. Mach es rückgängig und versuche einen Radius von {maxRadius} mm.',
    '{count} {count?cavité est restée|cavités sont restées} sans trou de vidange : avec un rayon de {radius} mm, il couperait une partie de la pièce (pied, colonne, tige, col ou sa pointe), pas seulement la paroi. Annulez et essayez un rayon de {maxRadius} mm.',
    '{count} गुहाओं में निकास छेद नहीं बनाया गया: {radius} mm त्रिज्या पर वह केवल दीवार नहीं, भाग का एक हिस्सा (पैर, खंभा, डंडी, गर्दन या उसकी नोक) भी काट देता। पूर्ववत करें और {maxRadius} mm की त्रिज्या आज़माएँ।',
    '{count} 个空腔未开排液孔:半径 {radius} mm 时会切掉零件的一部分(支脚、立柱、杆、颈部或尖端),而不只是壁。请撤销后尝试 {maxRadius} mm 的半径。',
  ],
  'engineWarning.HOLLOW_DRAIN_SKIPPED.none': [
    '{count} {count?hueco quedó|huecos quedaron} sin orificio de drenaje: con radio {radius} mm cortaría una parte de la pieza (una pata, una columna, un tallo, un cuello o su punta), no solo la pared. Con un radio menor, desde {minRadius} mm, tampoco se puede: esta pieza no admite un orificio ahí.',
    '{count} {count?cavity was|cavities were} left without a drain hole: with a {radius} mm radius it would cut off a piece of the part (a leg, column, stem, neck or its tip), not just the wall. A smaller radius, down to {minRadius} mm, does not work either: this part has no place for a hole there.',
    '{count} {count?Hohlraum blieb|Hohlräume blieben} ohne Ablauföffnung: Mit Radius {radius} mm würde sie einen Teil des Objekts (Bein, Säule, Stiel, Hals oder die Spitze) abtrennen, nicht nur die Wand durchbohren. Auch mit kleinerem Radius, bis hinab zu {minRadius} mm, geht es nicht: Dieses Objekt hat dort keinen Platz für eine Öffnung.',
    '{count} {count?cavité est restée|cavités sont restées} sans trou de vidange : avec un rayon de {radius} mm, il couperait une partie de la pièce (pied, colonne, tige, col ou sa pointe), pas seulement la paroi. Un rayon plus petit, jusqu’à {minRadius} mm, ne convient pas non plus : cette pièce n’a pas de place pour un trou à cet endroit.',
    '{count} गुहाओं में निकास छेद नहीं बनाया गया: {radius} mm त्रिज्या पर वह केवल दीवार नहीं, भाग का एक हिस्सा (पैर, खंभा, डंडी, गर्दन या उसकी नोक) भी काट देता। {minRadius} mm तक की छोटी त्रिज्या से भी नहीं बनेगा: इस भाग में वहाँ छेद की जगह नहीं है।',
    '{count} 个空腔未开排液孔:半径 {radius} mm 时会切掉零件的一部分(支脚、立柱、杆、颈部或尖端),而不只是壁。半径减小到 {minRadius} mm 也不行:该零件在此处没有可开孔的位置。',
  ],
  'engineWarning.HOLLOW_DRAIN_THINNED': [
    '{count} {count?orificio de drenaje le quita|orificios de drenaje le quitan} sección a una pata, una columna, una barra, un tallo o un cuello: ahí queda el {left} % de su sección, sin contar el hueco. Si tiene que resistir más, deshaz y usa un radio menor.',
    '{count} drain {count?hole takes|holes take} section away from a leg, column, bar, stem or neck: {left}% of its section is left there, not counting the cavity. If it has to be stronger, undo and use a smaller radius.',
    '{count} {count?Ablauföffnung nimmt|Ablauföffnungen nehmen} einem Bein, einer Säule, einer Stange, einem Stiel oder einem Hals Querschnitt: Dort bleiben {left} % des Querschnitts, ohne den Hohlraum gerechnet. Muss die Stelle mehr aushalten, mach es rückgängig und nimm einen kleineren Radius.',
    '{count} {count?trou de vidange réduit|trous de vidange réduisent} la section d’un pied, d’une colonne, d’une barre, d’une tige ou d’un col : il en reste {left} % à cet endroit, sans compter la cavité. Si la pièce doit mieux résister, annulez et utilisez un rayon plus petit.',
    '{count} निकास छेद किसी पैर, खंभे, छड़, डंडी या गर्दन का अनुप्रस्थ काट घटाते हैं: गुहा को छोड़कर वहाँ उसका {left} % बचता है। यदि उसे ज़्यादा मज़बूत होना है, तो पूर्ववत करें और छोटी त्रिज्या लें।',
    '{count} 个排液孔削减了支脚、立柱、横杆、杆或颈部的截面:不计空腔,该处剩余 {left}%。如需更结实,请撤销并使用更小的半径。',
  ],
  'engineWarning.HOLLOW_DRAIN_THINNED.floor': [
    '{count} {count?orificio de drenaje se lleva|orificios de drenaje se llevan} buena parte del piso: ahí la pieza conserva el {left} % de su sección, sin contar el hueco. Si tiene que resistir más, deshaz y usa un radio menor.',
    '{count} drain {count?hole takes|holes take} away much of the floor: there, the part keeps {left}% of its section, not counting the cavity. If it has to be stronger, undo and use a smaller radius.',
    '{count} {count?Ablauföffnung nimmt|Ablauföffnungen nehmen} einen guten Teil des Bodens weg: Dort behält das Objekt {left} % seines Querschnitts, ohne den Hohlraum gerechnet. Muss es mehr aushalten, mach es rückgängig und nimm einen kleineren Radius.',
    '{count} {count?trou de vidange enlève|trous de vidange enlèvent} une bonne partie du fond : à cet endroit, la pièce garde {left} % de sa section, sans compter la cavité. Si elle doit mieux résister, annulez et utilisez un rayon plus petit.',
    '{count} निकास छेद तले का बड़ा हिस्सा हटा देते हैं: वहाँ गुहा को छोड़कर भाग का {left} % अनुप्रस्थ काट बचता है। यदि उसे ज़्यादा मज़बूत होना है, तो पूर्ववत करें और छोटी त्रिज्या लें।',
    '{count} 个排液孔去掉了底面的一大部分:不计空腔,该处零件保留 {left}% 的截面。如需更结实,请撤销并使用更小的半径。',
  ],
  'engineWarning.HOLLOW_DRAIN_POOLS': [
    '{count} {count?parte del hueco no se vacía|partes del hueco no se vacían} por el orificio de drenaje, porque {count?queda más abajo (el interior de otra pata) o el paso hasta él|quedan más abajo (el interior de otras patas) o el paso hasta él} mide menos de 0,8 mm: ahí pueden quedar unos {extra} de resina. Para vaciar esa parte, haz un orificio aparte.',
    '{count} {count?part of the cavity does|parts of the cavity do} not drain through the drain hole, because {count?it sits lower (the inside of another leg)|they sit lower (the inside of other legs)} or the passage to it is thinner than 0.8 mm: about {extra} of resin may stay there. To empty it, make a separate hole.',
    '{count} {count?Bereich des Hohlraums läuft|Bereiche des Hohlraums laufen} nicht durch die Ablauföffnung ab, weil {count?er tiefer liegt (das Innere eines anderen Beins)|sie tiefer liegen (das Innere anderer Beine)} oder der Durchgang dorthin dünner als 0,8 mm ist: Dort können etwa {extra} Harz zurückbleiben. Zum Entleeren braucht es dort eine eigene Öffnung.',
    '{count} {count?partie de la cavité ne se vide|parties de la cavité ne se vident} pas par le trou de vidange, car {count?elle est plus basse (l’intérieur d’un autre pied)|elles sont plus basses (l’intérieur d’autres pieds)} ou le passage qui y mène fait moins de 0,8 mm : environ {extra} de résine peuvent y rester. Pour vider cette partie, percez-y un trou à part.',
    'गुहा के {count} हिस्से निकास छेद से खाली नहीं होते, क्योंकि वे और नीचे हैं (दूसरे पैरों का भीतरी भाग) या छेद तक का रास्ता 0.8 mm से पतला है: वहाँ लगभग {extra} रेज़िन रह सकता है। उन्हें खाली करने के लिए वहाँ अलग छेद बनाएँ।',
    '空腔有 {count} 处无法通过排液孔排空,因为位置更低(其他支脚内部),或通往排液孔的通道不足 0.8 mm:那里可能残留约 {extra} 树脂。要排空,请在那里另开孔。',
  ],
  'realesMotor.simplifyResult': [
    'Simplificado: {before} → {after} triángulos · volumen {delta} %.',
    'Simplified: {before} → {after} triangles · volume {delta} %.',
    'Vereinfacht: {before} → {after} Dreiecke · Volumen {delta} %.',
    'Simplifié : {before} → {after} triangles · volume {delta} %.',
    'सरल किया: {before} → {after} त्रिभुज · आयतन {delta} %।',
    '已简化:{before} → {after} 个三角形 · 体积 {delta} %。',
  ],
} as const satisfies Record<string, Row>;

type RealesMotorKey = keyof typeof REALES_MOTOR_TABLE;

const pick = (index: number): Record<RealesMotorKey, string> =>
  Object.fromEntries(Object.entries(REALES_MOTOR_TABLE).map(([key, row]) => [key, row[index]])) as Record<RealesMotorKey, string>;

export const REALESMOTOR_ES = pick(0);
export const REALESMOTOR_EN = pick(1);
export const REALESMOTOR_DE = pick(2);
export const REALESMOTOR_FR = pick(3);
export const REALESMOTOR_HI = pick(4);
export const REALESMOTOR_ZH = pick(5);
