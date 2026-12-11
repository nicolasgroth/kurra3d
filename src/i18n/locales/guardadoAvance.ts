/**
 * @file src/i18n/locales/guardadoAvance.ts
 * @description Textos del avance al guardar un proyecto (barra de operación del visor, desde «Preparando el proyecto»),
 * del aviso de que la escena no cabe en un archivo de proyecto y de los pasos de Deshacer que el archivo conserva cuando
 * el historial no cabe entero (al guardar y el aviso anticipado de modelo grande), en los 6 idiomas.
 * Cada clave lleva [es, en, de, fr, hi, zh].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const SAVE_PROGRESS_TABLE = {
  'progress.op.project_save': [
    'Guardando el proyecto',
    'Saving the project',
    'Projekt wird gespeichert',
    'Enregistrement du projet',
    'प्रोजेक्ट सहेजा जा रहा है',
    '正在保存项目',
  ],
  'saveProgress.prepare': [
    'Preparando el proyecto',
    'Preparing the project',
    'Projekt wird vorbereitet',
    'Préparation du projet',
    'प्रोजेक्ट तैयार हो रहा है',
    '正在准备项目',
  ],
  'fileProject.historyKept.one': [
    'Se conservó el último paso de Deshacer; los anteriores no caben en el archivo.',
    'The last Undo step was kept; earlier ones do not fit in the file.',
    'Der letzte Rückgängig-Schritt wurde behalten; frühere passen nicht in die Datei.',
    'La dernière étape d’annulation a été conservée ; les précédentes ne tiennent pas dans le fichier.',
    'पूर्ववत का आख़िरी चरण रखा गया; पहले वाले फ़ाइल में नहीं समाते।',
    '保留了最后 1 步撤销；更早的步骤无法放入文件。',
  ],
  'fileProject.historyKept.other': [
    'Se conservaron los últimos {count} pasos de Deshacer; los anteriores no caben en el archivo.',
    'The last {count} Undo steps were kept; earlier ones do not fit in the file.',
    'Die letzten {count} Rückgängig-Schritte wurden behalten; frühere passen nicht in die Datei.',
    'Les {count} dernières étapes d’annulation ont été conservées ; les précédentes ne tiennent pas dans le fichier.',
    'पूर्ववत के आख़िरी {count} चरण रखे गए; पहले वाले फ़ाइल में नहीं समाते।',
    '保留了最后 {count} 步撤销；更早的步骤无法放入文件。',
  ],
  'fileProject.historyKept.none': [
    'No se conservaron pasos de Deshacer: no caben en el archivo.',
    'No Undo steps were kept: they do not fit in the file.',
    'Es wurden keine Rückgängig-Schritte behalten: Sie passen nicht in die Datei.',
    'Aucune étape d’annulation n’a été conservée : elles ne tiennent pas dans le fichier.',
    'पूर्ववत का कोई चरण नहीं रखा गया: वे फ़ाइल में नहीं समाते।',
    '未保留任何撤销步骤：它们无法放入文件。',
  ],
  'fileProject.savedWithHistory': [
    '{saved}. {kept}',
    '{saved}. {kept}',
    '{saved}. {kept}',
    '{saved}. {kept}',
    '{saved}। {kept}',
    '{saved}。{kept}',
  ],
  'fileProject.downloadWithHistory': [
    '{saved} {kept}',
    '{saved} {kept}',
    '{saved} {kept}',
    '{saved} {kept}',
    '{saved} {kept}',
    '{saved}{kept}',
  ],
  'historyFit.notice.one': [
    'Modelo grande: el archivo del proyecto guardará solo el último paso de Deshacer. En esta sesión el historial sigue completo.',
    'Large model: the project file will keep only the last Undo step. In this session the history stays complete.',
    'Großes Modell: Die Projektdatei behält nur den letzten Rückgängig-Schritt. In dieser Sitzung bleibt der Verlauf vollständig.',
    'Modèle volumineux : le fichier du projet ne gardera que la dernière étape d’annulation. Dans cette session, l’historique reste complet.',
    'बड़ा मॉडल: प्रोजेक्ट फ़ाइल पूर्ववत का केवल आख़िरी चरण रखेगी। इस सत्र में इतिहास पूरा रहता है।',
    '大型模型：项目文件只会保留最后 1 步撤销。本次会话中的历史记录保持完整。',
  ],
  'historyFit.notice.other': [
    'Modelo grande: el archivo del proyecto guardará solo los últimos {count} pasos de Deshacer. En esta sesión el historial sigue completo.',
    'Large model: the project file will keep only the last {count} Undo steps. In this session the history stays complete.',
    'Großes Modell: Die Projektdatei behält nur die letzten {count} Rückgängig-Schritte. In dieser Sitzung bleibt der Verlauf vollständig.',
    'Modèle volumineux : le fichier du projet ne gardera que les {count} dernières étapes d’annulation. Dans cette session, l’historique reste complet.',
    'बड़ा मॉडल: प्रोजेक्ट फ़ाइल पूर्ववत के केवल आख़िरी {count} चरण रखेगी। इस सत्र में इतिहास पूरा रहता है।',
    '大型模型：项目文件只会保留最后 {count} 步撤销。本次会话中的历史记录保持完整。',
  ],
  'historyFit.notice.none': [
    'Modelo grande: el archivo del proyecto no guardará pasos de Deshacer. En esta sesión el historial sigue completo.',
    'Large model: the project file will not keep any Undo steps. In this session the history stays complete.',
    'Großes Modell: Die Projektdatei behält keine Rückgängig-Schritte. In dieser Sitzung bleibt der Verlauf vollständig.',
    'Modèle volumineux : le fichier du projet ne gardera aucune étape d’annulation. Dans cette session, l’historique reste complet.',
    'बड़ा मॉडल: प्रोजेक्ट फ़ाइल पूर्ववत का कोई चरण नहीं रखेगी। इस सत्र में इतिहास पूरा रहता है।',
    '大型模型：项目文件不会保留任何撤销步骤。本次会话中的历史记录保持完整。',
  ],
  'saveProgress.encode': [
    'Preparando la escena y el historial',
    'Preparing the scene and history',
    'Szene und Verlauf werden vorbereitet',
    'Préparation de la scène et de l’historique',
    'दृश्य और इतिहास तैयार हो रहे हैं',
    '正在准备场景和历史记录',
  ],
  'saveProgress.compress': [
    'Comprimiendo',
    'Compressing',
    'Wird komprimiert',
    'Compression',
    'संपीड़ित हो रहा है',
    '正在压缩',
  ],
  'saveProgress.write': [
    'Escribiendo el archivo',
    'Writing the file',
    'Datei wird geschrieben',
    'Écriture du fichier',
    'फ़ाइल लिखी जा रही है',
    '正在写入文件',
  ],
  'saveProgress.percent': [
    '{percent} %',
    '{percent}%',
    '{percent} %',
    '{percent} %',
    '{percent}%',
    '{percent}%',
  ],
  'fileProject.stalled': [
    'Guardar o abrir el proyecto dejó de avanzar y se detuvo. Prueba de nuevo; si se repite, exporta las piezas (3MF o STL) para no perder el trabajo.',
    'Saving or opening the project stopped making progress and was halted. Try again; if it happens again, export the parts (3MF or STL) so you do not lose your work.',
    'Speichern oder Öffnen des Projekts kam nicht mehr voran und wurde abgebrochen. Versuche es erneut; wenn es wieder passiert, exportiere die Teile (3MF oder STL), damit die Arbeit nicht verloren geht.',
    'L’enregistrement ou l’ouverture du projet n’avançait plus et a été arrêté. Réessaie ; si cela se reproduit, exporte les pièces (3MF ou STL) pour ne pas perdre ton travail.',
    'प्रोजेक्ट सहेजना या खोलना आगे नहीं बढ़ रहा था और रोक दिया गया। फिर से आज़माएँ; अगर फिर हो, तो काम न खोने के लिए हिस्सों को निर्यात करें (3MF या STL)।',
    '保存或打开项目已停止推进并被中止。请重试；若再次发生，请导出零件（3MF 或 STL）以免丢失工作。',
  ],
  'fileLimit.head': [
    'No cabe en un archivo de proyecto',
    'Does not fit in a project file',
    'Passt nicht in eine Projektdatei',
    'Ne tient pas dans un fichier de projet',
    'प्रोजेक्ट फ़ाइल में नहीं समाता',
    '无法放入项目文件',
  ],
  'fileLimit.bytes': [
    'La escena ocupa unos {size} MB y un archivo de proyecto admite {max} MB.',
    'The scene takes about {size} MB and a project file holds up to {max} MB.',
    'Die Szene belegt etwa {size} MB, eine Projektdatei fasst höchstens {max} MB.',
    'La scène occupe environ {size} Mo et un fichier de projet en accepte au plus {max} Mo.',
    'दृश्य लगभग {size} MB का है और प्रोजेक्ट फ़ाइल में अधिकतम {max} MB आते हैं।',
    '场景约占 {size} MB，项目文件最多容纳 {max} MB。',
  ],
  'fileLimit.mesh': [
    '«{name}» tiene {triangles} triángulos y un archivo de proyecto admite {max} por pieza.',
    '“{name}” has {triangles} triangles and a project file holds up to {max} per part.',
    '„{name}“ hat {triangles} Dreiecke, eine Projektdatei fasst höchstens {max} pro Teil.',
    '« {name} » a {triangles} triangles et un fichier de projet en accepte au plus {max} par pièce.',
    '“{name}” में {triangles} त्रिभुज हैं और प्रोजेक्ट फ़ाइल में प्रति हिस्सा अधिकतम {max} आते हैं।',
    '“{name}”有 {triangles} 个三角形，项目文件每个零件最多容纳 {max} 个。',
  ],
  'fileLimit.geometry': [
    'La escena suma {triangles} triángulos y un archivo de proyecto admite {max}.',
    'The scene adds up to {triangles} triangles and a project file holds up to {max}.',
    'Die Szene hat insgesamt {triangles} Dreiecke, eine Projektdatei fasst höchstens {max}.',
    'La scène totalise {triangles} triangles et un fichier de projet en accepte au plus {max}.',
    'दृश्य में कुल {triangles} त्रिभुज हैं और प्रोजेक्ट फ़ाइल में अधिकतम {max} आते हैं।',
    '场景共有 {triangles} 个三角形，项目文件最多容纳 {max} 个。',
  ],
  'fileLimit.objects': [
    'La escena tiene {count} objetos y un archivo de proyecto admite {max}.',
    'The scene has {count} objects and a project file holds up to {max}.',
    'Die Szene hat {count} Objekte, eine Projektdatei fasst höchstens {max}.',
    'La scène compte {count} objets et un fichier de projet en accepte au plus {max}.',
    'दृश्य में {count} वस्तुएँ हैं और प्रोजेक्ट फ़ाइल में अधिकतम {max} आती हैं।',
    '场景有 {count} 个对象，项目文件最多容纳 {max} 个。',
  ],
  'fileLimit.meshes': [
    'La escena y su historial tienen {count} mallas distintas y un archivo de proyecto admite {max}.',
    'The scene and its history have {count} distinct meshes and a project file holds up to {max}.',
    'Szene und Verlauf haben {count} verschiedene Netze, eine Projektdatei fasst höchstens {max}.',
    'La scène et son historique comptent {count} maillages distincts et un fichier de projet en accepte au plus {max}.',
    'दृश्य और उसके इतिहास में {count} अलग मेश हैं और प्रोजेक्ट फ़ाइल में अधिकतम {max} आते हैं।',
    '场景及其历史记录有 {count} 个不同网格，项目文件最多容纳 {max} 个。',
  ],
  'fileLimit.manifest': [
    'La escena y su historial tienen unos {size} MB de datos de objetos y un archivo de proyecto admite {max} MB.',
    'The scene and its history hold about {size} MB of object data and a project file holds up to {max} MB.',
    'Szene und Verlauf enthalten etwa {size} MB Objektdaten, eine Projektdatei fasst höchstens {max} MB.',
    'La scène et son historique contiennent environ {size} Mo de données d’objets et un fichier de projet en accepte au plus {max} Mo.',
    'दृश्य और उसके इतिहास में लगभग {size} MB वस्तु-डेटा है और प्रोजेक्ट फ़ाइल में अधिकतम {max} MB आते हैं।',
    '场景及其历史记录约有 {size} MB 对象数据，项目文件最多容纳 {max} MB。',
  ],
  'fileLimit.meshVertices': [
    '«{name}» tiene {vertices} vértices, más de los que admite un archivo de proyecto por pieza.',
    '“{name}” has {vertices} vertices, more than a project file holds per part.',
    '„{name}“ hat {vertices} Eckpunkte, mehr als eine Projektdatei pro Teil fasst.',
    '« {name} » a {vertices} sommets, plus qu’un fichier de projet n’en accepte par pièce.',
    '“{name}” में {vertices} शीर्ष हैं, जो प्रोजेक्ट फ़ाइल में प्रति हिस्सा आने वाली सीमा से अधिक हैं।',
    '“{name}”有 {vertices} 个顶点，超过项目文件每个零件可容纳的数量。',
  ],
  'fileLimit.full': [
    '{reason} {action}',
    '{reason} {action}',
    '{reason} {action}',
    '{reason} {action}',
    '{reason} {action}',
    '{reason}{action}',
  ],
  'fileLimit.toast': [
    '{head}. {detail}',
    '{head}. {detail}',
    '{head}. {detail}',
    '{head}. {detail}',
    '{head}। {detail}',
    '{head}。{detail}',
  ],
  'fileLimit.action': [
    'Guardar el proyecto no va a funcionar. Exporta las piezas (3MF o STL) o reduce la escena (Simplificar, quitar objetos) hasta que este aviso desaparezca.',
    'Saving the project will not work. Export the parts (3MF or STL) or reduce the scene (Simplify, remove objects) until this notice goes away.',
    'Das Projekt lässt sich so nicht speichern. Exportiere die Teile (3MF oder STL) oder verkleinere die Szene (Vereinfachen, Objekte entfernen), bis dieser Hinweis verschwindet.',
    'L’enregistrement du projet échouera. Exporte les pièces (3MF ou STL) ou réduis la scène (Simplifier, retirer des objets) jusqu’à ce que cet avis disparaisse.',
    'प्रोजेक्ट सहेजना काम नहीं करेगा। हिस्सों को निर्यात करें (3MF या STL) या दृश्य छोटा करें (सरल करें, वस्तुएँ हटाएँ) जब तक यह सूचना न हटे।',
    '项目将无法保存。请导出零件（3MF 或 STL），或缩减场景（简化、移除对象），直到此提示消失。',
  ],
  'fileLimit.actionMaybe': [
    'Es probable que guardar el proyecto no funcione. Exporta las piezas (3MF o STL) o reduce la escena (Simplificar, quitar objetos) hasta que este aviso desaparezca.',
    'Saving the project will probably fail. Export the parts (3MF or STL) or reduce the scene (Simplify, remove objects) until this notice goes away.',
    'Das Speichern des Projekts wird wahrscheinlich scheitern. Exportiere die Teile (3MF oder STL) oder verkleinere die Szene (Vereinfachen, Objekte entfernen), bis dieser Hinweis verschwindet.',
    'L’enregistrement du projet échouera probablement. Exporte les pièces (3MF ou STL) ou réduis la scène (Simplifier, retirer des objets) jusqu’à ce que cet avis disparaisse.',
    'प्रोजेक्ट सहेजना शायद काम नहीं करेगा। हिस्सों को निर्यात करें (3MF या STL) या दृश्य छोटा करें (सरल करें, वस्तुएँ हटाएँ) जब तक यह सूचना न हटे।',
    '项目很可能无法保存。请导出零件（3MF 或 STL），或缩减场景（简化、移除对象），直到此提示消失。',
  ],
} as const satisfies Record<string, Row>;

type SaveProgressKey = keyof typeof SAVE_PROGRESS_TABLE;

const pick = (index: number): Record<SaveProgressKey, string> =>
  Object.fromEntries(Object.entries(SAVE_PROGRESS_TABLE).map(([key, row]) => [key, (row as Row)[index]])) as Record<SaveProgressKey, string>;

export const SAVE_PROGRESS_ES = pick(0);
export const SAVE_PROGRESS_EN = pick(1);
export const SAVE_PROGRESS_DE = pick(2);
export const SAVE_PROGRESS_FR = pick(3);
export const SAVE_PROGRESS_HI = pick(4);
export const SAVE_PROGRESS_ZH = pick(5);
