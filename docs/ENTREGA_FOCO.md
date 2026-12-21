<!--
 * @file docs/ENTREGA_FOCO.md
 * @description Resumen de entrega, activación y recorridos de aceptación del diseño opcional Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco · Entrega para revisión del 20 de diciembre

**Foco se integró en `main` en `a1df9d7e` como opción, con Clásico por defecto.** La entrega aprobada de `codex/foco-08` quedó en `74db1ff5`. Las correcciones posteriores se revisan por separado.

**Incidencia de placas cerrada.** El arreglo compartido `91852090` pasó en Clásico y Foco. Al importar los tres STL juntos, los tres quedaron en la segunda placa y se exportaron sus 651.420 triángulos. Deshacer y Rehacer conservaron la distribución. [Resultado por archivo y pendientes de la segunda evaluación](FOCO_16.md).

## Cómo probarla

Con un perfil nuevo y la URL normal se abre **Clásico**. Pulsar **Foco** en la barra superior y usar **Clásico** en el mismo lugar para volver. Se recuerda la elección en ese equipo. Para comparar de forma explícita se pueden usar `?foco=1` y `?foco=0`. En pantallas estrechas se usan las hojas compartidas. El visor, el proyecto, el historial y los comandos son comunes.

1. **Edición.** Importar o soltar una pieza. Probar M, R y S, las coordenadas absolutas y relativas, los botones de incremento, el arrastre vertical, la recuperación de un eje y Deshacer. Con dos piezas, usar N y Mayús+N para recorrerlas y O para mostrar la lista. Cambiar de diseño y verificar que continúa la misma escena.
2. **Armado.** Seleccionar varias piezas, probar la transformación de grupo y revisar las secciones de alineación y operaciones booleanas. Abrir el inspector completo para las herramientas compartidas.
3. **Placas.** Pulsar el nombre para inspeccionar la placa, el lápiz para editarla y pasar el puntero sobre la ficha para leer la nota. Añadir otra placa, alternar, deshacer, guardar y reabrir un proyecto. Se mantiene la implementación de notas de `main`, incluido el recorrido 3MF de escena.
4. **Recientes.** En la flecha de Importar, esperar «Guardado localmente». Cerrar y abrir con el mismo perfil y origen. Volver a importar, comprobar el historial y olvidar la copia. La papelera de modelos y el historial de proyectos son independientes. [Alcance, límites y borrado](FOCO_14.md#modelos-recientes).
5. **Historial y teclado.** A 1024 px abrir Historial, probar Tab, Mayús+Tab, Escape y, con más de 50 acciones, cambiar de página. Repetir en Clásico. En ambos diseños N y Mayús+N recorren piezas y O alterna Escena. Con un diálogo modal los atajos de archivo respetan el borrador.

## Comprobaciones y límites

En la integración de placas pasaron los dos recorridos de las tres esferas, las 31 pruebas dirigidas y la compilación. En [Foco 17](FOCO_17.md) se corrigieron los tres problemas de Recientes. Repetir un archivo añade piezas y conserva una sola entrada. Dos contenidos distintos con el mismo nombre se distinguen en el menú. Las importaciones de Clásico dejan visibles las copias de Foco. Se verificó el borrado individual en disco con dos pestañas. La [guía de MCP](MCP.md#ejes-y-unidades) explica el signo de escala de las piezas reflejadas. El [lote 18](FOCO_18.md) aborda el punto 10 de la tercera evaluación, equivalente al [punto 5 de la segunda](FOCO_16.md#evaluación-oficial-y-pendientes). Con Recientes desactivado, el escritorio omite la copia adicional del modelo.

El ejecutable de Windows de `3a63163e` superó el recorrido de reinicio en un perfil de prueba. Al borrar las cuatro copias quedaron los dos proyectos intactos. Queda repetir el recorrido en el ejecutable actualizado y probar los instaladores, macOS, Linux y pantalla táctil física. Una reimportación en la sesión puede reutilizar mallas vivas. Tras reiniciar se procesa el original guardado. [Mediciones del lote anterior](FOCO_13.md#rendimiento-con-archivos-reales).

[Inventario de la entrega original](FOCO_14.md) · [Correcciones, pruebas y pendientes](FOCO_15.md). A partir del corte del 20 solo se admiten correcciones.
