/**
 * @file src/i18n/locales/roscaEnrosca.ts
 * @description Textos de «roscas que enroscan» en los 6 idiomas: el resultado de la comprobación de enroscado (asistente
 * del recipiente con tapa roscada y pareja de roscas del diálogo) y la opción de crear la pareja en el diálogo de roscas.
 * Cada clave lleva [es, en, de, fr, hi, zh]; `ROSCA_ENROSCA_<IDIOMA>` se mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const TABLE = {
  'screwFit.ok': [
    'Enrosca: holgura mínima {mm} mm',
    'Screws on: minimum clearance {mm} mm',
    'Lässt sich schrauben: kleinstes Spiel {mm} mm',
    'Se visse : jeu minimal {mm} mm',
    'कसता है: न्यूनतम ढील {mm} mm',
    '可以拧入:最小间隙 {mm} mm',
  ],
  'screwFit.tight': [
    'Sin holgura suficiente: {mm} mm en el punto más justo (menos de 0,1 mm se pega al imprimir). Sube la holgura.',
    'Not enough clearance: {mm} mm at the tightest spot (under 0.1 mm fuses when printed). Raise the clearance.',
    'Zu wenig Spiel: {mm} mm an der engsten Stelle (unter 0,1 mm verschmilzt beim Drucken). Erhöhe das Spiel.',
    'Jeu insuffisant : {mm} mm au point le plus serré (sous 0,1 mm, ça se soude à l’impression). Augmente le jeu.',
    'ढील कम है: सबसे तंग जगह पर {mm} mm (0.1 mm से कम छपाई में चिपक जाती है)। ढील बढ़ाएँ।',
    '间隙不足:最紧处 {mm} mm(低于 0.1 mm 打印时会粘连)。请调大间隙。',
  ],
  'screwFit.interference': [
    'Interferencia: las roscas se cruzan ({mm3} mm³) al enroscar. Sube la holgura.',
    'Interference: the threads overlap ({mm3} mm³) while screwing. Raise the clearance.',
    'Überschneidung: Die Gewinde überlappen sich beim Schrauben ({mm3} mm³). Erhöhe das Spiel.',
    'Interférence : les filetages se chevauchent ({mm3} mm³) en vissant. Augmente le jeu.',
    'टकराव: कसते समय चूड़ियाँ एक-दूसरे में घुसती हैं ({mm3} mm³)। ढील बढ़ाएँ।',
    '干涉:拧入时螺纹相互重叠({mm3} mm³)。请调大间隙。',
  ],
  'screwFit.loose': [
    'No enrosca: con esta holgura las roscas casi no se tocan y las piezas se sueltan. Baja la holgura.',
    'Does not screw on: with this clearance the threads barely touch and the parts come loose. Lower the clearance.',
    'Hält nicht: Mit diesem Spiel berühren sich die Gewinde kaum und die Teile lösen sich. Verringere das Spiel.',
    'Ne se visse pas : avec ce jeu, les filetages se touchent à peine et les pièces se détachent. Réduis le jeu.',
    'नहीं कसता: इस ढील पर चूड़ियाँ मुश्किल से छूती हैं और भाग निकल जाते हैं। ढील घटाएँ।',
    '无法拧紧:此间隙下螺纹几乎不接触,零件会松脱。请调小间隙。',
  ],
  // Entre dos objetos de la escena (`check_screw_fit`).
  'screwFit.loosePieces': [
    'No enrosca: donde están, las roscas casi no se tocan y las piezas se sueltan. Revisa la escala o baja la holgura.',
    'Does not screw on: where they are, the threads barely touch and the parts come loose. Check the scale or lower the clearance.',
    'Hält nicht: So wie sie stehen, berühren sich die Gewinde kaum und die Teile lösen sich. Prüfe die Skalierung oder verringere das Spiel.',
    'Ne se visse pas : là où elles sont, les filetages se touchent à peine et les pièces se détachent. Vérifie l’échelle ou réduis le jeu.',
    'नहीं कसता: अभी जहाँ हैं, चूड़ियाँ मुश्किल से छूती हैं और भाग निकल जाते हैं। स्केल जाँचें या ढील घटाएँ।',
    '无法拧紧:在当前位置螺纹几乎不接触,零件会松脱。请检查缩放或调小间隙。',
  ],
  'screwFit.interferencePieces': [
    'Las piezas se cruzan ({mm3} mm³) al desenroscarlas desde donde están. Revisa el eje, el avance y que las roscas estén en fase; si está bien, sube la holgura.',
    'The parts overlap ({mm3} mm³) when unscrewed from where they are. Check the axis, the lead and that the threads are in phase; if so, raise the clearance.',
    'Die Teile überschneiden sich ({mm3} mm³) beim Abschrauben von dort, wo sie stehen. Prüfe Achse, Steigung und ob die Gewinde in Phase sind; wenn ja, erhöhe das Spiel.',
    'Les pièces se chevauchent ({mm3} mm³) quand on les dévisse de là où elles sont. Vérifie l’axe, l’avance et que les filetages sont en phase ; si oui, augmente le jeu.',
    'अभी जहाँ हैं वहाँ से खोलने पर भाग एक-दूसरे में घुसते हैं ({mm3} mm³)। अक्ष, लीड और चूड़ियों का मेल जाँचें; सब ठीक हो तो ढील बढ़ाएँ।',
    '从当前位置旋出时零件相互重叠({mm3} mm³)。请检查轴线、导程以及螺纹是否对齐;如果都正确,请调大间隙。',
  ],
  'screwFit.swapped': [
    'Están invertidos: la pieza dada como macho es la hembra, y al revés. Cámbialas y repite.',
    'They are swapped: the part given as male is the female one, and vice versa. Swap them and check again.',
    'Vertauscht: Das als Außengewinde angegebene Teil hat das Innengewinde und umgekehrt. Tausche sie und prüfe erneut.',
    'Elles sont inversées : la pièce donnée comme mâle est la femelle, et vice versa. Échange-les et recommence.',
    'उलटे दिए गए हैं: जिसे नर बताया वह मादा है, और दूसरा नर। अदला-बदली करके फिर जाँचें।',
    '两件给反了:作为外螺纹给出的零件其实是内螺纹件。请对调后重试。',
  ],
  'screwFit.mismatch': [
    'No son pareja: las roscas tienen distinto diámetro o paso, o son del mismo tipo.',
    'Not a pair: the threads have a different diameter or pitch, or are of the same kind.',
    'Kein Paar: Die Gewinde haben verschiedene Durchmesser oder Steigungen oder sind von derselben Art.',
    'Ce n’est pas une paire : les filetages n’ont pas le même diamètre ou pas, ou sont du même type.',
    'जोड़ी नहीं है: चूड़ियों का व्यास या पिच अलग है, या दोनों एक ही प्रकार की हैं।',
    '不是一对:两个螺纹的直径或螺距不同,或者类型相同。',
  ],
  // Entre dos objetos, cuando no se pudo comprobar: uno por motivo (`ScrewFitUnchecked`).
  'screwFit.unchecked.apart': [
    'Sin comprobar: las piezas no están una dentro de la otra. Ponlas enroscadas y repite.',
    'Not checked: the parts are not one inside the other. Place them screwed together and check again.',
    'Nicht geprüft: Die Teile stecken nicht ineinander. Setze sie verschraubt zusammen und prüfe erneut.',
    'Non vérifié : les pièces ne sont pas l’une dans l’autre. Place-les vissées et recommence.',
    'नहीं जाँचा गया: भाग एक-दूसरे के अंदर नहीं हैं। उन्हें कसी हुई जगह पर रखें और फिर जाँचें।',
    '未检查:两件没有套在一起。请放到拧合位置后重试。',
  ],
  'screwFit.unchecked.hole': [
    'Sin comprobar: el agujero roscado todavía no se resta. Réstalo de su pieza y repite.',
    'Not checked: the threaded hole has not been subtracted yet. Subtract it from its part and check again.',
    'Nicht geprüft: Das Gewindeloch ist noch nicht abgezogen. Zieh es von seinem Teil ab und prüfe erneut.',
    'Non vérifié : le trou fileté n’est pas encore soustrait. Soustrais-le de sa pièce et recommence.',
    'नहीं जाँचा गया: चूड़ीदार छेद अभी घटाया नहीं गया। उसे उसके भाग से घटाएँ और फिर जाँचें।',
    '未检查:螺纹孔还没有减去。请先从零件中减去它,然后重试。',
  ],
  'screwFit.unchecked.axis': [
    'Sin comprobar: no se encontró el eje de la rosca. Tiene que pasar por el centro de una de las dos piezas, y la hembra tiene que rodear al macho. Revisa que estén enroscadas y derechas, y el eje pedido.',
    'Not checked: the thread axis was not found. It has to pass through the center of one of the two parts, and the female part has to surround the male one. Check that they are screwed together and straight, and the axis you asked for.',
    'Nicht geprüft: Die Gewindeachse wurde nicht gefunden. Sie muss durch die Mitte eines der beiden Teile gehen, und das Innengewinde muss das Außengewinde umschließen. Prüfe, ob sie verschraubt und gerade stehen, und die angegebene Achse.',
    'Non vérifié : l’axe du filetage est introuvable. Il doit passer par le centre d’une des deux pièces, et la femelle doit entourer le mâle. Vérifie qu’elles sont vissées et droites, ainsi que l’axe demandé.',
    'नहीं जाँचा गया: चूड़ी का अक्ष नहीं मिला। उसे दोनों में से किसी एक भाग के केंद्र से गुज़रना चाहिए, और मादा भाग नर को घेरे हुए होना चाहिए। देखें कि वे कसे हुए और सीधे हैं, और दिया गया अक्ष सही है।',
    '未检查:没有找到螺纹轴线。轴线必须通过其中一件的中心,并且内螺纹件要包住外螺纹件。请检查两件是否已拧合并摆正,以及所给的轴线。',
  ],
  'screwFit.unchecked.path': [
    'Sin comprobar: hay una parte de la pieza macho muy cerca de donde gira la hembra, y podría topar. Pruébalo con más espacio alrededor.',
    'Not checked: a portion of the male part is very close to where the female one turns, and they could hit. Try it with more room around it.',
    'Nicht geprüft: Ein Stück des Außengewindeteils liegt sehr nahe am Drehbereich des anderen Teils und könnte anstoßen. Versuche es mit mehr Platz ringsum.',
    'Non vérifié : une partie de la pièce mâle est très près de l’endroit où tourne la femelle et pourrait la toucher. Essaie avec plus d’espace autour.',
    'नहीं जाँचा गया: नर भाग का एक हिस्सा उस जगह के बहुत पास है जहाँ मादा भाग घूमता है, और वे टकरा सकते हैं। आसपास ज़्यादा जगह देकर आज़माएँ।',
    '未检查:外螺纹件有一部分离内螺纹件的旋转范围很近,可能会碰到。请在周围留出更多空间再试。',
  ],
  'screwFit.unchecked.uneven': [
    'Sin comprobar: la rosca agarra solo hacia un lado. Centra una pieza en la otra y repite.',
    'Not checked: the thread grips on one side only. Center one part in the other and check again.',
    'Nicht geprüft: Das Gewinde greift nur auf einer Seite. Zentriere die Teile ineinander und prüfe erneut.',
    'Non vérifié : le filetage ne tient que d’un côté. Centre une pièce dans l’autre et recommence.',
    'नहीं जाँचा गया: चूड़ी सिर्फ़ एक तरफ़ पकड़ती है। एक भाग को दूसरे के बीच में रखें और फिर जाँचें।',
    '未检查:螺纹只在一侧咬合。请把两件对中后重试。',
  ],
  'screwFit.okThreads': [
    'Las roscas son compatibles: holgura mínima {mm} mm.',
    'The threads are compatible: minimum clearance {mm} mm.',
    'Die Gewinde passen zusammen: kleinstes Spiel {mm} mm.',
    'Les filetages sont compatibles : jeu minimal {mm} mm.',
    'चूड़ियाँ मेल खाती हैं: न्यूनतम ढील {mm} mm।',
    '螺纹相配:最小间隙 {mm} mm。',
  ],
  'screwFit.byMeasures': [
    'Se compararon las medidas de las roscas, no las piezas donde están.',
    'The thread sizes were compared, not the parts where they are.',
    'Verglichen wurden die Gewindemaße, nicht die Teile an ihrem Platz.',
    'On a comparé les cotes des filetages, pas les pièces là où elles sont.',
    'चूड़ियों के माप मिलाए गए, भागों की मौजूदा जगह नहीं।',
    '比较的是螺纹尺寸,而不是零件的当前位置。',
  ],
  'toast.pairLoose': [
    'Creado: {name}. No enrosca: con {clearanceMm} mm de holgura la rosca casi no agarra. Usa {maxClearanceMm} mm o menos.',
    'Created: {name}. It does not screw on: with {clearanceMm} mm of clearance the thread barely grips. Use {maxClearanceMm} mm or less.',
    'Erstellt: {name}. Hält nicht: Mit {clearanceMm} mm Spiel greift das Gewinde kaum. Nimm {maxClearanceMm} mm oder weniger.',
    'Créé : {name}. Ne se visse pas : avec {clearanceMm} mm de jeu, le filetage tient à peine. Utilise {maxClearanceMm} mm ou moins.',
    'निर्मित: {name}। नहीं कसता: {clearanceMm} mm ढील पर चूड़ी मुश्किल से पकड़ती है। {maxClearanceMm} mm या कम रखें।',
    '已创建:{name}。无法拧紧:间隙为 {clearanceMm} mm 时螺纹几乎咬不住。请使用 {maxClearanceMm} mm 或更小。',
  ],
  'toast.pairPierced': [
    'Creado: {name}. No enrosca: con {clearanceMm} mm de holgura la rosca atraviesa la tuerca. Usa {maxClearanceMm} mm o menos.',
    'Created: {name}. It does not screw on: with {clearanceMm} mm of clearance the thread cuts through the nut. Use {maxClearanceMm} mm or less.',
    'Erstellt: {name}. Hält nicht: Mit {clearanceMm} mm Spiel durchbricht das Gewinde die Mutter. Nimm {maxClearanceMm} mm oder weniger.',
    'Créé : {name}. Ne se visse pas : avec {clearanceMm} mm de jeu, le filetage traverse l’écrou. Utilise {maxClearanceMm} mm ou moins.',
    'निर्मित: {name}। नहीं कसता: {clearanceMm} mm ढील पर चूड़ी नट को चीर देती है। {maxClearanceMm} mm या कम रखें।',
    '已创建:{name}。无法拧紧:间隙为 {clearanceMm} mm 时螺纹会切穿螺母。请使用 {maxClearanceMm} mm 或更小。',
  ],
  'dialog.thread.finePitch': [
    'Paso muy fino para imprimir: con poca holgura las roscas se pegan y con más ya no agarran. Usa un paso mayor.',
    'Pitch too fine to print: with little clearance the threads fuse, and with more they no longer grip. Use a coarser pitch.',
    'Steigung zu fein zum Drucken: Mit wenig Spiel verschmelzen die Gewinde, mit mehr greifen sie nicht. Nimm eine größere Steigung.',
    'Pas trop fin pour l’impression : avec peu de jeu les filetages se soudent, avec plus ils ne tiennent pas. Utilise un pas plus grand.',
    'छपाई के लिए पिच बहुत बारीक है: कम ढील पर चूड़ियाँ चिपकती हैं और ज़्यादा पर पकड़ती नहीं। बड़ी पिच रखें।',
    '螺距太细,不适合打印:间隙小会粘连,间隙大又咬不住。请使用更大的螺距。',
  ],
  'engineWarning.THREAD_LOW_GRIP': [
    'Con {clearanceMm} mm de holgura la rosca casi no agarra ({percent} % de lo normal). Usa {maxClearanceMm} mm o menos.',
    'With {clearanceMm} mm of clearance the thread barely grips ({percent}% of normal). Use {maxClearanceMm} mm or less.',
    'Mit {clearanceMm} mm Spiel greift das Gewinde kaum ({percent} % des Normalen). Nimm {maxClearanceMm} mm oder weniger.',
    'Avec {clearanceMm} mm de jeu, le filetage tient à peine ({percent} % de la normale). Utilise {maxClearanceMm} mm ou moins.',
    '{clearanceMm} mm ढील पर चूड़ी मुश्किल से पकड़ती है (सामान्य का {percent}%)। {maxClearanceMm} mm या कम रखें।',
    '间隙为 {clearanceMm} mm 时螺纹几乎咬不住(仅为正常的 {percent}%)。请使用 {maxClearanceMm} mm 或更小。',
  ],
  'engineWarning.THREAD_LOW_GRIP.pierced': [
    'Con {clearanceMm} mm de holgura la rosca atraviesa la tuerca: sale perforada o en tiras y no sirve. Usa {maxClearanceMm} mm o menos.',
    'With {clearanceMm} mm of clearance the thread cuts through the nut: it comes out pierced or in strips. Use {maxClearanceMm} mm or less.',
    'Mit {clearanceMm} mm Spiel durchbricht das Gewinde die Mutter: Sie ist durchlöchert oder zerfällt. Nimm {maxClearanceMm} mm oder weniger.',
    'Avec {clearanceMm} mm de jeu, le filetage traverse l’écrou : il sort percé ou en lamelles. Utilise {maxClearanceMm} mm ou moins.',
    '{clearanceMm} mm ढील पर चूड़ी नट को चीर देती है: उसमें छेद या पट्टियाँ बनती हैं। {maxClearanceMm} mm या कम रखें।',
    '间隙为 {clearanceMm} mm 时螺纹会切穿螺母,成品会有破洞或碎成条。请使用 {maxClearanceMm} mm 或更小。',
  ],
  'screwFit.checking': [
    'Comprobando que enrosque…',
    'Checking that it screws on…',
    'Prüfe, ob es sich schrauben lässt …',
    'Vérification du vissage…',
    'जाँच रहे हैं कि यह कसता है…',
    '正在检查能否拧入……',
  ],
  'dialog.thread.pair': [
    'Crear la pareja que enrosca',
    'Create the matching pair',
    'Passendes Paar erstellen',
    'Créer la paire qui se visse',
    'मेल खाती जोड़ी बनाएँ',
    '创建配对螺纹',
  ],
  'dialog.thread.pairTip': [
    'Crea las dos piezas lado a lado con la holgura aplicada y comprueba que enrosquen.',
    'Creates both parts side by side with the clearance applied and checks that they screw together.',
    'Erstellt beide Teile nebeneinander mit dem Spiel und prüft, ob sie sich verschrauben lassen.',
    'Crée les deux pièces côte à côte avec le jeu appliqué et vérifie qu’elles se vissent.',
    'दोनों भाग ढील के साथ अगल-बगल बनाता है और जाँचता है कि वे कसते हैं।',
    '并排创建两个零件并应用间隙,同时检查能否拧合。',
  ],
  'dialog.thread.pairBoltNut': [
    'Perno + tuerca',
    'Bolt + nut',
    'Schraube + Mutter',
    'Vis + écrou',
    'बोल्ट + नट',
    '螺栓 + 螺母',
  ],
  'dialog.thread.pairHoleBolt': [
    'Agujero roscado + perno',
    'Threaded hole + bolt',
    'Gewindeloch + Schraube',
    'Trou taraudé + vis',
    'चूड़ीदार छेद + बोल्ट',
    '螺纹孔 + 螺栓',
  ],
  'dialog.thread.executePair': [
    'Crear pareja',
    'Create pair',
    'Paar erstellen',
    'Créer la paire',
    'जोड़ी बनाएँ',
    '创建配对',
  ],
  // Acople de tubería a presión: mismo chequeo, sin hélice (la hembra a tope en el hombro).
  'pressFit.ok': [
    'Encaja: holgura mínima {mm} mm',
    'Fits: minimum clearance {mm} mm',
    'Passt: kleinstes Spiel {mm} mm',
    'S’emboîte : jeu minimal {mm} mm',
    'फ़िट होता है: न्यूनतम ढील {mm} mm',
    '可以插入:最小间隙 {mm} mm',
  ],
  'pressFit.tight': [
    'Sin holgura suficiente: {mm} mm en el punto más justo (menos de 0,1 mm se pega al imprimir). Sube la holgura.',
    'Not enough clearance: {mm} mm at the tightest spot (under 0.1 mm fuses when printed). Raise the clearance.',
    'Zu wenig Spiel: {mm} mm an der engsten Stelle (unter 0,1 mm verschmilzt beim Drucken). Erhöhe das Spiel.',
    'Jeu insuffisant : {mm} mm au point le plus serré (sous 0,1 mm, ça se soude à l’impression). Augmente le jeu.',
    'ढील कम है: सबसे तंग जगह पर {mm} mm (0.1 mm से कम छपाई में चिपक जाती है)। ढील बढ़ाएँ।',
    '间隙不足:最紧处 {mm} mm(低于 0.1 mm 打印时会粘连)。请调大间隙。',
  ],
  'pressFit.interference': [
    'Interferencia: la espiga y la boca se cruzan ({mm3} mm³). Sube la holgura.',
    'Interference: the spigot and the socket overlap ({mm3} mm³). Raise the clearance.',
    'Überschneidung: Zapfen und Muffe überlappen sich ({mm3} mm³). Erhöhe das Spiel.',
    'Interférence : l’embout et le manchon se chevauchent ({mm3} mm³). Augmente le jeu.',
    'टकराव: नली और सॉकेट एक-दूसरे में घुसते हैं ({mm3} mm³)। ढील बढ़ाएँ।',
    '干涉:插头与承口相互重叠({mm3} mm³)。请调大间隙。',
  ],
} satisfies Record<string, Row>;

type Key = keyof typeof TABLE;

const pick = (index: number) => Object.fromEntries(Object.entries(TABLE).map(([key, row]) => [key, row[index]])) as Record<Key, string>;

export const ROSCA_ENROSCA_ES = pick(0);
export const ROSCA_ENROSCA_EN = pick(1);
export const ROSCA_ENROSCA_DE = pick(2);
export const ROSCA_ENROSCA_FR = pick(3);
export const ROSCA_ENROSCA_HI = pick(4);
export const ROSCA_ENROSCA_ZH = pick(5);
