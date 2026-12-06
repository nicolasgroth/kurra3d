/**
 * @file src/i18n/locales/detallar.ts
 * @description Textos del módulo «Detallar» (`kura.detail`, `docs/diseno/DETALLAR.md`) en los 6 idiomas: nombre y
 * descripción en Ajustes › Módulos, el texto fijo de lo que no promete (`detail.notice`, en la respuesta de
 * `detail_mesh` y en la descripción de `kura_detail_mesh`) y los avisos del motor (`engineWarning.DETAIL_*`).
 * `modulos.ts` los mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

export const DETALLAR = {
  'modules.detail.name': { es: 'Detallar', en: 'Detail', de: 'Verfeinern', fr: 'Détailler', hi: 'बारीक करें', zh: '细化' },
  'modules.detail.description': {
    es: 'Redondea el facetado de una malla gruesa: agrega triángulos solo donde la superficie curva, deja las aristas vivas y las caras planas como están y entrega un informe medido (triángulos, desvío, volumen y medidas). Por comando y herramienta MCP.',
    en: 'Rounds off the facets of a coarse mesh: adds triangles only where the surface curves, keeps sharp edges and flat faces as they are and returns a measured report (triangles, deviation, volume and size). By command and MCP tool.',
    de: 'Rundet die Facetten eines groben Netzes ab: fügt nur dort Dreiecke hinzu, wo die Oberfläche gekrümmt ist, lässt scharfe Kanten und ebene Flächen unverändert und liefert einen gemessenen Bericht (Dreiecke, Abweichung, Volumen und Maße). Per Befehl und MCP-Werkzeug.',
    fr: 'Arrondit les facettes d’un maillage grossier : ajoute des triangles seulement là où la surface est courbe, laisse les arêtes vives et les faces planes telles quelles et rend un rapport mesuré (triangles, écart, volume et dimensions). Par commande et outil MCP.',
    hi: 'मोटे मेश के फ़लकों को गोल करता है: केवल वहीं त्रिभुज जोड़ता है जहाँ सतह मुड़ती है, तीखे किनारों और समतल फलकों को वैसा ही रखता है और मापी गई रिपोर्ट देता है (त्रिभुज, विचलन, आयतन और माप)। कमांड और MCP टूल से।',
    zh: '把粗糙网格的棱面变圆:只在表面弯曲处增加三角形,保持锐边和平面不变,并给出实测报告(三角形数、偏差、体积和尺寸)。通过命令和 MCP 工具使用。',
  },
  'detail.notice': {
    es: 'Detallar no crea detalle nuevo: redondea lo que el modelo ya trae facetado.',
    en: 'Detail does not create new detail: it rounds off what the model already has as facets.',
    de: 'Verfeinern erzeugt keine neuen Details: Es rundet ab, was das Modell bereits facettiert mitbringt.',
    fr: 'Détailler ne crée pas de nouveaux détails : il arrondit ce que le modèle a déjà en facettes.',
    hi: 'बारीक करना नया विवरण नहीं बनाता: यह मॉडल में पहले से मौजूद फ़लकों को गोल करता है।',
    zh: '细化不会创造新的细节:它只是把模型已有的棱面变圆。',
  },
  'engineWarning.DETAIL_NO_CHANGE': {
    es: 'Nada que detallar: la malla no tiene curvas facetadas bajo el ángulo de aristas vivas o ya es fina ({triangles} triángulos, sin cambio).',
    en: 'Nothing to detail: the mesh has no faceted curves below the sharp-edge angle or is already fine ({triangles} triangles, unchanged).',
    de: 'Nichts zu verfeinern: Das Netz hat keine facettierten Rundungen unter dem Winkel für scharfe Kanten oder ist schon fein ({triangles} Dreiecke, unverändert).',
    fr: 'Rien à détailler : le maillage n’a pas de courbes facettées sous l’angle des arêtes vives ou il est déjà fin ({triangles} triangles, inchangé).',
    hi: 'बारीक करने को कुछ नहीं: मेश में तीखे किनारे के कोण से कम कोई फ़लकदार वक्र नहीं है या वह पहले से बारीक है ({triangles} त्रिभुज, बिना बदलाव)।',
    zh: '没有可细化的内容:网格在锐边角度以下没有棱面曲线,或已足够精细({triangles} 个三角形,未改变)。',
  },
  'engineWarning.DETAIL_BUDGET_REACHED': {
    es: 'Se alcanzó el tope de {maxTriangles} triángulos: la tolerancia lograda es {achievedToleranceMm} mm (0 si la malla ya pasaba el tope y quedó sin cambio).',
    en: 'The cap of {maxTriangles} triangles was reached: the tolerance achieved is {achievedToleranceMm} mm (0 if the mesh was already over the cap and stayed unchanged).',
    de: 'Die Obergrenze von {maxTriangles} Dreiecken wurde erreicht: erreichte Toleranz {achievedToleranceMm} mm (0, wenn das Netz schon darüber lag und unverändert blieb).',
    fr: 'Le plafond de {maxTriangles} triangles a été atteint : la tolérance obtenue est de {achievedToleranceMm} mm (0 si le maillage le dépassait déjà et est resté inchangé).',
    hi: '{maxTriangles} त्रिभुजों की सीमा पहुँच गई: प्राप्त सहनशीलता {achievedToleranceMm} mm है (0 यदि मेश पहले से सीमा से ऊपर था और बिना बदलाव रहा)।',
    zh: '已达到 {maxTriangles} 个三角形的上限:实际达到的公差为 {achievedToleranceMm} mm(若网格原本已超过上限并保持不变,则为 0)。',
  },
  'engineWarning.DETAIL_REGION_PROTECTED': {
    es: 'Regiones que se inflaban al redondear y quedaron como estaban: {regions} ({triangles} triángulos originales). El resto se detalló.',
    en: 'Regions that bulged when rounded and were kept as they were: {regions} ({triangles} original triangles). The rest was detailed.',
    de: 'Bereiche, die sich beim Abrunden aufwölbten und unverändert blieben: {regions} ({triangles} ursprüngliche Dreiecke). Der Rest wurde verfeinert.',
    fr: 'Régions qui gonflaient à l’arrondi et sont restées telles quelles : {regions} ({triangles} triangles d’origine). Le reste a été détaillé.',
    hi: '{regions} क्षेत्र गोल करने पर फूल रहे थे और वैसे ही रखे गए ({triangles} मूल त्रिभुज); बाकी को बारीक किया गया।',
    zh: '{regions} 个区域在变圆时会鼓起,已保持原样({triangles} 个原始三角形);其余部分已细化。',
  },
  'engineWarning.DETAIL_OVERSHOOT': {
    es: 'No se aplicó: tras {rounds} protecciones la malla seguía alejándose {deviationMm} mm de la original. Prueba un ángulo de aristas vivas más bajo.',
    en: 'Not applied: after {rounds} protection passes the mesh still moved {deviationMm} mm away from the original. Try a lower sharp-edge angle.',
    de: 'Nicht angewendet: Nach {rounds} Schutzdurchgängen wich das Netz noch {deviationMm} mm vom Original ab. Versuche einen kleineren Winkel für scharfe Kanten.',
    fr: 'Non appliqué : après {rounds} passes de protection, le maillage s’écartait encore de {deviationMm} mm de l’original. Essaie un angle d’arêtes vives plus faible.',
    hi: 'लागू नहीं किया गया: {rounds} सुरक्षा चरणों के बाद भी मेश मूल से {deviationMm} mm दूर जा रहा था। तीखे किनारे का कम कोण आज़माएँ।',
    zh: '未应用:经过 {rounds} 轮保护后,网格仍偏离原始形状 {deviationMm} mm。请尝试更小的锐边角度。',
  },
  'engineWarning.DETAIL_VOLUME_CHANGED': {
    es: 'El volumen cambió {pct} % al redondear: revisa que la forma sea la que esperas.',
    en: 'The volume changed {pct} % when rounding: check the shape is what you expect.',
    de: 'Das Volumen hat sich beim Abrunden um {pct} % geändert: Prüfe, ob die Form deinen Erwartungen entspricht.',
    fr: 'Le volume a changé de {pct} % à l’arrondi : vérifie que la forme est celle que tu attends.',
    hi: 'गोल करने पर आयतन {pct} % बदल गया: जाँचें कि आकार वैसा ही है जैसा आप चाहते हैं।',
    zh: '变圆后体积变化了 {pct} %:请检查形状是否符合预期。',
  },
  'engineWarning.DETAIL_TOPOLOGY_CHANGED': {
    es: 'No se aplicó: el resultado cambiaba los cuerpos ({bodiesBefore} → {bodiesAfter}) o los agujeros ({holesBefore} → {holesAfter}).',
    en: 'Not applied: the result changed the bodies ({bodiesBefore} → {bodiesAfter}) or the holes ({holesBefore} → {holesAfter}).',
    de: 'Nicht angewendet: Das Ergebnis änderte die Körper ({bodiesBefore} → {bodiesAfter}) oder die Löcher ({holesBefore} → {holesAfter}).',
    fr: 'Non appliqué : le résultat changeait les corps ({bodiesBefore} → {bodiesAfter}) ou les trous ({holesBefore} → {holesAfter}).',
    hi: 'लागू नहीं किया गया: परिणाम से बॉडी ({bodiesBefore} → {bodiesAfter}) या छेद ({holesBefore} → {holesAfter}) बदल रहे थे।',
    zh: '未应用:结果改变了实体数量({bodiesBefore} → {bodiesAfter})或孔的数量({holesBefore} → {holesAfter})。',
  },
} as const satisfies Record<string, Row>;
