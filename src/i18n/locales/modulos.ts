/**
 * @file src/i18n/locales/modulos.ts
 * @description Textos del registro de módulos (pestaña «Módulos» de Ajustes, descripción de cada módulo y error
 * `module-disabled` del Command Bus) en los 6 idiomas, más los del panel de la Vista de corte (`vistaCorte.ts`) y los de Dividir por zonas (`zonas.ts`) y los de los módulos de Dividir (`modulosDividir.ts`) y los de Detallar (`detallar.ts`). Cada clave se escribe una vez con sus 6 idiomas;
 * `MODULOS_<IDIOMA>` se mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { VISTA_CORTE } from './vistaCorte';
import { ZONAS } from './zonas';
import { ZONAS_PANEL } from './zonasPanel';
import { MODULOS_DIVIDIR } from './modulosDividir';
import { DETALLAR } from './detallar';

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

const MODULOS = {
  ...VISTA_CORTE,
  ...ZONAS,
  ...ZONAS_PANEL,
  ...MODULOS_DIVIDIR,
  ...DETALLAR,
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
    es: 'Corta las piezas con un plano horizontal, vertical o inclinado y muestra la sección rellena, con su área y si cierra: botón en la barra de vista, tecla X, paleta y herramientas MCP.',
    en: 'Cuts parts with a horizontal, vertical or tilted plane and shows the filled section, with its area and whether it closes: view bar button, X key, palette and MCP tools.',
    de: 'Schneidet Teile mit einer waagrechten, senkrechten oder geneigten Ebene und zeigt den gefüllten Schnitt mit Fläche und ob er geschlossen ist: Schaltfläche in der Ansichtsleiste, Taste X, Palette und MCP-Werkzeuge.',
    fr: 'Coupe les pièces par un plan horizontal, vertical ou incliné et montre la coupe remplie, avec son aire et si elle est fermée : bouton de la barre de vue, touche X, palette et outils MCP.',
    hi: 'हिस्सों को क्षैतिज, ऊर्ध्वाधर या झुके तल से काटता है और भरा हुआ सेक्शन, उसका क्षेत्रफल और वह बंद है या नहीं दिखाता है: व्यू बार बटन, X कुंजी, पैलेट और MCP टूल।',
    zh: '用水平、竖直或倾斜平面剖切零件,显示填充的剖面及其面积和是否闭合:视图栏按钮、X 键、命令面板和 MCP 工具。',
  },
  'modules.fitCheck.description': {
    es: 'Revisa si las piezas y referencias chocan o quedan justas, sin cambiar la escena: acción «Comprobar encaje…» en Analizar, su panel, el resaltado del par en el visor, el aviso tras «Ajustar a la impresora» y la herramienta MCP.',
    en: 'Checks whether parts and references overlap or are too tight, without changing the scene: “Check fit…” action in Analyze, its panel, the pair highlight in the viewport, the notice after “Fit to printer” and the MCP tool.',
    de: 'Prüft, ob sich Teile und Referenzen überschneiden oder zu eng sitzen, ohne die Szene zu ändern: Aktion „Passung prüfen…“ unter Analysieren, ihr Bereich, die Hervorhebung des Paars in der Ansicht, der Hinweis nach „An den Drucker anpassen“ und das MCP-Werkzeug.',
    fr: 'Vérifie si les pièces et références se chevauchent ou sont trop justes, sans modifier la scène : action « Vérifier l’ajustement… » dans Analyser, son panneau, la mise en évidence de la paire dans la vue, l’avis après « Ajuster à l’imprimante » et l’outil MCP.',
    hi: 'दृश्य बदले बिना जाँचता है कि भाग और संदर्भ आपस में घुसते हैं या बहुत तंग हैं: विश्लेषण में “फ़िट जाँचें…” क्रिया, उसका पैनल, व्यूपोर्ट में जोड़ी की हाइलाइट, “प्रिंटर में फ़िट करें” के बाद की सूचना और MCP टूल।',
    zh: '检查零件和参考是否重叠或过紧,不会改动场景:“分析”中的“检查装配…”操作、其面板、视图中高亮的配对、“适配打印机”之后的提示以及 MCP 工具。',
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
