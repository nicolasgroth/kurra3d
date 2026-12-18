<!--
 * @file docs/FOCO_06.md
 * @description Foco 06 · Comparación con Clásico y continuidad de edición
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 06 · Comparación con Clásico y continuidad de edición

**16 de diciembre de 2026** · Rama local `codex/foco-05` · Lote anterior [Foco 05](FOCO_05.md) en `51bafd25` · [Plan del equipo](PLAN_CIERRE_24_DIC.md).

**Decisión propuesta**. Mantener Foco como opción, con Clásico por defecto. En la muestra web coinciden los resultados de las operaciones descritas abajo. Quedan controles de rendimiento, escritorio y operaciones del motor antes de afirmar paridad completa. La entrada en la versión depende de los evaluadores del proyecto el 20 de diciembre y su umbral de 85.

> [Foco 07](FOCO_07.md) amplía la matriz de paridad y registra la primera carga y la reapertura de modelos grandes con muestreo de memoria privada.

## Coordinación con Claude

- Se consultaron la referencia local y el remoto de main, también al cierre. Ambos seguían en `27d9a36e`, ya incluido en esta rama. No había otro lote integrado que incorporar.
- La exportación 3MF por pieza está en `feat/exportar-piezas-3mf` (`39c840d4`), pendiente de validación del autor en el laminador según sus registros. Las pruebas de esta entrega usan **escena completa**.
- Se mantiene la separación de las notas de placas y del formato v8 en `codex/placas-notas-v8` (`3df17016`). Ninguna modificación de F06 en el motor, el formato, el servidor MCP o la paleta de comandos. Respecto de main, las tres líneas de tipos en `storeTypes.ts` proceden de F05.

## Qué cambió y cómo comprobarlo

| ID | Cambio y criterio | Archivos principales |
| --- | --- | --- |
| F06-01 | Con **M** en modo manual, escribir 37 en X, pasar a Clásico y volver. Queda 37 sin aplicar y sin nuevo paso de historial. Un valor fuera de rango se mantiene como error. Una pieza reemplazada invalida el lote. | `src/App.tsx`, `src/components/foco/FocoDock.tsx`, `FocoTransform.tsx`, `layoutDrafts.test.tsx` |
| F06-02 | Con varias piezas seleccionadas, plegar el inspector y usar el enlace de teclado para saltar a él. Se expande y el foco entra en el panel visible. En Chrome se verificó con 26 piezas. | `src/components/SkipLinks.tsx` y la prueba anterior |
| F06-03 | Activar **Rótulos**. Se leen Insertar y Acciones cuando caben. A 1024 px el control sigue disponible en **Más** y Ajustes queda dentro de la ventana. | `src/components/TopBar.tsx` y `src/components/foco/foco.css` |
| F06-04 | Los recorridos abren el árbol y el inspector mediante la interfaz. Las pruebas de desarrollo se enlazan a la escena visible para evitar que Vite les entregue otra instancia del estado. | `e2e/foco-paneles.ts`, `qa14-hueco-y-reparar.spec.ts`, `reparar-quitar-diminutos.spec.ts`, `qa18-ida-vuelta-3mf.spec.ts` |
| F06-05 | Comparar modelos de una carpeta local en contextos de navegador independientes. Guardar tiempos y diferencias en cada par, con salida distinta de cero ante un fallo. | `scripts/comparar-modelos-foco.mjs` |
| F06-06 | Las vistas de cámara obedecen a Rótulos de Foco y priorizan sus cuatro nombres si el espacio solo permite un grupo de textos. En ventanas menores se conservan los iconos y después el menú. Clásico mantiene su propia densidad. | `src/components/shell/ViewBar.tsx` y `src/components/foco/foco.css` |

En el visor y en el historial se sigue trabajando sobre el mismo proyecto. Al pasar a Clásico el editor rápido solo sigue montado si hay un borrador pendiente. Cambiar de herramienta, unidad o proyecto todavía puede descartarlo. **Aplicar** y **Cancelar** siguen siendo explícitos en modo manual. Con un STL real se conservó también X = 100001 como inválido al alternar diseños. Al corregir a 32, aplicar y deshacer, X volvió a 0.

## Muestras reales

Primera pasada de referencia del lote en Chrome local, compilación de producción anterior a los ajustes de interfaz. **6 STL y 4 3MF, 20 importaciones**. En cada par coincidieron los objetos y triángulos totales y visibles. Deshacer devolvió las 20 escenas al estado vacío. Se mantuvieron fuera de Git nombres privados, binarios, capturas y descargas.

| ID | Tipo | Bytes | Objetos | Triángulos | Clásico ms | Foco ms | Ida y vuelta |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 3MF | 80.307 | 26 | 1.872 | 1032 | 823 | OK |
| 2 | STL | 223.884 | 1 | 4.476 | 1270 | 1149 | OK |
| 3 | STL | 3.659.584 | 1 | 73.190 | 857 | 955 | OK |
| 4 | 3MF | 3.794.242 | 11 | 271.652 | 1871 | 1638 | OK |
| 5 | 3MF | 7.274.330 | 10 | 318.350 | 2085 | 2562 | - |
| 6 | STL | 11.422.984 | 1 | 228.458 | 1363 | 1124 | - |
| 7 | STL | 16.282.584 | 1 | 325.650 | 1364 | 1530 | - |
| 8 | 3MF | 42.614.573 | 4 | 3.110.226 | 13728 | 12938 | - |
| 9 | STL | 99.783.184 | 1 | 1.995.274 | 4175 | 4886 | - |
| 10 | STL | 118.758.584 | 1 | 2.375.160 | 5678 | 5266 | - |

Una medición por archivo y diseño, desde entregar el archivo al selector hasta dos cuadros después del cambio de contador. El tiempo incluye la automatización. No permite concluir qué diseño es más rápido ni mide FPS, latencia de interacción o memoria. El CSV local `output/playwright/foco06/mediciones.csv` identifica las muestras.

**Control de repetición**. Con el comparador en Chromium sin ventana se verificaron los mismos diez pares en varias ejecuciones. En una tanda concurrente, la muestra 8 superó el límite de 90 s en Clásico. También venció el plazo de cierre de contexto en una prueba 3MF de Foco. Se observó 90 % de uso global de CPU en ese periodo. Al repetir solo la muestra 8, pasaron ambos diseños con 41.072 ms en Clásico y 39.364 ms en Foco. No se modificaron los límites de tiempo para lograrlo. Las condiciones difieren de la primera pasada en Chrome. Falta aislar las causas de la variación.

**Ida y vuelta**. En los cuatro primeros pares se compararon los SHA-256 de las exportaciones de ambos diseños y se reabrieron las ocho descargas en sesiones limpias. Los hashes por par y los recuentos al reabrir coincidieron. El guion no exige igualdad binaria con el original ni certifica la fidelidad de cada cara, metadatos de laminador o placas externas. El guion por defecto solo comprueba recuentos y Deshacer.

## Reproducir

Con las dependencias y Chromium de Playwright instalados, usar una instancia propia. En la copia de esta rama se puede iniciar Vite en el puerto 5290 con el comando de [Foco 05](FOCO_05.md). Los enlaces directos abren [Foco](http://127.0.0.1:5290/?foco=1) y [Clásico](http://127.0.0.1:5290/?foco=0).

```powershell
$env:KURA_URL = 'http://127.0.0.1:5290/'
node scripts/comparar-modelos-foco.mjs 'RUTA_A_LA_CARPETA'
node scripts/comparar-modelos-foco.mjs --vuelta 'RUTA_A_UN_MODELO.3mf' 'RUTA_A_UN_MODELO.stl'
node scripts/comprobar-foco.mjs interfaz
npm.cmd run build
```

La carpeta se recorre sin bajar a subdirectorios. Cada ejecución escribe `output/playwright/paridad-*/resultados.json` y, con `--vuelta`, las copias exportadas. Las muestras de origen se leen sin modificarlas. Para obtener tiempos comparables, ejecutar el comparador solo, con la misma compilación y sin otras pruebas 3D en paralelo.

## QA web y calificación

- **Interfaz**. TSC y Vitest con dos trabajadores a través de `scripts/comprobar-foco.mjs interfaz`. 270 pruebas en 21 archivos. Compilación de producción y control de 22 archivos sin ganchos de desarrollo. Persiste el aviso de tamaño de fragmentos de Vite.
- **Recorridos**. En Chromium, un trabajador, 38 pruebas iniciales en Foco más 2 de vista de corte. En Clásico pasaron los mismos 6 casos de edición y archivo de la tabla. Las otras 34 pruebas sobre placas se ejecutaron en Foco. La repetición aislada de la escena 3MF en Foco pasó en 48,6 s sin modificar el plazo. No se han repetido las suites completas tras cada ajuste visual.
- **Corte real en el visor**. Un cubo de 12 triángulos se convirtió en dos mitades con 24 en total, sin conectores. Se comprobó Deshacer y Rehacer en los dos diseños.

| Prueba de `e2e/` | Clásico | Foco |
| --- | --- | --- |
| `qa14-hueco-y-reparar.spec.ts` | 2 | 2 |
| `reparar-quitar-diminutos.spec.ts` | 1 | 1 |
| `qa18-ida-vuelta-3mf.spec.ts` | 1 | 1 |
| `vista-de-corte.spec.ts` | 2 | 2 |
| `placas-1024.spec.ts` y `placas-repartir.spec.ts` | Sin repetir | 34 |

**Geometría en 3MF**. La escena sintética de seis piezas sin rotación usa un cubo como referencia. Tras exportar y reabrir, se comparan los tamaños y la posición relativa de las cajas en X, Y y Z con tres decimales. Se admite que el conjunto se centre como un bloque. También se verifican nombres, colores, grupos anidados, pieza negativa, visibilidad y bloqueo. Una segunda importación debe quedar fuera del conjunto anterior. Esta comprobación geométrica es específica de esa escena de prueba.

**Rótulos en pantalla**. En Chrome a 1024 px, con un STL abierto en español, aparecieron Iso, Superior, Frente y Derecha. Al ocultar y volver a mostrar los rótulos se recuperaron los cuatro nombres. La barra de vistas midió 560 px con texto y 392 px con iconos. En inglés se detectó un exceso de 6 px en la barra superior. Se ajustó su separación y la medición del selector para incluir sus 8 px de bordes y relleno. En la compilación final, con una escena vacía, las barras de vistas y de aplicación no desbordaron en las 12 combinaciones de español, inglés, francés, alemán, hindi y chino a 1024 y 912 px. Se mostraron los cuatro nombres en todos los casos. Con el STL a 1024 px, Ajustes terminó en el píxel 1016. La prueba verifica la disposición y la presencia de texto, sin juzgar la traducción.

**QA independiente**. Detectó dos problemas. El salto de teclado podía fallar al plegar el inspector de selección múltiple y los recuentos podían ocultar geometrías diferentes. Se corrigió el foco, se explicitó el alcance del guion y se añadió la comparación binaria entre diseños. En una revisión posterior se comprobó el orden de los rótulos y el criterio de comparación geométrica.

**Evaluación interna previa al último ajuste de cámara**. Funcionalidad observada 95, diseño visual 91, usabilidad 89, código 92 y comentarios 93, media simple **92/100**. Se tomó como prioridad distinguir las cuatro vistas a 1024 px y contrastar dimensiones y posiciones. La nota expresa una valoración del lote. No indica porcentaje de funciones terminadas ni sustituye la revisión oficial.

**Segunda valoración interna**. Tras la revisión del flujo de seis piezas y de la captura del STL a 1024 px, el evaluador otorgó 96 en funcionalidad observada, 93 en diseño visual, 93 en usabilidad, 92 en código y 93 en comentarios. La media simple fue **93,4/100**. El ajuste posterior del margen del encabezado inglés se comprobó en QA y no se volvió a puntuar.

**Presupuesto**. Inventario con razonamiento bajo, un desarrollo acotado de borradores, un QA reutilizado para revisar las correcciones y un evaluador independiente. Coordinación, barra, comparación y recorridos a cargo del agente principal. Sin medición precisa de tokens por agente.

## Pendientes por prioridad

1. Al integrarse cada lote de Claude, actualizar solo la rama de Foco, conservar la paleta entregada por Claude y revisar los tres renglones de `storeTypes.ts`. Repetir primero la exportación por pieza, los casos de reparación y la importación en ambas interfaces.
2. Medir por separado en frío y caliente el 3MF de 3,11 millones de triángulos. Registrar memoria máxima, capacidad de seguir usando la interfaz, tiempo hasta el primer cuadro útil y tiempo al deshacer. Evaluar con Claude las mejoras del motor según el perfil obtenido.
3. Completar la matriz de operaciones avanzadas, en especial roscas, simplificación y volumen de modelos que se cruzan. Validar en escritorio nativo, con zoom y lectores de pantalla. Repetir la revisión lingüística de los seis idiomas. Este lote reutiliza las traducciones existentes.
4. Resolver cómo avisar o recuperar ediciones al cambiar de herramienta o unidad. Verificar cambios de proyecto sin reaplicar borradores ajenos. La descripción de las placas queda en la revisión separada del formato.
5. Entregar a los evaluadores del proyecto la rama de interfaz y sus registros. La integración en main queda a cargo del equipo.
