/**
 * @file src/i18n/locales/modulosDividir.ts
 * @description Textos de los módulos de Dividir en Ajustes › Módulos, en los 6 idiomas: la descripción de Dividir
 * (`kura.split`) y el nombre y la descripción de sus formas experimentales «Cortes a mano» (`kura.split-manual`) y «Por
 * las partes de la figura» (`kura.split-natural`, cuyo nombre reutiliza `split.strategy.natural`). `modulos.ts` los
 * mezcla en cada diccionario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type Row = { es: string; en: string; de: string; fr: string; hi: string; zh: string };

export const MODULOS_DIVIDIR = {
  'modules.split.description': {
    es: 'Divide una pieza que no cabe en la cama en trozos que sí caben, con conectores en cada unión y marcas de pareja. Las otras formas de dividir son módulos que lo necesitan.',
    en: 'Splits a part that does not fit the bed into pieces that do, with connectors at each joint and mating marks. The other ways to split are modules that need it.',
    de: 'Teilt ein Teil, das nicht aufs Druckbett passt, in Stücke, die passen, mit Verbindern an jeder Fuge und Passmarken. Die anderen Teilungsarten sind Module, die es benötigen.',
    fr: 'Divise une pièce trop grande pour le plateau en morceaux qui tiennent, avec des connecteurs à chaque jonction et des repères d’appariement. Les autres façons de diviser sont des modules qui en ont besoin.',
    hi: 'बेड पर न आने वाले पुर्ज़े को ऐसे टुकड़ों में बाँटता है जो आ जाएँ, हर जोड़ पर कनेक्टर और जोड़ी के निशान के साथ। बाँटने के बाकी तरीके ऐसे मॉड्यूल हैं जिन्हें इसकी ज़रूरत है।',
    zh: '把放不进打印床的零件分成放得下的小块,每个接合处带连接件和配对标记。其他分割方式是依赖它的模块。',
  },
  'modules.splitManual.name': { es: 'Cortes a mano', en: 'Manual cuts', de: 'Schnitte von Hand', fr: 'Coupes à la main', hi: 'हाथ से कट', zh: '手动切割' },
  'modules.splitManual.description': {
    es: 'Agrega a Dividir la forma «A mano»: tú eliges cada plano de corte, su posición y su inclinación, partiendo o no de la rejilla automática.',
    en: 'Adds the «Manual» way to Split: you choose each cut plane, its position and its tilt, starting from the automatic grid or not.',
    de: 'Fügt dem Teilen die Art «Von Hand» hinzu: Du wählst jede Schnittebene, ihre Lage und ihre Neigung, mit oder ohne automatisches Raster als Ausgang.',
    fr: 'Ajoute à Diviser la façon «À la main» : tu choisis chaque plan de coupe, sa position et son inclinaison, en partant ou non de la grille automatique.',
    hi: 'बाँटने में «हाथ से» तरीका जोड़ता है: हर कट समतल, उसकी जगह और झुकाव आप चुनते हैं, स्वचालित ग्रिड से शुरू करके या नहीं।',
    zh: '为分割添加「手动」方式:由你选择每个切割平面、位置和倾斜角度,可以从自动网格开始,也可以不。',
  },
  'modules.splitNatural.description': {
    es: 'Agrega a Dividir la forma «Por las partes de la figura»: corta en los estrechamientos (cuello, cintura, tobillos). Lo reemplazará «Dividir por zonas».',
    en: 'Adds the «By the parts of the figure» way to Split: it cuts at the narrowings (neck, waist, ankles). «Split by zones» will replace it.',
    de: 'Fügt dem Teilen die Art «Nach den Teilen der Figur» hinzu: Schneidet an den Verengungen (Hals, Taille, Knöchel). «Nach Zonen teilen» wird es ersetzen.',
    fr: 'Ajoute à Diviser la façon «Selon les parties de la figurine» : coupe aux rétrécissements (cou, taille, chevilles). «Diviser par zones» la remplacera.',
    hi: 'बाँटने में «आकृति के हिस्सों के अनुसार» तरीका जोड़ता है: संकरी जगहों (गर्दन, कमर, टखने) पर काटता है। «ज़ोन के अनुसार बाँटें» इसकी जगह लेगा।',
    zh: '为分割添加「按人物的部位」方式:在收窄处(脖子、腰、脚踝)切割。之后将由「按区域分割」取代。',
  },
} satisfies Record<string, Row>;
