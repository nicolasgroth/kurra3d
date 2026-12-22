/**
 * @file src/i18n/locales/avanceCancelar.ts
 * @description Nombres y fases del cuadro de operación (lote J): operaciones que antes salían como «Procesando»
 * (Reparar, Suavizar, Orientar, Ajustar, Comprobar encaje, imán, torreta, ojal, paso de cable, importar, exportar,
 * abrir proyecto, primitivas y piezas modulares), las fases del motor en palabras, «paso n de m» y el motivo de
 * Cancelar apagado al escribir un archivo, en los 6 idiomas. Cada clave lleva [es, en, de, fr, hi, zh].
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = readonly [es: string, en: string, de: string, fr: string, hi: string, zh: string];

const PROGRESS_TABLE = {
  'progress.op.repair': ['Reparar malla', 'Repair mesh', 'Netz reparieren', 'Réparer le maillage', 'मेश सुधारें', '修复网格'],
  'progress.op.smooth': ['Suavizar', 'Smooth', 'Glätten', 'Lisser', 'चिकना करें', '平滑'],
  'progress.op.orient': ['Orientar para imprimir', 'Orient for printing', 'Für den Druck ausrichten', 'Orienter pour l’impression', 'प्रिंट के लिए दिशा दें', '调整打印朝向'],
  'progress.op.orient_analyze': ['Buscar orientaciones', 'Find orientations', 'Ausrichtungen suchen', 'Rechercher des orientations', 'दिशाएँ खोजें', '查找朝向'],
  'progress.op.fit_to_bed': ['Ajustar a la impresora', 'Fit to printer', 'An den Drucker anpassen', 'Ajuster à l’imprimante', 'प्रिंटर में फ़िट करें', '适配打印机'],
  'progress.op.fit_to_bed_analyze': ['Analizar el ajuste a la impresora', 'Analyze fit to printer', 'Anpassung an den Drucker prüfen', 'Analyser l’ajustement à l’imprimante', 'प्रिंटर में फ़िट का विश्लेषण', '分析打印机适配'],
  'progress.op.fit_check': ['Comprobar encaje', 'Check fit', 'Passung prüfen', 'Vérifier l’ajustement', 'फ़िट जाँचें', '检查配合'],
  'progress.op.magnet_pocket': ['Alojamiento para imán', 'Magnet pocket', 'Magnettasche', 'Logement d’aimant', 'चुंबक खाँचा', '磁铁槽'],
  'progress.op.screw_boss': ['Torreta para tornillo', 'Screw boss', 'Schraubdom', 'Bossage de vis', 'पेंच बॉस', '螺丝柱'],
  'progress.op.keyhole': ['Ojal para colgar', 'Keyhole hanger', 'Schlüssellochaufhängung', 'Trou d’accroche', 'की-होल हैंगर', '钥匙孔挂孔'],
  'progress.op.cable_pass': ['Paso de cable', 'Cable pass', 'Kabeldurchführung', 'Passage de câble', 'केबल मार्ग', '过线孔'],
  'progress.op.update_primitive_params': ['Actualizar parámetros', 'Update parameters', 'Parameter aktualisieren', 'Mettre à jour les paramètres', 'पैरामीटर अपडेट करें', '更新参数'],
  'progress.op.import_mesh': ['Importar modelo', 'Import model', 'Modell importieren', 'Importer le modèle', 'मॉडल आयात करें', '导入模型'],
  'progress.op.replace_mesh': ['Reemplazar malla', 'Replace mesh', 'Netz ersetzen', 'Remplacer le maillage', 'मेश बदलें', '替换网格'],
  'progress.op.import_module': ['Importar como módulo', 'Import as module', 'Als Modul importieren', 'Importer comme module', 'मॉड्यूल के रूप में आयात करें', '作为模块导入'],
  'progress.op.modular': ['Agregar pieza', 'Add piece', 'Teil hinzufügen', 'Ajouter une pièce', 'भाग जोड़ें', '添加部件'],
  'progress.op.primitive': ['Crear primitiva', 'Create primitive', 'Grundkörper erstellen', 'Créer une primitive', 'प्रिमिटिव बनाएँ', '创建基本体'],
  'progress.op.export': ['Exportar', 'Export', 'Exportieren', 'Exporter', 'निर्यात करें', '导出'],
  'progress.op.project_open': ['Abrir proyecto', 'Open project', 'Projekt öffnen', 'Ouvrir le projet', 'प्रोजेक्ट खोलें', '打开项目'],
  'progress.phase.init': ['Preparando el motor', 'Starting the engine', 'Engine wird vorbereitet', 'Préparation du moteur', 'इंजन तैयार हो रहा है', '正在准备引擎'],
  'progress.phase.compute': ['Calculando', 'Computing', 'Wird berechnet', 'Calcul en cours', 'गणना हो रही है', '正在计算'],
  'progress.phase.weld': ['Uniendo vértices sueltos', 'Welding loose vertices', 'Lose Punkte werden verschweißt', 'Soudure des sommets libres', 'ढीले शीर्ष जोड़े जा रहे हैं', '正在焊接松散顶点'],
  'progress.phase.shells': ['Revisando las piezas', 'Checking the shells', 'Teilkörper werden geprüft', 'Vérification des coques', 'खोल जाँचे जा रहे हैं', '正在检查壳体'],
  'progress.phase.verify': ['Verificando la malla', 'Verifying the mesh', 'Netz wird geprüft', 'Vérification du maillage', 'मेश सत्यापित हो रहा है', '正在验证网格'],
  'progress.phase.prepareMesh': ['Preparando la malla', 'Preparing the mesh', 'Netz wird vorbereitet', 'Préparation du maillage', 'मेश तैयार हो रहा है', '正在准备网格'],
  'progress.phase.refine': ['Refinando, paso {done} de {total}', 'Refining, step {done} of {total}', 'Verfeinern, Schritt {done} von {total}', 'Affinage, étape {done} sur {total}', 'परिष्करण, चरण {total} में से {done}', '正在细化，第 {done}/{total} 步'],
  'progress.phase.guard': ['Revisando bordes', 'Checking edges', 'Kanten werden geprüft', 'Vérification des arêtes', 'किनारे जाँचे जा रहे हैं', '正在检查边缘'],
  'progress.phase.protect': ['Protegiendo bordes', 'Protecting edges', 'Kanten werden geschützt', 'Protection des arêtes', 'किनारे सुरक्षित किए जा रहे हैं', '正在保护边缘'],
  'progress.phase.topology': ['Leyendo la forma', 'Reading the shape', 'Form wird gelesen', 'Lecture de la forme', 'आकार पढ़ा जा रहा है', '正在读取形状'],
  'progress.phase.proxy': ['Preparando una copia liviana', 'Preparing a lighter copy', 'Leichtere Kopie wird vorbereitet', 'Préparation d’une copie allégée', 'हल्की प्रति तैयार हो रही है', '正在准备轻量副本'],
  'progress.phase.zones': ['Detectando zonas', 'Detecting zones', 'Zonen werden erkannt', 'Détection des zones', 'क्षेत्र पहचाने जा रहे हैं', '正在检测区域'],
  'progress.phase.edits': ['Aplicando tus cambios', 'Applying your edits', 'Deine Änderungen werden angewendet', 'Application de vos modifications', 'आपके बदलाव लागू हो रहे हैं', '正在应用你的修改'],
  'progress.phase.plan': ['Planeando los cortes', 'Planning the cuts', 'Schnitte werden geplant', 'Planification des coupes', 'कट की योजना बन रही है', '正在规划切割'],
  'progress.phase.read': ['Leyendo el archivo', 'Reading the file', 'Datei wird gelesen', 'Lecture du fichier', 'फ़ाइल पढ़ी जा रही है', '正在读取文件'],
  'progress.phase.build': ['Generando los archivos', 'Generating the files', 'Dateien werden erzeugt', 'Génération des fichiers', 'फ़ाइलें बन रही हैं', '正在生成文件'],
  'progress.phase.write': ['Escribiendo el archivo', 'Writing the file', 'Datei wird geschrieben', 'Écriture du fichier', 'फ़ाइल लिखी जा रही है', '正在写入文件'],
  'progress.phase.scene': ['Armando la escena', 'Building the scene', 'Szene wird aufgebaut', 'Construction de la scène', 'दृश्य बन रहा है', '正在构建场景'],
  'progress.phase.fitMeasure': ['Midiendo las piezas frente a la cama', 'Measuring the pieces against the bed', 'Teile werden mit dem Druckbett verglichen', 'Mesure des pièces par rapport au plateau', 'भागों को बेड से मापा जा रहा है', '正在对照打印床测量零件'],
  'progress.phase.orientCandidates': ['Probando orientaciones', 'Trying orientations', 'Ausrichtungen werden getestet', 'Essai des orientations', 'दिशाएँ आज़माई जा रही हैं', '正在尝试朝向'],
  'progress.op.connector_check': ['Comprobar conectores', 'Check connectors', 'Verbinder prüfen', 'Vérifier les connecteurs', 'कनेक्टर जाँचें', '检查连接件'],
  'progress.phase.connectors': ['Comprobando que los conectores caben en el corte', 'Checking that the connectors fit the cut', 'Es wird geprüft, ob die Verbinder in den Schnitt passen', 'Vérification que les connecteurs tiennent dans la coupe', 'जाँच हो रही है कि कनेक्टर कट में आते हैं', '正在检查连接件能否放入切口'],
  'progress.phase.hollow': ['Vaciando la pieza', 'Hollowing the part', 'Teil wird ausgehöhlt', 'Évidement de la pièce', 'भाग को खोखला किया जा रहा है', '正在掏空零件'],
  'progress.phase.planeCut': ['Cortando la pieza y ajustando los conectores', 'Cutting the part and fitting the connectors', 'Teil wird geschnitten, Verbinder werden eingepasst', 'Coupe de la pièce et ajustement des connecteurs', 'भाग काटा जा रहा है और कनेक्टर लगाए जा रहे हैं', '正在切割零件并装配连接件'],
  'progress.blocked.connectors': ['Esta comprobación no se puede interrumpir a medias; termina en unos segundos.', 'This check can’t be interrupted midway; it finishes in a few seconds.', 'Diese Prüfung lässt sich nicht zwischendurch abbrechen; sie ist in wenigen Sekunden fertig.', 'Cette vérification ne peut pas être interrompue en cours de route ; elle se termine dans quelques secondes.', 'यह जाँच बीच में रोकी नहीं जा सकती; यह कुछ सेकंड में पूरी हो जाती है।', '此检查无法中途中断，几秒后即可完成。'],
  'progress.step': ['Paso {index} de {count}', 'Step {index} of {count}', 'Schritt {index} von {count}', 'Étape {index} sur {count}', 'चरण {count} में से {index}', '第 {index}/{count} 步'],
  'progress.cancelAsk.title': ['¿Cancelar {op}?', 'Cancel {op}?', '{op} abbrechen?', 'Annuler {op} ?', '{op} रद्द करें?', '要取消“{op}”吗？'],
  'progress.cancelAsk.message': ['Se corta {op} y la escena queda como estaba. La operación sigue corriendo mientras decides.', 'This stops {op} and the scene stays as it was. The operation keeps running while you decide.', '{op} wird abgebrochen und die Szene bleibt, wie sie war. Die Operation läuft weiter, während du entscheidest.', 'Cela interrompt {op} et la scène reste comme avant. L’opération continue pendant que vous décidez.', '{op} रोका जाएगा और दृश्य जैसा था वैसा रहेगा। आपके निर्णय लेने तक ऑपरेशन चलता रहता है।', '将停止“{op}”，场景保持原样。你决定期间操作仍在继续。'],
  // Nombre de la operación dentro de la pregunta cuando el del cuadro es un gerundio («Guardando el proyecto»).
  'progress.cancelOp.project_save': ['el guardado del proyecto', 'saving the project', 'Speichern des Projekts', 'l’enregistrement du projet', 'प्रोजेक्ट सहेजना', '保存项目'],
  'progress.cancelOp.split_for_bed': ['la división para la cama', 'splitting for the bed', 'Teilen fürs Druckbett', 'la découpe pour le plateau', 'बेड के लिए विभाजन', '按打印平台分割'],
  'progress.cancelOp.generic': ['la operación', 'the operation', 'Vorgang', 'l’opération', 'ऑपरेशन', '操作'],
  'progress.cancelAsk.tooLate': ['La operación terminó antes de poder cancelarse.', 'The operation finished before it could be cancelled.', 'Die Operation war fertig, bevor sie abgebrochen werden konnte.', 'L’opération s’est terminée avant de pouvoir être annulée.', 'ऑपरेशन रद्द होने से पहले ही पूरा हो गया।', '操作在取消之前已完成。'],
  'export.alreadyRunning': ['Ya hay una exportación en curso: espera a que termine o cancélala.', 'An export is already running: wait for it to finish or cancel it.', 'Es läuft bereits ein Export: Warte, bis er fertig ist, oder brich ihn ab.', 'Une exportation est déjà en cours : attendez la fin ou annulez-la.', 'एक निर्यात पहले से चल रहा है: उसके पूरा होने तक रुकें या उसे रद्द करें।', '已有导出正在进行：请等待完成或将其取消。'],
  'progress.cancelAsk.confirm': ['Sí, cancelar', 'Yes, cancel', 'Ja, abbrechen', 'Oui, annuler', 'हाँ, रद्द करें', '是，取消'],
  'progress.cancelAsk.keep': ['Seguir', 'Keep going', 'Weiter', 'Continuer', 'जारी रखें', '继续'],
  'settings.confirmCancel.label': ['Confirmar antes de cancelar una operación', 'Confirm before cancelling an operation', 'Vor dem Abbrechen einer Operation nachfragen', 'Confirmer avant d’annuler une opération', 'किसी ऑपरेशन को रद्द करने से पहले पुष्टि करें', '取消操作前先确认'],
  'settings.confirmCancel.help': ['Al pulsar Cancelar o Esc en una operación larga, se pregunta antes de cortarla. Apagado, se corta de inmediato. Se guarda en este equipo.', 'Pressing Cancel or Esc on a long operation asks first. When off, it stops right away. Saved on this device.', 'Bei Abbrechen oder Esc während einer langen Operation wird zuerst nachgefragt. Ausgeschaltet wird sofort abgebrochen. Wird auf diesem Gerät gespeichert.', 'Annuler ou Échap pendant une longue opération demande d’abord confirmation. Désactivé, l’opération s’arrête aussitôt. Enregistré sur cet appareil.', 'लंबे ऑपरेशन में रद्द करें या Esc दबाने पर पहले पूछा जाता है। बंद होने पर तुरंत रुक जाता है। इस डिवाइस पर सहेजा जाता है।', '在长时间操作中按“取消”或 Esc 时会先询问；关闭后立即停止。保存在此设备上。'],
  'progress.blocked.write': ['No se puede cancelar mientras se escribe el archivo: quedaría a medias.', 'Can’t cancel while the file is being written: it would be left half-written.', 'Abbrechen ist nicht möglich, während die Datei geschrieben wird: Sie bliebe unvollständig.', 'Impossible d’annuler pendant l’écriture du fichier : il resterait incomplet.', 'फ़ाइल लिखते समय रद्द नहीं किया जा सकता: वह अधूरी रह जाएगी।', '正在写入文件，无法取消：否则文件会不完整。'],
} as const satisfies Record<string, Row>;

type ProgressKey = keyof typeof PROGRESS_TABLE;

const pick = (index: number): Record<ProgressKey, string> =>
  Object.fromEntries(Object.entries(PROGRESS_TABLE).map(([key, row]) => [key, (row as Row)[index]])) as Record<ProgressKey, string>;

export const PROGRESS_ES = pick(0);
export const PROGRESS_EN = pick(1);
export const PROGRESS_DE = pick(2);
export const PROGRESS_FR = pick(3);
export const PROGRESS_HI = pick(4);
export const PROGRESS_ZH = pick(5);
