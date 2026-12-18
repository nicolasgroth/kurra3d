# Foco 13 · Recientes persistentes y modelos grandes

**Noche del 17 al 18 de diciembre de 2026** · Rama local `codex/foco-08`, copia `C:/Users/ngrot/.codex/worktrees/foco08/kura3d`. Base `6e997dd3`, con `main` hasta `e5d2f700`. Ver [Foco 12](FOCO_12.md) para las mediciones anteriores.

## Registro de trabajo

- [x] F13-0. Identificar los recorridos desde Importar, soltar un archivo y reimportar hasta el visor. Hay un único servidor de Foco previsto, en 5193.
- [x] F13-1. Recordar las últimas seis importaciones válidas de Foco con sus originales en almacenamiento local limitado a 256 MiB, sin rutas ni mallas procesadas. Respetar la preferencia de recientes, olvidar por fila o toda la lista y distinguir el modo de sesión.
- [ ] F13-2. Verificar la reapertura con el mismo perfil tras cerrar y volver a abrir, Ctrl+Z, desactivación y almacenamiento bloqueado. Cubrir los archivos de materiales y la importación parcial.
- [ ] F13-3. Evitar recorridos y copias de posiciones ya disponibles en el visor. Comprobar visualización, selección y contornos con y sin pintura. Medir con `busto_pablo_victor.stl` y `pack_fidget_NG.3mf` de la carpeta de muestras.
- [ ] F13-4. QA independiente, correcciones, segunda lectura y evaluación por dimensión. Anotar pruebas, límites, cambios compartidos y siguiente paso. Guardar los cambios estables en la rama local.

## Reanudación

Antes de continuar revisa el estado de Git y las pruebas ya terminadas. No dupliques una ejecución activa. Sigue con el primer pendiente verificable. Mantén la copia de Claude y su servidor intactos. No cambies `src/engine`, `src/project`, MCP ni el formato. Si el cuello de botella está ahí, deja el caso medido para Nicolás. No incluyas los modelos ni las capturas en Git. El seguimiento de esta noche termina a las 08:00 de Santiago del día 18 o antes si se completan los objetivos.

## Avance a las 22:03

Ya está implementado el guardado de modelos en IndexedDB (base `kurra-foco-recent-models` y almacén `models`). Guarda copias locales del archivo importado, limita el total a 256 MiB y admite seis modelos. Al desactivar recientes se vacía la lista. El menú distingue los registros guardados y los de la sesión. Los recientes de proyectos .kura conservan su funcionamiento anterior. No se han cambiado el motor ni el formato.

Pasaron los dos recorridos de `e2e/foco-recientes.spec.ts` en Chromium, incluido cerrar la pestaña y reabrir el STL en otra pestaña del mismo perfil sin selector, deshacer y olvidar. Registro en `.eval-tmp/foco13/persistencia.log`. La suite de interfaz dio 295 correctas antes del último ajuste de reutilización. La compilación web final pasó y verificó 22 archivos. El visor evita duplicar buffers en mallas densas sin pintar y repetir cálculos de caja. En una reimportación de un único STL o 3MF con igual colocación, el almacén intenta recuperar las mallas centradas mediante referencias débiles vinculadas al mismo Blob. Si faltan vuelve a leerlas. La inserción, colocación en hueco libre y creación de IDs se hacen en cada carga.

### Próximo bloque autónomo

1. Revisar `.eval-tmp/foco13/dirigidas.log` y `.eval-tmp/foco13/dist-completo.log`. Las corridas se iniciaron a las 22:03. Se puede repetir la segunda con `node .eval-tmp/foco13/dist-completo.mjs` tras actualizar `npm.cmd run build`. Usa los recursos compilados y un contexto aislado para cada modelo. Comparar con la tabla de Foco 12. No prometer que un modelo que se vuelve a abrir tras reiniciar conserve la malla en memoria.
2. Revisar el diff o el último commit local. Verificar la persistencia con cierre completo de Chromium mediante un perfil temporal exclusivo y probar almacenamiento bloqueado, borrado individual, desactivación y habilitación, OBJ/MTL e importación parcial. Confirmar que se informa al usuario si falla una escritura. Comprobar las ayudas y el menú a 1024 px.
3. Repetir el recorrido de recientes y `node scripts/comprobar-foco.mjs interfaz` tras los cambios. Hacer QA independiente y evaluación separada posterior. Corregir incidencias y actualizar este archivo, el enlace del lote anterior y la guía de Foco. Mantener intacto `output/`. Al terminar o llegar a la hora final, detener la programación nocturna de este hilo.

### Corte del 17 de diciembre a las 22:04

Pasaron **77 pruebas dirigidas**. El primer intento falló por una malla de prueba vacía que se sustituyó por un triángulo real. Producción web, desde selección o clic hasta el segundo fotograma tras el contador, una muestra por vía con Deshacer entre ellas. El STL de 2.375.160 triángulos tardó 5,801 s y 0,255 s desde Recientes. El 3MF de cuatro piezas y 3.110.226 triángulos tardó 15,422 s y 0,200 s desde Recientes. Cuatro cargas correctas. La segunda carga aprovechó las mallas vivas. El reinicio completo del navegador y el QA siguen pendientes. Verificar estabilidad con más mediciones antes de inferir mejoras en primera carga.
