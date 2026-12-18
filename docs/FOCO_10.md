<!--
 * @file docs/FOCO_10.md
 * @description Foco 10 · Ajustes rápidos de grupo
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 10 · Ajustes rápidos de grupo

**17 de diciembre de 2026** · Rama local `codex/foco-08` · Continuación de [Foco 09](FOCO_09.md) a partir de `b24a2890`.

La continuación está en [Foco 11](FOCO_11.md). Comparte el arrastre con piezas individuales, unifica los botones de acción y detalla la integración de los lotes de exportación y volumen real.

## Uso

En [la vista previa](http://127.0.0.1:5193/?foco=1) seleccionar dos o más piezas y abrir **Grupo y transformación**. Las teclas M, R y S abren respectivamente Mover, Rotar y Escalar. El bloque con iconos indica el modo activo y cada modo conserva su borrador para esa selección.

| Gesto | Resultado |
| --- | --- |
| Pulsar − o +, o usar las flechas verticales del campo | Cambia el borrador en 1 mm, 1° o 1 punto porcentual. |
| Arrastrar la letra o la cifra hacia arriba o abajo | Aumenta o reduce el valor sin soltar. El umbral de inicio es de 6 px y el paso normal es de 8 px. |
| Mantener Shift, o bien Alt, Ctrl o Cmd | Multiplica los pasos nuevos por 10 o por 0,1 respectivamente. |
| Clic en el valor | Permite escribir, usar coma decimal o expresiones como `1cm + 5mm` al mover. |
| Escape durante el arrastre con el ratón o cancelación táctil | Recupera el valor anterior al gesto. |
| Aplicar o Intro | Transforma todo el conjunto en un paso de Deshacer. Se conservan la rotación en Z y la escala proporcional de Clásico. |

Las cabeceras de escritorio pasan de 41 a 33 px y acentúan el icono. En pantallas con puntero táctil se mantienen los 44 px. Agrupar o Desagrupar y Combinar ocupan botones cuadrados. Con las etiquetas de Foco activadas, los nombres aparecen bajo los iconos. Estos comandos se conservan separados de Aplicar.

## Alcance y coordinación

- **F10-01**. `src/components/foco/focoSelection.css` compacta las cabeceras. `focoGroupControls.css` organiza las acciones y los tres modos.
- **F10-02**. `FocoGroupControls.tsx` conserva los borradores locales, valida los datos y maneja los gestos. `src/i18n/locales/foco.ts` añade la ayuda en los seis idiomas.
- **F10-03**. El único componente compartido editado es `src/components/inspector/GroupTransformCard.tsx`. Centraliza la conversión de ejes y la llamada existente a la transformación rígida con historial. Clásico conserva sus campos. Se mantiene la traducción de posición en milímetros, la rotación en Z y la escala uniforme.
- **F10-04**. Un agente de pruebas añadió casos en `src/components/foco/groupControls.test.tsx`. El recorrido `e2e/foco-grupo.spec.ts` prueba ratón, teclado, toque y cancelación en Chromium.
- La consulta de main local y remoto dio `31d9cdc0`, ya incorporado en `cd830c3d`. Se revisó la integración de Importar sin pausa. Se mantuvo una única vista de Foco en 5193. No se cambiaron motor, proyecto, formato, paleta, servidor MCP ni rama principal.

## Verificación y evaluación

El primer arrastre desde una cifra inició la acción nativa de arrastrar texto. Se corrigió y se volvió a comprobar con siete piezas de `NeroBlackClover_SeparatePlate.3mf`. La revisión independiente también identificó un salto al cambiar Shift durante el arrastre y pérdida del foco al pulsar Intro en un dato inválido. Se corrigieron el cálculo por tramos y el foco del primer campo inválido.

- `node scripts/comprobar-foco.mjs interfaz` aprobó tipos y 286 pruebas de 24 archivos. La ejecución dirigida de los dos archivos de interfaz y `groups.store.test.ts` pasó 26 pruebas. Ambas ejecuciones comparten casos.
- En la muestra con 11 piezas se eligió el grupo de siete de la primera placa de origen. Se reprodujeron X a 5 mm desde la cifra, Y a −3 mm desde la letra, cancelación de Z con Escape y Z a 1 mm con +. Al cambiar a rotación, escala y de vuelta a movimiento, el borrador mantuvo los tres valores. Las acciones cuadradas midieron 35 × 35 px en escritorio.
- El primer recorrido táctil en paralelo agotó el tiempo de cierre del navegador. Al repetirlo en serie, sin traza y con un margen de 210 s, pasó en Chromium. El gesto táctil emulado cambió los valores de Y y Z, se canceló un segundo gesto sobre Z y se confirmó un único paso de historial reversible.
- Al cierre se ejecutaron en serie `e2e/foco-grupo.spec.ts` y `e2e/foco-inspector.spec.ts` con un trabajador de Chromium, la URL 5193 y el mismo margen por prueba. Pasaron los dos recorridos, incluidos el cambio de modificador en el límite de escala y la alternancia con Clásico.
- A 1024 × 768 se verificaron los tres modos con y sin etiquetas en español, inglés, alemán, francés, hindi y chino. Se confirmó el idioma efectivo antes de medir y no se detectó desbordamiento horizontal. En el caso táctil se comprobó un ancho de 44 px para el botón de ajuste.
- `npm run build` completó la compilación y la comprobación de 22 archivos sin ganchos de desarrollo. Sigue la advertencia de Vite por paquetes minificados de más de 500 kB y el aviso de Three sobre CommonJS en las pruebas.

Una segunda revisión de QA precisó un caso de escala al soltar Shift tras alcanzar el límite inferior. La comprobación reproduce 10 %, un tramo rechazado y un decremento normal hasta 9 %. Se añadió una protección para que un desplazamiento cero o una escala del 100 % no ocupen pasos de historial.

Tras el QA otro agente puntuó la funcionalidad observada con 96, usabilidad 90, diseño 93, código 92 y comentarios 94. Media simple **93/100**. La valoración se refiere al cambio de interfaz. Las flechas de cada eje y el texto de ayuda indican cómo arrastrar. Falta observar si los usuarios descubren por sí solos que también pueden hacerlo sobre la cifra.

Las capturas permanecen en `output/playwright/foco10` de esta copia. El consumo por agente no está disponible. Quedan pendientes la prueba en una pantalla táctil física y el paquete nativo, además del perfil de rendimiento previsto en Foco 07 para importaciones grandes.
