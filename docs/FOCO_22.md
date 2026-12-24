<!--
 * @file docs/FOCO_22.md
 * @description Paridad de rótulos, iconos de transformación y nombre de la impresora en Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 22 · Rótulos e iconos

22 de diciembre de 2026 · `codex/foco-22-rotulos` desde `fba53220`. Tanda independiente de Foco 19, 20 y 21. Clásico sigue por defecto. La base de esta prueba precede a J, M y K.

## Resultado por incidencia

| Incidencia | Cambio y comprobación |
| --- | --- |
| F-05 | Con Rótulos activo, Insertar y Acciones conservan su texto desde 1024 px. Antes faltaban en español, alemán y francés incluso a 1440 px. Los nueve nombres del riel ya se veían al activar la opción propia de Foco. |
| F-06 | El riel, la tarjeta de pieza, el editor y los controles de grupo muestran los mismos símbolos para Mover, Rotar y Escalar. Los atajos siguen siendo M, R y S. |
| F-11 | Verificado en Ahuecar. El botón principal y Ver interior ya mostraban texto con Rótulos activo. En modo de solo iconos conservan su nombre accesible. Se mantiene la preferencia independiente de Clásico. |
| F-18 | A 1024 px vuelve el nombre abreviado de la impresora junto a las tres medidas. La ayuda conserva el nombre completo. En un visor muy angosto o con el aviso de fuera de volumen siguen vigentes las prioridades del visor compartido. |

## Qué revisar a mano

1. Entrar en Foco. Con una caja seleccionada, abrir Ahuecar. En Más, activar y desactivar Rótulos. En pantallas amplias el control también puede estar en la propia barra.
2. Alternar entre 1440 y 1024 px. Revisar Insertar, Acciones, los nueve nombres del riel y los dos botones de Ahuecar. Confirmar que el nombre de impresora deja sitio a las medidas. Repetir en alemán.
3. Cerrar Ahuecar. Probar M, R y S, luego volver a Seleccionar. Seleccionar dos piezas y abrir Grupo y transformación. Comparar los tres símbolos con el riel. Cambiar la presentación conserva el historial.

## Alcance técnico

- `src/components/foco/foco.css` reserva espacio para los menús. Si el encabezado compacto omite el texto, Foco muestra el nombre accesible traducido que ya entrega el botón. El nombre del proyecto y la marca ceden espacio a anchos intermedios. Las acciones de archivo conservan sus iconos y ayudas cuando la barra debe compactarse.
- `src/components/foco/focoTransformTools.ts` reúne los datos que repetían `FocoDock.tsx`, `FocoGroupControls.tsx` y `FocoTransform.tsx`. La prueba coteja los trazos con el riel compartido para detectar futuras diferencias.
- `e2e/foco-rotulos.spec.ts` añade la regresión. No se editaron archivos compartidos, traducciones, motor, almacenamiento ni el formato de proyecto.

## Evidencia

- Vitest pasó 151/151 pruebas en 22 archivos con dos trabajadores. Filtros `src/components/foco ToolRail TopBar repoRules helpTooltip i18n plateHud`.
- `npm run build` pasó y verificó los 22 archivos de producción. Persisten avisos de empaquetado de Manifold y tamaño de archivos.
- Prueba exploratoria en Chromium a 1024, 1111, 1141, 1200, 1241, 1280, 1366, 1440 y 1600 px, en español, inglés, alemán, francés, hindi y chino. Los dos menús mostraron texto en las 54 combinaciones con Rótulos activo.
- Chromium, un trabajador y servidor efímero en 5290. Pasaron las siete pruebas existentes de `e2e/foco-grupo.spec.ts`, `e2e/foco-pieza.spec.ts`, `e2e/foco-inspector.spec.ts` y `e2e/qa-foco-clasico.spec.ts`. En la primera ejecución conjunta pasaron 8 de 9. El nuevo recorrido de iconos esperaba por error que Esc siempre desactivara Escalar. La repetición de `e2e/foco-rotulos.spec.ts` pasó 2 de 2 tras volver de forma explícita a Seleccionar. No se cambió Esc.
- Registros locales en `.eval-tmp/foco22/`. La prueba repetible abarca 1024, 1141, 1280 y 1440 px en los seis idiomas. Las capturas en español y alemán de la última ejecución están en `rotulos/`. Al terminar, los cuatro puertos propios quedaron libres.

## Revisión y límites

Desarrollo repartido entre iconografía y rótulos. El QA independiente pidió distinguir un texto duplicado de un texto visible, comprobar que el nombre de impresora no tape la ficha vecina y cotejar los símbolos con rótulos en ambos estados. Se añadieron esas comprobaciones. La prueba también coteja el nombre accesible de Ahuecar con el rótulo antes y después de ocultarlo, para admitir el cambio de redacción de M. No se dispone de medición de tokens por agente.

| Área | Evaluación interna sobre 100 |
| --- | ---: |
| Funcionalidad | 93 |
| Usabilidad | 90 |
| Diseño | 92 |
| Código | 91 |
| Comentarios | 89 |
| **Global** | **91** |

La prueba de Ahuecar comprueba los controles y sus nombres sin ejecutar la operación. De 1024 a 1380 px, con Rótulos activo, el nombre del proyecto deja espacio a las acciones. Si cambia la estructura de los botones compartidos, repetir el recorrido de rótulos. Por debajo de 1024 px se mantiene la adaptación a iconos de los menús cuando falta sitio.

La entrega queda para las suites de integración y los dos evaluadores a ciegas del orquestador. Falta comprobarla sobre la unión de J y M. Foco 20 sigue pendiente de K para las pruebas de Esc en Proyecto y en la búsqueda vacía. Foco 21 espera a M para anunciar F8.
