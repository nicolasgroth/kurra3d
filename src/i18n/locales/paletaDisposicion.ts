/**
 * @file src/i18n/locales/paletaDisposicion.ts
 * @description Textos de la paleta de comandos y la lista de Atajos: cambiar de disposición
 * (Foco/Clásico), pieza siguiente/anterior, mostrar u ocultar piezas y buscar pieza, en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };
type Lang = keyof Row;

const PALETA_DISPOSICION = {
  'layoutPalette.group': { es: 'Disposición y piezas', en: 'Layout and parts', de: 'Layout und Teile', fr: 'Disposition et pièces', hi: 'लेआउट और भाग', zh: '布局与零件' },
  // Mismo texto en Clásico y en Foco: la paleta debe ser idéntica en las dos disposiciones (paridad de Foco).
  'layoutPalette.layout.toggle': { es: 'Cambiar de disposición (Clásico o Foco)', en: 'Switch layout (Classic or Foco)', de: 'Layout wechseln (Klassisch oder Foco)', fr: 'Changer de disposition (Classique ou Foco)', hi: 'लेआउट बदलें (क्लासिक या Foco)', zh: '切换布局（经典或 Foco）' },
  'layoutPalette.layout.keywords': {
    es: 'foco clásico diseño disposición layout interfaz',
    en: 'foco classic layout design interface switch',
    de: 'foco klassisch layout design oberfläche wechseln',
    fr: 'foco classique disposition design interface basculer',
    hi: 'foco क्लासिक लेआउट डिज़ाइन इंटरफ़ेस बदलें',
    zh: 'foco 经典 布局 设计 界面 切换',
  },
  'layoutPalette.layout.help': {
    es: 'Cambiar entre Foco y Clásico (en Mac, F8 puede requerir Fn)',
    en: 'Switch between Foco and Classic (on Mac, F8 may need Fn)',
    de: 'Zwischen Foco und Klassisch wechseln (am Mac ggf. mit Fn)',
    fr: 'Basculer entre Foco et Classique (sur Mac, F8 peut demander Fn)',
    hi: 'Foco और क्लासिक के बीच बदलें (Mac पर F8 के लिए Fn चाहिए हो सकता है)',
    zh: '在 Foco 与经典之间切换(Mac 上 F8 可能需要按 Fn)',
  },
  'layoutPalette.next': { es: 'Pieza siguiente', en: 'Next part', de: 'Nächstes Teil', fr: 'Pièce suivante', hi: 'अगला भाग', zh: '下一个零件' },
  'layoutPalette.previous': { es: 'Pieza anterior', en: 'Previous part', de: 'Vorheriges Teil', fr: 'Pièce précédente', hi: 'पिछला भाग', zh: '上一个零件' },
  'layoutPalette.next.keywords': {
    es: 'pieza siguiente avanzar recorrer seleccionar',
    en: 'next part piece forward cycle select',
    de: 'nächstes teil weiter durchlaufen auswählen',
    fr: 'pièce suivante avancer parcourir sélectionner',
    hi: 'अगला भाग आगे चुनें',
    zh: '下一个 零件 选择 循环',
  },
  'layoutPalette.previous.keywords': {
    es: 'pieza anterior retroceder recorrer seleccionar',
    en: 'previous part piece back cycle select',
    de: 'vorheriges teil zurück durchlaufen auswählen',
    fr: 'pièce précédente reculer parcourir sélectionner',
    hi: 'पिछला भाग पीछे चुनें',
    zh: '上一个 零件 选择 循环',
  },
  'layoutPalette.list': { es: 'Mostrar u ocultar piezas', en: 'Show or hide parts', de: 'Teile ein- oder ausblenden', fr: 'Afficher ou masquer les pièces', hi: 'भाग दिखाएँ या छिपाएँ', zh: '显示或隐藏零件' },
  'layoutPalette.list.keywords': {
    es: 'piezas lista escena panel árbol mostrar ocultar',
    en: 'parts list scene panel tree show hide',
    de: 'teile liste szene panel baum ein ausblenden',
    fr: 'pièces liste scène panneau arbre afficher masquer',
    hi: 'भाग सूची दृश्य पैनल दिखाएँ छिपाएँ',
    zh: '零件 列表 场景 面板 显示 隐藏',
  },
  'layoutPalette.search': { es: 'Buscar pieza', en: 'Find part', de: 'Teil suchen', fr: 'Chercher une pièce', hi: 'भाग खोजें', zh: '查找零件' },
  'layoutPalette.search.keywords': {
    es: 'buscar pieza encontrar filtrar nombre escena',
    en: 'find search part filter name scene',
    de: 'suchen teil finden filtern name szene',
    fr: 'chercher pièce trouver filtrer nom scène',
    hi: 'खोजें भाग फ़िल्टर नाम दृश्य',
    zh: '查找 搜索 零件 过滤 名称 场景',
  },
  'layoutPalette.noParts': { es: 'La escena no tiene piezas', en: 'The scene has no parts', de: 'Die Szene hat keine Teile', fr: 'La scène n’a aucune pièce', hi: 'दृश्य में कोई भाग नहीं है', zh: '场景中没有零件' },
} satisfies Record<string, Row>;

type Dict = { [K in keyof typeof PALETA_DISPOSICION]: string };

function pick(lang: Lang): Dict {
  return Object.fromEntries(Object.entries(PALETA_DISPOSICION).map(([key, row]) => [key, row[lang]])) as Dict;
}

export const PALETA_DISPOSICION_ES = pick('es');
export const PALETA_DISPOSICION_EN = pick('en');
export const PALETA_DISPOSICION_DE = pick('de');
export const PALETA_DISPOSICION_FR = pick('fr');
export const PALETA_DISPOSICION_HI = pick('hi');
export const PALETA_DISPOSICION_ZH = pick('zh');
