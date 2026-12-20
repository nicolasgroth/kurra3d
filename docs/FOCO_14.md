<!--
 * @file docs/FOCO_14.md
 * @description Integración de Foco con main, inventario del almacén de estado y evidencia de aceptación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 14 · Integración y pruebas de entrega

[Nota breve para el orquestador](ENTREGA_FOCO.md) · [Mediciones y límites de Foco 13](FOCO_13.md)

## Integración del 18 de diciembre de 2026

- [x] F14-1. Incorporar `main` local en `codex/foco-08`. El commit de integración `1fb0f379` tiene como padres `6d927a74` y `550a4699`. Se retiró del flujo de trabajo la rama anterior de notas.
- [x] F14-2. Resolver los dos cruces. En `src/components/plates/PlateStrip.tsx` se usa una sola ficha con número, nombre y descripción. En Foco el nombre inspecciona y el lápiz de la versión integrada edita. En Clásico se conserva la ficha integrada con el lápiz. En `src/components/shell/HelpTooltipLayer.tsx` las notas conservan su descripción accesible. Las acciones de Foco siguen mostrando sus ayudas aunque oculten el texto.
- [x] F14-3. Revisar la unión automática de `historyLabels.ts`. La etiqueta de edición de la placa implícita sigue dependiendo de `markImplicitPlateEdit`. La lectura de notas de 3MF y el campo `description` en `list_plates` vienen de `main`. Sin diferencias frente a esa base en `src/engine`, `src/project`, `mcp-server`, `src-tauri` ni en el formato `.kura`.
- [x] F14-4. Completar la autoría de archivos nuevos y usar `readStorage` y `writeStorage` para la preferencia de diseño. Se preservan los PNG locales. `.gitignore` excluye los resultados de `/output/playwright/` para que la entrega no incluya capturas privadas.
- [x] F14-5. Verificar la importación con historial, notas, pinceladas y Deshacer. Completar pruebas en los dos diseños y reservar la evaluación ciega para el orquestador.

## Cambios en src/store frente a 550a4699

| Archivo | Qué cambia y por qué |
| --- | --- |
| `focoLayout.ts` | Preferencias de diseño y rótulos, paneles, modo de grupo y plano de arrastre. Clásico por defecto. No añade datos al proyecto ni al historial. |
| `focoSelection.ts` | Recorre piezas visibles, entra en el contexto de grupo apropiado y pide al visor que muestre la selección. |
| `keyboardShortcuts.ts` | Reserva N, Mayús+N y O para navegación y lista de piezas. Evita abrir, guardar o crear proyectos sobre un diálogo modal con datos pendientes. |
| `storeTypes.ts` | Añade exclusivamente la firma de `setObjectTransforms` para validar y aplicar un lote de transformaciones. |
| `slices/selectionSlice.ts` | Conserva el signo de una escala ya reflejada. Rechaza el lote si una pieza fue sustituida, está bloqueada o el cambio es inválido. Usa la historia común para el conjunto. |
| `historyLabels.ts` | Etiqueta cada importación con nombre o cantidad, sin asignarle repetición con F4. Calcula la página visible del historial. Las acciones sobre placas conservan su nombre al importar aunque el paso vecino sea una pincelada. |
| `__tests__/ux9HistoryLabels.test.ts` | Verifica la prioridad de Crear placa al deshacer un 3MF, los trazos adyacentes en ambos sentidos y el nombre de una importación sin placas nuevas. |
| `slices/ioSlice.ts` | Conecta la lectura con el progreso y la cancelación. En Foco captura el origen al leerlo y registra solo los archivos aceptados si se insertan piezas. Etiqueta el paso creado. |
| `modelImportBatch.ts` | Comunica qué modelos y materiales se leyeron. Con un único archivo y modo conocido consulta si hay una colocación reutilizable, manteniendo límites de bytes, borrador y cancelación. |
| `modelIoActions.ts` | Admite los avisos de lectura y la copia identificable. Guarda o recupera mallas centradas antes de buscar el hueco libre. La inserción común crea identificadores, grupos y un paso deshacible para cada carga. |
| `recentModelImports.ts` | Captura, ordena y restaura modelos. Comprueba la preferencia y coordina borrados, avisos entre ventanas y estados de error. |
| `recentModelStorage.ts` | Gestiona las transacciones de IndexedDB y los límites conjuntos. Un fallo de escritura no debe borrar la versión anterior de la lista. |
| `recentModelReuse.ts` | Reutilización temporal por identidad del Blob y modo de colocación. Solo un STL o 3MF compatible. Se excluyen las escenas de Kurra y los lotes. Las referencias a las mallas son débiles. |
| `recentModelImports.test.ts`, `recentModelPersistence.test.ts`, `recentModelStorage.test.ts`, `recentModelReuse.test.ts` | Prueban orden, privacidad, borrado concurrente, transferencia de bytes, límites, materiales y correspondencia de mallas. |

### Otros archivos compartidos

El selector de diseño y los accesos reutilizan `App.tsx`, `TopBar.tsx`, `ImportMenuButton.tsx`, los controles de `shell/`, el inspector y el panel contextual. Se comparten las entradas precisas y el arrastre por eje en `PrecisionNumberInput.tsx` y `useAxisDrag.ts`. El visor reutiliza geometría densa sin pintar, adapta las ayudas y evita tapar los avisos inferiores. En `RecentProjectsSettings.tsx`, `utils/recentProjects.ts` y `utils/useRecentProjects.ts` se coordinan la preferencia y el borrado de las dos listas. El vocabulario está en `src/i18n`. La paleta de comandos coincide con la de la base.

## Modelos recientes

- **Contenido.** Copia del original STL, 3MF, OBJ o PLY con sus MTL aplicables, nombre, fecha, orden, identificador local y modalidad de referencia. Se conserva la versión importada y se respeta la colocación elegida al volver a insertarla. No se almacenan rutas completas ni mallas procesadas en este registro.
- **Ubicación y capacidad.** IndexedDB del perfil y origen que ejecuta la aplicación, base `kurra-foco-recent-models`, almacén `models`. Hasta seis modelos con 256 MiB en total de datos originales, incluidos los MTL. Los metadatos y el espacio interno de la base se suman a ese límite. El navegador, el puerto y la aplicación nativa pueden usar almacenes diferentes.
- **Privacidad.** El registro está activado por defecto y comparte la preferencia de recientes. Si no se puede leer, se evita registrar el modelo. Una cuota insuficiente o un origen que no cabe puede dejar el archivo disponible solo en la sesión. El acceso rápido no sustituye el guardado del proyecto.
- **Borrado.** Usar × para un archivo o la papelera de Importar para todos los modelos. En Ajustes → Proyecto y medidas se pueden olvidar ambos historiales o desactivar «Recordar proyectos recientes». Si falla el borrado local se muestra un aviso y se puede reintentar. La lista de Proyecto solo gestiona proyectos. Eliminar una copia no elimina el original ni las piezas ya insertadas.


## Recorridos de navegador

Se usó el único servidor de Foco ya disponible en `http://127.0.0.1:5193/` con Chromium aislado. `KURA_URL` identifica la vista previa, sin abrir otros puertos. El parámetro `?foco=1` activa el diseño para la primera batería. La segunda parte de una URL sin parámetros. Cada batería utiliza un trabajador. Los registros locales están en `.eval-tmp/foco14/`.

| Archivos en `e2e/` frente a `main` | Cobertura |
| --- | --- |
| Nuevos · `foco-espejar.spec.ts`, `foco-pieza.spec.ts`, `foco-grupo.spec.ts` | Espejo en los tres ejes, arrastre y cancelación, ajuste de un grupo con ratón y tacto emulado. |
| Nuevo · `foco-inspector.spec.ts` | Selección, propiedades y alternancia. Perfil limpio, recarga, notas de placa, ayuda y encaje de las barras a 1024 × 768 en español, inglés, alemán, francés, hindi y chino. |
| Nuevos · `foco-recientes.spec.ts`, `foco-reinicio.spec.ts` | Deshacer, pestañas, reinicio del navegador, OBJ con MTL, lote parcial, preferencias, almacenamiento bloqueado y borrado entre pestañas. |
| Actualizados · `qa14-hueco-y-reparar.spec.ts`, `qa19-ahuecar-volumen.spec.ts`, `reparar-quitar-diminutos.spec.ts` | Abrir el inspector correcto, comprobar volumen o reparación y recuperar el estado anterior. |
| Actualizados · `qa18-ida-vuelta-3mf.spec.ts`, `simplificar-titulo-fijo.spec.ts`, `tapa-roscada.spec.ts` | Conservación de piezas y grupos, cabecera visible al desplazarse y creación y edición de piezas con rosca. |
| Nuevo auxiliar · `foco-paneles.ts` | Abre los paneles mediante los controles visibles según el diseño. |
| Sin cambios · `placas-notas.spec.ts` de `main` | Prueba adicional de crear, editar, borrar, deshacer y recuperar notas en .kura, 3MF y borrador. |

## Verificación y entrega

| Comprobación | Resultado y registro local |
| --- | --- |
| `npm.cmd test -- --maxWorkers=5 --reporter=dot` | 811 archivos correctos. 6.120 pruebas pasaron y una quedó omitida por ausencia de un archivo de ejemplo en la copia aislada. Incluye `repoRules`. Registro `npm-final.log`. |
| `npm.cmd test -- src/store/__tests__/pieceLinkSeparate.store.test.ts --reporter=verbose` | 15 de 15. Se completó la única prueba omitida, una placa por color con `llaveros.3mf`. Se copió el archivo a `.eval-tmp/modelos/` de Foco y se comprobó su hash. El original se mantuvo intacto. Registro `llaveros.log`. |
| Historial, pintura, notas, 3MF y reglas del repositorio | 69 pruebas correctas en siete archivos sobre la revisión final. Registro `historial-final.log`. Hay solapamiento con la suite anterior. |
| `npm.cmd run mcp:test` | 358 pruebas correctas en 66 archivos. Se instalaron en la copia local las dependencias del archivo de bloqueo desde la caché, sin cambiar fuentes ni manifiestos. Registro `mcp.log`. |
| `npm.cmd run build` | Tipos y compilación correctos. Se verificaron 22 archivos de distribución sin ganchos de desarrollo. Vite mantiene un aviso por el tamaño de algunos paquetes. Registro `build-final.log`. |
| Chromium con `?foco=1` | 23 de 23 en la ronda final, en una sola ejecución de 7,5 minutos, con las doce especificaciones modificadas o nuevas y la prueba de notas heredada. Registro `foco-final.log`. |
| Chromium sin parámetro de diseño | 12 de 14 pasaron en la primera ronda. Las dos vistas previas de tapa roscada fallaron bajo carga. El archivo completo de roscas pasó por separado, tres de tres. Se completaron los 14 casos. Registros `clasico.log` y `rosca-clasico.log`. |

Para repetir el conjunto de Foco en PowerShell desde la raíz de la copia con la vista previa de esta rama en 5193, ejecutar

```powershell
$env:KURA_URL='http://127.0.0.1:5193/?foco=1'
node node_modules/@playwright/test/cli.js test --project=chromium --workers=1 --timeout=180000 --trace=off --reporter=line --output=.eval-tmp/foco14/repeticion e2e/foco-espejar.spec.ts e2e/foco-grupo.spec.ts e2e/foco-inspector.spec.ts e2e/foco-pieza.spec.ts e2e/foco-recientes.spec.ts e2e/foco-reinicio.spec.ts e2e/qa14-hueco-y-reparar.spec.ts e2e/qa18-ida-vuelta-3mf.spec.ts e2e/qa19-ahuecar-volumen.spec.ts e2e/reparar-quitar-diminutos.spec.ts e2e/simplificar-titulo-fijo.spec.ts e2e/tapa-roscada.spec.ts e2e/placas-notas.spec.ts
```

En la primera ronda se ejecutaron pruebas geométricas intensivas y dos baterías de navegador a la vez. La CPU alcanzó el 100 %. Cinco pruebas de Vitest y un reinicio de Chromium superaron su plazo. Las vistas previas de tapa roscada se pausaron por carga o no llegaron a presentar la miniatura. Para verificar el resultado se separaron las baterías. Se mantuvieron los límites de la aplicación y las aserciones de geometría. En el recorrido nuevo del inspector, el clic cerraba la ayuda y el puntero seguía en el mismo botón. El guion ahora sale y vuelve a entrar en la ficha para comprobar la ayuda.

La primera inspección independiente de los cruces no detectó una incompatibilidad que sí reveló la suite de `main`. Al crear una placa desde un 3MF, la etiqueta de importación ocultaba «Crear placa». Se corrigió el orden de prioridad y se mantuvo el nombre del archivo para importaciones normales. La segunda lectura detectó que una pincelada vecina podía ocultar la etiqueta de placa. Se busca la instantánea completa más cercana solo para comparar placas, sin reconstruir las mallas. Se añadieron tres regresiones, incluido el recorrido en ambos sentidos. Una última lectura confirmó la corrección.

Commits de código de esta integración · `1fb0f379` unión y resolución, `cad98a88` preferencias, autoría y recorrido a 1024 px, `dd9a57f2` historial y regresiones. El inventario completo de la entrega se obtiene con `git diff --name-status 550a4699...codex/foco-08`.

Consumo observado a las 07:34 de Santiago · 50 % utilizado en la ventana de cinco horas de la cuenta. Este valor incluye actividad ajena al lote. No hay desglose por agente.

<details>
<summary>Evaluación interna posterior al QA, separada de la revisión del orquestador</summary>

La muestra obtuvo 91,8/100 de media. Funcionalidad 96, usabilidad 91, diseño 89, código 93 y comentarios 90. Como punto de mejora, a 1024 px la tira de placas queda densa y abrevia notas largas. Se comprobó que la descripción accesible y la ayuda conservan el contenido. Este resultado no decide la incorporación a la versión.

</details>

### Límites y siguiente paso

La entrega se mantiene en `codex/foco-08`, sin publicar. La prueba web de notas comprueba la compatibilidad de la interfaz con la versión v8 ya aprobada por el motor. Para la versión instalable queda verificar reinicio y almacenamiento de cada plataforma y una pantalla táctil física. La [nota de entrega](ENTREGA_FOCO.md) resume la comprobación manual propuesta. El orquestador hará la evaluación ciega técnica y funcional, con umbral 85 para cada una. La decisión de incorporar la rama a `main` corresponde al autor.
