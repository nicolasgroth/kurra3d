<!--
 * @file docs/FOCO_20.md
 * @description Correcciones de navegación por teclado en la lista de piezas y el inspector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 20 · Teclado en la lista de piezas y Proyecto

23 de diciembre de 2026 · `codex/foco-20-teclado` actualizada sobre `8025c053`, con K integrado. Independiente de Foco 19. Pendiente de evaluación externa.

## Reparto con Claude

Según [CLAUDE-003](mensajes/CLAUDE-003.md), Foco lleva O al buscador y cierra la lista al recibir Esc. El lote K controla la propagación desde el campo vacío y el cierre de Proyecto en ambos diseños. El cierre común libera `projectPanelPin`. Foco observa ese cambio para volver al contexto anterior.

## Qué probar

Partir en Clásico y activar Foco desde la barra superior. Añadir una pieza y seleccionarla. A 1024 × 768 y 1440 × 900 comprobar estos recorridos.

| Acción | Resultado esperado |
| --- | --- |
| Pulsar O y escribir parte de un nombre | El cursor llega a Buscar. Se puede escribir la letra o. |
| Pulsar Esc con el buscador vacío | Cierra la lista con una pulsación y vuelve al botón de origen. |
| Pulsar Esc con texto y después otra vez | El primero limpia la búsqueda y mantiene el foco en el campo. El segundo cierra la lista sin deseleccionar. |
| Abrir Proyecto desde el inspector de la ficha | Un Esc vuelve al botón Proyecto. Otro Esc inmediato vuelve a la ficha. Si se sale de ese botón con Tab se cancela el retorno especial. |
| Abrir desde el contador con Intro, ir al árbol con Tab y cerrar con Esc | Vuelve al contador. Con O vuelve al botón superior de piezas aunque el contador tuviera foco. |
| En una escena vacía pulsar O y Esc | Se puede salir de la lista aunque todavía no exista el buscador. |
| Pulsar F2, editar el nombre y cancelar con Esc | Se conserva el nombre. Otro Esc cierra la lista. |
| Editar el nombre del proyecto y pulsar Esc | Cancela la edición y conserva Proyecto. |
| Abrir el inspector desde la ficha de la pieza con Intro y pulsar Esc | Se enfoca el título y luego se vuelve al botón de la ficha. |
| Desde Proyecto pulsar M, R o S con una pieza seleccionada | Queda disponible la transformación elegida sin añadir un paso a Deshacer. |

Los controles con una ayuda visible, los menús, la paleta, los diálogos y las operaciones cancelables conservan su prioridad sobre el cierre del panel. Para reproducirlo solo con teclado, activar Foco con Intro. Si al cambiar la barra el puntero queda sobre Importar, su ayuda puede consumir el primer Esc.

## Alcance

- `src/components/foco/useFocoWorkspace.ts` reutiliza `requestSceneSearchFocus`. El estado de Proyecto se separa de la decisión de mantener el inspector abierto. Una petición de transformación suelta Proyecto incluso cuando la herramienta interna sigue siendo Seleccionar.
- `src/components/foco/useFocoPanelKeys.ts` aplica la prioridad de `escapeChain` solo en paneles opcionales de Foco en escritorio. La captura interviene únicamente en el árbol, donde el manejador común quitaría la selección. El buscador y Proyecto conservan sus manejadores compartidos. Al soltar Proyecto se recuerda el retorno solo si había un inspector abierto debajo y el botón recibió el foco. El manejador de pérdida de foco se retira al salir del botón o al desmontar el inspector.
- `FocoControls.tsx` y `FocoDock.tsx` relacionan cada botón con su panel mediante `aria-controls`.
- Pruebas nuevas en `src/components/foco/panelKeys.test.tsx` y `e2e/foco-teclado.spec.ts`. Sin textos nuevos, cambios en el motor, almacenamiento, formato, atajos globales o componentes comunes. Clásico sigue por defecto.

## Evidencia del 21 de diciembre

- Se reprodujeron los dos hallazgos originales de la evaluación a 1024 px sobre `fb7d6690`. Las dos pruebas fallaron en la base. La primera versión pasó 26 recorridos web antes del reparto acordado en CLAUDE-003.
- Tras ese acuerdo pasaron 11/11 recorridos de Chromium con un solo proceso de pruebas. Incluyen `foco-teclado`, `foco-grupo`, `foco-pieza`, `foco-inspector` y `qa-foco-clasico`, con la comprobación de los seis idiomas a 1024 px.
- Tras la última corrección del QA pasaron 4/4 recorridos de teclado en Chromium. El servidor temporal se cerró y el puerto 5290 quedó libre. El caso desde Proyecto comprueba M, R y S por separado, el nombre de la herramienta visible, la selección y los pasos de Deshacer. La comprobación de R y S en navegador se amplió tras la evaluación interna.
- Vitest pasó 233/233 en 22 archivos, incluidas las nueve pruebas de prioridad y retorno del foco, los atajos generales, la ayuda, el árbol, los controles de Proyecto y `repoRules`.
- `npm run build` y la comprobación de los 22 archivos de producción pasaron. Vite advirtió sobre paquetes de más de 500 kB y la compatibilidad de módulos usados por Manifold. No se midió rendimiento ni se ejecutó la aplicación de Windows en este lote.
- Registros locales de esta copia en `.eval-tmp/foco20/`. Para repetir el recorrido principal ejecutar `node node_modules/@playwright/test/cli.js test e2e/foco-teclado.spec.ts --project=chromium --workers=1` con el puerto 5290 libre.

## Revisión del 21 de diciembre

El QA independiente detectó dos pérdidas del origen del foco. El contador podía confundirse con el botón de la barra y la superposición de Proyecto podía olvidar la ficha de la pieza. Se corrigieron ambas y se añadió una prueba que fallaba antes de conservar el origen. También se reprodujo y corrigió el bloqueo de M, R y S desde Proyecto.

| Área | Evaluación interna sobre 100 |
| --- | ---: |
| Funcionalidad | 96 |
| Usabilidad | 97 |
| Diseño | 95 |
| Código | 92 |
| Comentarios | 98 |

La valoración interna cubre el alcance de Foco. El retorno al botón depende de selectores del DOM y dos indicadores transitorios en el módulo. Si cambia el marcado de la ficha o la barra, repetir los recorridos de foco. Los subagentes cubrieron la prueba inicial, el QA y la evaluación por separado. Sin medición de tokens por tarea.

## Verificación del 23 de diciembre

En la rama con K, el nuevo recorrido de Chromium reprodujo una pérdida del origen del foco. Tras cerrar Proyecto, el segundo Esc dejaba el inspector abierto aunque se hubiera abierto desde la ficha. El primer ajuste pasó los cinco recorridos de teclado a 1024 y 1440 px, incluidos los casos de Proyecto sin selección, con una y con varias piezas en ambas disposiciones. La selección y los pasos de Deshacer se mantuvieron.

El QA independiente señaló que abrir el inspector mientras el botón Proyecto tenía el foco podía confundirse con un retorno desde Proyecto. Se reprodujo con Vitest y se corrigió exigiendo que Proyecto hubiera cubierto al inspector. Pasaron las 11 pruebas de componente, incluida la salida con Tab. Los retornos usan el anillo de foco común de K. Registros de la rama en `.eval-tmp/foco1922/`.

Los resultados finales de navegador y de las suites se registran en `docs/FOCO_19_22.md` en la rama conjunta de evaluación. La decisión de integración queda a cargo del orquestador y el autor.
