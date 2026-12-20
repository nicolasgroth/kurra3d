<!--
 * @file docs/FOCO_09.md
 * @description Foco 09 · Panel de propiedades
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 09 · Panel de propiedades

**17 de diciembre de 2026** · Rama local `codex/foco-08` · Continuación de [Foco 08](FOCO_08.md), commit `9b60576e`. Se incorporó main hasta `31d9cdc0` en `cd830c3d`, incluido el lote de importación de Claude.

La siguiente revisión se documenta en [Foco 10 · Ajustes rápidos de grupo](FOCO_10.md).

## Qué cambia en el editor

El inspector derecho pasa a ser una superficie continua con separadores finos. El indicador izquierdo gira al desplegar y el borde violeta identifica cada sección abierta. El nombre del grupo acompaña al número de objetos y las cantidades de cada filamento se leen en una columna alineada.

Los encabezados desplegables usan la fuente del sistema a 11,5 px, en mayúsculas y con un espaciado de 0,055 em. El rótulo de filamentos usa 11 px. El tratamiento es visual y los nombres de objetos, los valores y las acciones mantienen su escritura. El hindi y el chino conservan un tamaño de 13 px y el espaciado natural. El área de pulsación de cada título mide al menos 41 px de alto, 44 px con puntero táctil.

La ficha rápida de una pieza sigue flotando. Las propiedades completas permanecen acopladas para conservar el espacio del visor y el ajuste de ancho. En una pieza cada apartado conserva su estado de apertura. Con varias piezas se mantiene una operación abierta a la vez y se conservan los valores sin aplicar del grupo al cambiar de apartado.

- Con el foco en un título, ↑ y ↓ recorren las secciones. Inicio y Fin van a los extremos. Intro o Espacio despliegan y pliegan la sección.
- Dentro de un campo se mantienen las teclas de edición. M, R y S conservan las acciones de transformación.
- Clásico sigue siendo la opción inicial. Las ventanas de hasta 900 px y el modo Zen conservan sus componentes comunes.

## Desarrollo y revisión

| Tarea | Archivos y motivo | Estado |
| --- | --- | --- |
| F09-01 | `foco/FocoSelectionSection.tsx`, `foco/focoSelection.css`. Encabezados compartidos, navegación y estados de apertura | Implementada |
| F09-02 | `contextPanel/ContextPanel.tsx`, `contextPanel/PanelFold.tsx`, `contextPanel/ObjectOperations.tsx` e `inspector/InspectorMulti.tsx` bajo `src/components`. Usan las cabeceras en Foco y preservan los controles y las preferencias comunes | Implementada |
| F09-03 | `foco/foco.css` y `foco/FocoPlateSummary.css`. Ficha rápida y placa activa con la misma tipografía y separadores | Implementada |
| F09-04 | `foco/selectionContext.test.tsx` y `e2e/foco-inspector.spec.ts`. Pruebas de teclado, historial, tipografía y variantes | Verificada |
| F09-05 | Cerrar vistas previas antiguas y registrar la preferencia en `src/components/foco/AGENTS.md` | Se cerraron los procesos de Vite de Foco en 5263 y 5290 tras identificar sus comandos. Al retomar el trabajo se reactivó únicamente [5193](http://127.0.0.1:5193/?foco=1). |

El QA independiente detectó que el relleno de los botones reducía la flecha de variantes de «Operaciones 3D» a 4 px. Se excluyeron los iconos de la regla y se amplió el botón de variantes. La prueba de navegador mide la anchura real del icono y abre el menú. La comprobación posterior midió 11 px en el icono. También se retiró el icono repetido en las nueve opciones de alineación para dejar espacio a las etiquetas.

## Evidencia

- `node scripts/comprobar-foco.mjs interfaz` pasó tipos y 281 pruebas de 23 archivos tras incorporar el nuevo main.
- Vitest pasó 100 pruebas de 12 archivos, con dos trabajadores. Se revisaron los paneles contextuales, la barra flotante, las fichas de placa, el foco y el teclado, los avisos de uniones, la paleta cerrada, la actualización de las cajas de la escena y el recuento de cuerpos importados.
- Chrome aislado a 1186 × 900 con `NeroBlackClover_SeparatePlate.3mf`, la muestra de 11 objetos y 271 652 triángulos. Se comprobaron la selección negra de siete piezas, el cambio a una pieza roja, la placa completa, las tres secciones, los atajos y las variantes. La captura de esta copia se encuentra en `output/playwright/foco09/transformar.png`.
- A 1024 × 768, las tres cabeceras midieron 41 px cada una en español, inglés, alemán, francés, hindi y chino. Sin desbordamiento horizontal en los controles medidos de selección múltiple y placa. Se alternaron los temas claro y oscuro entre los idiomas.
- Con `KURA_URL=http://127.0.0.1:5193/?foco=1`, Playwright aprobó `e2e/foco-inspector.spec.ts` en Chromium. Cambiar entre Clásico y Foco, recorrer encabezados y abrir variantes no sumó pasos de historial.
- `npm run build` completó producción y la verificación de los 22 archivos sin ganchos de desarrollo. Vite avisó de paquetes minificados superiores a 500 kB y del tiempo de algunas etapas de compilación. Sigue el aviso de Three para la importación CommonJS en pruebas.
- La consulta final de los cuatro puertos de Foco encontró solo el 5193 en escucha y la vista previa respondió con HTTP 200. Las capturas quedan locales y el modelo original está intacto.

## Evaluación y seguimiento

Después de QA un agente distinto revisó el cambio y las capturas. Funcionalidad observada 95, usabilidad 90, diseño 93, código 90 y comentarios 92. Media simple **92/100**. Es una evaluación interna del panel. La revisión del teclado se basa en las pruebas documentadas. Las tareas se repartieron entre desarrollo, prueba de teclado, QA y evaluación. El consumo por agente no está disponible.

La siguiente mejora sugerida es mostrar el nombre y el atajo de cada operación al recorrer sus iconos con ratón o teclado, aprovechando el espacio de la ayuda de Operaciones 3D. Siguen pendientes el lector de pantalla, el zoom, el paquete nativo y la repetición del perfil de rendimiento de Foco 07 con la importación nueva. La muestra de esta sesión comprueba el flujo y la presentación, sin certificar el rendimiento de los modelos más grandes.

El lote de interfaz no cambia el motor, el formato, MCP ni la paleta. La rama conserva en esos archivos la versión recibida de main. No se hizo ninguna integración en la rama principal.
