<!--
 * @file docs/FOCO_13.md
 * @description Foco 13 · Recientes persistentes y modelos grandes
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 13 · Recientes persistentes y modelos grandes

La integración posterior con `main` y el estado de entrega están en [Foco 14](FOCO_14.md).

**Noche del 17 al 18 de diciembre de 2026** · Rama local `codex/foco-08`, copia `C:/Users/ngrot/.codex/worktrees/foco08/kura3d`. Base `6e997dd3`, con `main` hasta `e5d2f700`. Ver [Foco 12](FOCO_12.md) para las mediciones anteriores.

**Estado al 18 de diciembre, 02:19 de Santiago.** Lote web cerrado con QA y evaluación. Se conserva un pendiente de comprobación en escritorio.

## Registro de trabajo

- [x] F13-0. Identificar los recorridos desde Importar, soltar un archivo y reimportar hasta el visor. Se reutilizó la vista previa de Foco en 5193.
- [x] F13-1. Recordar las últimas seis importaciones válidas de Foco con sus originales en almacenamiento local limitado a 256 MiB, sin rutas ni mallas procesadas. Respetar la preferencia de recientes, olvidar por fila o toda la lista y distinguir el modo de sesión.
- [x] F13-2. Verificar la reapertura con el mismo perfil tras cerrar y volver a abrir, Ctrl+Z, desactivación y almacenamiento bloqueado. Cubrir los archivos de materiales y la importación parcial.
- [x] F13-3. Evitar recorridos y copias de posiciones ya disponibles en el visor. Comprobar visualización, selección y contornos con y sin pintura. Medir con `busto_pablo_victor.stl` y `pack_fidget_NG.3mf` de la carpeta de muestras.
- [x] F13-4. QA independiente, correcciones, segunda lectura y evaluación por dimensión. Anotar pruebas, límites, cambios compartidos y siguiente paso. Guardar los cambios estables en la rama local.

## Comportamiento entregado

- **Importar → Modelos recientes** ofrece hasta seis archivos STL, 3MF, OBJ o PLY. Muestra nombre, fecha, referencia y estado de guardado. El signo de interrogación explica los límites, los atajos y dónde desactivar el guardado. La × olvida una fila y la papelera vacía solo los modelos.
- Con la opción de recordar activada, Foco guarda una copia local del original después de una importación correcta. El tope conjunto es 256 MiB, incluidos los materiales MTL. Se evita copiar mallas procesadas al almacenamiento. Un lote parcialmente válido conserva los modelos aceptados. Las entradas que no se guardan se identifican como «Solo esta sesión».
- Se necesita el mismo perfil y origen de la aplicación. Cambiar de puerto, navegador, perfil o aplicación separa las listas. Recientes recupera la versión importada aunque el original haya cambiado. Cada reimportación añade piezas con nuevos identificadores, busca espacio y admite Deshacer en un paso. El modo de colocación se elige en el menú.
- **Ajustes → Proyecto y medidas → Recordar proyectos recientes** controla el registro de proyectos y las copias de modelos. Olvidar desde Ajustes abarca ambos. Borrar desde Proyecto se limita a los proyectos. Se mantienen las reglas de apertura de .kura existentes en web y escritorio.
- Si falla la lectura de la preferencia no se registra el modelo. Si está permitido recordar pero falla IndexedDB, la importación puede continuar en la sesión. Un fallo al borrar se avisa y permite volver a intentarlo. El historial local puede perderse si el navegador elimina datos del sitio.

## Implementación y archivos comunes

- `src/store/slices/ioSlice.ts`, `modelImportBatch.ts` y `modelIoActions.ts` conectan las importaciones reales con la captura de bytes y la reutilización. El selector web entrega un Blob. En escritorio se toma una copia antes de transferir el ArrayBuffer al Worker. Se conservan límites del lote, cancelación, historial, agrupación y búsqueda de espacio libre.
- `src/store/recentModelImports.ts` y `recentModelStorage.ts` guardan el original en IndexedDB, base `kurra-foco-recent-models`, almacén `models`. Se serializan escrituras y borrados. Otras ventanas reciben avisos de borrado con identificadores aleatorios. El control transaccional impide que una fila obsoleta vuelva a introducir una copia eliminada.
- `recentModelReuse.ts` usa el mismo Blob y modo de colocación para recuperar mallas centradas mediante referencias débiles. Aplica a un STL o 3MF individual compatible. Al perder las mallas, cambiar de modo o reiniciar se vuelve a procesar el archivo. Los lotes y las escenas con datos de Kurra mantienen la ruta normal.
- `src/components/viewport/{creasedGeometry,SceneMeshItem,ReferenceMaterial}` reutilizan buffers inmutables y cajas ya calculadas para mallas densas sin pintar en el visor compartido. La pintura conserva su ruta por cara. Se verificó que la aceleración de selección conserva el orden de los índices.
- `src/utils/{recentProjects,useRecentProjects}` y `src/components/settings/RecentProjectsSettings.tsx` coordinan la preferencia, los fallos y el borrado. El menú y sus estilos están en `src/components/foco`. Los textos en seis idiomas están en `src/i18n/locales/foco.ts`.

## Verificación

| Prueba | Resultado |
| --- | --- |
| `node scripts/comprobar-foco.mjs interfaz` | Tipos correctos y 295 pruebas correctas en 25 archivos. |
| Vitest dirigido a persistencia, importación, visor e historial | 82 pruebas correctas en 14 archivos. Incluye transferencia de ArrayBuffer, escritura fallida por cuota, archivos homónimos, límites y pintura por cara. |
| Vitest en `src/i18n/` | 66 pruebas correctas en 10 archivos. |
| `npm.cmd run build` | Compilación web correcta y 22 archivos verificados sin ganchos de desarrollo. Persiste la advertencia de tamaño de algunos paquetes. |
| Playwright en Chromium, un trabajador, vista previa 5193 | 6 recorridos correctos con `e2e/foco-recientes.spec.ts` y `e2e/foco-reinicio.spec.ts`. |

Las suites pueden solaparse. Los registros están en `.eval-tmp/foco05/interfaz-*.log` y `.eval-tmp/foco13/{dirigidas,idiomas,validacion,build}.log`. Los perfiles, las capturas y los modelos son locales y quedan fuera de Git.

En 1024 × 768, el menú con dos archivos quedó en 320 px de ancho sin desbordamiento horizontal. Se comprobó que la ayuda se expande y se puede volver a cerrar. El ensayo con perfil temporal cerró Chromium, sustituyó el STL original por contenido inválido y recuperó la copia guardada sin selector. También recuperó los dos colores del OBJ con MTL, excluyó la pieza dañada del lote y verificó desactivar y reactivar el registro. Se probó la reapertura de sesión sin IndexedDB.

## QA independiente

1. Se corrigieron tres incidencias detectadas en la primera revisión. Una preferencia web ilegible podía permitir guardar, otra ventana podía volver a insertar un modelo olvidado y un borrado fallido podía dejar la lista vacía sin reintento. Las pruebas de navegador simulan una preferencia bloqueada, abortan la primera transacción de borrado y verifican el reintento entre dos pestañas.
2. La segunda revisión detectó una carrera al reimportar durante el borrado y una confirmación incorrecta si el disco estaba inaccesible antes de cargar la lista. Se bloquean los controles durante la operación, se reconoce el origen recuperado aunque su fila desaparezca y se exige confirmar el borrado en disco.
3. La lectura independiente final dio ambas incidencias por cerradas. `recentModelPersistence.test.ts` cubre las dos condiciones y la degradación a sesión por cuota. La ejecución de pruebas correspondió al coordinador.

## Rendimiento con archivos reales

Dos ejecuciones de la compilación web final en Chrome sin ventana, a 1280 × 800. Se invirtió el orden de los modelos en la segunda ejecución. Cada modelo usó un perfil de prueba propio. Después de cada carga se pulsó Deshacer hasta volver a cero piezas. Tras la segunda carga se cerró Chrome y se volvió a abrir el mismo perfil. En las doce cargas coincidieron los recuentos de objetos y triángulos, con una sola fila por archivo. Deshacer tardó entre 86 y 220 ms.

| Modelo | Primera carga | Desde Recientes en la sesión | Desde Recientes tras reiniciar | Mayor intervalo entre fotogramas |
| --- | ---: | ---: | ---: | ---: |
| `busto_pablo_victor.stl` · 113,3 MiB · 1 pieza · 2.375.160 triángulos | 4,606–4,683 s | 0,287–0,295 s | 4,566–4,599 s | 317 ms |
| `pack_fidget_NG.3mf` · 40,6 MiB · 4 piezas · 3.110.226 triángulos | 13,187–14,010 s | 0,136–0,142 s | 13,048–13,110 s | 202 ms |

El cronómetro va desde entregar el archivo al selector o pulsar la fila hasta dos fotogramas después de actualizar el contador. Es una aproximación visual. Excluye arrancar Chrome, buscar el archivo y esperar el guardado de la copia. La reapertura rápida depende de que las mallas sigan vivas, por ejemplo en el historial. Tras reiniciar, se ahorra buscar el archivo y se paga de nuevo el tiempo de interpretación.

Como referencia, Foco 12 registró una primera carga de 8,89 s y 24,40 s, y una segunda de 8,78 s y 23,72 s. En el control preliminar de Foco 13 del día 17, antes del QA, se midieron 5,801 s y 15,422 s al elegir los archivos y 0,255 s y 0,200 s al repetir. Las condiciones de equipo y las cachés pueden variar. Las dos rondas finales permiten observar el rango en este equipo. Para atribuir la mejora de la primera carga a un cambio concreto haría falta una comparación controlada.

Para repetir desde esta copia tras `npm.cmd run build` con Chrome instalado, ejecutar

```powershell
node scripts/medir-recientes-foco.mjs "G:/proyectos/recursos/modelos_3d_ejemplo/busto_pablo_victor.stl" "G:/proyectos/recursos/modelos_3d_ejemplo/pack_fidget_NG.3mf"
```

El guion usa `dist` mediante rutas interceptadas en Playwright y no abre puertos. El temporizador compartido se extrajo a `scripts/foco-fotogramas.mjs` desde `scripts/medir-rendimiento-foco.mjs`. Se comprobó la sintaxis de ambos y el nuevo recorrido. Registros locales en `.eval-tmp/foco13/cargas1.log` y `cargas2.log`. Usar solo modelos de prueba porque el perfil temporal se conserva en la copia de trabajo. Al finalizar cada recorrido se vacían sus recientes.

## Evaluación y entrega

Evaluación interna independiente tras el QA, **93/100** de media. Funcionalidad 96, usabilidad 91, diseño 88, código 94 y comentarios 96. Se revisó una muestra del código actual. El evaluador valoró el diseño mediante estructura y CSS. El coordinador revisó además la captura final de Chromium. Todas las dimensiones superan el mínimo interno de 85. La decisión de integración sigue en manos de los evaluadores del proyecto.

- Commits locales de funcionalidad `b96598ec`, `60e6fe5a` y `7e5396ca`. Esta entrega añade la medición reproducible y la documentación. Se preservaron el directorio `output/` y las muestras externas. Sin publicar ni integrar en `main`.
- La lectura de cuota a las 02:18 de Santiago indicó un 43 % utilizado en la ventana de cinco horas de la cuenta. Incluye otras actividades y no permite atribuir tokens a este lote o a un agente.
- Pendiente para la entrega de escritorio. Comprobar la persistencia real al cerrar y abrir el paquete nativo en Windows con su propio perfil. No se inició el ejecutable de usuario. La evidencia de cierre completo corresponde a Chromium y Chrome. En macOS y Linux falta la misma comprobación.
- Para la siguiente coordinación con Claude, `main` local avanzó a `550a4699`, con las notas de placa y el formato v8. La copia de Foco sigue basada en `e5d2f700`. Reservar la actualización y regresión de proyectos para una integración coordinada. Durante esta noche no se modificaron motor, `src/project`, formato, MCP ni la copia principal.
- Siguiente mejora propuesta. Perfilar en el motor la lectura inicial del 3MF de 3,1 millones de triángulos y, en el visor, la pausa de hasta 317 ms del STL. Avisar a Nicolás antes de tocar el motor. Para este lote no queda ninguna decisión de producto bloqueante.
