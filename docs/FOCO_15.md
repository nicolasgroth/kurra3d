<!--
 * @file docs/FOCO_15.md
 * @description Correcciones de entrega tras la primera evaluación de Foco y evidencia para la segunda revisión.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 15 · Correcciones para la segunda revisión

**18 y 19 de diciembre de 2026 · `codex/foco-08`**. Clásico sigue siendo el diseño inicial y Foco sigue siendo opcional. El orquestador evalúa la rama antes de que Nicolás decida si se incorpora. Umbral independiente de 85/100 para código y funcionalidad.

La primera evaluación sobre `3a63163e` dio **80/100 en código y 90/100 en funcionalidad**. La prueba se hizo sobre la unión local `869a8638`. Se conserva esa evaluación en [EVALUACIONES](EVALUACIONES.md). La segunda evaluación de `b9f8e04d` alcanzó 85 en código y 91 en funcionalidad. [Estado actualizado en Foco 16](FOCO_16.md).

## Integración con Claude

- [x] Incorporar a Foco el lote 7 del motor de `main` (`533943ac`). Incluye el ajuste del largo de la pareja roscada, su vista previa y la exportación STL por MCP con la aplicación conectada.
- [x] Incorporar el dictamen de la primera evaluación y la decisión de conservar los ajustes de Recientes. `5f2b1e81` integra `80aa52eb`. El código de partida coincide con la unión utilizada por el evaluador.
- [x] Integrar `20fa82c3` en `31e2bf62`, después del commit de correcciones `70192185`. En [DECISIONES](DECISIONES.md) quedó confirmada la continuidad de N, Mayús+N y O en Clásico.
- [x] Comprobar frente a esa base que `src/engine`, `src/project`, `mcp-server` y `src-tauri` siguen idénticos. Se conserva el formato de proyecto de la rama principal.

## Incidencia compartida de importación por tandas

**Caso histórico, cerrado en [Foco 16](FOCO_16.md#prueba-de-las-tres-esferas).** El 19 de diciembre, `main` y `origin/main` locales seguían en `20fa82c3`. Por separado, Claude avanzó en `qa/lote-7-clasico` hasta `df1e52a4` con pruebas de proyecto, importación, exportación, laminador, formas y división. Sus pruebas están fuera de la rama de Foco. El caso de `e2e/qa26-importar-exportar.spec.ts` sobre lotes de más de 400.000 triángulos se reprodujo también en Foco. Estas dos comprobaciones adicionales son posteriores a la evaluación interna y a las baterías de la tabla.

1. En Chromium a 1024 × 768 con Foco activo, crear una pieza Base y una segunda placa. Importar juntos tres STL de esferas de radio 15, generados con el caso de Claude. Se obtuvieron 217.140 triángulos por esfera, 651.420 en total tras el procesamiento.
2. Comprobar las cuatro piezas en la escena y la selección de `onlyPlate` para cada placa. **Falló** el control de pertenencia. La primera placa contenía Base y la segunda solo `pesada-3`. Las piezas `pesada-1` y `pesada-2` carecían de `plateRef` y quedaron fuera de ambas selecciones. Se comprobó la lista que recibe el exportador por placa, sin generar ni inspeccionar el archivo final. Evidencia local en `.eval-tmp/foco15/placas-lote.log`.
3. Repetir en otro perfil temporal con las mismas dos placas e importar los mismos STL **uno por uno**. Pasó el control. Base apareció en la primera placa y las tres esferas en la segunda, sin piezas sueltas. Evidencia en `.eval-tmp/foco15/placas-individual.log`. Fue la medida temporal hasta incorporar `91852090`.

**Diagnóstico previo al arreglo.** Revisar el reemplazo final en `src/store/importInsertion.ts` junto a `src/store/storeContext.ts` y `src/core/scene/plateAdopt.ts`. La inserción adopta las piezas provisionales. Cuando se reemplazan por las definitivas, sus identificadores ya existen y la detección de piezas nuevas omite las tandas anteriores. Estas rutas y `src/store/plateExportFlow.ts` coinciden con `main`. Recomiendo corregir una sola vez en la ruta compartida, preservar la posición y placa de cada pieza, mantener la cancelación y el historial, y repetir el caso en ambos diseños. Comprobar además que el archivo por placa contenga las cuatro piezas entre las dos placas. No se modificó la inserción compartida desde Foco.

## Qué volver a probar

| Caso | Resultado esperado |
| --- | --- |
| Historial a 1024 × 768 | Con una acción, Tab avanza y Mayús+Tab retrocede desde el botón. Fuera del menú queda un control enfocado. Escape devuelve el foco al botón. Con más de 50 acciones se recorren primero los controles de página. |
| Teclado compartido | N y Mayús+N recorren piezas. O cambia el panel Escena. Las letras se pueden escribir en la paleta sin mover la selección. En un diálogo modal Ctrl/Cmd+S, N u O conservan el borrador y evitan las acciones del navegador. |
| Cabecera | En Clásico a 1024 px el idioma sigue a la vista. Las utilidades de menor frecuencia pasan a Más. El nombre Foco y los límites de almacenamiento se traducen en los seis idiomas. |
| Transformación | Una selección bloqueada explica por qué no se puede editar. En escala relativa, +50 % lleva el tamaño actual al 150 %. La escala absoluta especifica el objetivo. Una pieza reflejada conserva el signo al ajustar el tamaño, también con una magnitud positiva desde el comando `transform_object` de origen MCP. |
| Deshacer | Dos cambios válidos en una selección forman un paso. Una referencia obsoleta, un bloqueo, valores inválidos o un arrastre pendiente impiden aplicar el lote parcialmente. |
| Recientes | Consultar Ajustes sin copias no deja una base vacía. Una cuota insuficiente o un fallo de escritura preserva el lote anterior. El borrado desde otra pestaña invalida las escrituras pendientes. |

## Archivos compartidos y almacenamiento

El [inventario de Foco 14](FOCO_14.md) sigue describiendo la importación y el proyecto. Este lote de corrección deja intactos `modelImportBatch.ts`, `modelIoActions.ts`, `ioSlice.ts`, `storeTypes.ts` y `CommandPalette.tsx`.

- **Aplicación y barra.** `src/App.tsx` decide el diseño desde el estado de React. La búsqueda del control que recibirá el foco queda en `useFocoWorkspace.ts`. `TopBar.tsx` mantiene accesible el idioma y delega la lista de utilidades de Foco en `useCompactFoco.ts`. `useFocoWorkspace.ts` conserva la suscripción al borrado durante los cambios de diseño sin abrir la base. `shell/HistoryMenu.tsx` controla los límites del portal y respeta los botones de paginación.
- **Textos.** `FocoControls.tsx`, `FocoTransform.tsx`, `FocoGroupControls.tsx`, `RecentModelImports.tsx`, `settings/RecentProjectsSettings.tsx` y `i18n/locales/foco.ts` comparten los mensajes y los límites reales.
- **Almacén.** `src/store/recentModelStorage.ts` consulta si existe la base cuando el navegador lo permite. Si falta esa API, cancela la creación en lecturas y borrados. La limpieza explícita comprueba el disco, las conexiones se cierran al cambiar de versión y una escritura fallida revierte la transacción. `recentModelImports.ts` invalida el lote en cola antes de escribir y vuelve a comprobarlo dentro de la transacción. `recentModelReuse.ts` documenta que las mallas compartidas son inmutables.
- **Pruebas.** `src/store/__tests__/keyboardShortcuts.test.ts`, `src/store/__tests__/focoTransforms.store.test.ts`, `src/store/recentModelPersistence.test.ts`, `groupControls.test.tsx`, `workspace.test.tsx` y `transform.test.tsx` comprueban los casos anteriores. Los dos recorridos nuevos son `e2e/qa-foco-clasico.spec.ts`, adaptado de la prueba de Claude en `33335b73` sin marcar fallos esperados, y `e2e/foco-almacen.spec.ts`.

### Datos del usuario

En Foco, con la preferencia compartida de Recientes activa, se guardan hasta seis modelos y **256 MiB en total**, incluidos los MTL de OBJ. Se conservan los archivos originales de la importación como copias locales, sus nombres, orden, fecha, identificador y condición de referencia. La base IndexedDB `kurra-foco-recent-models`, almacén `models`, pertenece al origen del navegador o al perfil de la vista web de escritorio. La cuota se calcula sobre los archivos. El navegador puede gastar espacio adicional en índices y metadatos.

Se puede olvidar una entrada o vaciar solo los modelos desde **Importar → Modelos recientes**. La limpieza general y la desactivación de Recientes en Ajustes también afectan a los proyectos recientes. Los archivos fuente y los proyectos guardados en disco se conservan. Una preferencia ilegible impide registrar copias. La opción de conservar Recientes sigue activa por defecto según la decisión del autor.

## Evidencia del lote

| Verificación | Evidencia en `.eval-tmp/foco15/` |
| --- | --- |
| Reproducción y corrección de teclado | En `inicio.log` quedaron abiertos ambos menús al salir con Tab. El tercer fallo correspondía a una prueba que no esperaba el cierre de la paleta. Se sincronizó por el campo de búsqueda y se probó F1. Los tres recorridos pasaron en `teclado.log`. |
| Almacenamiento real | Cuatro casos en Chromium, incluidos un límite de prueba de 1 MiB, una escritura de 4 MiB, una operación con error de clonación tras encolar borrados, dos pestañas y la ruta sin `indexedDB.databases()`. 4/4 en `cuota.log`. |
| QA independiente de Recientes | Con una lectura pendiente, la desactivación externa dejaba que se enviara otra escritura. La prueba falló antes y pasó tras validar la generación del lote. Registros `cola-antes.log` y `cola-despues.log`. |
| QA al cambiar de diseño | La prueba de desactivación al volver a Clásico falló antes de mover la suscripción. Pasaron los 15 casos de la repetición, con confirmación independiente. Registros `cambio-antes.log` y `cambio-despues.log`. |
| Pruebas dirigidas | 177/177 en 17 archivos, incluidas las reglas del repositorio y las transformaciones. `correcciones.log`. |
| Verificación dirigida final | 244/244 en 27 archivos de componentes, almacenamiento, atajos, idiomas y reglas del repositorio. `unitarias-final.log`. |
| Regresión de navegador | 50/50 en Chromium con un trabajador en 12,9 minutos. `regresion.log`. Incluye los seis idiomas a 1024 px, la interfaz clara y oscura, los recorridos de Foco y las seis pruebas compartidas detalladas en [Foco 14](FOCO_14.md#recorridos-de-navegador). |
| Repetición con el código final de `31e2bf62` | 18/18 en Chromium en 6,6 minutos. `foco-final.log`. Incluye todos los `foco-*.spec.ts`, los cuatro casos de IndexedDB y `qa-foco-clasico.spec.ts` con avance y retroceso de página, Tab y Mayús+Tab. |
| `npm.cmd test -- --maxWorkers=4` | 6.168/6.168 en 814 archivos, sin omisiones. `test.log`. |
| `npm.cmd run mcp:test` | En paralelo con Chromium hubo cinco fallos por tiempo de espera, 354/359. La repetición aislada con `npm.cmd run mcp:test -- -- --maxWorkers=3` pasó 359/359 en 67 archivos, con los plazos originales. `mcp.log` y `mcp-final.log`. |
| `npm.cmd run build` | Tipos y compilación correctos. El verificador comprobó 22 archivos de distribución sin ganchos de desarrollo. Vite advierte de paquetes de más de 500 kB. `build.log`. |

Las comprobaciones dirigidas se solapan con la regresión. Se recomienda ejecutar MCP por separado en este equipo. Se cerró el servidor temporal 5290 y se comprobaron libres 5192, 5193, 5263 y 5290. La ejecución general comenzó durante la corrección y se repitieron por separado los recorridos afectados. Los registros son locales, sin archivos de usuario en Git.

### Evaluación interna después del QA

El evaluador independiente puntuó este lote con 96/100 en funcionalidad, 93 en usabilidad, 89 en diseño, 94 en código y 95 en comentarios. Destacó la protección de transacciones y el historial. A 1024 px la barra superior sigue densa y el texto de la ficha inferior se abrevia. Chromium ejercitó también la ruta sin enumeración de bases. Falta la comprobación en otros motores. La evaluación oficial corresponde al orquestador.

### Validación anterior en Windows

El 18 de diciembre se verificó el ejecutable de producción de `3a63163e` con WebView2 y un perfil de prueba. Pasaron 21 pruebas nativas. Al vaciar las cuatro copias y reiniciar se observaron cero modelos y dos proyectos recientes. Ambos proyectos volvieron a abrir y las huellas SHA-256 de los ocho archivos controlados coincidieron antes y después. El detalle local queda en `.eval-tmp/foco-win14/VALIDACION_WINDOWS.md`. Esta evidencia corresponde a la revisión anterior. La nueva corrección de concurrencia se comprueba en Chromium y en el almacén simulado.

## Pendientes que se mantienen separados

- [x] Incorporar la corrección compartida de placas y repetir el caso en ambos diseños. [Evidencia](FOCO_16.md).
- [x] Recibir la segunda evaluación a ciegas, con 85 en código y 91 en funcionalidad. La decisión de incorporar Foco corresponde al autor.
- [ ] Para distribución, comprobar el ejecutable actualizado y los instaladores MSI o NSIS, macOS, Linux y pantalla táctil física. En Windows revisar además el contador de avisos después de deshacer una importación.
- [ ] Quedan fuera de este corte el giro de grupo en X/Y, el indicador de progreso al reimportar, el aviso del modo forzado por URL y una migración de claves locales. Se mantienen el giro de grupo en Z y el bloqueo del conjunto completo cuando una pieza está bloqueada.
- [ ] Medir el coste de crear un Blob grande en escritorio y la memoria retenida por una entrada de sesión. No se alteró el tope ni la posibilidad de reabrir una fuente de sesión. Quedan pendientes la separación completa de variantes en componentes compartidos y la división del editor de transformaciones.
