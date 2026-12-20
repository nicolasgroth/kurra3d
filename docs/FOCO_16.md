<!--
 * @file docs/FOCO_16.md
 * @description Integración de main, verificación de las tres esferas y pendientes de la segunda evaluación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 16 · Placas y segunda evaluación

**19 de diciembre de 2026.** La incidencia de importación por tandas queda cerrada en Clásico y Foco. Se pueden volver a seleccionar los tres STL juntos. [Nota de entrega](ENTREGA_FOCO.md) · [Reproducción anterior](FOCO_15.md#incidencia-compartida-de-importación-por-tandas).

## Integración

- [x] Incorporar `main` en `codex/foco-08`. El commit `75fdca39` reúne `b9f8e04d` y `e33b1502` sin conflictos. La línea de `selectionSlice.ts` que se integró automáticamente conserva el aviso de alineación de `main`.
- [x] Verificar que el arreglo `91852090` llega por la ruta compartida. Los archivos `src/store/importInsertion.ts`, `src/store/storeContext.ts`, `src/core/scene/plateAdopt.ts` y `src/store/plateExportFlow.ts` son idénticos a los de `e33b1502`. No se añadió otra corrección en Foco.
- [x] Comprobar que `src/engine`, `src/project`, `mcp-server` y `src-tauri` coinciden con esa base. No se modificó el formato de proyecto. La rama principal quedó intacta.

## Prueba de las tres esferas

En Chromium a 1024 × 768 se abrió un perfil aislado para cada recorrido. El primero se mantuvo en Clásico y en el segundo se activó Foco con el botón de la barra. Se creó Base en la primera placa, se añadió una segunda y se importaron juntos los tres STL del caso original. Cada esfera procesada tenía 217.140 triángulos. La suma superó el umbral de 400.000 y obligó a insertar por tandas.

| Comprobación | Clásico | Foco |
| --- | --- | --- |
| Placa 1 | Base | Base |
| Placa 2 | pesada-1, pesada-2 y pesada-3 | pesada-1, pesada-2 y pesada-3 |
| Piezas sin placa | 0 | 0 |
| ZIP, `Placa_1.stl` | 12 triángulos | 12 triángulos |
| ZIP, `Placa_2.stl` | 651.420 triángulos | 651.420 triángulos |
| Deshacer una vez | Queda Base | Queda Base |
| Rehacer | Se recuperan las tres esferas en la placa 2 | Se recuperan las tres esferas en la placa 2 |

Se descargaron los ZIP mediante el comando de exportación de escena en STL por placa. Se descomprimieron y se verificaron el tamaño binario y el contador de triángulos de cada STL. La segunda lectura de QA confirmó la asignación. Se cotejó además cada nombre de archivo con su recuento en el registro. La importación añadió un solo paso de historial en ambos diseños.

## Evidencia de esta integración

- **Navegador.** 2/2 con un trabajador. El caso ampliado y su registro local están en `.eval-tmp/foco16/placas-lote.spec.ts` y `esferas.log`. Se usó el puerto temporal 5290. Los cuatro puertos de Foco quedaron libres.
- **Pruebas dirigidas.** 31/31 en seis archivos. Se incluyeron las 95 piezas del ejemplo real `llaveros.3mf`, la exportación por placas, las transformaciones y la alineación. Registro local `almacen.log`.
- **Compilación.** `npm run build` pasó. Los 22 archivos verificados en distribución quedaron sin ganchos de desarrollo. Se mantiene el aviso de Vite sobre paquetes mayores de 500 kB. Registro local `build.log`.

Para repetir la verificación en esta copia local con el puerto 5290 disponible se usaron estos comandos.

```powershell
node node_modules/@playwright/test/cli.js test --project=chromium --workers=1 --trace=off --reporter=list --output=.eval-tmp/foco16/resultados --config=.eval-tmp/foco16/check.config.ts
npm.cmd test -- --maxWorkers=2 importBatchesPlates importLlaverosPlates importInsertion plateExport.store arrangeAroundLocked.store focoTransforms.store
npm.cmd run build
```

El caso compartido de regresión está versionado en `e2e/qa26-importar-exportar.spec.ts`. La ampliación local comprueba ambos diseños, la descarga y el historial. Los registros y la configuración temporal se conservan fuera de Git.

## Evaluación oficial y pendientes

La [segunda evaluación ciega](EVALUACIONES.md) fue sobre `b9f8e04d`, con la base de evaluación `d571b384`. Obtuvo **85/100 en código y 91/100 en funcionalidad**, sin bloqueos. Ambos resultados alcanzan el umbral de 85. La evaluación contabilizó seis correcciones completas, cuatro parciales y dos pendientes. En esa vuelta pasaron 6.169 pruebas generales, 359 de MCP y la compilación. Esta integración posterior tuvo las comprobaciones dirigidas indicadas arriba. La decisión de incorporar la rama corresponde a Nicolás.

El informe local del orquestador se encuentra en `G:/proyectos/kura3d/.eval-tmp/foco-eval/INFORME_R2.md`. Se mantiene el orden original. El [lote 17](FOCO_17.md) cierra los puntos 1 a 3 de Recientes y la aclaración 4 de la guía de MCP.

1. [x] Evitar duplicar el mismo archivo en Recientes y distinguir dos contenidos con el mismo nombre.
2. [x] Evitar que seis importaciones de Clásico oculten temporalmente las copias guardadas de Foco.
3. [x] Comprobar el borrado individual en disco cuando otra pestaña borra una entrada durante un guardado. La segunda evaluación reprodujo este caso con almacenamiento simulado.
4. [x] Explicar en la [documentación de MCP](MCP.md#ejes-y-unidades) que escalar una pieza espejada conserva el signo original.
5. [x] Leer la preferencia nativa antes de reservar la copia local de un modelo grande. [Foco 18, punto 10 de R3](FOCO_18.md).
6. [ ] Unificar el criterio de Foco activo y separar las variantes del inspector compartido.
7. [ ] Mostrar el avance al reimportar un modelo pesado.
8. [ ] Completar los giros de grupo en X e Y.
9. [ ] Explicar los límites al mover un grupo y rechazar entradas como `--3`.
10. [ ] Indicar cuándo la URL fuerza el diseño.
11. [ ] Revisar Ctrl+Z después de ajustar con las flechas mientras el campo mantiene el foco.
12. [ ] Simplificar el editor y el arrastre numérico, retirar código de historial sin uso y revisar la ubicación de las instrucciones y los prefijos de almacenamiento.

Queda comprobar la versión actual en Windows. La validación nativa anterior corresponde a `3a63163e`. También quedan por cubrir los valores inválidos de giro y escala de grupo, el cambio de diseño durante Simplificar y los casos restantes de `qa21-ajustes`. Ninguna de estas tareas se da por resuelta por el resultado del caso de placas.
