<!--
 * @file docs/FOCO_11.md
 * @description Foco 11 · Ajustes de pieza y acciones con iconos
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 11 · Ajustes de pieza y acciones con iconos

**17 de diciembre de 2026** · Rama local `codex/foco-08` · Continuación de [Foco 10](FOCO_10.md).

## Cómo probarlo

En la [vista de Foco](http://127.0.0.1:5193/?foco=1) elige una sola pieza y pulsa M, R o S. La ficha rápida y el inspector completo repiten el mismo orden en cada fila. Primero aparece el eje con una flecha doble, luego −, la medida y +. La ficha rápida ofrece además restablecer cada eje. El icono de panel junto al contador de piezas abre el inspector completo.

| Acción | Resultado |
| --- | --- |
| Arrastrar la letra o el valor hacia arriba o abajo | Incrementa o reduce la medida. El gesto comienza tras 6 px y da un paso cada 8 px. El paso de la ficha rápida se puede configurar. |
| Pulsar − o +, o las flechas del teclado con el campo activo | Cambia un paso en la unidad actual. Shift multiplica el paso por 10. Alt, Ctrl o Cmd lo dividen por 10. |
| Hacer clic y escribir | Permite introducir un número, una expresión o una longitud compatible, por ejemplo `2cm`. Sobre el texto, el arrastre horizontal permite seleccionarlo. En la letra de una pieza se mantiene el ajuste horizontal. |
| Escape durante el ajuste o cancelación del puntero | Vuelve al valor anterior. Solo se registra el gesto confirmado. |
| Mostrar u ocultar rótulos | La barra superior o el menú Más alternan entre iconos y botones con nombre. La ayuda se muestra con el cursor o al llegar con Tab. Los ejes, valores, nombres, modos y avisos relevantes permanecen visibles. |

**Cuándo se aplica.** En automático la ficha rápida muestra la transformación en el visor y al soltar registra un solo paso de Deshacer. El modo manual conserva la edición hasta Aplicar o Intro fuera del gesto. En el inspector completo se previsualiza la cifra y se confirma al soltar. Para movimientos y giros relativos el inspector espera Aplicar delta. El grupo mantiene su propia confirmación.

## Alcance y coordinación

En Foco los botones de acción ocupan 40 × 40 px con los rótulos ocultos y 44 × 44 px con puntero táctil. Con los nombres visibles crecen para alojar el texto. Los controles de paso tienen 35 px en escritorio y 44 px con puntero táctil. Se conserva la barra Absoluto y Relativo en la ficha y se añade al inspector para posición y rotación.

La primera entrega de código es `5d25da9e`. Se integró `main` hasta `808956d9` en `6fda4469`. Incluye la exportación de piezas en 3MF y el volumen real. Git combinó automáticamente dos firmas distintas en `storeTypes.ts`. La copia principal y sus servidores se mantuvieron intactos. Este lote de Foco no cambia el motor, los proyectos, el servidor MCP ni los archivos .kura.

| Archivos compartidos de la interfaz | Motivo |
| --- | --- |
| `PrecisionNumberInput`, `useAxisDrag`, `TransformSection`, `RelativeTransformFields` | El control de Foco es opcional. Conserva las unidades, el modo de edición, los límites, los atajos y la distinción entre Intro y soltar el puntero. |
| `HelpTooltipLayer`, `InspectorAction`, `ToolPanel` | Reutilizan la ayuda delegada de la aplicación. El nombre de la acción se mantiene en el árbol de accesibilidad al ocultar las etiquetas. |
| `GroupTransformCard`, `InspectorMulti`, `BooleanRoles` | Ajustes, agrupación, operaciones booleanas, inversión de herramientas, envolvente, alineación por eje y distribución. |
| `ModulesPanel`, `ColorSplitControl`, `StructureDetectionPanel`, `TexturePanel`, `HollowPanel` | Acciones de módulos, importaciones positivas y negativas, color, estructuras, textura e interior. |
| `MeshStatusStat`, `MeshRefinePanel`, `SmoothPanel`, `SimplifySection`, `PrintCheckPanel` | Acciones de malla, reparación, previsualización y control de impresión. |

Los componentes y estilos de `src/components/foco` reúnen el gesto compartido con grupos, la presentación del campo y los botones, la ficha y el selector de coordenadas. El trabajo cubre las acciones del inspector y la ficha. Otros espacios, menús de archivos, diálogos de confirmación y controles que necesitan texto para identificar su estado conservan su presentación.

## Verificación

- Pruebas dirigidas de `PrecisionNumberInput`, transformación, ejes de usuario, paneles de malla, simplificación y ayuda. Pasaron 134 pruebas de 19 archivos. Se verificaron por separado los tipos y la suite de interfaz con `node scripts/comprobar-foco.mjs interfaz`, con 290 pruebas de 24 archivos. Las suites se solapan.
- `e2e/foco-pieza.spec.ts` comprueba los dos botones con toque, 40 px de arrastre que mueven 5 mm, cancelación con Escape, un Deshacer, el tamaño táctil, el tooltip y la lectura de una expresión con unidades al cancelar y completar un desplazamiento relativo.
- En la prueba local con `NeroBlackClover_SeparatePlate.3mf` se importaron las 11 piezas. En `Face.stl`, X pasó de −129,358 mm a −124,358 mm y volvió al valor anterior con un solo Deshacer. En el inspector relativo, `2cm` y un paso de 1 mm dieron 21 mm.
- En Chromium pasaron los cuatro recorridos de pieza individual, grupos, alternancia entre Foco y Clásico y espejo. El primero usa ratón y entrada táctil emulada a 1024 × 768. Al principio se perdió la clase que usaba el recorrido de alineación. Se recuperó la referencia compartida y los cuatro recorridos se ejecutaron otra vez sin modificar la prueba de alineación.
- Con el mismo archivo se comprobaron 84 combinaciones a 1024 × 768. Fueron siete vistas (accesos de pieza, ficha de Mover, inspector absoluto, relativo, grupo, alineación y booleanas), seis idiomas (es, en, fr, de, hi, zh) y dos estados de rótulos. Se alternaron temas claro y oscuro entre idiomas. Se verificaron las dimensiones de botones, los nombres accesibles y la ausencia de desbordamiento horizontal en las filas examinadas. El menú de la barra superior volvió a mostrar los nombres y permitió ocultarlos otra vez.
- Los ejes de espejo ahora anuncian la acción completa. En alemán se ajustó el salto de línea del rótulo de reinicio para no dejar una letra suelta. La ayuda se sitúa al costado del inspector para no cubrir el botón vecino.
- En el último ajuste de la ayuda pasaron de nuevo las 36 pruebas dirigidas de transformación, paridad y teclado. Al llegar a Centrar en cama con el ratón o con Tab se leyó el mismo nombre. Se midieron 8 px de separación entre la ayuda y el panel.
- `npm run build` terminó correctamente y comprobó 22 archivos de producción sin ganchos de desarrollo. Se mantienen advertencias sobre paquetes de más de 500 kB y módulos externos en la compilación web. Las pruebas muestran también avisos de Three sobre CommonJS y de React sobre actualizaciones de `MeshStatusStat` fuera de `act`.

## QA y evaluación

Dos revisiones independientes confirmaron la corrección de cuatro problemas. Ahora se lee la unidad del texto pendiente en modo relativo, Intro durante el gesto no aplica el lote manual, los signos + y − de módulos conservan sus nombres en Clásico y la ayuda se oculta al activar con el teclado un botón que cambia de nombre.

La evaluación interna posterior al QA puntuó funcionalidad 97, usabilidad 92, diseño 91, código 95 y comentarios 95. La media fue **94/100**. La observación sobre la distinción de las nueve alineaciones motivó ampliar sus dibujos a 28 px en escritorio y 32 px con entrada táctil y colorear el eje. El dictamen de incorporación a la versión corresponde a los evaluadores del proyecto.

### Seguimiento

En [Foco 12](FOCO_12.md) los dos inspectores recuperan el valor de cada eje al seleccionar la pieza. Allí se documentan también la alineación de las acciones de grupo y los accesos a los dos historiales.

Las capturas locales se guardan en `output/playwright/foco11`. No se incluyen en Git ni se añaden modelos del usuario. Queda validar en pantalla táctil física y en el paquete nativo. La muestra no sustituye el perfil de rendimiento de importaciones grandes de Foco 07. No hay medición de consumo por agente disponible. La versión 8 de las notas de placa continúa separada de esta rama.
