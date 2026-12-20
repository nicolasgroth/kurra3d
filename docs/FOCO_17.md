<!--
 * @file docs/FOCO_17.md
 * @description Correcciones y pruebas de los tres hallazgos de Recientes de la segunda evaluación de Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->

# Foco 17 · Recientes

**19 de diciembre de 2026.** Correcciones 1 a 3 y aclaración documental 4 de la [segunda evaluación](FOCO_16.md#evaluación-oficial-y-pendientes). Rama `codex/foco-08`, base `019f679b`, correcciones y pruebas en `d0af2666`. Clásico continúa por defecto. Se mantienen el motor, el proyecto, el servidor MCP, el formato de archivo y el esquema de IndexedDB.

## Resultado para la entrega

| Caso reproducido | Comprobación de cierre |
|---|---|
| Elegir de nuevo el mismo STL ocupaba otro lugar de los seis disponibles. | Tres selecciones suman tres piezas y dejan una sola entrada. Otra pestaña abierta desde antes repite el archivo. Al recargar sigue una copia. |
| Seis importaciones en Clásico ocultaban los modelos de Foco hasta el reinicio. | La copia sigue visible al volver a Foco en la misma sesión y al recargar. El historial normal de importación se conserva. |
| Si otra pestaña quitaba B cuando A ya estaba en disco, A podía quedar marcada como temporal y reaparecer al quitarla. | Se demora la confirmación de A, se quita B desde la otra pestaña y se quita A desde la primera. La consulta independiente a IndexedDB devuelve cero copias. |

## Qué se cambió

- `src/store/slices/ioSlice.ts` registra la importación en Recientes únicamente si el lote comenzó en Foco. La inserción en escena y la etiqueta de Deshacer son comunes.
- `src/store/recentModelIdentity.ts` compara nombres, tamaños y bytes de capturas disponibles, con bloques de hasta 1 MiB por archivo. En OBJ incluye las bibliotecas MTL en orden. Ante bytes ilegibles conserva las entradas por separado. Las comparaciones usan los Blob capturados y se ejecutan después de insertar la pieza.
- `src/store/recentModelImports.ts` y `recentModelStorage.ts` reutilizan el identificador, consultan las copias que pudo guardar otra pestaña y serializan la comparación y el guardado con Web Locks cuando está disponible. Sin Web Locks se mantiene la cola local y la transacción de IndexedDB. En ese caso dos altas exactamente simultáneas en ventanas distintas pueden generar dos identificadores.
- Un aviso de borrado individual afecta solo al identificador retirado. Vaciar la lista o desactivar Recientes sí invalida el lote completo. Al quitar una entrada se espera el borrado en disco aunque la interfaz aún muestre «Solo esta sesión». Si no hay acceso a IndexedDB solo se puede retirar en memoria una fila que nunca se intentó escribir. Un fallo de borrado conserva la copia y permite reintentar.
- `src/components/foco/RecentModelImports.tsx` distingue los homónimos con un número en el nombre visible, la ayuda y los nombres accesibles de importar y quitar. Al reordenarse las mismas entradas mantienen su número. Los dos STL de igual nombre y tamaño se reabrieron con volúmenes de 13.824 y 46.656 mm³.

Se mantienen las [reglas de almacenamiento](FOCO_14.md#modelos-recientes) de seis modelos y 256 MiB en total por origen y perfil. Sin identificadores de ruta, huellas persistentes ni limpieza automática de duplicados históricos. Los proyectos recientes, los archivos originales y las piezas de la escena son independientes de estas copias.

## Aclaración del punto 4

La [guía de MCP](MCP.md#ejes-y-unidades) explica qué ocurre al cambiar la escala de una pieza reflejada. En la prueba de `focoTransforms.store.test.ts`, una pieza con escala `[-1, 1, 1]` recibe `[2, 2, 2]` mediante `transform_object` y queda en `[-2, 2, 2]`. Deshacer recupera la escala original. Solo se editó el texto previo a la tabla de herramientas generada.

## Pruebas y revisión

- **Vitest, 254/254 en 40 archivos.** 27 de Recientes en `recientes-final.json` y 227 de regresión en `regresion.json`. Se cubrieron la comparación hasta el último bloque, los MTL, los errores de cuota, el reintento, las preferencias, la importación por lotes con `llaveros.3mf`, la exportación por placas, Foco, los idiomas y `repoRules`. Filtros ejecutados con dos trabajadores como máximo.

```sh
npx vitest run --maxWorkers=2 recentModel
npx vitest run --maxWorkers=2 recentProjects src/components/foco src/store/modelImport src/store/modelIoActions src/store/__tests__/import src/store/__tests__/plateExport.store src/i18n src/__tests__/repoRules src/store/__tests__/focoTransforms.store
```

- **Chromium, 1024 × 768, un trabajador.** Se actualizaron `e2e/foco-recientes.spec.ts` y `e2e/foco-reinicio.spec.ts`. También se ejecutaron `e2e/foco-almacen.spec.ts` y `e2e/qa-foco-clasico.spec.ts`. Antes de corregir los problemas fallaban los casos del selector y Clásico (`antes.log`) y la prueba de borrado concurrente (`borrado-antes.json`). En la primera pasada de integración fueron 14/16. En dos recargas el ayudante de pruebas abrió «Descartar borrador» y el diálogo impidió pulsar Importar. El recorrido ahora cancela únicamente esa confirmación del perfil efímero. La repetición de los cinco casos afectados, incluido el nuevo de borrado concurrente, pasó 5/5. Los dos registros (`flujos.log` y `flujos-final.log`) acreditan **17 casos distintos aprobados entre ambas ejecuciones**.
- **Compilación.** `npm run build` pasó, incluidos TypeScript y la comprobación de 22 archivos de distribución sin ganchos de desarrollo. Vite mantiene avisos de tamaño de paquetes y del módulo de Node en Manifold.
- **QA independiente.** Se probaron dos pestañas abiertas desde antes, la retirada de una fila sin IndexedDB y el borrado de B mientras A se compara en memoria. Los dos casos sin disco fallaron antes del ajuste (`sin-disco-antes.json` y `carrera-sesion-antes.json`). Tras las correcciones, QA no encontró bloqueos.

Los registros locales de este lote están en `.eval-tmp/foco17/` dentro de la copia de Foco. Las pruebas usaron perfiles de prueba. No se ejecutaron la suite completa, la de MCP ni un ejecutable nuevo de Windows. No hay un contador consolidado de tokens para este lote.

## Evaluación interna y siguientes pasos

| Funcionalidad | Usabilidad | Diseño | Código | Comentarios |
|---|---|---|---|---|
| 98/100 | 90/100 | 89/100 | 93/100 | 95/100 |

El evaluador independiente de este lote confirmó los resultados del navegador después de QA. La numeración diferencia los nombres repetidos, aunque por sí sola no identifica la geometría de cada copia. La evaluación a ciegas del proyecto sigue siendo la de `b9f8e04d` (85/100 en código y 91/100 en funcionalidad).

Quedan los [puntos 5 a 12](FOCO_16.md#evaluación-oficial-y-pendientes). El primero es comprobar la preferencia de Recientes antes de reservar memoria para capturas de escritorio. También queda repetir la validación nativa en Windows con el ejecutable actualizado. La decisión de integrar la rama corresponde a Nicolás.
