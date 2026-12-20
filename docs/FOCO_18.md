<!--
 * @file docs/FOCO_18.md
 * @description Memoria de la importación con Recientes desactivado en escritorio, punto 10 de R3.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 18 · Memoria de Recientes al importar en escritorio

**20 de diciembre de 2026 · Rama `codex/foco-18-memoria` · Código `58e3b1f8`.** Corrección del punto 10 de R3 y del [punto 5 de R2](FOCO_16.md#evaluación-oficial-y-pendientes). Pendiente de revisión del orquestador.

Foco entró en `main` en `a1df9d7e`, como opción y con Clásico por defecto. Esta rama se abrió desde `f4719b5b` y recibió después el traspaso documental `701132ec`. Se conservó `codex/foco-08` en `74db1ff5`.

## Qué se corrigió

En escritorio se creaba un Blob antes de transferir el archivo al worker y se leía el ajuste nativo después de importar. Con Recientes apagado se podía duplicar hasta 256 MiB por lote durante la carga.

- `src/store/recentModelImports.ts` inicia una consulta nativa para todo el lote, en paralelo con la lectura. Solo una respuesta afirmativa habilita las copias. Si se autorizó, vuelve a consultar antes de publicar para detectar cambios de preferencia durante la importación.
- Cada consulta tiene un máximo de dos segundos. Si falla o no responde, el modelo se importa sin archivarlo. Una respuesta tardía no habilita el guardado. Cancelar durante la consulta inicial corta la espera y evita la captura.
- `src/store/slices/ioSlice.ts` espera la decisión antes de entregar el búfer al lector para su transferencia. Clásico sigue sin solicitar capturas. La web sigue consultando la preferencia local.
- `src/store/recentModelNativeCapture.test.ts` cubre la decisión previa, los lotes, la transferencia, la cancelación, la revocación y los límites de espera. Se mantienen los topes, el esquema de almacenamiento y el formato de proyecto.

## Medición con un archivo real

Se leyó `busto_pablo_victor.stl` en Windows y se transfirió el búfer a un worker de Node. La respuesta del puente de Tauri se simuló para fijar la preferencia. La métrica es la suma de bytes de las copias de Recientes en la captura, independiente de la memoria del visor y del procesamiento de la malla.

| Recientes | Copia antes | Copia después | Bytes recibidos por el worker |
|---|---:|---:|---:|
| Desactivado | 118.758.584 | **0** | 118.758.584 |
| Activado | 118.758.584 | 118.758.584 | 118.758.584 |

Se evitaron **113,26 MiB** de copia adicional para ese archivo con el ajuste apagado. En ambos casos el búfer de origen quedó transferido y el worker verificó la longitud y los 2.375.170 triángulos declarados en la cabecera. Esta medición no determina el pico de memoria total del ejecutable.

## Evidencia

- **Vitest.** 135/135 dirigidas en 23 archivos, incluidas siete nuevas, las reglas del repositorio y el caso real de `llaveros.3mf` por tandas. Las primeras cuatro pruebas nuevas fallaron antes de la corrección.
- **Integración local.** 5/5 con `obj_10_Face.stl`, el motor y el almacén de escena reales, con puente y persistencia simulados. Se comprobaron Recientes activo, apagado, error del puente, Clásico y cancelación. Se verificó Deshacer en las cuatro importaciones y que cancelar dejara escena e historial vacíos.
- **Producción.** `npm run build` pasó, incluido el control de 22 archivos de distribución. Vite emitió avisos de empaquetado y de compatibilidad con Manifold.
- **Chromium, 1.024 × 768.** Los cinco recorridos de `e2e/foco-reinicio.spec.ts` pasaron entre dos ejecuciones. En la primera (4/5) el ayudante común abrió «Descartar borrador» al iniciar por segunda vez. Se ajustó la prueba para cancelar solo ese diálogo del perfil temporal. El reinicio pasó al repetirlo (1/1), incluida la conservación de OBJ y MTL y la desactivación y reactivación de Recientes. Registros locales en `web.log` y `web-final.log`.

**QA.** La revisión independiente detectó que una segunda consulta sin límite podía retener los modelos si se bloqueaba el puente al publicar. La nueva prueba falló antes del ajuste y pasó al limitar también esa espera. QA cerró sin bloqueos.

**Evaluación interna.** Funcionalidad 99, usabilidad 96, diseño 98, código 98 y comentarios 99 sobre 100. Estas notas corresponden al lote de memoria. Falta la evaluación del orquestador antes de integrar. No hay un contador consolidado de tokens del lote.

Pruebas de regresión reproducibles en PowerShell desde esta copia, con las dependencias instaladas y el puerto 5290 libre para el servidor temporal de Playwright.

```powershell
$env:KURA_MODELS_DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos'
npx.cmd vitest run --maxWorkers=2 recentModel recentProjects nativeRecents modelImportSession src/store/modelImport src/store/modelIoActions src/store/__tests__/import src/store/__tests__/plateExport.store src/__tests__/repoRules
npm.cmd run build
npx.cmd playwright test e2e/foco-reinicio.spec.ts --project=chromium --workers=1
```

Los registros y las dos pruebas locales de diagnóstico están en `.eval-tmp/foco18/` de esta copia. Para medir la copia, instrumentar `captureRecentFiles` con un `ArrayBuffer` real, simular `listNativeRecents`, contar el tamaño de los Blob en `files` y transferir el original. Los modelos de muestra y los perfiles del usuario permanecen intactos.

## Pendiente antes de distribuir

Repetir en el ejecutable Windows con el ajuste nativo real y un perfil aislado. Con el ajuste apagado, importar, deshacer y reiniciar sin encontrar el archivo en Recientes. Con el ajuste activo, importar y reabrir la copia tras reiniciar. Esta tanda se limita al punto 10 de R3. Sigue pendiente la revisión de los otros puntos, incluido el vaciado simultáneo de la lista desde dos ventanas.
