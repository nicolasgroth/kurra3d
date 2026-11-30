/**
 * @file src/i18n/locales/modulos.ts
 * @description Textos del registro de módulos (pestaña «Módulos» de Ajustes, descripción de cada módulo y error
 * `module-disabled` del Command Bus) en los 6 idiomas. Cada clave se escribe una vez con sus 6 idiomas;
 * `MODULOS_<IDIOMA>` se mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

const MODULOS = {
  'dialog.settings.tab.modules': { es: 'Módulos', en: 'Modules', de: 'Module', fr: 'Modules', hi: 'मॉड्यूल', zh: '模块' },
  'modules.settings.intro': {
    es: 'Enciende o apaga funciones del estudio. Se guarda en este equipo, no en el proyecto.',
    en: 'Turn studio features on or off. Saved on this device, not in the project.',
    de: 'Schalte Funktionen des Studios ein oder aus. Wird auf diesem Gerät gespeichert, nicht im Projekt.',
    fr: 'Active ou désactive des fonctions du studio. Enregistré sur cet appareil, pas dans le projet.',
    hi: 'स्टूडियो की सुविधाएँ चालू या बंद करें। यह इस डिवाइस पर सहेजा जाता है, प्रोजेक्ट में नहीं।',
    zh: '开启或关闭工作室的功能。保存在本设备上,而不是项目中。',
  },
  'modules.settings.listLabel': { es: 'Módulos del estudio', en: 'Studio modules', de: 'Module des Studios', fr: 'Modules du studio', hi: 'स्टूडियो के मॉड्यूल', zh: '工作室模块' },
  'modules.settings.experimental': { es: 'Experimental', en: 'Experimental', de: 'Experimentell', fr: 'Expérimental', hi: 'प्रायोगिक', zh: '实验性' },
  'modules.settings.on': { es: 'Activo', en: 'On', de: 'Aktiv', fr: 'Activé', hi: 'चालू', zh: '已开启' },
  'modules.settings.off': { es: 'Apagado', en: 'Off', de: 'Aus', fr: 'Désactivé', hi: 'बंद', zh: '已关闭' },
  'modules.settings.requires': { es: 'Necesita: {list}', en: 'Needs: {list}', de: 'Benötigt: {list}', fr: 'Nécessite : {list}', hi: 'ज़रूरी: {list}', zh: '依赖:{list}' },
  'modules.settings.alsoOff': {
    es: 'También se apagó: {list}.',
    en: 'Also turned off: {list}.',
    de: 'Ebenfalls ausgeschaltet: {list}.',
    fr: 'Également désactivé : {list}.',
    hi: 'साथ में बंद हुआ: {list}।',
    zh: '同时已关闭:{list}。',
  },
  'modules.sectionView.description': {
    es: 'Vista de sección horizontal para ver el interior de las piezas: botón en la barra de vista con su altura, tecla X y entrada en la paleta.',
    en: 'Horizontal section view to see inside parts: view bar button with its height, X key and palette entry.',
    de: 'Horizontale Schnittansicht, um ins Innere der Teile zu sehen: Schaltfläche in der Ansichtsleiste mit ihrer Höhe, Taste X und Eintrag in der Palette.',
    fr: 'Vue en coupe horizontale pour voir l’intérieur des pièces : bouton de la barre de vue avec sa hauteur, touche X et entrée dans la palette.',
    hi: 'हिस्सों के अंदर देखने के लिए क्षैतिज सेक्शन व्यू: व्यू बार में ऊँचाई के साथ बटन, X कुंजी और पैलेट में प्रविष्टि।',
    zh: '水平剖面视图,用于查看零件内部:视图栏按钮及其高度、X 键和命令面板条目。',
  },
  'bus.error.moduleDisabled': {
    es: 'El módulo «{module}» está apagado. Enciéndelo en Ajustes › Módulos.',
    en: 'The “{module}” module is turned off. Turn it on in Settings › Modules.',
    de: 'Das Modul „{module}“ ist ausgeschaltet. Schalte es unter Einstellungen › Module ein.',
    fr: 'Le module « {module} » est désactivé. Active-le dans Paramètres › Modules.',
    hi: '“{module}” मॉड्यूल बंद है। इसे सेटिंग्स › मॉड्यूल में चालू करें।',
    zh: '“{module}”模块已关闭。请在 设置 › 模块 中开启。',
  },
  'bus.error.moduleDisabledServer': {
    es: 'El módulo «{module}» está apagado en el servidor MCP (por la variable KURA_MODULES o por ser experimental). Enciéndelo con KURA_MODULES o conecta la app.',
    en: 'The “{module}” module is turned off on the MCP server (by the KURA_MODULES variable or because it is experimental). Turn it on with KURA_MODULES or connect the app.',
    de: 'Das Modul „{module}“ ist auf dem MCP-Server ausgeschaltet (durch die Variable KURA_MODULES oder weil es experimentell ist). Schalte es mit KURA_MODULES ein oder verbinde die App.',
    fr: 'Le module « {module} » est désactivé sur le serveur MCP (par la variable KURA_MODULES ou parce qu’il est expérimental). Active-le avec KURA_MODULES ou connecte l’app.',
    hi: '“{module}” मॉड्यूल MCP सर्वर पर बंद है (KURA_MODULES चर के कारण या प्रायोगिक होने के कारण)। इसे KURA_MODULES से चालू करें या ऐप कनेक्ट करें।',
    zh: '“{module}”模块在 MCP 服务器上已关闭(由于 KURA_MODULES 变量或因其为实验性模块)。请用 KURA_MODULES 开启,或连接应用。',
  },
  'modules.settings.blockedBy': {
    es: 'No se puede encender: necesita {list}, que está apagado.',
    en: 'Can’t be turned on: it needs {list}, which is off.',
    de: 'Kann nicht eingeschaltet werden: benötigt {list}, das ausgeschaltet ist.',
    fr: 'Impossible de l’activer : il nécessite {list}, qui est désactivé.',
    hi: 'चालू नहीं किया जा सकता: इसे {list} चाहिए, जो बंद है।',
    zh: '无法开启:它依赖 {list},而该模块已关闭。',
  },
} as const satisfies Record<string, Row>;

type Lang = keyof Row;
type Dict = { [K in keyof typeof MODULOS]: string };

function pick(lang: Lang): Dict {
  return Object.fromEntries(Object.entries(MODULOS).map(([key, row]) => [key, row[lang]])) as Dict;
}

export const MODULOS_ES = pick('es');
export const MODULOS_EN = pick('en');
export const MODULOS_DE = pick('de');
export const MODULOS_FR = pick('fr');
export const MODULOS_HI = pick('hi');
export const MODULOS_ZH = pick('zh');
