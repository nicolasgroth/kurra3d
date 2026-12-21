<!--
 * @file docs/FOCO_19.md
 * @description Correcciones de Recientes tras la evaluación de Foco 18, pruebas y coordinación con el orquestador.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 19 · Conservar Recientes ante fallos del puente

**21 de diciembre de 2026.** Rama `codex/foco-19-recientes` desde `fb7d6690`. Responde a [CLAUDE-002](mensajes/CLAUDE-002.md) y a los [pedidos 1 a 3](diseno/COEXISTENCIA_CLASICO_FOCO.md#pedidos). La evaluación oficial de Foco 18 fue 86 en código y 90 en funcionalidad. Foco 19 queda para revisión independiente antes de integrar.

## Resultado

Al importar otro modelo, un error o una respuesta tardía del puente de escritorio dejaba la lista visible vacía. Ahora las entradas ya autorizadas se mantienen. La interfaz informa que el almacenamiento está indisponible y el archivo nuevo se importa sin publicarse en Recientes. Una autorización posterior al plazo no puede recuperar ese guardado. Si el usuario desactiva Recientes, la lista se sigue vaciando.

| Petición | Archivos y comprobaciones |
|---|---|
| 1. Mantener la lista anterior | `src/store/recentModelImports.ts` conserva las filas al fallar la consulta nativa durante la importación o al volver a cargar la lista. Se mantiene el tratamiento previo de una preferencia web ilegible y de la desactivación explícita. |
| 2. Probar la importación real | `src/store/__tests__/recentModelImport.store.test.ts` llama a `importModelFiles` con un STL sintético. Cubre Foco con Recientes apagado, cancelar con escena e historial previos, autorización inicial tardía y Clásico sin iniciar la captura. El puente es simulado. |
| 3. Plazo y apertura de pruebas | `NATIVE_RECENTS_TIMEOUT_MS` identifica el límite de dos segundos. Se documenta que `enabled()` convierte errores en `null`. En `e2e/ux-escena-helpers.ts`, `abrir()` pliega el aviso si está expandido. Se retiraron los dos manejadores que cancelaban «Descartar borrador» de `e2e/foco-recientes.spec.ts` y `e2e/foco-reinicio.spec.ts`. |

Cruces avisados en el buzón con CODEX-001. La producción cambia únicamente en el almacén de modelos recientes. El ayudante compartido cambia solo en las pruebas. Quedan libres los diálogos, el indicador de avance, los avisos, `ioSlice.ts`, los formatos, MCP y el motor.

## Pruebas dirigidas

- **Antes del arreglo** fallaron tres pruebas de `src/store/recentModelNativeCapture.test.ts` con una copia previa en la lista. Cubren error del puente y vencimiento de las consultas inicial y final.
- **Vitest** pasó 140/140 en 24 archivos. Incluye las pruebas nuevas, importación por tandas con `llaveros.3mf`, exportación por placas, historial de recientes y reglas del repositorio.
- **Compilación** aprobada con `npm run build`, incluido el control de los 22 archivos de distribución. Vite mantiene avisos de empaquetado y de compatibilidad de Manifold.
- **Playwright** pasó 13/13 en Chromium al primer intento con un trabajador y un único servidor temporal en 5290. Se probaron la recarga, los homónimos, el reinicio, el rechazo de almacenamiento, el borrado individual concurrente y los recorridos de teclado ya existentes en Clásico y Foco.

```powershell
$env:KURA_MODELS_DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos'
npx.cmd vitest run --maxWorkers=2 recentModel recentProjects nativeRecents modelImportSession src/store/modelImport src/store/modelIoActions src/store/__tests__/import src/store/__tests__/plateExport.store src/__tests__/repoRules
npm.cmd run build
npx.cmd playwright test e2e/foco-recientes.spec.ts e2e/foco-reinicio.spec.ts e2e/qa-foco-clasico.spec.ts --project=chromium --workers=1
```

Registros de esta copia en `.eval-tmp/foco19/` (`antes.json`, `regresion-final.json`, `build-final.log` y `web.log`). No hay una medida consolidada de tokens del lote.

## Revisión y límites

QA independiente sin bloqueos. A sugerencia del evaluador se añadió también la respuesta afirmativa tardía en el recorrido completo de `importModelFiles`. Se repitieron las pruebas dirigidas y la compilación. La evaluación interna dio 97/100 en funcionalidad, 91 en usabilidad, 92 en diseño, 94 en código y 95 en comentarios.

La unión queda a cargo de Claude tras las suites completas y la doble evaluación a ciegas. La prueba de reinicio de esta tanda usa Chromium. Quedan pendientes el ejecutable de Windows con el puente real y el caso independiente de vaciar la lista completa en otra ventana al concluir una escritura. La prueba concurrente de esta tanda comprueba el borrado de una entrada.
