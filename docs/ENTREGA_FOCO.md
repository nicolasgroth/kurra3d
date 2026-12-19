<!--
 * @file docs/ENTREGA_FOCO.md
 * @description Resumen de entrega, activación y recorridos de aceptación del diseño opcional Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco · Entrega para revisión del 20 de diciembre

**Rama única** `codex/foco-08` en `C:/Users/ngrot/.codex/worktrees/foco08/kura3d`. Incluye `main` hasta `20fa82c3`. La primera evaluación de `3a63163e` fue de 90 en funcionalidad y 80 en código. [Foco 15](FOCO_15.md) recoge las correcciones y la evidencia para repetir la evaluación. La incorporación a la versión sigue a decisión del autor.

**Incidencia compartida antes de distribuir.** Al importar tres STL grandes juntos en un proyecto de dos placas, dos de las tres piezas quedaron sin placa y fuera de la selección de exportación por placa. Al importarlos de uno en uno se asignaron correctamente los tres. Hasta corregirlo, usar esa vía y revisar la placa de cada pieza. [Reproducción y diagnóstico para Claude](FOCO_15.md#incidencia-compartida-de-importación-por-tandas).

## Cómo probarla

Con un perfil nuevo y la URL normal se abre **Clásico**. Pulsar **Foco** en la barra superior y usar **Clásico** en el mismo lugar para volver. Se recuerda la elección en ese equipo. Para comparar de forma explícita se pueden usar `?foco=1` y `?foco=0`. En pantallas estrechas se usan las hojas compartidas. El visor, el proyecto, el historial y los comandos son comunes.

1. **Edición.** Importar o soltar una pieza. Probar M, R y S, las coordenadas absolutas y relativas, los botones de incremento, el arrastre vertical, la recuperación de un eje y Deshacer. Con dos piezas, usar N y Mayús+N para recorrerlas y O para mostrar la lista. Cambiar de diseño y verificar que continúa la misma escena.
2. **Armado.** Seleccionar varias piezas, probar la transformación de grupo y revisar las secciones de alineación y operaciones booleanas. Abrir el inspector completo para las herramientas compartidas.
3. **Placas.** Pulsar el nombre para inspeccionar la placa, el lápiz para editarla y pasar el puntero sobre la ficha para leer la nota. Añadir otra placa, alternar, deshacer, guardar y reabrir un proyecto. Se mantiene la implementación de notas de `main`, incluido el recorrido 3MF de escena.
4. **Recientes.** En la flecha de Importar, esperar «Guardado localmente». Cerrar y abrir con el mismo perfil y origen. Volver a importar, comprobar el historial y olvidar la copia. La papelera de modelos y el historial de proyectos son independientes. [Alcance, límites y borrado](FOCO_14.md#modelos-recientes).
5. **Historial y teclado.** A 1024 px abrir Historial, probar Tab, Mayús+Tab, Escape y, con más de 50 acciones, cambiar de página. Repetir en Clásico. En ambos diseños N y Mayús+N recorren piezas y O alterna Escena. Con un diálogo modal los atajos de archivo respetan el borrador.

## Comprobaciones y límites

Pasaron las 6.168 pruebas generales y la compilación. En MCP se agotó el tiempo de cinco pruebas al ejecutarlas junto a Chromium. La repetición con tres trabajadores pasó las 359 sin ampliar los plazos. Pasaron los 50 recorridos de navegador de la regresión y los 18 de la repetición de Foco, que se solapan con la anterior. El informe incluye la [evidencia y los límites de la verificación](FOCO_15.md#evidencia-del-lote).

El ejecutable de Windows de `3a63163e` superó el recorrido de reinicio en un perfil de prueba. Al borrar las cuatro copias quedaron los dos proyectos intactos. Queda repetir el recorrido en el ejecutable actualizado y probar los instaladores, macOS, Linux y pantalla táctil física. Una reimportación en la sesión puede reutilizar mallas vivas. Tras reiniciar se procesa el original guardado. [Mediciones del lote anterior](FOCO_13.md#rendimiento-con-archivos-reales).

[Inventario de la entrega original](FOCO_14.md) · [Correcciones, pruebas y pendientes](FOCO_15.md). A partir del corte del 20 solo se admiten correcciones. No se modificó ni se publicó `main`.
