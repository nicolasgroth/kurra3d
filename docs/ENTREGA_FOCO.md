<!--
 * @file docs/ENTREGA_FOCO.md
 * @description Resumen de entrega, activación y recorridos de aceptación del diseño opcional Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco · Entrega para revisión del 20 de diciembre

**Rama única** `codex/foco-08` en `C:/Users/ngrot/.codex/worktrees/foco08/kura3d`. Incluye `main` hasta `550a4699` mediante `1fb0f379`. Lista para revisión independiente. La incorporación a la versión queda a decisión del autor y del orquestador.

## Cómo probarla

Con un perfil nuevo y la URL normal se abre **Clásico**. Pulsar **Foco** en la barra superior y usar **Clásico** en el mismo lugar para volver. Se recuerda la elección en ese equipo. Para comparar de forma explícita se pueden usar `?foco=1` y `?foco=0`. En pantallas estrechas se usan las hojas compartidas. El visor, el proyecto, el historial y los comandos son comunes.

1. **Edición.** Importar o soltar una pieza. Probar M, R y S, las coordenadas absolutas y relativas, los botones de incremento, el arrastre vertical, la recuperación de un eje y Deshacer. Con dos piezas, usar N y Mayús+N para recorrerlas y O para mostrar la lista. Cambiar de diseño y verificar que continúa la misma escena.
2. **Armado.** Seleccionar varias piezas, probar la transformación de grupo y revisar las secciones de alineación y operaciones booleanas. Abrir el inspector completo para las herramientas compartidas.
3. **Placas.** Pulsar el nombre para inspeccionar la placa, el lápiz para editarla y pasar el puntero sobre la ficha para leer la nota. Añadir otra placa, alternar, deshacer, guardar y reabrir un proyecto. Se mantiene la implementación de notas de `main`, incluido el recorrido 3MF de escena.
4. **Recientes.** En la flecha de Importar, esperar «Guardado localmente». Cerrar y abrir con el mismo perfil y origen. Volver a importar, comprobar el historial y olvidar la copia. La papelera de modelos y el historial de proyectos son independientes. [Alcance, límites y borrado](FOCO_14.md#modelos-recientes).

## Comprobaciones y límites

`npm test`, `npm run mcp:test` y `npm run build` pasaron, incluida `repoRules`. Se completó aparte la única prueba omitida al añadir la muestra de llaveros a la copia local. En Chromium pasaron los 23 casos de la batería de Foco. En la batería que arranca en Clásico se completaron los 14 casos tras repetir las pruebas de roscas sin carga concurrente. Se comprobó el encaje de las barras en los seis idiomas a 1024 × 768.

Queda por probar el paquete nativo en Windows, macOS y Linux y el uso de una pantalla táctil física. Los ensayos de reinicio corresponden a navegadores con perfiles aislados. Una reimportación en la sesión puede reutilizar mallas vivas. Tras reiniciar se procesa el original guardado. [Mediciones del lote anterior](FOCO_13.md#rendimiento-con-archivos-reales).

[Anexo técnico, archivos compartidos y lista de recorridos](FOCO_14.md). A partir del corte del 20 solo se admiten correcciones. No se modificó ni se publicó `main`.
